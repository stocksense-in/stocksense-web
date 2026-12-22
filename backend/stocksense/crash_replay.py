"""
Real market falls, cut into steps someone can live through one at a time on the /crash page.

    python -m stocksense crash-replay       # → backend/data/crash_replay.json (weekly)

Each episode is one index over fixed dates, starting before its high and ending long enough after the
low to show whether it came back. For each step the file holds the closing level and what could have
been known on that day: the days since the last step, how nervous the market was (INDIA VIX against
its own past), and how long it had been since the index was this low. Nothing in a step looks ahead;
what came later is in `path` and `fall`, which the page shows only at the end.

The lake has price indices, not total-return ones, so dividends are left out; each episode records the
index's average dividend yield over its dates. The dates never change, so neither does the file unless
the index history is corrected.

    {"as_of": "2026-12-21", "includes_dividends": false, "episodes": [
        {"id": "a", "index": "NIFTY 50", "every": "2 months", "start": "2015-01-01", "end": "2017-03-01",
         "dividend_yield": 0.0132,
         "steps": [{"date": "2015-03-02", "close": 8956.75, "days": 40, "down_days": 17,
                    "worst_day": -0.03, "best_day": 0.02, "worst_day_record": null,
                    "low_days": null, "vix": 15.1, "vix_usual": 14.6}, ...],
         "monthly": [["2015-01-01", 8284.0], ...],           # when a monthly SIP would have bought
         "fall": {"high_date": ..., "high": ..., "low_date": ..., "low": ..., "pct": -0.225, "back_date": ...},
         "path": [["2015-01-01", 8284.0], ...]}, ...]}       # about weekly, and on past the end
"""

from __future__ import annotations

import json
from dataclasses import dataclass
from datetime import date
from pathlib import Path

import pandas as pd

from .config import DATA_DIR
from .lake import Lake

OUTPUT = DATA_DIR / "crash_replay.json"
VIX = "INDIA_VIX"
RECORD_DAYS = 750   # about three years: fewer closes than this aren't enough to call a day a record
VIX_DAYS = 250      # about a year of readings before we say what is usual
PATH_EVERY = 5      # trading days between points on the final chart
AFTER_DAYS = 365    # the final chart runs on at least this long after the end
PAST_BACK_DAYS = 90  # and this long after the old high was passed


@dataclass(frozen=True)
class Episode:
    id: str        # in the page's address and saved games, so it says nothing about the ending
    index: str     # the index's name in the lake
    label: str
    start: date
    end: date
    every: pd.DateOffset
    every_text: str


EPISODES = (
    Episode("a", "NIFTY_50", "NIFTY 50", date(2015, 1, 1), date(2017, 3, 1), pd.DateOffset(months=2), "2 months"),
    Episode("b", "NIFTY_50", "NIFTY 50", date(2019, 12, 30), date(2020, 11, 17), pd.DateOffset(weeks=2), "2 weeks"),
    Episode("c", "NIFTY_SMALLCAP_250", "NIFTY Smallcap 250", date(2017, 11, 1), date(2021, 5, 3), pd.DateOffset(months=2), "2 months"),
    Episode("d", "NIFTY_PSU_BANK", "NIFTY PSU Bank", date(2014, 11, 3), date(2019, 11, 4), pd.DateOffset(months=3), "3 months"),
)


def on_or_after(closes: pd.Series, start: date, end: date, every: pd.DateOffset) -> list[pd.Timestamp]:
    """The first trading day on or after start, start + every, start + 2 × every … up to and including `end`."""
    days, k = [], 0
    while (target := pd.Timestamp(start) + every * k) <= pd.Timestamp(end):
        at = closes.index.searchsorted(target)
        if at >= len(closes):
            break
        if closes.index[at] <= pd.Timestamp(end) and closes.index[at] not in days:
            days.append(closes.index[at])
        k += 1
    return days


