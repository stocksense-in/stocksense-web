"""
Extra-watch ingest job — NSE's surveillance lists into the data lake, one day at a time.

    python -m stocksense ingest-watch                       # the days of the last ten that are missing
    python -m stocksense ingest-watch --start 2026-01-01    # NSE keeps old days, so a gap can be filled

clean/extra_watch/date=<day>/ — every share in NSE's file of that day (sources/nse_surveillance.py): its series,
whether it can't be traded on the next trading day, and its stage on each list. The newest day also has each
share's price band and any notice that it will be suspended or moved to the Z category.
"""

from __future__ import annotations

import time
from datetime import date, timedelta

import pandas as pd

from ..extra_watch import DATASET, days_there
from ..lake import Lake
from ..log import get_logger
from ..sources import nse_surveillance as nse

log = get_logger(__name__)

DEFAULT_DAYS = 10
PAUSE_SECONDS = 3.0
NOTICE_DAYS = 75  # NSE gives companies four to five weeks' notice of a suspension


def read_notices(client, day: date, known: set[str], pause: float) -> dict[str, dict]:
    """What NSE has announced and not yet done, by symbol, as of `day`."""
    circulars: list[dict] = []
    start = day - timedelta(days=NOTICE_DAYS)
    while start <= day:  # a month at a time, as NSE's page asks for them
        end = min(start + timedelta(days=30), day)
        circulars += nse.fetch_circulars(client, start, end)
        time.sleep(pause)
        start = end + timedelta(days=1)
    if not circulars:  # NSE publishes a dozen a day
        raise nse.SurveillanceFormatError(f"no circulars at all in the {NOTICE_DAYS} days to {day}")
    notices = nse.notices_in(circulars)
    for n in notices:
        n.update(nse.read_notice(nse.fetch_circular_text(client, n["link"]), known))
        time.sleep(pause)
    return nse.pending(notices, day)


def _complete(lake: Lake, client, newest: date, today: date, pause: float) -> int:
    """Price bands and notices for the newest day. Written even if one of them fails, so the lists still go out."""
    df = pd.read_parquet(lake.partition_path(DATASET, newest))
    failed: list[Exception] = []
    bands: dict[str, float] = {}
    ahead: dict[str, dict] = {}
    read = False
    try:
        content = nse.fetch_bands(client, newest)
        bands = nse.parse_bands(content) if content else {}
        time.sleep(pause)
    except Exception as exc:
        failed.append(exc)
    try:
        ahead, read = read_notices(client, today, set(df["symbol"]), pause), True
    except Exception as exc:
        failed.append(exc)
    df["band"] = df["symbol"].map(bands).astype("float64")
    df["notices_read"] = read
    for name in ("kind", "effective", "comply_by", "link"):
        values = df["symbol"].map({s: n[name] for s, n in ahead.items()})
        df[f"notice_{name}"] = pd.to_datetime(values) if name in ("effective", "comply_by") else values.astype("string")
    lake.write_parquet(df, DATASET, day=newest, refresh=False)
    if failed:
        raise failed[0]
    return len(ahead)


def run(start: date | None = None, end: date | None = None, *, lake: Lake | None = None, today: date | None = None,
        client=None, pause: float = PAUSE_SECONDS, notices: bool = True, min_rows: int = nse.MIN_ROWS) -> dict:
    lake = lake or Lake.from_settings()
    end = end or today or date.today()
    start = start or end - timedelta(days=DEFAULT_DAYS)
    own = client is None
    client = client or nse.client()
    written = waiting = 0
    try:
        there = set(days_there(lake))
        for day in (start + timedelta(days=i) for i in range((end - start).days + 1)):
            if day in there:
                continue
            content = nse.fetch_indicators(client, day)
            time.sleep(pause)
            if content is None:  # a holiday, or today's isn't out yet
                continue
            lake.write_parquet(nse.parse_indicators(content, min_rows), DATASET, day=day, refresh=False)
            written += 1
        newest = max(days_there(lake), default=None)
        if newest is None or (end - newest).days > DEFAULT_DAYS:
            raise nse.SurveillanceFormatError(f"no indicator file from NSE since {newest}: has its address changed?")
        if notices:
            waiting = _complete(lake, client, newest, end, pause)
    finally:
        if own:
            client.close()
        lake.refresh_catalog()
    log.info(f"extra watch: {written} new day(s), newest {newest}, {waiting} share(s) with a notice ahead")
    return {"days": written, "newest": newest.isoformat(), "notices": waiting}
