"""
Dividends and capital actions for the company page, from NSE's corporate actions
(clean/corporate_actions) — written to backend/data/dividends.json, which the API serves.

    python -m stocksense dividends-export

Per company: dividend per share for each of the last five fiscal years (April–March, by
ex-date), the trailing twelve months, how many years in a row it has paid, and its last
splits, bonuses, rights issues and demergers. Amounts of a year are for one share of today:
₹36 before a 1:1 split and a 4:1 bonus is ₹3.60 a share now (Bajaj Finance), so years can be
compared. The last dividend and `large` are as declared.

`large` lists the days in the last five years when the dividends paid were LARGE_PCT or more of the price the
evening before. On such a day the price opens lower by about the dividend, because the cash has left the company, and
on a chart that looks like a fall (TV Today, February 2023: ₹67 paid, the price down from ₹308 to ₹231). The chart
keeps the prices people paid; `on_chart` marks these days and works out the change with the cash counted.
"""

from __future__ import annotations

import json
import math
from datetime import date, datetime, time, timedelta, timezone
from fractions import Fraction
from pathlib import Path

import pandas as pd

from .config import DATA_DIR
from .exact import exact, half_up, total
from .files import write_atomic
from .share_actions import SERIES

OUTPUT = DATA_DIR / "dividends.json"
YEARS = 5
ACTIONS = 6
LARGE_PCT = 3.0      # of the price: more than most shares move in a day, so it can be seen on a chart
LARGE_LIMIT = 60.0   # beyond this the amount or the price is more likely wrong
LARGE_YEARS = 5
CAPITAL_KINDS = ("split", "bonus", "bonus_split", "rights", "restructuring", "consolidation")


def _fy(d: date) -> int:
    return d.year + 1 if d.month > 3 else d.year


def large(actions: pd.DataFrame, prices: pd.DataFrame, today: date) -> dict[str, list[dict]]:
    """symbol → its large dividends, oldest first. `prices`: symbol, date, prev_close, a row for each ex-date."""
    a = actions[(actions["kind"] == "dividend") & (actions["dividend"] > 0)]
    if "series" in a:
        a = a[a["series"].isin(SERIES)]
    a = a.assign(date=pd.to_datetime(a["ex_date"])).drop_duplicates(["symbol", "date", "dividend", "subject"])
    a = a[(a["date"] > pd.Timestamp(today) - pd.DateOffset(years=LARGE_YEARS)) & (a["date"] <= pd.Timestamp(today))]
    paid = a.groupby(["symbol", "date"], as_index=False)["dividend"].agg(lambda d: float(total(d)))
    both = paid.merge(prices.assign(date=pd.to_datetime(prices["date"])), on=["symbol", "date"])
    both = both[both["prev_close"] > 0]
    both["pct"] = 100 * both["dividend"] / both["prev_close"]
    out: dict[str, list[dict]] = {}
    for r in both[both["pct"].between(LARGE_PCT, LARGE_LIMIT)].sort_values(["symbol", "date"]).itertuples():
        out.setdefault(r.symbol, []).append({"ex_date": r.date.date().isoformat(), "per_share": half_up(r.dividend), "pct": round(float(r.pct), 1)})
    return out


def on_chart(points: list[tuple[int, float]], entry: dict | None) -> tuple[list[dict], float | None]:
    """The large dividends within a chart's points (unix seconds, close), and the change over it in % with them counted:
    each as its share of the last close before it, so a later split doesn't matter. None without any."""
    held = []
    for d in (entry or {}).get("large") or []:
        day = datetime.combine(date.fromisoformat(d["ex_date"]), time(0), tzinfo=timezone.utc).timestamp()
        after = next((i for i, (t, _) in enumerate(points) if t >= day), None)
        if after:  # not before the first point, nor after the last
            held.append((d, after, d["pct"] / 100 * points[after - 1][1]))
    if not held:
        return [], None
    total = 100 * ((points[-1][1] + sum(cash for _, _, cash in held)) / points[0][1] - 1)
    return [{"t": points[i][0], **d} for d, i, _ in held], round(total, 1)


def _since(rows: list, day: date) -> Fraction:
    """How many shares one share of `day` has become: ₹23 before a 10-for-1 split is ₹2.30 a share now (ANGELONE, 2026)."""
    return math.prod((exact(r.multiplier) for r in rows if r.ex_date > day and r.kind in ("split", "bonus", "bonus_split", "consolidation") and pd.notna(r.multiplier)), start=Fraction(1))


