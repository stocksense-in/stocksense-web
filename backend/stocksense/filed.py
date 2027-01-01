"""
Net margin, ROE, sales growth and promoter holding from the companies' own filings, beside the P/E
(stocksense/earnings.py). Chosen per company when MarketData reads the stocks; Supabase is never changed.
The rules were fixed before any score was looked at (docs/decisions.md 43):

  • margin, ROE  the last four quarters' profit, the same one the P/E uses, ÷ revenue or average owners'
                 equity. Near Yahoo's, it is used. Far apart, only if the filings back the profit (`sound`), or
                 for ROE if Yahoo's own margin does, and no business was split off meanwhile.
                 If the group's quarters can't be used and only the parent's own accounts are left, Yahoo's
                 group figure stands (TEGA). Otherwise there is no figure: a guess is worse than a gap.
  • a bank's ROE the equity is the capital and reserves on its half-year sheet (balance.with_bank_equity).
  • growth       the last fiscal year's sales against three years before, as Yahoo measures it. Far apart,
                 the filing's is used unless it shows a fault: a quarter that isn't the company's own
                 (Shree Cement, June 2022: see filing_faults.py), a business that left (Aster DM), or excise that moved.
                 Yahoo's over 100% a year isn't shown: no filing confirms it (docs/decisions.md 93).
  • promoters    the latest shareholding pattern or nothing. Yahoo counts "insiders", another thing, and is
                 over 5 points out for half the market. No promoter group: the measure doesn't apply.
  • debt         loans and leases over all the equity, from the last half-year balance sheet (balance.py). Close to
                 Yahoo's, it is used. Far apart, only if nothing in the filing speaks against it and it is the
                 whole group's; otherwise Yahoo's stands. Banks and insurers have none (docs/decisions.md 62).

A margin of 100% or more isn't shown, wherever it comes from (without_odd_margin; docs/decisions.md 93).

With no recent filing Yahoo's figure is the fallback where it measures the same thing: not a lender's margin,
nor a margin of exactly 0, which is how Yahoo leaves one blank.
"""

from __future__ import annotations

import json
from datetime import date, timedelta
from pathlib import Path

import numpy as np
import pandas as pd

from . import balance
from . import earnings
from . import exceptional
from . import filing_metrics
from . import one_offs
from .config import DATA_DIR
from .filing_metrics import MAX_AGE_DAYS
from .files import write_atomic
from .scoring import BANK_SECTORS

PROMOTERS = DATA_DIR / "promoters.json"
FAR_POINTS, FAR_TIMES = 5.0, 1.5  # margin and ROE: far apart when beyond both
GROWTH_CLOSE = 2.0                # points: both measure the same fiscal years
YEAR_AGE_DAYS = 425               # a year's results are due 60 days after it ends
DEBT_NEAR, DEBT_TIMES = 0.1, 1.25  # debt to equity: far apart when beyond both
UNEVEN = 2.0                      # a quarter over twice, or a year under half, what is beside it

FILINGS, CONTINUING, YAHOO, UNCLEAR, NO_GROUP, NO_EQUITY = "filings", "continuing", "yahoo", "unclear", "no_group", "no_equity"
NOT_FROM_SALES, UNCONFIRMED = "not_from_sales", "unconfirmed"
SPLIT_UP = "split_up"             # sales growth across a demerger: two different businesses
NOT_USED = "not_used"             # debt of a bank or an insurer: a figure that doesn't apply, which isn't a gap
MOST_GROWTH = 100.0               # % a year, which is eight times the sales in three years: only with filings that show it
BOOK_TIMES = 1.5                  # price to book: far apart when beyond this
PAID_FRESH_DAYS = 40              # an older list of NSE's dividends isn't the last twelve months'
COLUMNS = {"margin": "net_margin", "roe": "roe", "cagr": "revenue_cagr_3yr", "promoter": "promoter_holding"}


# ── export, on the engine ───────────────────────────────────────────────────

