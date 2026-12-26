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


def by_company(df: pd.DataFrame) -> dict[tuple[str, bool], slice]:
    """Where each company and basis stands in `df`, whose rows have to be sorted by the two."""
    sizes = df.groupby(["symbol", "consolidated"], sort=False).size()
    ends = sizes.to_numpy().cumsum()
    return {key: slice(end - size, end) for key, size, end in zip(sizes.index, sizes.to_numpy(), ends)}


def own_quarters(rows: pd.DataFrame, latest: dict) -> pd.DataFrame:
    """One company's quarters in order, on the basis and up to the date `latest` (a row of the function of that name) chose."""
    return rows[(rows["consolidated"] == bool(latest["consolidated"])) & (rows["period_end"] <= latest["as_of"])].sort_values("period_end")


def trailing_twelve_months(df: pd.DataFrame, net: bool = True) -> pd.DataFrame:
    """Rolling four-quarter revenue and profit per company and basis (standalone/consolidated), sorted by them and by date;
    NaN where the four quarters aren't consecutive."""
    df = _prepare(df, net).sort_values(["symbol", "consolidated", "period_end"])
    df = df.drop_duplicates(["symbol", "consolidated", "period_end"])[["period_end", "revenue", "net_profit", "symbol", "consolidated"]]
    if not len(df):
        return pd.DataFrame(columns=["symbol", "consolidated", "period_end", "revenue", "net_profit"])
    df = df.reset_index(drop=True)
    quarters = df.groupby(["symbol", "consolidated"], sort=False)
    row, column = quarters.cumcount().to_numpy(), quarters.ngroup().to_numpy()
    span = quarters["period_end"].diff(3).dt.days
    consecutive = (span >= FOUR_QUARTERS_DAYS[0]) & (span <= FOUR_QUARTERS_DAYS[1])
    for name in ("revenue", "net_profit"):
        # A column for each company and basis, so that one call does them all and each is still summed on its own
        table = np.full((row.max() + 1, column.max() + 1), np.nan)
        table[row, column] = df[name].to_numpy(dtype=float)
        df[name] = pd.Series(pd.DataFrame(table).rolling(4, min_periods=4).sum().to_numpy()[row, column]).where(consecutive)
    return df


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
    d = d.sort_values(["symbol", "consolidated"], kind="stable")  # still by date within each
    share = 1 - d["net_revenue"].to_numpy(dtype=float) / d["revenue"].to_numpy(dtype=float)
    return {key: float(share[s.stop - 4:s.stop].mean() - share[s.start:s.start + 4].mean())
            for key, s in by_company(d).items() if s.stop - s.start >= 5}


def _last_between(ends: np.ndarray, first: pd.Timestamp, last: pd.Timestamp) -> int | None:
    """Where the latest date from `first` to `last` stands in `ends` (sorted), None without one."""
    at = int(ends.searchsorted(last.to_datetime64(), side="right")) - 1
    return at if at >= 0 and ends[at] >= first.to_datetime64() else None


def _cagr(ends: np.ndarray, revenue: np.ndarray, end: pd.Timestamp) -> float | None:
    """3-year growth of trailing revenue to `end`, within one basis (`ends` sorted)."""
    at = _last_between(ends, end, end)
    if at is None:
        return None
    then = end - pd.DateOffset(years=CAGR_YEARS)
    earlier = _last_between(ends, then - pd.Timedelta(days=10), then + pd.Timedelta(days=10))
    if earlier is None:
        return None
    now, past = revenue[at], revenue[earlier]
    if not past > 0 or not now > 0:
        return None
    return 100 * ((now / past) ** (1 / CAGR_YEARS) - 1)