def build(actions: pd.DataFrame, today: date | None = None, prices: pd.DataFrame | None = None) -> dict:
    today = today or date.today()
    a = actions.dropna(subset=["ex_date"]).copy()
    a["ex_date"] = pd.to_datetime(a["ex_date"]).dt.date
    a = a[a["ex_date"] <= today]  # declared but not yet ex isn't paid history
    current_fy = _fy(today)
    first_fy = _fy(a["ex_date"].min()) + 1 if len(a) else current_fy  # first fiscal year the data fully covers
    big = large(actions, prices, today) if prices is not None else {}
    by_symbol: dict[str, list] = {}
    if "multiplier" not in a:
        a["multiplier"] = None
    for r in a[["symbol", "ex_date", "kind", "dividend", "multiplier", "subject"]].itertuples(index=False):
        if pd.notna(r.symbol):
            by_symbol.setdefault(r.symbol, []).append(r)
    companies = {}
    for symbol, rows in sorted(by_symbol.items()):
        div = [r for r in rows if r.kind == "dividend" and pd.notna(r.dividend)]
        caps = sorted((r for r in rows if r.kind in CAPITAL_KINDS), key=lambda r: (r.ex_date, CAPITAL_KINDS.index(r.kind), r.subject or ""))[-ACTIONS:]
        if not div and not caps:
            continue
        by_year: dict[int, Fraction] = {}
        for r in div:
            by_year[_fy(r.ex_date)] = by_year.get(_fy(r.ex_date), Fraction(0)) + exact(r.dividend) / _since(rows, r.ex_date)
        last = max((r.ex_date for r in div), default=None)
        years = [{"fiscal_year": int(fy), "per_share": half_up(by_year.get(fy, 0.0))}
                 for fy in range(current_fy - YEARS, current_fy)]
        streak = 0
        for fy in range(current_fy - 1, first_fy - 1, -1):
            if by_year.get(fy, 0) > 0:
                streak += 1
            else:
                break
        ttm = sum((exact(r.dividend) / _since(rows, r.ex_date) for r in div if r.ex_date > today - timedelta(days=365)), Fraction(0))
        companies[symbol] = {
            "years": years,
            "ttm_per_share": half_up(ttm),
            "paid_years_in_a_row": streak,
            # The streak runs back to where the data starts, so the real one may be longer.
            "streak_since_data_start": streak > 0 and streak == current_fy - first_fy,
            "data_from_fiscal_year": first_fy,
            "last_dividend": None if last is None else {"ex_date": last.isoformat(), "per_share": half_up(total(r.dividend for r in div if r.ex_date == last))},
            "capital_actions": [{"ex_date": r.ex_date.isoformat(), "kind": r.kind, "subject": r.subject} for r in caps],
            **({"large": big[symbol]} if symbol in big else {}),
        }
    return {"generated": today.isoformat(), "source": "NSE corporate actions", "companies": companies}


HIGH_YIELD = 10.0  # % a year: more than companies hand out year after year


def _a(percent: float) -> str:
    said = f"{percent:.1f}"
    return f"{'an' if said.startswith('8') or said.split('.')[0] in ('11', '18') else 'a'} {said}% yield"


def _once(entry: dict, ttm: float, percent: float) -> str:
    """A yield no company pays every year needs saying, or it reads like the best deal on the exchange (Setco: 85%, after it sold its main business)."""
    most = max((y.get("per_share") or 0 for y in entry.get("years", [])), default=0)
    if percent < HIGH_YIELD or ttm <= 2 * most:
        return ""
    return " That is far more than it paid in any of the last five full years, so don't expect it again: a payment like this is often money from something it sold."


def note(entry: dict | None, price: float | None = None, late: tuple[float | None, str] | None = None,
         split_up: str | None = None) -> str | None:
    """One line a beginner can read: the habit, and the yield at today's price. With delayed prices on, `late` is the yield
    on a past day and that day in words: what was paid since then can't be set against the price of then. `split_up`: the day it parted
    with a business in the last year, so what it paid and what it costs are of two different companies."""
    if not entry:
        return None
    streak, ttm = entry.get("paid_years_in_a_row", 0), entry.get("ttm_per_share") or 0
    if ttm <= 0 and streak == 0:
        return "No dividends in recent years: profits are kept in the business (common for growing companies)."
    if entry.get("streak_since_data_start") and streak >= 2:
        first = [f"Paid a dividend every year since FY{entry['data_from_fiscal_year']} (as far back as this data goes)."]
    else:
        first = None
    parts = first or [f"Paid a dividend every year for the last {streak} years." if streak >= 2 else
             "Paid a dividend last year." if streak == 1 else "No dividend in the last full year."]
    if ttm > 0:
        line, once = f"₹{ttm:g} per share over the past 12 months", ""
        if split_up:
            line += ". Some of it may be from before a part of the company left, so no yield is given"
        elif late is not None:
            line += f". At the price of {late[1]}, the dividends of the year before it were {_a(late[0])}" if late[0] else ""
            once = _once(entry, ttm, late[0] or 0)
        elif price and price > 0:
            line += f", {_a(100 * ttm / price)} at ₹{price:,.0f}"
            once = _once(entry, ttm, 100 * ttm / price)
        parts.append(line + "." + once)
    return " ".join(parts)


def write(lake, output: Path = OUTPUT) -> dict:
    actions = lake.query("select symbol, series, ex_date, kind, dividend, multiplier, subject from corporate_actions")
    prices = None
    if "eod_prices" in set(lake.datasets()):
        prices = lake.query(f"""select symbol, date, prev_close from eod_prices
            where series in ({', '.join(repr(s) for s in SERIES)}) and date >= ?
              and (symbol, date) in (select symbol, ex_date::date from corporate_actions where dividend > 0)
            qualify row_number() over (partition by symbol, date order by turnover desc nulls last) = 1""",
                            [date.today() - timedelta(days=366 * LARGE_YEARS)])
    doc = build(actions, prices=prices)
    output.parent.mkdir(parents=True, exist_ok=True)
    write_atomic(output, json.dumps(doc, separators=(",", ":"), ensure_ascii=False))
    return doc
