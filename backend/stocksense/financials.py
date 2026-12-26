"""
Company financials for the company page — quarterly and yearly revenue and profit from
the companies' own filings (clean/financial_results, M1.2), written to
backend/data/financials.json, which the API serves. The public API never reads the
lake; the engine publishes this file, as it does the valuation context.

    python -m stocksense financials-export

Per company: the last 12 quarters and last 6 fiscal years (April–March) on one basis —
consolidated where the latest four quarters all have it, else standalone — plus the
filing-based score inputs (margin, growth, ROE, D/E) with their as-of date. Filings that hold
another company's figures or more than one quarter are left out first (filing_faults.py), so a
year that needs one isn't shown, and `notes` says why.
"""

from __future__ import annotations

import json
from datetime import date
from pathlib import Path

import pandas as pd

from . import balance
from . import earnings
from . import exceptional
from . import filed
from . import filed_sector
from . import filing_faults
from . import filing_metrics
from . import one_offs
from . import own_data
from . import results_reaction
from . import share_count
from .config import DATA_DIR
from .files import write_atomic

OUTPUT = DATA_DIR / "financials.json"
QUARTERS = 12
YEARS = 6
HISTORY_YEARS = 5   # the company's own range: trailing margins over the last five years
MIN_HISTORY = 8     # trailing-margin points needed before a range means anything


def _num(value, digits: int = 1):
    return None if value is None or pd.isna(value) else round(float(value), digits)


def _fiscal_year(d: date) -> int:
    """FY ending 31 March: Jun 2025 → FY2026."""
    return d.year + 1 if d.month > 3 else d.year


def margin_history(rows: pd.DataFrame, basis: bool) -> dict | None:
    """Trailing-twelve-month margin now vs its own range over the last five years."""
    # Reported revenue throughout, so years before excise could be separated compare like with like.
    ttm = filing_metrics.trailing_twelve_months(rows[rows["consolidated"] == basis], net=False)
    ttm = ttm.dropna(subset=["revenue", "net_profit"])
    ttm = ttm[ttm["revenue"] > 0]
    if not len(ttm):
        return None
    end = ttm["period_end"].max()
    window = ttm[ttm["period_end"] > end - pd.DateOffset(years=HISTORY_YEARS)]
    if len(window) < MIN_HISTORY:
        return None
    margins = 100 * window["net_profit"] / window["revenue"]
    now = margins.iloc[-1]
    excise = "excise_duty" in rows and (pd.to_numeric(rows["excise_duty"], errors="coerce") > 0).any()
    return {"now": _num(now), "low": _num(margins.min()), "median": _num(margins.median()), "high": _num(margins.max()),
            "since": window["period_end"].min().date().isoformat(),
            "percentile": int(round(100 * (margins < now).mean())),
            "includes_excise": bool(excise)}


def margin_note(entry: dict | None) -> str | None:
    """Plain-language: where today's margin sits in the company's own five-year range."""
    h = (entry or {}).get("margin_history")
    if not h:
        return None
    where = ("near the top of" if h["percentile"] >= 75 else "near the bottom of" if h["percentile"] <= 25
             else "in the middle of")
    text = (f"Its trailing margin of {h['now']:.1f}% is {where} its own range since {h['since'][:4]} "
            f"({h['low']:.1f}%–{h['high']:.1f}%, median {h['median']:.1f}%).")
    if h.get("includes_excise"):
        text += (" Measured on revenue including excise duty, the only way older years can be compared, "
                 "so these figures run lower than a margin on net sales.")
    return text


WHY = {
    filing_faults.OTHER_COMPANY: "the exchange’s record of its {} results holds another company’s figures",
    filing_faults.YEAR_SO_FAR: "its {} filing gives the whole year up to then instead of three months",
    filing_faults.OUT_OF_LINE: "its {} filing is so far from the quarters around it that we can’t tell whether it is right",
}


def left_out(left: pd.DataFrame, first: date, last: date) -> dict[date, str]:
    """Quarter end → why its filing isn't used, for one company and basis between two dates."""
    return {r.period_end: WHY[r.why].format(f"{r.period_end:%B %Y}") for r in left.itertuples() if first <= r.period_end <= last}


