"""
Score inputs computed from companies' own quarterly filings (clean/financial_results)
instead of Yahoo's summary fields (M1.2).

Four of the six score metrics come from the filings:

  • net margin      — trailing-twelve-month profit ÷ trailing-twelve-month revenue
  • revenue growth  — 3-year CAGR of trailing-twelve-month revenue
  • ROE             — trailing profit ÷ average owners' equity (latest balance sheet and
                      the one a year before, when both exist)
  • debt to equity  — borrowings ÷ owners' equity, latest balance sheet (not for banks)

The P&L figures use the latest four consecutive quarters a company has filed, so `as_of`
says how current each figure is; balance sheets are filed at half-year ends, from Mar
2025 (integrated filings). `rescore --fundamentals filings` refuses to publish figures
older than MAX_AGE_DAYS.
"""

from __future__ import annotations

from datetime import date

import numpy as np
import pandas as pd

from . import filing_units

MAX_AGE_DAYS = 200      # a quarter's results are due within 45–60 days; 200 means a missed filing
CAGR_YEARS = 3
# Four quarter-ends in a row span ~273 days (31 Mar → 31 Dec); allow month-end jitter.
FOUR_QUARTERS_DAYS = (260, 290)

BALANCE_SHEET_LAG_DAYS = 200  # use a balance sheet up to two quarters older than the P&L

# Growth uses reported revenue, excise included (the old feed can't separate it). When excise's
# share of it moves, that growth is partly a tax change: in Feb 2026 a central excise duty replaced
# the GST cess on cigarettes, and ITC's reported revenue rose ~45% with net revenue flat.
EXCISE_SHIFT = 0.03  # points of reported revenue, first four integrated quarters vs latest four

COLUMNS = {"net_margin": "net_margin", "cagr": "revenue_cagr_3yr", "roe": "roe", "de": "debt_equity",
           "promoter": "promoter_holding"}


def _prepare(df: pd.DataFrame, net: bool = True) -> pd.DataFrame:
    """`net`: revenue net of excise (the current margin). Growth and long histories use
    reported revenue instead, because the old feed (to Dec 2024) can't separate excise and
    a net-vs-gross comparison would understate growth (IOC: 1.5% instead of ~5%). Lenders'
    net revenue is the same in both feeds, so they always use it."""
    df = filing_units.usable(df).dropna(subset=["period_end"]).copy()
    if "suspect" in df:  # implausible filings count as missing (see ingest_results.suspect)
        df = df[~df["suspect"].fillna(False).astype(bool)]
    df["period_end"] = pd.to_datetime(df["period_end"])
    if "consolidated" not in df:
        df["consolidated"] = True
    # Banks are measured on net interest + other income (see nse_results.net_revenue).
    if "net_revenue" in df:
        if net:
            df["revenue"] = df["net_revenue"]
        elif "kind" in df:
            lender = df["kind"].isin(["bank", "finance"])
            df.loc[lender, "revenue"] = df.loc[lender, "net_revenue"]
        else:
            df["revenue"] = df["net_revenue"]
    return df


def trailing_twelve_months(df: pd.DataFrame, net: bool = True) -> pd.DataFrame:
    """Rolling four-quarter revenue and profit per company and basis (standalone/consolidated);
    NaN where the four quarters aren't consecutive."""
    df = _prepare(df, net).sort_values(["symbol", "consolidated", "period_end"])
    out = []
    for (symbol, consolidated), g in df.groupby(["symbol", "consolidated"], sort=False):
        g = g.drop_duplicates("period_end").set_index("period_end")
        span = g.index.to_series().diff(3).dt.days.values
        ttm = g[["revenue", "net_profit"]].rolling(4, min_periods=4).sum()
        ok = (span >= FOUR_QUARTERS_DAYS[0]) & (span <= FOUR_QUARTERS_DAYS[1])
        ttm.loc[~ok] = float("nan")
        ttm["symbol"], ttm["consolidated"] = symbol, consolidated
        out.append(ttm.reset_index())
    if not out:
        return pd.DataFrame(columns=["symbol", "consolidated", "period_end", "revenue", "net_profit"])
    return pd.concat(out, ignore_index=True)