def growth(q: pd.DataFrame, acts: pd.DataFrame | None = None, excise_moved: bool = False, ends_in: int = 3) -> dict | None:
    """Yearly sales growth over the last three fiscal years, from one basis's quarters (`period_end`, `revenue`
    as filing_metrics._prepare gives them), and whether the filings show a fault in it. `ends_in`: the month a year ends in."""
    revenue, ends = q["revenue"].to_numpy(dtype=float), pd.DatetimeIndex(q["period_end"])
    known = ~np.isnan(revenue)
    revenue, ends = revenue[known], ends[known]
    first_filed = ~ends.duplicated()
    revenue, ends = revenue[first_filed], ends[first_filed]
    years = (ends.year + (ends.month > ends_in)).to_numpy()
    by_year = {int(y): revenue[years == y] for y in np.unique(years)}
    whole = [y for y, g in by_year.items() if len(g) == 4]
    if not whole or max(whole) - 3 not in whole:
        return None
    last, first = max(whole), max(whole) - 3
    now, then = by_year[last].sum(), by_year[first].sum()
    if not (now > 0 and then > 0):
        return None
    uneven = any(by_year[y].max() > UNEVEN * np.median(by_year[y]) for y in (first, last))
    totals = [by_year[y].sum() for y in range(first, last + 1) if y in whole]
    left = any(b < a / UNEVEN for a, b in zip(totals, totals[1:]))
    last_day = f"{ends_in:02d}-{31 if ends_in in (3, 12) else 30}"
    if acts is not None and len(acts):
        when = pd.to_datetime(acts["ex_date"])
        left = left or bool(((acts["kind"] == "restructuring") & (when > f"{first - 1}-{last_day}")).any())
    return {"pct": round(float(100 * ((now / then) ** (1 / 3) - 1)), 2), "to": f"{last}-{last_day}",
            **({"fault": True} if uneven or left or excise_moved else {})}


def _equity(q: pd.DataFrame, end: date) -> float | None:
    """Owners' equity, averaged with a year before, as filing_metrics works out ROE. 0 when it is used up."""
    if "equity" not in q:
        return None
    sheets: dict[date, float] = {}
    for day, equity in zip(q["period_end"].tolist(), q["equity"].tolist()):
        if equity == equity and equity is not None:
            sheets.setdefault(day, float(equity))
    when = max(sheets, default=None)
    if when is None or (end - when).days > filing_metrics.BALANCE_SHEET_LAG_DAYS:
        return None
    now = sheets[when]
    if now <= 0:
        return 0.0
    before = [day for day in sheets if when - timedelta(days=380) <= day <= when - timedelta(days=350)]
    ago = sheets[max(before)] if before else 0.0
    return round((now + ago) / 2 if ago > 0 else now, 3)


def entry(q: pd.DataFrame, latest: dict, acts: pd.DataFrame | None = None, group_files: bool = False,
          excise_moved: bool = False) -> dict:
    """What earnings.json carries for these figures. `q`: filing_metrics.own_quarters, on the basis filing_metrics.latest chose,
    with `reported`, the revenue that growth is measured on (filing_metrics._prepare, net=False)."""
    basis, end = bool(latest["consolidated"]), latest["as_of"]
    out = {"revenue": round(float(q.drop_duplicates("period_end").tail(4)["net_revenue"].sum()), 3)}
    if (equity := _equity(q, end)) is not None:
        out["equity"] = equity
    if group_files and not basis:
        out["own"] = True  # the group reports too, but its four quarters can't be used
    if (g := growth(q[["period_end", "reported"]].rename(columns={"reported": "revenue"}), acts, excise_moved)) is not None:
        out["growth"] = g
    return out


def group_filers(results: pd.DataFrame) -> set[str]:
    """Companies with group results in the last year, whether or not those can be used."""
    ends = pd.to_datetime(results["period_end"])
    return set(results.loc[results["consolidated"].astype(bool) & (ends > ends.max() - timedelta(days=370)), "symbol"])


