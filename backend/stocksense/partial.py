"""
What a company's own filings say of a figure we can only get from Yahoo Finance.

For about 400 companies a quarter is missing from the last four, so their margin, return on equity and P/E are Yahoo's. The
other quarters are filed, and they can show that the figure rests on the one that isn't: SPARC filed losses in every quarter
we have, and Yahoo's margin is 85%. That can be right (a drug voucher sold in the missing quarter) and still says nothing
about the business. So: how good would the missing quarters have to be for Yahoo's margin to be true? If that is better than
any quarter the company has filed, the figure has no word and isn't in the score (stocksense/one_offs.py, decision 97).

For every company, `before`: its best four quarters together that ended a year or more before the last. A P/E under 4 on a profit like that
is a low price; on one many times as large it is a one-off (one_offs.py again).

`only`: the one quarter all of its last year's profit came from, when the other three together made none and the same quarter of the two
years before earned under half as much. SIL earned ₹80 crore in June 2026 and lost money in every quarter around it. A return of 39% is
true of that year and says nothing of the next, so it isn't called strong. Nath Bio-Genes earns its year each June: that is a season.

`export` (part of `python -m stocksense financials-export`) writes the `partial` of backend/data/earnings.json.
"""

from __future__ import annotations

from datetime import date, timedelta

import pandas as pd

from . import filing_metrics

LEAST = 2        # quarters filed of the last four: fewer say nothing
ENOUGH = 4       # quarters with a margin, ever: to know what its best is
ALL = 100.0      # % margin: more than the sales has a rule of its own (one_offs.py)
MORE = 10.0      # points of margin above its best ever
RECENT_DAYS = 290  # since the last quarter filed
AGAIN = 0.5      # of its profit, in the same quarter of one of the two years before: it is the season


def entry(q: pd.DataFrame) -> dict | None:
    """One company's quarters on one basis, in order: `period_end`, `revenue`, `net_profit`. None when the last four are all
    there, or too few are."""
    q = q.dropna(subset=["revenue", "net_profit"]).drop_duplicates("period_end", keep="last")
    if not len(q):
        return None
    by_end = {pd.Timestamp(r.period_end).to_period("Q"): r for r in q.itertuples()}
    last = max(by_end)
    have = [last - k for k in range(4) if last - k in by_end]
    margins = [100 * r.net_profit / r.revenue for r in by_end.values() if r.revenue > 0]
    if not LEAST <= len(have) < 4 or len(margins) < ENOUGH:
        return None
    usual = float(pd.Series([by_end[p].revenue for p in have]).median())
    # What a missing quarter may have sold: as much as the others, or as the same months of an earlier year, because some sell most of a
    # year's goods in one (S Chand's schoolbooks). The more it sold, the easier Yahoo's figure is to believe, so the larger of the two
    rest = sum(max(usual, next((float(by_end[p - k].revenue) for k in (4, 8, 12) if p - k in by_end), usual)) for p in (last - k for k in range(4)) if p not in by_end)
    sales = sum(float(by_end[p].revenue) for p in have)
    if not (rest > 0 and sales > 0):
        return None
    return {"to": last.end_time.date().isoformat(), "have": len(have), "sales": round(sales, 3), "rest": round(rest, 3),
            "profit": round(sum(float(by_end[p].net_profit) for p in have), 3), "best": round(max(margins), 2)}


def best_before(q: pd.DataFrame) -> float | None:
    """The highest profit of four quarters in a row (₹ crore) that ended at least a year before the last quarter."""
    profit = {pd.Timestamp(r.period_end).to_period("Q"): float(r.net_profit) for r in q.dropna(subset=["net_profit"]).itertuples()}
    last = max(profit, default=None)
    years = [sum(profit[p - k] for k in range(4)) for p in profit if (last - p).n >= 4 and all(p - k in profit for k in range(4))]
    return round(max(years), 3) if years else None


def only_quarter(q: pd.DataFrame) -> dict | None:
    """The quarter that made all of the last four's profit, where nothing says it comes every year."""
    profit = {pd.Timestamp(r.period_end).to_period("Q"): float(r.net_profit) for r in q.dropna(subset=["net_profit"]).itertuples()}
    last = max(profit, default=None)
    if last is None or not all(last - k in profit for k in range(4)):
        return None
    best = max((last - k for k in range(4)), key=profit.get)
    others = sum(profit[last - k] for k in range(4)) - profit[best]
    before = [profit[best - k] for k in (4, 8) if best - k in profit]
    if others > 0 or others + profit[best] <= 0 or not before or max(before) >= AGAIN * profit[best]:
        return None
    return {"to": last.end_time.date().isoformat(), "day": best.end_time.date().isoformat(), "profit": round(profit[best], 3), "others": round(others, 3)}


def export(results: pd.DataFrame) -> dict[str, dict]:
    """symbol → entry and `before`, from the group's results where the last quarter has them, else the company's own."""
    df = filing_metrics._prepare(results).sort_values(["symbol", "consolidated", "period_end"])
    out = {}
    for symbol, rows in df[["symbol", "consolidated", "period_end", "revenue", "net_profit"]].groupby("symbol"):
        last = rows[rows["period_end"] == rows["period_end"].max()]
        q = rows[rows["consolidated"].astype(bool) == bool(last["consolidated"].astype(bool).any())]
        found = {**(entry(q) or {}), "before": best_before(q), "only": only_quarter(q)}
        if found := {k: v for k, v in found.items() if v is not None}:
            out[symbol] = found
    return out


def rests_on_the_missing(found: dict | None, margin: float | None, today: date) -> bool:
    """Whether Yahoo's net margin (%) needs the missing quarters to be better than any the company has filed."""
    if not found or "to" not in found or margin is None or not 0 < margin < ALL or today - date.fromisoformat(found["to"]) > timedelta(days=RECENT_DAYS):
        return False
    need = 100 * (margin / 100 * (found["sales"] + found["rest"]) - found["profit"]) / found["rest"]
    return need > max(found["best"], 0.0) + MORE
