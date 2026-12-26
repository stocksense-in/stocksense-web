"""
Shares under extra watch — which shares NSE has put on one of its watch lists or trades only for delivery, once a
week or not at all, written to backend/data/extra_watch.json, which the API serves on every company. The public API
never reads the lake.

    python -m stocksense extra-watch-export

Read from the lake's daily copies of NSE's own file (sources/nse_surveillance.py). Being on a list says what the exchange
does, not that the company did something wrong; what each list and stage means is in docs/extra-watch-2026-12.md and,
in plain words, in frontend/lib/extraWatch.ts.

  as_of     the day of NSE's file. It holds from the next trading day on
  since     the first of our daily files, without a break, that has the share on that list; at_least when our files, or
            the share under this symbol, don't go back further
  trading   weekly or suspended, from the days NSE's file marks it as not tradable
  clear     the shares in the file that are on no list, so that "on no list" is never said of one we know nothing about

An old file is never served as today's: see `current`.
"""

from __future__ import annotations

import json
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

import pandas as pd

from .config import DATA_DIR
from .files import write_atomic

DATASET = "extra_watch"  # clean/extra_watch, filled by jobs/ingest_watch.py
OUTPUT = DATA_DIR / "extra_watch.json"
IST = timezone(timedelta(hours=5, minutes=30))
MAX_AGE_DAYS = 5  # a holiday next to a weekend leaves four days between files
MAX_GAP_DAYS = 10  # a longer hole between our files, and we no longer know that a share stayed on a list
LISTS = ("gsm", "asm_long", "asm_short", "esm", "ibc", "ica")
MAIN_BOARD = ("EQ", "BE", "BZ")
DELIVERY_ONLY = ("BE", "BZ")
WEEKLY_WINDOW = 10  # files, two weeks: enough to see the weekly trading day of a share that has one

NONE, CAUTION, STOP = "none", "caution", "stop"


def days_there(lake) -> list[date]:
    """The days of NSE's file in the lake, oldest first."""
    return sorted(date.fromisoformat(p.name.split("=", 1)[1]) for p in (lake.clean / DATASET).glob("date=*") if any(p.glob("*.parquet")))


def trading_of(suspended: list[bool]) -> str | None:
    """
    weekly, suspended or None (every day), from the last days' marks, oldest first. A share that trades once a week
    is marked suspended for all other days, so a tradable day after a suspended one is its weekly day, unless
    the day after was tradable too: then the suspension is over.
    """
    marks = suspended[-WEEKLY_WINDOW:]
    if not any(marks) or (len(marks) > 1 and not marks[-1] and not marks[-2]):
        return None
    return "weekly" if not all(marks[marks.index(True):]) else "suspended"


def since(stages: list[int | None], present: list[bool], days: list[date]) -> tuple[date, bool]:
    """The first day of the unbroken run on a list that ends today, and whether it may have begun before that."""
    i = len(days) - 1
    while i > 0 and stages[i - 1] is not None and (days[i] - days[i - 1]).days <= MAX_GAP_DAYS:
        i -= 1
    known = i > 0 and present[i - 1] and (days[i] - days[i - 1]).days <= MAX_GAP_DAYS
    return days[i], not known


def _day(value) -> str | None:
    return None if value is None or pd.isna(value) else pd.Timestamp(value).date().isoformat()


def build(frames: dict[date, pd.DataFrame], board: tuple[str, ...] = MAIN_BOARD, delivery_only: tuple[str, ...] = DELIVERY_ONLY) -> dict:
    """`frames`: NSE's file by day, as clean/extra_watch holds it. `board`: the series wanted, and which of them are delivery only."""
    days = sorted(frames)
    if not days:
        raise ValueError("no extra-watch files in the lake")
    by_day = [frames[d].set_index("symbol") for d in days]
    last = by_day[-1]
    last = last[last["series"].isin(board)]
    history = {}
    for name in LISTS:
        on = [f[name].dropna() for f in by_day]
        history[name] = [dict(zip(s.index, s.astype(int))) for s in on]
    present = [set(f.index) for f in by_day]
    marked = [set(f.index[f["suspended"].astype(bool)]) for f in by_day]
    companies, clear = {}, []
    for symbol, row in last.iterrows():
        lists = []
        for name in LISTS:
            stage = history[name][-1].get(symbol)
            # NSE's FAQ has no stage 0 for lenders' agreements (ICA), so we can't say what it means.
            if stage is None or (name == "ica" and stage == 0):
                continue
            start, at_least = since([h.get(symbol) for h in history[name]], [symbol in p for p in present], days)
            lists.append({"list": name, "stage": stage, "since": start.isoformat(), "at_least": at_least})
        trading = trading_of([symbol in m for m, p in zip(marked, present) if symbol in p])
        notice = None
        if isinstance(row.get("notice_kind"), str):
            notice = {"kind": row["notice_kind"], "effective": _day(row["notice_effective"]), "comply_by": _day(row["notice_comply_by"]),
                      "link": row["notice_link"]}
        if not (lists or trading or notice or row["series"] in delivery_only):
            clear.append(symbol)
            continue
        band = row.get("band")
        companies[symbol] = {
            "level": STOP if trading else CAUTION, "lists": lists, "series": row["series"], "delivery_only": row["series"] in delivery_only,
            "band": None if band is None or pd.isna(band) else float(band), "trading": trading, "notice": notice,
        }
    return {"generated_at": datetime.now(timezone.utc).isoformat(timespec="seconds"), "source": "NSE surveillance indicators, price bands and circulars",
            "as_of": days[-1].isoformat(), "notices_read": bool("notices_read" in last and last["notices_read"].all()),
            "companies": companies, "clear": sorted(clear)}


def _frames(lake) -> dict[date, pd.DataFrame]:
    # Read by file, not through the catalogue: the newest day has columns the older ones don't.
    return {d: pd.read_parquet(lake.partition_path(DATASET, d)) for d in days_there(lake)}


def on_board(lake, board: tuple[str, ...], delivery_only: tuple[str, ...]) -> dict | None:
    """The same lists for another board's shares (sme.py), or None when the lake has no files."""
    frames = _frames(lake)
    return build(frames, board, delivery_only) if frames else None


def write(lake, output: Path = OUTPUT) -> dict:
    doc = build(_frames(lake))
    output.parent.mkdir(parents=True, exist_ok=True)
    write_atomic(output, json.dumps(doc, separators=(",", ":"), ensure_ascii=False))
    return doc


# ── for the API ─────────────────────────────────────────────────────────────

def current(doc: dict | None, today: date | None = None) -> dict | None:
    """The lists, or None when there are none or they are too old to say anything about today."""
    if not doc:
        return None
    today = today or datetime.now(IST).date()
    return doc if (today - date.fromisoformat(doc["as_of"])).days <= MAX_AGE_DAYS else None


def of(doc: dict | None, symbol: str) -> dict | None:
    """What NSE's lists say about one share; None when we don't know, which is not the same as being on none."""
    if not doc:
        return None
    base = {"as_of": doc["as_of"], "notices_read": doc["notices_read"]}
    found = doc["companies"].get(symbol)
    if found:
        return {**base, **found}
    clear = doc.setdefault("_clear", frozenset(doc["clear"]))
    return {**base, "level": NONE} if symbol in clear else None


def watched(doc: dict | None, symbol: str) -> bool:
    return bool(doc) and symbol in doc["companies"]