def write_promoters(shareholding: pd.DataFrame, today: date, output: Path = PROMOTERS) -> dict:
    """Each company's latest filed promoter holding and the date of the pattern; 0 when it has no promoter group."""
    sh = shareholding.dropna(subset=["promoter_pct"]).assign(quarter_end=lambda d: pd.to_datetime(d["quarter_end"]).dt.date)
    last = sh.sort_values("quarter_end").groupby("symbol").last()
    doc = {"generated": today.isoformat(), "source": "Shareholding patterns filed with NSE",
           "companies": {r.Index: [round(float(r.promoter_pct), 2), r.quarter_end.isoformat()] for r in last.itertuples()}}
    output.parent.mkdir(parents=True, exist_ok=True)
    head = json.dumps({k: v for k, v in doc.items() if k != "companies"})
    lines = ",\n".join(f"{json.dumps(s)}:{json.dumps(e)}" for s, e in doc["companies"].items())
    write_atomic(output, f'{head[:-1]}, "companies": {{\n{lines}\n}}}}\n')
    return doc


# ── reading, in the API ─────────────────────────────────────────────────────

def _num(value) -> float | None:
    try:
        number = float(value)
    except (TypeError, ValueError):
        return None
    return number if number == number else None


def far(a: float, b: float) -> bool:
    if abs(a - b) <= FAR_POINTS:
        return False
    return a * b <= 0 or max(abs(a), abs(b)) > FAR_TIMES * min(abs(a), abs(b))


def _of_profit(base: float | None, filed: dict | None, yahoo: float | None, pe_from: str | None, agreed: bool = False) -> tuple[float | None, str | None] | None:
    """Profit as a percentage of `base` and where it came from; None when no filing gives one. `agreed`: Yahoo's
    own margin confirms the profit, so only the base can differ (Greaves Cotton)."""
    if not filed or base is None or base <= 0:
        return None
    if pe_from == CONTINUING:
        return round(100 * filed["continuing"] / base, 2), CONTINUING
    value = round(100 * filed["profit"] / base, 2)
    if (yahoo is not None and not far(value, yahoo)) or (
            (filed["sound"] or agreed) and not filed.get("own") and not filed.get("demerged")):
        return value, FILINGS
    return (yahoo, YAHOO) if filed.get("own") and yahoo is not None else (None, UNCLEAR)


def debt(sector: str | None, yahoo: float | None, sheet: dict | None, today: date) -> tuple[float | None, list]:
    """Debt to equity and [where it came from, the date it runs to]. `sheet` is balance.export's."""
    if sector == "bank" or (sheet or {}).get("kind"):
        return None, [NOT_USED, None]  # other people's money is what a bank or an insurer works with
    if (s := balance.fresh(sheet, today)) is None:
        return yahoo, [YAHOO if yahoo is not None else None, None]
    ours = balance.ratio(s)
    if ours is None:
        return None, [NO_EQUITY, s["to"]]
    near = yahoo is not None and (abs(ours - yahoo) <= DEBT_NEAR or 0 < max(ours, yahoo) <= DEBT_TIMES * min(ours, yahoo))
    if near or not (s.get("doubts") or s.get("own")):
        return ours, [FILINGS, s["to"]]
    return (yahoo, [YAHOO, None]) if yahoo is not None else (None, [UNCLEAR, s["to"]])


