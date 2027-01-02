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

import numpy as np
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
from . import own_figures
from . import partial
from . import profit_proof
from . import results_reaction
from . import share_count
from .config import DATA_DIR
from .files import write_atomic

OUTPUT = DATA_DIR / "financials.json"
QUARTERS = 12
YEARS = 6
HISTORY_YEARS = 5   # the company's own range: trailing margins over the last five years
MIN_HISTORY = 8     # trailing-margin points needed before a range means anything
COMPANY_COLUMNS = ("symbol", "consolidated", "period_end", "kind", "net_revenue", "net_profit", "eps", "excise_duty", "profit_before_tax",
                   exceptional.COLUMN)  # what `company` reads
ENTRY_COLUMNS = ("symbol", "consolidated", "period_end", "net_revenue", "reported", "net_profit", "eps", "face_value", "paid_up_capital",
                 "profit_before_tax", "tax", "equity", exceptional.COLUMN, "seq", "source", "corrections")  # what earnings.entry and filed.entry read


def _num(value, digits: int = 1):
    return None if value is None or pd.isna(value) else round(float(value), digits)


def _fiscal_year(d: date) -> int:
    """FY ending 31 March: Jun 2025 → FY2026."""
    return d.year + 1 if d.month > 3 else d.year


def margin_history(rows: pd.DataFrame, ttm: pd.DataFrame | None) -> dict | None:
    """Trailing-twelve-month margin now vs its own range over the last five years. `ttm`: the company's own rows, in order, of
    filing_metrics.trailing_twelve_months. Reported revenue throughout, so years before excise could be separated compare like with like."""
    if ttm is None:
        return None
    ends, revenue, profit = (ttm[c].to_numpy() for c in ("period_end", "revenue", "net_profit"))
    known = (revenue > 0) & ~np.isnan(profit)
    if not known.any():
        return None
    ends, revenue, profit = ends[known], revenue[known], profit[known]
    window = ends > (pd.Timestamp(ends[-1]) - pd.DateOffset(years=HISTORY_YEARS)).to_datetime64()
    if window.sum() < MIN_HISTORY:
        return None
    margins = 100 * profit[window] / revenue[window]
    now = margins[-1]
    excise = "excise_duty" in rows and (pd.to_numeric(rows["excise_duty"], errors="coerce") > 0).any()
    return {"now": _num(now), "low": _num(margins.min()), "median": _num(np.median(margins)), "high": _num(margins.max()),
            "since": pd.Timestamp(ends[window][0]).date().isoformat(),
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
    return {end: WHY[why].format(f"{end:%B %Y}") for end, why in zip(left["period_end"].tolist(), left["why"].tolist()) if first <= end <= last}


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


def _years(q: pd.DataFrame, one_offs: tuple | None) -> list[dict]:
    """Each fiscal year with all four quarters, from one basis's quarters in order."""
    fy = np.array([_fiscal_year(d) for d in q["period_end"]])
    revenue, profit, ends = q["net_revenue"].to_numpy(dtype=float), q["net_profit"].to_numpy(dtype=float), q["period_end"].to_numpy()
    out = []
    for year in np.unique(fy):
        its = fy == year
        if len(set(ends[its])) != 4:  # an incomplete year would understate the totals
            continue
        sales, made = _whole_sum(revenue[its]), _whole_sum(profit[its])
        out.append({"fiscal_year": int(year), "revenue": _num(sales), "net_profit": _num(made),
                    "margin_pct": _num(100 * made / sales) if sales and sales > 0 and pd.notna(made) else None,
                    **(exceptional.of_values(*(v[its] for v in one_offs)) if one_offs else {})})
    return out


def _whole_sum(values: np.ndarray) -> float:
    """The sum of the known ones if there are four, a year's worth."""
    known = values[~np.isnan(values)]
    return known.sum() if len(known) >= 4 else np.nan


def company(rows: pd.DataFrame, latest: dict, left: pd.DataFrame | None = None, ttm: pd.DataFrame | None = None) -> dict:
    """One company's published financials, on the basis its latest metrics use. `left`: its filings that can't be used.
    `ttm`: its trailing years on that basis, for margin_history."""
    basis = bool(latest["consolidated"])
    q = rows[rows["consolidated"] == basis].sort_values("period_end")
    shown = q.tail(QUARTERS)
    one_offs = exceptional.values(q) if exceptional.COLUMN in q else None
    first = len(q) - len(shown)
    quarters = [{"period_end": end.isoformat(), "revenue": _num(revenue), "net_profit": _num(profit), "eps": _num(eps, 2),
                 "margin_pct": _num(100 * profit / revenue) if revenue and revenue > 0 and pd.notna(profit) else None, **(exceptional.of_values(*(v[first + i:first + i + 1] for v in one_offs)) if one_offs else {})}
                for i, (end, revenue, profit, eps) in enumerate(zip(*(shown[c].tolist() for c in ("period_end", "net_revenue", "net_profit", "eps"))))]
    years = _years(q, one_offs)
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
        "margin_history": margin_history(rows, ttm),
        "metrics": {"as_of": latest["as_of"].isoformat(), "net_margin": _num(latest["net_margin"], 2),
                    "revenue_cagr_3yr": _num(latest["revenue_cagr_3yr"], 2), "roe": _num(latest["roe"], 2),
                    "debt_equity": _num(latest["debt_equity"], 3)},
    }