def gap_notes(quarters: list[dict], years: list[dict], left: pd.DataFrame, as_of: date) -> dict[str, list[str]]:
    """What is missing between the first and the last bar, and why, for each of the two views."""
    out = {"quarters": [], "years": []}
    if quarters:
        out["quarters"] = [f"{end:%B %Y} isn’t shown: {why}." for end, why in
                           sorted(left_out(left, date.fromisoformat(quarters[0]["period_end"]), as_of).items())]
    if years:
        shown = {y["fiscal_year"] for y in years}
        for fy in range(min(shown) + 1, _fiscal_year(as_of) + (as_of.month == 3)):
            if fy not in shown:
                whys = left_out(left, date(fy - 1, 4, 1), date(fy, 3, 31))
                out["years"].append(f"The year to March {fy} isn’t shown: " +
                                    (" and ".join(whys[k] for k in sorted(whys)) if whys else "we don’t have the results of all four quarters") + ".")
    return out


def company(rows: pd.DataFrame, latest: dict, left: pd.DataFrame | None = None) -> dict:
    """One company's published financials, on the basis its latest metrics use. `left`: its filings that can't be used."""
    basis = bool(latest["consolidated"])
    q = rows[rows["consolidated"] == basis].sort_values("period_end")
    shown = q.tail(QUARTERS)
    quarters = [{"period_end": r.period_end.isoformat(), "revenue": _num(r.net_revenue),
                 "net_profit": _num(r.net_profit), "eps": _num(r.eps, 2),
                 "margin_pct": _num(100 * r.net_profit / r.net_revenue) if r.net_revenue and r.net_revenue > 0
                 and pd.notna(r.net_profit) else None, **exceptional.of(shown.iloc[i:i + 1])}
                for i, r in enumerate(shown.itertuples())]
    q = q.assign(fy=q["period_end"].map(_fiscal_year))
    years = []
    for fy, g in q.groupby("fy"):
        if g["period_end"].nunique() != 4:  # an incomplete year would understate the totals
            continue
        revenue, profit = g["net_revenue"].sum(min_count=4), g["net_profit"].sum(min_count=4)
        years.append({"fiscal_year": int(fy), "revenue": _num(revenue), "net_profit": _num(profit),
                      "margin_pct": _num(100 * profit / revenue) if revenue and revenue > 0 and pd.notna(profit) else None,
                      **exceptional.of(g)})
    notes = {"quarters": exceptional.notes(quarters, exceptional.quarter_name), "years": exceptional.notes(years[-YEARS:], exceptional.year_name)}
    kind = rows["kind"].iloc[-1] if "kind" in rows else "company"
    years = years[-YEARS:]
    unused = left[left["consolidated"] == basis] if left is not None and len(left) else pd.DataFrame(columns=["period_end", "why"])
    return {
        "basis": "consolidated" if basis else "standalone",
        "kind": kind,
        "revenue_means": ("net interest income + other income" if kind in ("bank", "finance") else
                          "total income" if kind == "insurance" else "revenue from operations"),
        "quarters": quarters,
        "years": years,
        "notes": {view: gaps + notes[view] for view, gaps in gap_notes(quarters, years, unused, latest["as_of"]).items()},
        "margin_history": margin_history(rows, basis),
        "metrics": {"as_of": latest["as_of"].isoformat(), "net_margin": _num(latest["net_margin"], 2),
                    "revenue_cagr_3yr": _num(latest["revenue_cagr_3yr"], 2), "roe": _num(latest["roe"], 2),
                    "debt_equity": _num(latest["debt_equity"], 3)},
    }


def _reaction_rows(reactions: pd.DataFrame | None, symbol: str) -> list[dict]:
    if reactions is None or not len(reactions):
        return []
    r = reactions[reactions["symbol"] == symbol].sort_values("period_end").tail(results_reaction.SHOWN)
    return [{k: (v.isoformat() if isinstance(v, date) else None if v is None or (isinstance(v, float) and pd.isna(v))
                 else round(v, 2) if isinstance(v, float) else v)
             for k, v in row.items() if k != "symbol"} for row in r.to_dict("records")]


def _sound_rows(df: pd.DataFrame) -> tuple[pd.DataFrame, pd.DataFrame]:
    """The filings that can be used, and the ones that can't with why."""
    df = df.assign(period_end=pd.to_datetime(df["period_end"]).dt.date)
    if "net_revenue" not in df:
        df["net_revenue"] = df["revenue"]
    return filing_faults.readable(df)