def _balance_sheet(sheets: tuple | None, end: pd.Timestamp, ttm_profit: float, bank: bool) -> dict:
    """ROE and D/E from one company-basis's balance sheets (their dates in order, equity, borrowings), as of P&L date `end`."""
    out = {"roe": None, "debt_equity": None}
    if sheets is None:
        return out
    ends, equity, borrowings = sheets
    at = _last_between(ends, end - pd.Timedelta(days=BALANCE_SHEET_LAG_DAYS), end)
    if at is None:
        return out
    when, now = pd.Timestamp(ends[at]), equity[at]
    if not now > 0:
        return out
    ago = _last_between(ends, when - pd.Timedelta(days=380), when - pd.Timedelta(days=350))
    average = (now + equity[ago]) / 2 if ago is not None and equity[ago] > 0 else now
    if pd.notna(ttm_profit):
        out["roe"] = round(100 * ttm_profit / average, 2)
    if not bank and borrowings is not None and pd.notna(borrowings[at]):
        out["debt_equity"] = round(borrowings[at] / now, 3)
    return out


def latest(df: pd.DataFrame, reported: pd.DataFrame | None = None) -> pd.DataFrame:
    """Per company, as of its latest complete four quarters: net_margin and revenue_cagr_3yr (percent).

    Consolidated figures where the four quarters all have them, else standalone — never a mix.
    Growth comes from the same basis, falling back to the other basis at the same date.
    `reported`: trailing_twelve_months(df, net=False), from a caller that needs it too."""
    ttm = trailing_twelve_months(df).dropna(subset=["revenue"])
    reported = (trailing_twelve_months(df, net=False) if reported is None else reported).dropna(subset=["revenue"])
    prepared = _prepare(df)
    sheets = {}
    if "equity" in prepared:
        # Not in the order of the dates' own sort but in the file's, so that of two sheets for a day the later stands
        bs = prepared.dropna(subset=["equity"]).drop_duplicates(["symbol", "consolidated", "period_end"], keep="last")
        bs = bs.sort_values(["symbol", "consolidated", "period_end"])
        ends, equity = bs["period_end"].to_numpy(), bs["equity"].to_numpy(dtype=float)
        borrowings = bs["borrowings"].to_numpy(dtype=float) if "borrowings" in bs else None
        sheets = {key: (ends[s], equity[s], borrowings[s] if borrowings is not None else None) for key, s in by_company(bs).items()}
    banks = set(prepared.loc[prepared["bank"].fillna(False).astype(bool), "symbol"]) if "bank" in prepared else set()
    shifts = excise_shifts(df)
    ends, revenue, profit = ttm["period_end"].to_numpy(), ttm["revenue"].to_numpy(dtype=float), ttm["net_profit"].to_numpy(dtype=float)
    long_ends, long_revenue = reported["period_end"].to_numpy(), reported["revenue"].to_numpy(dtype=float)
    long = by_company(reported)
    companies: dict[str, dict[bool, slice]] = {}
    for (symbol, consolidated), rows_of in by_company(ttm).items():
        companies.setdefault(symbol, {})[bool(consolidated)] = rows_of

    def growth(symbol: str, basis: bool, own: slice, end: pd.Timestamp) -> float | None:
        if abs(shifts.get((symbol, basis), 0.0)) > EXCISE_SHIFT:
            return None
        s = long.get((symbol, basis))
        return _cagr(ends[own], revenue[own], end) if s is None else _cagr(long_ends[s], long_revenue[s], end)

    rows = []
    for symbol, bases in companies.items():
        end = max(ends[s.stop - 1] for s in bases.values())
        basis = True in bases and ends[bases[True].stop - 1] == end
        at, end = bases[basis].stop - 1, pd.Timestamp(end)
        margin = 100 * profit[at] / revenue[at] if revenue[at] > 0 and pd.notna(profit[at]) else None
        cagr = growth(symbol, basis, bases[basis], end)
        if cagr is None and (not basis) in bases:
            cagr = growth(symbol, not basis, bases[not basis], end)
        rows.append({"symbol": symbol, "as_of": end.date(), "consolidated": bool(basis),
                     "ttm_revenue": round(float(revenue[at]), 1),
                     "ttm_net_profit": round(float(profit[at]), 1) if pd.notna(profit[at]) else None,
                     "net_margin": round(margin, 2) if margin is not None else None,
                     "revenue_cagr_3yr": round(cagr, 2) if cagr is not None else None,
                     **_balance_sheet(sheets.get((symbol, basis)), end, profit[at], symbol in banks)})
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