def excise_shifts(df: pd.DataFrame) -> dict[tuple[str, bool], float]:
    """Per company and basis (not lenders): how far excise's share of reported revenue moved from the
    first four integrated-filing quarters (Mar 2025 on, the first that separate it) to the latest four."""
    if not {"source", "revenue", "net_revenue"} <= set(df.columns):
        return {}
    d = df.dropna(subset=["period_end", "net_revenue"])
    d = d[(d["source"] == "nse_integrated") & (d["revenue"] > 0)]
    if "suspect" in d:
        d = d[~d["suspect"].fillna(False).astype(bool)]
    if "kind" in d:  # lenders' net revenue is net interest, not net of excise
        d = d[~d["kind"].isin(["bank", "finance"])]
    if "consolidated" not in d:
        d = d.assign(consolidated=True)
    d = d.sort_values("period_end").drop_duplicates(["symbol", "consolidated", "period_end"], keep="last")
    out = {}
    for key, g in d.groupby(["symbol", "consolidated"]):
        if len(g) >= 5:
            share = 1 - g["net_revenue"] / g["revenue"]
            out[key] = float(share.iloc[-4:].mean() - share.iloc[:4].mean())
    return out


def _cagr(g: pd.DataFrame, end: pd.Timestamp) -> float | None:
    """3-year growth of trailing revenue to `end`, within one basis."""
    if end not in g.index:
        return None
    then = end - pd.DateOffset(years=CAGR_YEARS)
    earlier = g[(g.index >= then - pd.Timedelta(days=10)) & (g.index <= then + pd.Timedelta(days=10))]
    now, past = g.at[end, "revenue"], (earlier.iloc[-1]["revenue"] if len(earlier) else None)
    if past is None or not past > 0 or not now > 0:
        return None
    return 100 * ((now / past) ** (1 / CAGR_YEARS) - 1)


def _balance_sheet(sheets: pd.DataFrame, end: pd.Timestamp, ttm_profit: float, bank: bool) -> dict:
    """ROE and D/E from one company-basis's balance sheets, as of P&L date `end`."""
    out = {"roe": None, "debt_equity": None}
    if sheets is None or not len(sheets):
        return out
    usable = sheets[(sheets.index <= end) & (sheets.index >= end - pd.Timedelta(days=BALANCE_SHEET_LAG_DAYS))]
    if not len(usable):
        return out
    when, now = usable.index[-1], usable.iloc[-1]
    if not now["equity"] > 0:
        return out
    year_ago = sheets[(sheets.index >= when - pd.Timedelta(days=380)) & (sheets.index <= when - pd.Timedelta(days=350))]
    average = (now["equity"] + year_ago.iloc[-1]["equity"]) / 2 if len(year_ago) and year_ago.iloc[-1]["equity"] > 0         else now["equity"]
    if pd.notna(ttm_profit):
        out["roe"] = round(100 * ttm_profit / average, 2)
    if not bank and pd.notna(now.get("borrowings")):
        out["debt_equity"] = round(now["borrowings"] / now["equity"], 3)
    return out


def latest(df: pd.DataFrame) -> pd.DataFrame:
    """Per company, as of its latest complete four quarters: net_margin and revenue_cagr_3yr (percent).

    Consolidated figures where the four quarters all have them, else standalone — never a mix.
    Growth comes from the same basis, falling back to the other basis at the same date."""
    ttm = trailing_twelve_months(df).dropna(subset=["revenue"])
    reported = trailing_twelve_months(df, net=False).dropna(subset=["revenue"])
    reported = {key: g.set_index("period_end").sort_index() for key, g in reported.groupby(["symbol", "consolidated"])}
    prepared = _prepare(df)
    sheets = {}
    if "equity" in prepared:
        bs = prepared.dropna(subset=["equity"])
        for key, g in bs.groupby(["symbol", "consolidated"]):
            sheets[key] = g.drop_duplicates("period_end", keep="last").set_index("period_end").sort_index()
    banks = set(prepared.loc[prepared["bank"].fillna(False).astype(bool), "symbol"]) if "bank" in prepared else set()
    shifts = excise_shifts(df)

    def growth(symbol: str, basis: bool, g: pd.DataFrame, end: pd.Timestamp) -> float | None:
        if abs(shifts.get((symbol, basis), 0.0)) > EXCISE_SHIFT:
            return None
        return _cagr(reported.get((symbol, basis), g), end)

    rows = []
    for symbol, s in ttm.groupby("symbol"):
        bases = {c: g.set_index("period_end").sort_index() for c, g in s.groupby("consolidated")}
        end = max(g.index[-1] for g in bases.values())
        basis = True if True in bases and end in bases[True].index else False
        now = bases[basis].loc[end]
        margin = (100 * now["net_profit"] / now["revenue"]
                  if now["revenue"] > 0 and pd.notna(now["net_profit"]) else None)
        cagr = growth(symbol, basis, bases[basis], end)
        if cagr is None and (not basis) in bases:
            cagr = growth(symbol, not basis, bases[not basis], end)
        rows.append({"symbol": symbol, "as_of": end.date(), "consolidated": bool(basis),
                     "ttm_revenue": round(float(now["revenue"]), 1),
                     "ttm_net_profit": round(float(now["net_profit"]), 1) if pd.notna(now["net_profit"]) else None,
                     "net_margin": round(margin, 2) if margin is not None else None,
                     "revenue_cagr_3yr": round(cagr, 2) if cagr is not None else None,
                     **_balance_sheet(sheets.get((symbol, basis)), end, now["net_profit"], symbol in banks)})
    return pd.DataFrame(rows, columns=["symbol", "as_of", "consolidated", "ttm_revenue", "ttm_net_profit",
                                       "net_margin", "revenue_cagr_3yr", "roe", "debt_equity"])


