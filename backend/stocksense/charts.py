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

Ranges: 5d, 1mo, 6mo and 1y read the daily closes; 5y the weekly ones (each week's last close).
"""

from __future__ import annotations

import json
from datetime import date, datetime, time, timedelta, timezone
from pathlib import Path

import pandas as pd

from .config import DATA_DIR
from .lake import Lake

OUTPUT = DATA_DIR / "charts.json"
DAILY_SESSIONS = 260          # a year of sessions, and a few spare
WEEKLY_YEARS = 5
SERIES = ("EQ", "BE", "BZ")   # main-board equity; SME and debt series are left out
ACTIVE_DAYS = 30              # a stock must have traded in the last month to be charted
INDICES = {"NIFTY50": "NIFTY_50", "BANKNIFTY": "NIFTY_BANK", "INDIAVIX": "INDIA_VIX"}
CLOSE_UTC = time(10, 0)       # 15:30 IST, when the session closes: each point's timestamp
RANGE_DAYS = {"5d": None, "1mo": 31, "6mo": 183, "1y": 365}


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
    names = {v: k for k, v in INDICES.items()}
    idx = lake.query(f"select date, index as symbol, close from index_prices where date >= ? "
                     f"and index in ({', '.join(repr(v) for v in INDICES.values())})", [since])
    idx["symbol"] = idx["symbol"].map(names)
    out = pd.concat([stocks, idx], ignore_index=True)
    out["date"] = pd.to_datetime(out["date"])
    return out.dropna(subset=["close"])


def build(closes: pd.DataFrame) -> dict:
    """The charts document from date, symbol, close rows."""
    if closes.empty:
        return {"as_of": None, "days": [], "weeks": [], "symbols": {}}
    wide = closes.pivot_table(index="date", columns="symbol", values="close", aggfunc="last").sort_index()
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
            "symbols": symbols}


def write(lake: Lake, output: Path = OUTPUT, today: date | None = None) -> dict:
    today = today or date.today()
    doc = build(_closes(lake, today - timedelta(days=366 * WEEKLY_YEARS + 14)))
    output.parent.mkdir(parents=True, exist_ok=True)
    tmp = output.with_suffix(".tmp")
    tmp.write_text(json.dumps(doc, separators=(",", ":")), encoding="utf-8")
    tmp.replace(output)
    return doc


def _stamp(day: str) -> int:
    return int(datetime.combine(date.fromisoformat(day), CLOSE_UTC, tzinfo=timezone.utc).timestamp())


def points(doc: dict | None, symbol: str, range_: str) -> list[tuple[int, float]] | None:
    """(unix seconds, close) for a symbol and range, or None when the file can't answer
    (no file, an intraday range, or a symbol it doesn't chart)."""
    if not doc or range_ not in (*RANGE_DAYS, "5y"):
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
    elif range_ in RANGE_DAYS:
        start = (date.fromisoformat(doc["as_of"]) - timedelta(days=RANGE_DAYS[range_])).isoformat()
        pairs = [(d, c) for d, c in pairs if d > start]
    return [(_stamp(d), c) for d, c in pairs]