def build_earnings(df: pd.DataFrame, actions: pd.DataFrame | None = None, patterns: dict | None = None) -> dict[str, dict]:
    """Each company's profit over its last four quarters, for the P/E (stocksense/earnings.py), with the revenue,
    equity and growth behind its margin, ROE and sales growth (stocksense/filed.py)."""
    group, moved = filed.group_filers(df), filing_metrics.excise_shifts(df)
    df, _ = _sound_rows(df)
    latest = filing_metrics.latest(df).set_index("symbol").to_dict("index")
    by_symbol = dict(list(actions.groupby("symbol"))) if actions is not None and len(actions) else {}
    entries = {s: earnings.entry(rows, latest[s], by_symbol.get(s), (patterns or {}).get(s)) for s, rows in df.groupby("symbol") if s in latest}
    for symbol, rows in df.groupby("symbol"):
        if entries.get(symbol):
            basis = bool(latest[symbol]["consolidated"])
            entries[symbol].update(filed.entry(rows, latest[symbol], by_symbol.get(symbol), symbol in group,
                                               abs(moved.get((symbol, basis), 0.0)) > filing_metrics.EXCISE_SHIFT))
    return {s: e for s, e in entries.items() if e}


def build(df: pd.DataFrame, today: date | None = None, reactions: pd.DataFrame | None = None) -> dict:
    df, left = _sound_rows(df)
    left = dict(list(left.groupby("symbol")))
    latest = filing_metrics.latest(df).set_index("symbol").to_dict("index")
    companies = {}
    for symbol, rows in df.groupby("symbol"):
        if symbol not in latest:
            continue
        entry = company(rows, latest[symbol], left.get(symbol))
        entry["reactions"] = _reaction_rows(reactions, symbol)
        entry["reaction_note"] = results_reaction.note(entry["reactions"])
        companies[symbol] = entry
    return {"generated": (today or date.today()).isoformat(),
            "source": "Company filings with NSE (results to Dec 2024; SEBI integrated filing after)",
            "unit": "₹ crore", "companies": companies}


def write(lake, output: Path = OUTPUT, earnings_output: Path | None = None, with_earnings: bool = True) -> dict:
    results = exceptional.attach(lake.query("select * from financial_results"), lake)
    reactions = None
    present = set(lake.datasets())
    if "index_prices" in present and ("eod_adjusted" in present or "eod_prices" in present):
        symbols = pd.DataFrame({"symbol": sorted(results["symbol"].unique())})
        prices = lake.query("select date, symbol, close from eod_adjusted where series = 'EQ' "
                            "and symbol in (select symbol from wanted)", frames={"wanted": symbols})
        nifty = lake.query("select date, close from index_prices where index = 'NIFTY_50'")
        reactions = results_reaction.reactions(results, prices, nifty)
    doc = build(results, reactions=reactions)
    output.parent.mkdir(parents=True, exist_ok=True)
    write_atomic(output, json.dumps(doc, separators=(",", ":"), ensure_ascii=False))  # compact: whole market
    if with_earnings:
        write_earnings(lake, results, earnings_output or output.with_name(earnings.OUTPUT.name))
    return doc


def write_earnings(lake, results: pd.DataFrame, output: Path = earnings.OUTPUT) -> dict:
    actions, patterns, notices, listed, present = None, None, None, None, set(lake.datasets())
    if "corporate_actions" in present:
        actions = lake.query("select symbol, ex_date, kind, multiplier, face_value from corporate_actions "
                             "where kind in ('split', 'bonus', 'restructuring', 'rights')")
    if {"pledges", "shareholding"} <= present:
        patterns = earnings.patterns(lake.query("select symbol, fetched, shp_quarter_end, promoter_pct, promoter_shares from pledges"),
                                     lake.query("select symbol, quarter_end from shareholding"))
    if "announcements" in present:
        notices = lake.query(share_count.NOTICES)
    if "eod_adjusted" in present:
        listed = {r.symbol: pd.Timestamp(r.day).date() for r in lake.query("select symbol, min(date) as day from eod_adjusted group by symbol").itertuples()}
    results = balance.with_bank_equity(results, lake)
    moves = actions[actions["kind"] != "rights"] if actions is not None else None
    return earnings.write(build_earnings(results, moves, patterns), date.today(), output, {
        "counts": share_count.export(results, patterns or {}, actions, notices, listed),
        "sheets": balance.export(lake, results, filed.group_filers(results)),
        "one_offs": gains(lake, results),
        "listed": own_data.listed(lake, results, filed_sector.load())})


def gains(lake, results: pd.DataFrame) -> dict[str, dict]:
    """earnings.json's `one_offs` (stocksense/one_offs.py), on the same filings and quarters as the profits."""
    sound, _ = _sound_rows(results)
    return one_offs.export(lake, sound, filing_metrics.latest(sound).set_index("symbol").to_dict("index"))