def _reaction_rows(reactions: pd.DataFrame | None) -> dict[str, list[dict]]:
    """Each company's newest rows of results_reaction.reactions, oldest first, for the file."""
    out: dict[str, list[dict]] = {}
    if reactions is None or not len(reactions):
        return out
    newest = reactions.sort_values(["symbol", "period_end"]).groupby("symbol").tail(results_reaction.SHOWN)
    for row in newest.to_dict("records"):
        out.setdefault(row.pop("symbol"), []).append(
            {k: (v.isoformat() if isinstance(v, date) else None if v is None or (isinstance(v, float) and pd.isna(v))
                 else round(v, 2) if isinstance(v, float) else v) for k, v in row.items()})
    return out


def _sound_rows(df: pd.DataFrame) -> tuple[pd.DataFrame, pd.DataFrame]:
    """The filings that can be used, and the ones that can't with why."""
    df = df.assign(period_end=pd.to_datetime(df["period_end"]).dt.date)
    if "net_revenue" not in df:
        df["net_revenue"] = df["revenue"]
    return filing_faults.readable(df)


def with_capital(df: pd.DataFrame) -> pd.DataFrame:
    """A filing that leaves out the capital and the face value takes them from the company's other filing for the same quarter:
    the group's results and the parent's are about the same shares (Atlanta Electricals and Generic Engineering, September 2026)."""
    if not {"paid_up_capital", "face_value"} <= set(df.columns):
        return df
    blank = ~(df["paid_up_capital"] > 0)
    if not blank.any():
        return df
    given = df[~blank & (pd.to_numeric(df["face_value"], errors="coerce") > 0)].drop_duplicates(["symbol", "period_end"], keep="last")
    given = given.set_index(["symbol", "period_end"])[["paid_up_capital", "face_value"]]
    found = given.reindex(pd.MultiIndex.from_frame(df.loc[blank, ["symbol", "period_end"]])).set_index(df.index[blank])
    found = found.dropna()
    df = df.copy()
    for column in found:
        df.loc[found.index, column] = found[column]
    return df


def build_earnings(df: pd.DataFrame, actions: pd.DataFrame | None = None, patterns: dict | None = None, lake=None) -> dict[str, dict]:
    """Each company's profit over its last four quarters, for the P/E (stocksense/earnings.py), with the revenue,
    equity and growth behind its margin, ROE and sales growth (stocksense/filed.py). `lake`: where the statements are, for the
    profits the columns alone don't confirm (stocksense/profit_proof.py)."""
    group, moved = filed.group_filers(df), filing_metrics.excise_shifts(df)
    df, _ = _sound_rows(df)
    latest = filing_metrics.latest(df).set_index("symbol").to_dict("index")
    by_symbol = dict(list(earnings.dated(actions).groupby("symbol"))) if actions is not None and len(actions) else {}
    df = with_capital(df.assign(reported=filing_metrics._prepare(df, net=False)["revenue"]))
    entries = {}
    for symbol, rows in df[[c for c in ENTRY_COLUMNS if c in df]].groupby("symbol"):
        if symbol not in latest:
            continue
        chosen = latest[symbol]
        quarters, acts = filing_metrics.own_quarters(rows, chosen), by_symbol.get(symbol)
        prove = None if lake is None else lambda q, n, symbol=symbol: profit_proof.ask(lake, symbol, q, n)
        if entry := earnings.entry(quarters, chosen, acts, (patterns or {}).get(symbol), prove):
            excise_moved = abs(moved.get((symbol, bool(chosen["consolidated"])), 0.0)) > filing_metrics.EXCISE_SHIFT
            entries[symbol] = {**entry, **filed.entry(quarters, chosen, acts, symbol in group, excise_moved)}
    return entries