def choose(row: dict, filed: dict | None, promoters: dict | None, today: date, sheet: dict | None = None) -> dict:
    """The five figures for one `stocks` row whose P/E is settled, as columns, plus `sources`:
    {metric: [where it came from, the date it runs to or None]}."""
    def recent(day: str, days: int) -> bool:
        return (today - date.fromisoformat(day)).days <= days

    yahoo = {k: _num(row.get(c)) for k, c in COLUMNS.items()}
    yahoo["margin"] = yahoo["margin"] or None  # exactly 0 is Yahoo's blank
    fresh = filed if filed and "revenue" in filed and recent(filed["to"], MAX_AGE_DAYS) else None
    lender = row.get("sector") in BANK_SECTORS
    pe_from, found = row.get("pe_from"), {}

    found["margin"] = _of_profit(fresh and fresh["revenue"], fresh, yahoo["margin"], pe_from)
    if found["margin"] is None and lender:
        found["margin"] = (None, None)  # Yahoo's isn't measured on net interest
    found["roe"] = ((None, NO_EQUITY) if fresh and fresh.get("equity") == 0
                    else _of_profit(fresh and fresh.get("equity"), fresh, yahoo["roe"], pe_from,
                                       agreed=yahoo["margin"] is not None and (found["margin"] or (None, None))[1] == FILINGS
                                       and not far(found["margin"][0], yahoo["margin"])))
    out, sources = {}, {}
    for key in ("margin", "roe"):
        value, source = found[key] or (yahoo[key], YAHOO if yahoo[key] is not None else None)
        out[COLUMNS[key]] = value
        sources[key] = [source, filed["to"] if fresh and source not in (YAHOO, None) else None]

    g = (filed or {}).get("growth")
    if g and recent(g["to"], YEAR_AGE_DAYS) and (
            not (g.get("fault") or filed.get("own")) or (yahoo["cagr"] is not None and abs(g["pct"] - yahoo["cagr"]) <= GROWTH_CLOSE)):
        out[COLUMNS["cagr"]], sources["cagr"] = g["pct"], [FILINGS, g["to"]]
    else:
        out[COLUMNS["cagr"]], sources["cagr"] = yahoo["cagr"], [YAHOO if yahoo["cagr"] is not None else None, None]
        if (yahoo["cagr"] or 0) > MOST_GROWTH:  # from next to no sales, mostly: TCI Finance, 92,886% a year
            out[COLUMNS["cagr"]], sources["cagr"] = None, [UNCONFIRMED, None]

    if promoters:  # without the file, everyone keeps Yahoo's rather than nobody having one
        held = promoters.get(row.get("symbol"))
        if held and recent(held[1], MAX_AGE_DAYS):
            out[COLUMNS["promoter"]] = held[0] if held[0] > 0 else None
            sources["promoter"] = [FILINGS if held[0] > 0 else NO_GROUP, held[1]]
        else:
            out[COLUMNS["promoter"]], sources["promoter"] = None, [None, None]
    out["debt_equity"], sources["de"] = debt(row.get("sector"), _num(row.get("debt_equity")), sheet, today)
    return {**out, "sources": sources}


def _same_shares(row: dict, filed: dict | None) -> bool:
    """Whether the company still has the shares it had on its balance sheet, or a whole multiple or part of them, as a split makes.
    Shares sold since brought in money the sheet doesn't show (Shalimar Paints), and so did a listing."""
    value, price, before = _num(row.get("market_cap")), _num(row.get("price")), ((filed or {}).get("shares") or [None])[-1]
    if not (value and price and before):
        return False
    times = value / price / before
    whole = round(max(times, 1 / times))
    return abs(times - 1) <= 0.1 or (whole > 1 and abs(max(times, 1 / times) / whole - 1) <= 0.01)


