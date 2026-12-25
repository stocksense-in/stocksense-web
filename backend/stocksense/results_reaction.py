"""
How the market reacted to each quarterly result — the company's move against NIFTY 50
over the 1 and 5 trading days after the filing, next to the year-on-year change in
revenue and profit. For the company page: good results don't always lift the price
(expectations were higher), and weak ones don't always sink it.

The baseline is the last close before the market could react: a filing during market
hours (before 15:30 IST) is measured from the previous day's close, one after the close
from that day's close. The first release of a quarter counts (standalone and
consolidated are filed minutes apart).
"""

from __future__ import annotations

import re
from datetime import datetime, time
from functools import lru_cache

import numpy as np
import pandas as pd

from . import filing_faults

MARKET_CLOSE = time(15, 30)
HORIZONS = (1, 5)
BIG_MOVE = 5.0  # % excess move that counts as a strong reaction
CLEAR_MOVE = 2.0  # % excess move that counts as a direction at all (smaller is noise)
SHOWN = 8       # results per company in the export
# The way nearly all are written: read directly, because strptime is ten times slower
_USUAL_TIME = re.compile(r"(\d\d)-([A-Za-z]{3})-(\d{4}) (\d\d):(\d\d)(?::(\d\d))?\Z", re.ASCII)
_MONTHS = {m: i for i, m in enumerate("Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(), start=1)}


@lru_cache(maxsize=500_000)  # the same filings are read again for every day of alerts
def filed_time(value: str | None) -> datetime | None:
    if isinstance(value, str) and (m := _USUAL_TIME.match(value)) and (month := _MONTHS.get(m[2].title())):
        try:
            return datetime(int(m[3]), month, int(m[1]), int(m[4]), int(m[5]), int(m[6] or 0))
        except ValueError:
            return None
    for fmt in ("%d-%b-%Y %H:%M:%S", "%d-%b-%Y %H:%M"):
        try:
            return datetime.strptime(value.strip().title(), fmt)
        except (AttributeError, ValueError):
            continue
    return None


def _yoy(rows: pd.DataFrame) -> pd.DataFrame:
    """Year-on-year revenue and profit change within each basis (same quarter, a year earlier)."""
    rows = rows.sort_values(["symbol", "consolidated", "period_end"], kind="stable")
    ends = rows["period_end"]
    year_ago = ends - pd.DateOffset(years=1)
    first, last = (year_ago - pd.Timedelta(days=10)).to_numpy(), (year_ago + pd.Timedelta(days=10)).to_numpy()
    ends = ends.to_numpy()
    before = np.full(len(rows), -1)  # where each quarter's year-ago one stands: the last within ten days of the day
    start = 0
    for size in rows.groupby(["symbol", "consolidated"]).size():
        part = slice(start, start + size)
        at = ends[part].searchsorted(last[part], side="right") - 1
        found = (at >= 0) & (ends[part][at] >= first[part])
        before[part] = np.where(found, start + at, -1)
        start += size

    def change(column: str) -> np.ndarray:
        now = pd.to_numeric(rows[column]).to_numpy(dtype=float)
        past = np.where(before >= 0, now[before], np.nan)
        past = np.where(past > 0, past, np.nan)
        return 100 * (now / past - 1)

    return pd.DataFrame({"symbol": rows["symbol"].to_numpy(), "period_end": ends, "consolidated": rows["consolidated"].to_numpy(),
                         "revenue_yoy_pct": change("revenue"), "profit_yoy_pct": change("net_profit")})


def reactions(results: pd.DataFrame, prices: pd.DataFrame, index: pd.DataFrame) -> pd.DataFrame:
    """One row per company and quarter: filing time, YoY growth, and the move after filing.

    `prices`: date, symbol, close (adjusted). `index`: date, close (NIFTY 50)."""
    df, _ = filing_faults.readable(results)
    df["period_end"] = pd.to_datetime(df["period_end"])
    if "net_revenue" in df:
        df["revenue"] = df["net_revenue"]
    df["filed"] = df["filed_at"].map(filed_time)
    growth = _yoy(df)
    # Consolidated growth where it exists for the quarter, else standalone.
    growth = (growth.sort_values("consolidated").dropna(subset=["profit_yoy_pct", "revenue_yoy_pct"], how="all")
                    .drop_duplicates(["symbol", "period_end"], keep="last"))
    first = df.dropna(subset=["filed"]).groupby(["symbol", "period_end"])["filed"].min().reset_index()
    out = first.merge(growth, on=["symbol", "period_end"], how="left")

    px = prices.assign(date=pd.to_datetime(prices["date"])).pivot_table(index="date", columns="symbol", values="close")
    nifty = index.assign(date=pd.to_datetime(index["date"])).set_index("date")["close"].sort_index()
    days = px.index.intersection(nifty.index).sort_values()
    if not len(out):
        return pd.DataFrame()
    # How many sessions had closed before the market could react: those up to the day itself when filed after the close
    base = out["filed"].dt.normalize().to_numpy()
    late = (out["filed"].dt.time >= MARKET_CLOSE).to_numpy()
    before = np.where(late, days.searchsorted(base, side="right"), days.searchsorted(base, side="left"))
    closes, market = px.loc[days].to_numpy(dtype=float), nifty.loc[days].to_numpy(dtype=float)
    column = px.columns.get_indexer(out["symbol"])
    rows = {"symbol": out["symbol"].to_numpy(), "period_end": out["period_end"].dt.date, "filed": [t.isoformat(sep=" ") for t in out["filed"]],
            "revenue_yoy_pct": out["revenue_yoy_pct"].to_numpy(), "profit_yoy_pct": out["profit_yoy_pct"].to_numpy()}
    for h in HORIZONS:
        known = np.flatnonzero((column >= 0) & (before > 0) & (before + h <= len(days)))
        b, a, own = before[known] - 1, before[known] + h - 1, column[known]
        stock, index = closes[a, own] / closes[b, own] - 1, market[a] / market[b] - 1
        rows[f"move_{h}d_pct"], rows[f"excess_{h}d_pct"] = np.full(len(out), np.nan), np.full(len(out), np.nan)
        rows[f"move_{h}d_pct"][known] = np.round(100 * stock, 2)
        rows[f"excess_{h}d_pct"][known] = np.round(100 * (stock - index), 2)
    return pd.DataFrame(rows)


def note(company_reactions: list[dict]) -> str | None:
    """How often results moved the share strongly against the market."""
    measured = [r for r in company_reactions if r.get("excess_1d_pct") is not None]
    if len(measured) < 4:
        return None
    big = [r for r in measured if abs(r["excess_1d_pct"]) >= BIG_MOVE]
    against = [r for r in measured if r.get("profit_yoy_pct") is not None and abs(r["excess_1d_pct"]) >= CLEAR_MOVE
               and (r["profit_yoy_pct"] > 0) != (r["excess_1d_pct"] > 0)]
    if big:
        text = (f"After {len(big)} of its last {len(measured)} results the share moved {BIG_MOVE:.0f}% or more "
                "against the market the next day.")
    else:
        text = (f"None of its last {len(measured)} results moved the share {BIG_MOVE:.0f}% or more against the "
                "market the next day.")
    if against:
        times = {1: "Once", 2: "Twice"}.get(len(against), f"{len(against)} times")
        text += (f" {times} it moved the opposite way to the profit change — prices react to what investors "
                 "expected, not only to the numbers.")
    return text