def step(closes: pd.Series, before: pd.Timestamp | None, day: pd.Timestamp, vix: pd.Series) -> dict:
    """What someone could have known at the close of `day`, having last looked on `before`."""
    known = closes[:day]
    moves = known.pct_change()
    close = float(known.iloc[-1])
    out = {"date": day.date().isoformat(), "close": round(close, 2), "days": 0, "down_days": 0,
           "worst_day": None, "best_day": None, "worst_day_record": None, "low_days": None,
           "vix": None, "vix_usual": None}
    if before is not None:
        since = moves[moves.index > before]
        earlier = moves[moves.index <= before].dropna()
        years_before = (before - known.index[0]).days // 365
        out |= {"days": len(since), "down_days": int((since < 0).sum()),
                "worst_day": round(float(since.min()), 4), "best_day": round(float(since.max()), 4),
                "worst_day_record": years_before if len(earlier) >= RECORD_DAYS and since.min() < earlier.min() else None}
        # Days since it last closed at or below today's level; None when it has never been this low before.
        as_low = known.iloc[:-1][known.iloc[:-1] <= close]
        if len(as_low):
            out["low_days"] = (day - as_low.index[-1]).days
    if day in vix.index:
        out["vix"] = round(float(vix[day]), 1)
        past = vix[vix.index < day]
        if len(past) >= VIX_DAYS:
            out["vix_usual"] = round(float(past.median()), 1)
    return out


def biggest_fall(closes: pd.Series, start: pd.Timestamp, end: pd.Timestamp) -> dict:
    """The deepest fall from a high between start and end, and when that high was passed again (at any later date)."""
    window = closes[start:end]
    drop = window / window.cummax() - 1
    low = drop.idxmin()
    high = window[:low].idxmax()
    later = closes[closes.index > low]
    back = later[later >= window[high]]
    return {"high_date": high.date().isoformat(), "high": round(float(window[high]), 2),
            "low_date": low.date().isoformat(), "low": round(float(window[low]), 2),
            "pct": round(float(drop[low]), 4), "back_date": back.index[0].date().isoformat() if len(back) else None}


def build_episode(ep: Episode, closes: pd.Series, vix: pd.Series, yields: pd.Series | None = None) -> dict | None:
    """One episode, or None when the index's history doesn't cover its dates."""
    if closes.empty or closes.index[0] > pd.Timestamp(ep.start) or closes.index[-1] < pd.Timestamp(ep.end):
        return None
    days = on_or_after(closes, ep.start, ep.end, ep.every)
    start, end = days[0], days[-1]
    fall = biggest_fall(closes, start, end)
    until = end + pd.Timedelta(days=AFTER_DAYS)
    if fall["back_date"]:
        until = max(until, pd.Timestamp(fall["back_date"]) + pd.Timedelta(days=PAST_BACK_DAYS))
    span = closes[start:until]
    keep = set(span.index[::PATH_EVERY]) | set(days) | {span.index[-1], pd.Timestamp(fall["high_date"]), pd.Timestamp(fall["low_date"])}
    monthly = [d for d in on_or_after(closes, ep.start, ep.end, pd.DateOffset(months=1)) if d < end]
    paid = yields[start:end].dropna() if yields is not None else pd.Series(dtype=float)
    dated = lambda ds: [[d.date().isoformat(), round(float(closes[d]), 2)] for d in ds]  # noqa: E731
    return {
        "id": ep.id, "index": ep.label, "every": ep.every_text,
        "start": start.date().isoformat(), "end": end.date().isoformat(),
        "dividend_yield": round(float(paid.mean()) / 100, 4) if len(paid) else None,
        "steps": [step(closes, days[i - 1] if i else None, d, vix) for i, d in enumerate(days)],
        "monthly": dated(monthly), "fall": fall, "path": dated(sorted(keep)),
    }


def series(lake: Lake, index: str) -> pd.DataFrame:
    df = lake.query("select date, close, div_yield from index_prices where index = ? and close is not null order by date", [index])
    df["date"] = pd.to_datetime(df["date"])
    return df.drop_duplicates("date").set_index("date").astype(float)


def build(lake: Lake, episodes: tuple[Episode, ...] = EPISODES) -> dict:
    vix = series(lake, VIX)["close"]
    out, as_of = [], None
    for ep in episodes:
        df = series(lake, ep.index)
        doc = build_episode(ep, df["close"], vix, df["div_yield"])
        if doc:
            out.append(doc)
            as_of = max(as_of or "", df.index[-1].date().isoformat())
    return {"as_of": as_of, "includes_dividends": False, "episodes": out}


def write(lake: Lake, output: Path | None = None) -> dict:
    output = output or OUTPUT
    doc = build(lake)
    if not doc["episodes"]:
        raise RuntimeError("no episode is covered by the index history; the last file is kept")
    output.parent.mkdir(parents=True, exist_ok=True)
    tmp = output.with_suffix(".tmp")
    tmp.write_text(json.dumps(doc, separators=(",", ":")), encoding="utf-8")
    tmp.replace(output)
    return doc
