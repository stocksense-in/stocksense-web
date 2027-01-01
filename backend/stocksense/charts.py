"""
Price charts from our own end-of-day history (publishable layer, change 3): adjusted closes from
the NSE bhavcopy (eod_adjusted) and NSE's index closes (index_prices), written to
backend/data/charts.json, which the API serves. The public API never reads the lake, and with this
file it doesn't fetch Yahoo for anything but the intraday (1d) chart.

    python -m stocksense charts-export

The file holds one shared calendar of the last DAILY_SESSIONS sessions and one of week-ends for
WEEKLY_YEARS years, and per symbol a close for each (null where it didn't trade):

    {"as_of": "2026-11-27", "days": ["2025-11-14", ...], "weeks": ["2021-12-03", ...],
     "symbols": {"TCS": {"d": [3062.4, ...], "w": [...]}, "NIFTY50": {...}}}

A share whose price moved further than its band lets it, with nothing on record that explains it (eod.py, price_breaks),
has no prices from before that day, and `starts` holds the day: {"DTIL": "2021-08-05"}.

Ranges: 5d, 1mo, 6mo and 1y read the daily closes; 5y the weekly ones (each week's last close).
"""

from __future__ import annotations

import json
from datetime import date, datetime, time, timedelta, timezone
from pathlib import Path

import pandas as pd

from .config import DATA_DIR
from .eod import breaks_by_share
from .lake import Lake, write_atomic

OUTPUT = DATA_DIR / "charts.json"
DAILY_SESSIONS = 270          # a year of sessions and the close before it, with some to spare
WEEKLY_YEARS = 5
SERIES = ("EQ", "BE", "BZ")   # main-board equity; SME and debt series are left out
ACTIVE_DAYS = 30              # a stock must have traded in the last month to be charted
INDICES = {"NIFTY50": "NIFTY_50", "BANKNIFTY": "NIFTY_BANK", "INDIAVIX": "INDIA_VIX"}
# NSE's index for a kind of company, to set a share's move beside its own kind's (/sell). Only where the index fits the kind closely:
# the names are in SECTOR_INDEX in frontend/lib/sell.ts.
SECTOR_INDICES = {name.replace("_", ""): name for name in (
    "NIFTY_IT", "NIFTY_FINANCIAL_SERVICES", "NIFTY_AUTO", "NIFTY_PHARMA", "NIFTY_FMCG", "NIFTY_ENERGY", "NIFTY_REALTY", "NIFTY_INDIA_DEFENCE")}
CLOSE_UTC = time(10, 0)       # 15:30 IST, when the session closes: each point's timestamp
BACK = {"1mo": pd.DateOffset(months=1), "6mo": pd.DateOffset(months=6), "1y": pd.DateOffset(years=1)}  # as trading.MOVES


def _closes(lake: Lake, since: date) -> pd.DataFrame:
    """date, symbol, close for the charted stocks and indices since `since`."""
    series = ", ".join(f"'{s}'" for s in SERIES)
    stocks = lake.query(f"""
        with active as (select distinct symbol from eod_adjusted
                        where date >= (select max(date) from eod_adjusted) - {ACTIVE_DAYS}
                          and series in ({series}))
        select date, symbol, close from eod_adjusted
        where date >= ? and series in ({series}) and symbol in (select symbol from active)
        qualify row_number() over (partition by symbol, date order by volume desc nulls last) = 1
    """, [since])
    charted = {**INDICES, **SECTOR_INDICES}
    names = {v: k for k, v in charted.items()}
    idx = lake.query(f"select date, index as symbol, close from index_prices where date >= ? "
                     f"and index in ({', '.join(repr(v) for v in charted.values())})", [since])
    idx["symbol"] = idx["symbol"].map(names)
    out = pd.concat([stocks, idx], ignore_index=True)
    out["date"] = pd.to_datetime(out["date"])
    return out.dropna(subset=["close"])