def of_price(row: dict, filed: dict | None, sheet: dict | None, dividends: dict | None, today: date) -> dict:
    """Price to book and dividend yield for a settled row, where Yahoo's can be checked. Neither counts in the score.

    price to book    market value ÷ the owners' equity on the last half-year balance sheet, when Yahoo's is far from it and nothing in
                     the sheet is in doubt and no shares were sold since. Yahoo divides today's price by a book value from before a split or new shares (JSW Dulux: 0.48, not 4.8)
    dividend yield   NSE's dividends of the last twelve months ÷ the price, for every company in NSE's list (`dividends`, dividends.json).
                     Yahoo counts some twice and leaves special ones out (Coal India 10.7% for 6.8%, TCS 2.0% for 4.4%)"""
    out, value, price = {}, _num(row.get("market_cap")), _num(row.get("price"))
    s, theirs = balance.fresh(sheet, today), _num(row.get("pb_ratio"))
    if s and value and theirs is not None and (s.get("owners") or 0) > 0 and not (s.get("used_up") or s.get("doubts") or s.get("own")) and _same_shares(row, filed):
        ours = value / s["owners"]
        if theirs <= 0 or not 1 / BOOK_TIMES <= theirs / ours <= BOOK_TIMES:
            out["pb_ratio"] = round(ours, 2)
    paid = ((dividends or {}).get("companies") or {}).get(row.get("symbol"))
    when = (dividends or {}).get("generated")
    if paid and price and (when is None or (today - date.fromisoformat(when[:10])).days <= PAID_FRESH_DAYS):
        out["dividend_yield"] = round(100 * (paid.get("ttm_per_share") or 0) / price, 2)
    return out


def split_up(paid: dict | None, today: date) -> str | None:
    """The day a company last parted with a business (a demerger in NSE's list), within four years. `paid`: its entry of dividends.json."""
    days = [a["ex_date"] for a in (paid or {}).get("capital_actions") or [] if a["kind"] == "restructuring" and "demerge" in (a.get("subject") or "").lower()]
    last = max((d for d in days if d <= today.isoformat()), default=None)
    return last if last and (today - date.fromisoformat(last)).days <= 4 * 366 else None


def in_a_year(day: str | None, today: date) -> bool:
    return day is not None and (today - date.fromisoformat(day)).days <= 365


def of_one_business(row: dict, filed: dict | None, day: str | None, today: date) -> dict:
    """A settled row of a company that split up on `day` (split_up above), without what compares it with the company it was:
    the year's highest and lowest price and the dividend yield, for a year, and sales that fell only because a part left."""
    if not day:
        return row
    out = {**row, "split_up": day}
    if in_a_year(day, today) and not row.get("no_yahoo"):  # Yahoo's range isn't adjusted for it: Vedanta, ₹795 to ₹216
        out |= {"week52_high": None, "week52_low": None}
    if in_a_year(day, today):
        out["dividend_yield"] = None  # paid by the company it was
    last = ((filed or {}).get("growth") or {}).get("to") or f"{today.year - (today.month < 4)}-03-31"
    if (_num(row.get(COLUMNS["cagr"])) or 0) < 0 and day > f"{int(last[:4]) - 4}-03-31":
        out |= {COLUMNS["cagr"]: None, "sources": {**(row.get("sources") or {}), "cagr": [SPLIT_UP, day]}}
    return out


def without_odd_margin(row: dict) -> dict:
    """A settled row without a margin of 100% or more: profit as large as all the sales came from something else (a share in other
    companies' profits, a debt forgiven), and on next to no sales it runs into millions (Landsmill Green: 15,474,338%). A loss larger
    than the sales stays: that is weak whatever it is divided by. Called after one_offs.lasting, which looks at it for the other figures."""
    margin, sources = _num(row.get(COLUMNS["margin"])), row.get("sources") or {}
    if margin is None or margin < one_offs.ALL_OF_SALES:
        return row
    _, to = sources.get("margin") or (None, None)
    found = row.get("one_offs")
    if found and "margin" in (found.get("of") or {}):
        found = {**found, "of": {k: v for k, v in found["of"].items() if k != "margin"}}
        found = found if found["of"] else None
    return {**row, COLUMNS["margin"]: None, "sources": {**sources, "margin": [NOT_FROM_SALES, to]}, "one_offs": found}


def used_up(stock) -> str | None:
    """The date of the filing by which losses have used up the owners' money, or all but. None otherwise. That is worse than any
    ratio, so a page must say it, and not that a figure is missing."""
    for metric in ("de", "roe"):
        source, to = (getattr(stock, "sources", None) or {}).get(metric) or (None, None)
        if source == NO_EQUITY:
            return to
    return None