def with_promoter(metrics: pd.DataFrame, shareholding: pd.DataFrame) -> pd.DataFrame:
    """Add promoter holding from the latest filed shareholding pattern (M1.3). Companies with
    a pattern but no results get a row of their own, dated by the pattern's quarter.

    A company whose pattern shows no promoter group at all (banks under RBI's caps, ITC, L&T,
    platform companies) gets `no_promoter_group` and no promoter value: the metric doesn't
    apply to it, so the score leaves it out instead of reading 0% as weak."""
    if shareholding is None or not len(shareholding):
        return metrics
    sh = shareholding.copy()
    sh["quarter_end"] = pd.to_datetime(sh["quarter_end"]).dt.date
    latest = (sh.dropna(subset=["promoter_pct"]).sort_values("quarter_end").groupby("symbol").last()
                .reset_index()[["symbol", "quarter_end", "promoter_pct"]]
                .rename(columns={"promoter_pct": "promoter_holding", "quarter_end": "promoter_as_of"}))
    latest["no_promoter_group"] = latest["promoter_holding"] <= 0
    latest["promoter_holding"] = latest["promoter_holding"].where(~latest["no_promoter_group"])
    out = metrics.merge(latest, on="symbol", how="outer")
    out["as_of"] = out["as_of"].where(out["as_of"].notna(), out["promoter_as_of"])
    out["no_promoter_group"] = out["no_promoter_group"].eq(True)  # companies without a pattern: False
    return out.drop(columns="promoter_as_of")


def _flag(value) -> bool:
    """True for True or numpy's True; False for anything else, NaN included."""
    return isinstance(value, (bool, np.bool_)) and bool(value)


def overlay(rows: list[dict], metrics: pd.DataFrame, only: list[str] | None = None) -> tuple[list[dict], int]:
    """Copies of `rows` with filing-based values where a company has them; returns (rows, replaced).
    `only`: metric keys to replace (e.g. ["promoter"]); default all of COLUMNS."""
    columns = [COLUMNS[k] for k in (only or COLUMNS)]
    by_symbol = metrics.set_index("symbol").to_dict("index") if len(metrics) else {}
    out, replaced = [], 0
    for row in rows:
        m = by_symbol.get(row.get("symbol"))
        if not m:
            out.append(row)
            continue
        new = dict(row)
        for column in columns:
            if column == COLUMNS["promoter"] and _flag(m.get("no_promoter_group")):
                new[column] = None  # no promoter group: the metric doesn't apply
            elif m.get(column) is not None and pd.notna(m.get(column)):
                new[column] = m[column]
        replaced += 1
        out.append(new)
    return out, replaced


def stale(metrics: pd.DataFrame, today: date | None = None, max_age_days: int = MAX_AGE_DAYS) -> list[str]:
    """Companies whose latest filing-based figures are too old to publish."""
    today = today or date.today()
    return [r.symbol for r in metrics.itertuples() if (today - r.as_of).days > max_age_days]