def build(closes: pd.DataFrame, breaks: dict[str, list[pd.Timestamp]] | None = None) -> dict:
    """The charts document from date, symbol, close rows, each share from its last break on."""
    if closes.empty:
        return {"as_of": None, "days": [], "weeks": [], "symbols": {}}
    wide = closes.pivot_table(index="date", columns="symbol", values="close", aggfunc="last").sort_index()
    starts = {}
    for symbol, days in (breaks or {}).items():
        if symbol in wide.columns and wide.loc[wide.index < days[-1], symbol].notna().any():
            wide.loc[wide.index < days[-1], symbol] = float("nan")
            starts[symbol] = days[-1].date().isoformat()
    daily = wide.iloc[-DAILY_SESSIONS:]
    # each week's last session (weeks end on Friday; a holiday Friday leaves Thursday's close)
    week = wide.index.to_period("W-FRI")
    weekly = wide.groupby(week).last()
    weekly.index = wide.index.to_series().groupby(week).max().values
    weekly = weekly[weekly.index >= wide.index.max() - pd.DateOffset(years=WEEKLY_YEARS)]

    def col(frame: pd.DataFrame, sym: str) -> list:
        return [None if pd.isna(v) else round(float(v), 2) for v in frame[sym].tolist()]

    symbols = {}
    for sym in wide.columns:
        if daily[sym].notna().any():
            symbols[sym] = {"d": col(daily, sym), "w": col(weekly, sym)}
    return {"as_of": wide.index.max().date().isoformat(),
            "days": [d.date().isoformat() for d in daily.index],
            "weeks": [d.date().isoformat() for d in pd.DatetimeIndex(weekly.index)],
            **({"starts": starts} if starts else {}),
            "symbols": symbols}


def write(lake: Lake, output: Path = OUTPUT, today: date | None = None) -> dict:
    today = today or date.today()
    doc = build(_closes(lake, today - timedelta(days=366 * WEEKLY_YEARS + 14)), breaks_by_share(lake))
    output.parent.mkdir(parents=True, exist_ok=True)
    write_atomic(output, json.dumps(doc, separators=(",", ":")))
    return doc


def start_of(doc: dict | None, symbol: str, range_: str) -> str | None:
    """The day a share's chart had to start on, when this range would reach further back."""
    day = ((doc or {}).get("starts") or {}).get(symbol.upper())
    if day is None or range_ not in (*BACK, "5y"):
        return None
    back = BACK.get(range_, pd.DateOffset(years=WEEKLY_YEARS))
    return day if pd.Timestamp(day) > pd.Timestamp(doc["as_of"]) - back else None


def _stamp(day: str) -> int:
    return int(datetime.combine(date.fromisoformat(day), CLOSE_UTC, tzinfo=timezone.utc).timestamp())


def points(doc: dict | None, symbol: str, range_: str) -> list[tuple[int, float]] | None:
    """(unix seconds, close) for a symbol and range, or None when the file can't answer
    (no file, an intraday range, or a symbol it doesn't chart)."""
    if not doc or range_ not in (*BACK, "5d", "5y"):
        return None
    entry = doc.get("symbols", {}).get(symbol.upper())
    if entry is None:
        return None
    if range_ == "5y":
        days, closes = doc["weeks"], entry["w"]
    else:
        days, closes = doc["days"], entry["d"]
    pairs = [(d, c) for d, c in zip(days, closes) if c is not None]
    if range_ == "5d":
        pairs = pairs[-5:]
    elif range_ in BACK and pairs:
        # From the last close on or before that day, as stocksense/trading.py measures a year's move: starting at
        # the next one made the same share's rise 116.3% on one page and 118% on another
        start = (pd.Timestamp(pairs[-1][0]) - BACK[range_]).date().isoformat()
        first = max((d for d, _ in pairs if d <= start), default=start)
        pairs = [(d, c) for d, c in pairs if d >= first]
    return [(_stamp(d), c) for d, c in pairs]