def _debt_note(source: str | None, when: str | None) -> str | None:
    if source == FILINGS:
        return f"Worked out from the balance sheet the company filed for {when}: its loans and what it still owes on leases, against all of its equity."
    if source == YAHOO:
        return "From Yahoo Finance, which counts what is still owed on leases as debt. We don’t have a balance sheet we can use for this figure."
    if source == NO_EQUITY:
        return f"There is no such figure: by its balance sheet for {when}, losses have used up the owners’ money, or all but. It owes about as much as it owns, or more."
    if source == UNCLEAR:
        return f"Not shown: the balance sheet the company filed for {when} doesn’t say clearly enough what it and its subsidiaries owe. The score leaves it out."
    return None


def note(metric: str, stock, alone: bool = False) -> str | None:
    """Where one figure on the page comes from, or why there is none, in a sentence. `alone`: nothing is taken from Yahoo
    (own_data.py), so there was nothing to compare a filing with."""
    source, to = (stock.sources or {}).get(metric) or (None, None)
    when = f"{date.fromisoformat(to):%B %Y}" if to else None
    if metric == "de":
        if alone and source is None and stock.sources and stock.sector != "bank":
            return "Not shown: we don’t have a balance sheet from the last few months that we can use."
        said = _debt_note(source, when)
        return said + earnings.how(stock, "de") if source == FILINGS else said
    if metric == "promoter":
        if source == FILINGS:
            return f"From the company’s own shareholding filing for {when}."
        blank = stock.sources and source is None  # not Yahoo's insiders, which is another figure
        return "Not shown: we have no shareholding filing from the last few months for this company." if blank else None
    if alone and source is None:
        return "Not shown: we don’t have filings we can use for this figure." if stock.sources else None
    if metric == "cagr" and source == FILINGS:
        month, year = f"{date.fromisoformat(to):%B}", int(to[:4])
        return f"Worked out from the results the company filed: sales in the year to {month} {year} against the year to {month} {year - 3}.{earnings.how(stock, 'cagr')}"
    if source == UNCONFIRMED:
        return ("Not shown: Yahoo Finance has its sales more than eight times as large as three years before, and we don’t have filings that confirm it. "
                "That can happen when there were hardly any sales at the start. The score leaves it out.")
    part = {"margin": "its profit over the four quarters to {} as a share of its sales",
            "roe": "its profit over the four quarters to {} on the owners’ money in it"}.get(metric, "").format(when)
    if source == FILINGS:
        inside = None if one_offs.note(stock, metric) else exceptional.profit_note(stock.one_off)
        return f"Worked out from the company’s own filings: {part}." + earnings.how(stock, "profit") + (f" {inside}" if inside else "")
    if source == CONTINUING:
        return f"Worked out from the company’s own filings: {part}, leaving out a gain that didn’t come from its continuing business."
    if source == YAHOO:  # sales growth falls back once more, to Screener.in (jobs/ownership.py)
        return f"From Yahoo Finance{' or Screener.in' if metric == 'cagr' else ''}: we don’t have filings we can use for this figure."
    if source == UNCLEAR and alone:
        return f"Not shown: the figures in the company’s filings to {when} don’t agree with each other well enough. The score leaves it out."
    if source == UNCLEAR:
        return f"Not shown: the company’s filings to {when} and Yahoo Finance are far apart, and we can’t tell which is right. The score leaves it out."
    if source == SPLIT_UP:
        return (f"Not shown: a part of the company became a company of its own on {date.fromisoformat(to):%d %B %Y}. Its sales now and three years ago are of "
                "different businesses, so the fall says nothing about how it is doing. The score leaves it out.").replace(" on 0", " on ")
    if source == NOT_FROM_SALES:
        return (f"Not shown: {f'over the four quarters to {when} ' if when else ''}its profit was as large as all of its sales, or larger, so it came from "
                "something other than selling. A margin would say nothing about the business. The score leaves it out.")
    if source == NO_EQUITY:
        return f"There is no such figure: by its filings to {when}, losses have used up the owners’ money."
    return None