def build(df: pd.DataFrame, today: date | None = None, reactions: pd.DataFrame | None = None) -> dict:
    df, left = _sound_rows(df)
    left = dict(list(left[["symbol", "consolidated", "period_end", "why"]].groupby("symbol")))
    reacted = _reaction_rows(reactions)
    ttm = filing_metrics.trailing_twelve_months(df, net=False)
    of_company = filing_metrics.by_company(ttm)
    latest = filing_metrics.latest(df, ttm).set_index("symbol").to_dict("index")
    companies = {}
    for symbol, rows in df[[c for c in COMPANY_COLUMNS if c in df]].groupby("symbol"):  # the fewer columns, the quicker each cut
        if symbol not in latest:
            continue
        years = of_company.get((symbol, bool(latest[symbol]["consolidated"])))
        entry = company(rows, latest[symbol], left.get(symbol), ttm.iloc[years] if years else None)
        entry["reactions"] = reacted.get(symbol, [])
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


def share_moves(lake) -> pd.DataFrame:
    """What changed the number of shares, or what a share stands for: from NSE's list of actions, and the consolidations it leaves
    out, which NSE's own restated price shows (Mittal Life Style, ten shares into one, December 2026)."""
    actions = lake.query("select symbol, ex_date, kind, multiplier, face_value from corporate_actions "
                         "where kind in ('split', 'bonus', 'restructuring', 'rights', 'consolidation')")
    if "price_adjustments" not in set(lake.datasets()):
        return actions
    unlisted = lake.query("select symbol, ex_date, 'consolidation' as kind, multiplier, cast(null as double) as face_value from price_adjustments "
                          "where status = 'inferred' and multiplier < 1 and not price_only")
    return pd.concat([actions, unlisted], ignore_index=True) if len(unlisted) else actions


def write_earnings(lake, results: pd.DataFrame, output: Path = earnings.OUTPUT) -> dict:
    actions, patterns, notices, listed, present = None, None, None, None, set(lake.datasets())
    if "corporate_actions" in present:
        actions = share_moves(lake)
    if {"pledges", "shareholding"} <= present:
        patterns = earnings.patterns(lake.query("select symbol, fetched, shp_quarter_end, promoter_pct, promoter_shares from pledges"),
                                     lake.query("select symbol, quarter_end from shareholding"))
    if "announcements" in present:
        notices = lake.query(share_count.NOTICES)
    if "eod_adjusted" in present:
        listed = {r.symbol: pd.Timestamp(r.day).date() for r in lake.query("select symbol, min(date) as day from eod_adjusted group by symbol").itertuples()}
    results = balance.with_bank_equity(results, lake)
    moves = actions[actions["kind"] != "rights"] if actions is not None else None
    companies = build_earnings(results, moves, patterns, lake)
    parts = {"counts": share_count.export(results, patterns or {}, actions, notices, listed),
             "sheets": balance.export(lake, results, filed.group_filers(results)),
             "one_offs": gains(lake, results), "partial": partial.export(_sound_rows(results)[0])}
    more = own_figures.export(lake, results, {"companies": companies, **parts}, date.today(), actions, patterns, notices, listed)
    return earnings.write(companies, date.today(), output, {**parts, "listed": own_data.listed(lake, results, filed_sector.load()), **more})


def gains(lake, results: pd.DataFrame) -> dict[str, dict]:
    """earnings.json's `one_offs` (stocksense/one_offs.py), on the same filings and quarters as the profits."""
    sound, _ = _sound_rows(results)
    return one_offs.export(lake, sound, filing_metrics.latest(sound).set_index("symbol").to_dict("index"))
