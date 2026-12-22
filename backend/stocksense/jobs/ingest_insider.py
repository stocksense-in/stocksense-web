"""
Insider trades from May 2026 — SEBI PIT disclosures (Regulation 7) as XBRL filings.

    python -m stocksense ingest-insider                # what is new since the last run, then rebuild
    python -m stocksense ingest-insider --build-only   # rebuild the clean rows from the raw files; no requests

NSE's circular of 4 May 2026 moved these disclosures to XBRL. The old feed (raw/nse_insider, read by
ingest_filings) ends on 2 May 2026 and its rows in clean/insider_trades are never touched here.

Raw files, kept as downloaded:
  raw/nse_insider_xbrl/<YYYY-MM-01>/index_<segment>.json   the month's list of filings (equities, sme, invitsreits)
  raw/nse_insider_xbrl/<YYYY-MM-DD>/<appId>.xml            one filing, under the day it was broadcast
  raw/nse_insider_xbrl/<YYYY-MM-DD>/<appId>.missing        a file NSE couldn't serve, with the number of tries

Lists of past months are fetched once, the latest two on every run; a filing is downloaded once. A file
that isn't there is asked for again on later runs, up to MISSING_TRIES times.

Clean rows: clean/insider_trades from 3 May 2026 on, by disclosure day, in the old feed's columns and words,
plus app_id (the filing), value_filed and value_check (see nse_insider_xbrl.check_values). All of them are
rebuilt on each run, because a revision filed today removes a row from the day of the original.
"""

from __future__ import annotations

import json
import time
from datetime import date, timedelta
from pathlib import Path

import pandas as pd

from ..lake import PARTITION, Lake, write_atomic
from ..log import get_logger
from ..sources import nse_insider_xbrl as source
from .ingest_results import Breaker, NseUnavailable

log = get_logger(__name__)

SOURCE = "nse_insider_xbrl"
REFETCH_MONTHS = 2
PAUSE_SECONDS = 0.4     # at most about two and a half small files a second
REST_SECONDS = 15 * 60  # NSE throttles long runs for a while, then answers again
MISSING_TRIES = 5
DATASET = "insider_trades"
OLD_FEED_DAYS = 200
PRICE_DAYS = 10  # a trade dated on a holiday takes the last close, up to this many days back


def months(start: date, end: date) -> list[tuple[date, date]]:
    """[(first day, last day)] of every whole month touching [start, end]."""
    out, d = [], start.replace(day=1)
    while d <= end:
        following = (d + timedelta(days=32)).replace(day=1)
        out.append((d, following - timedelta(days=1)))
        d = following
    return out


def _saved(path: Path) -> list[dict]:
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return []


def fetch_index(c, lake: Lake, today: date, pause: float, breaker: Breaker) -> int:
    """Save each month's list of filings. Returns how many lists could not be read."""
    windows, failed = months(source.FIRST_DAY, today), 0
    recent = {first for first, _ in windows[-REFETCH_MONTHS:]}
    for first, last in windows:
        for segment in source.SEGMENTS:
            path = lake.raw_dir(SOURCE, first) / f"index_{segment}.json"
            # Final once saved after its month ended (the engine may have been off for weeks)
            if path.exists() and first not in recent and date.fromtimestamp(path.stat().st_mtime) > last:
                continue
            try:
                rows = source.fetch_index(c, segment, first, min(last, today))
                breaker.ok()
            except Exception as exc:
                failed += 1
                breaker.fail(f"{SOURCE}: list {segment} {first:%Y-%m}", exc)
                time.sleep(pause)
                continue
            if not rows and _saved(path):  # the way the old feed died: keep what we know
                failed += 1
                log.warning(f"{SOURCE}: list {segment} {first:%Y-%m} came back empty; keeping the saved one")
            else:
                write_atomic(path, json.dumps(rows))
            time.sleep(pause)
    return failed


def filings(lake: Lake) -> list[dict]:
    """Every filing in the saved lists, once each (an SME company can be in two lists), oldest first."""
    found: dict[str, dict] = {}
    for path in sorted((lake.raw / SOURCE).glob("*/index_*.json")):
        for row in _saved(path):
            f = source.filing(row)
            if f:
                found.setdefault(f["app_id"], f)
    return sorted(found.values(), key=lambda f: (f["broadcast_at"], f["app_id"]))


def xml_path(lake: Lake, f: dict) -> Path:
    return lake.raw / SOURCE / f["broadcast_at"].date().isoformat() / f"{f['app_id']}.xml"


def _tries(path: Path) -> int:
    try:
        return int(path.read_text(encoding="utf-8").split()[0])
    except (OSError, ValueError, IndexError):
        return 0


def fetch_files(c, lake: Lake, pause: float, breaker: Breaker) -> int:
    """Download each filing not saved yet. Returns how many were saved."""
    todo = [f for f in filings(lake) if not xml_path(lake, f).exists()
            and _tries(xml_path(lake, f).with_suffix(".missing")) < MISSING_TRIES]
    saved = 0
    for n, f in enumerate(todo, 1):
        path = xml_path(lake, f)
        missing = path.with_suffix(".missing")
        try:
            content = source.fetch_xml(c, f["url"])
            breaker.ok()
        except source.NotXbrl as exc:
            breaker.ok()
            path.parent.mkdir(parents=True, exist_ok=True)
            missing.write_text(f"{_tries(missing) + 1} {exc}", encoding="utf-8")
            log.warning(f"{SOURCE}: {f['symbol']} {f['app_id']}: {exc}")
        except Exception as exc:  # a timeout or refusal: the next run asks again
            breaker.fail(f"{SOURCE}: {f['symbol']} {f['app_id']}", exc)
        else:
            path.parent.mkdir(parents=True, exist_ok=True)
            write_atomic(path, content)
            missing.unlink(missing_ok=True)
            saved += 1
        time.sleep(pause)
        if n % 250 == 0:
            log.info(f"{SOURCE}: {n} of {len(todo)} filings, {saved} saved")
    return saved


def fetch(lake: Lake, today: date | None = None, pause: float = PAUSE_SECONDS, rests: int = 0,
          rest_seconds: float = REST_SECONDS) -> tuple[int, int]:
    """(filings saved, lists that could not be read)."""
    today = today or date.today()
    saved = 0
    while True:
        breaker = Breaker()
        try:
            with source.client() as c:
                failed = fetch_index(c, lake, today, pause, breaker)
                saved += fetch_files(c, lake, pause, breaker)
            return saved, failed
        except NseUnavailable as exc:
            if rests <= 0:
                raise
            rests -= 1
            log.warning(f"{SOURCE}: NSE is not responding ({exc}); resting {rest_seconds / 60:.0f} min ({rests} left)")
            time.sleep(rest_seconds)


def parse(lake: Lake) -> tuple[pd.DataFrame, dict]:
    """Every saved filing as rows, revisions replacing their originals. And what was left out, counted."""
    parsed, counts = [], {"filings": 0, "not_saved": 0, "broken": 0}
    for f in filings(lake):
        path = xml_path(lake, f)
        counts["filings"] += 1
        if not path.exists():
            counts["not_saved"] += 1
            continue
        try:
            parsed.append((f, source.rows(path.read_bytes(), f)))
        except (OSError, ValueError, SyntaxError) as exc:  # ElementTree's ParseError is a SyntaxError
            counts["broken"] += 1
            log.warning(f"{SOURCE}: {f['symbol']} {f['app_id']} can't be read: {exc}")
    gone, lost = source.replaced(parsed)
    counts |= {"replaced": len(gone), "revisions_without_original": len(lost)}
    df = pd.DataFrame([{**r, "app_id": f["app_id"]} for f, trades in parsed if f["app_id"] not in gone for r in trades],
                      columns=[*source.COLUMNS, "app_id"])
    kept = source.once(df, _old_feed(lake)) if len(df) else df
    counts["repeats"] = len(df) - len(kept)
    return kept, counts


def _old_feed(lake: Lake) -> pd.DataFrame | None:
    """The old feed's last months: some companies filed the same trades in both."""
    if DATASET not in lake.datasets():
        return None
    return lake.query(f"select symbol, person, quantity, shares_after, traded_to from {DATASET} where date < ? and date >= ?",
                      [source.FIRST_DAY.isoformat(), (source.FIRST_DAY - timedelta(days=OLD_FEED_DAYS)).isoformat()])


def closes(lake: Lake, df: pd.DataFrame) -> pd.Series:
    """The share's close on each row's last trade day (or the last trading day before it)."""
    nothing = pd.Series(float("nan"), index=df.index)
    if df.empty or "eod_prices" not in lake.datasets():
        return nothing
    day = pd.to_datetime(df["traded_to"]).fillna(pd.to_datetime(df["disclosed_at"])).dt.normalize()
    want = pd.DataFrame({"row": df.index, "symbol": df["symbol"], "day": day.astype("datetime64[us]")})
    prices = lake.query("select symbol, date, max_by(close, volume) as close from eod_prices where date >= ? group by 1, 2",
                        [(source.FIRST_DAY - timedelta(days=60)).isoformat()])
    prices["date"] = pd.to_datetime(prices["date"]).astype("datetime64[us]")
    found = pd.merge_asof(want.sort_values("day"), prices.sort_values("date"), left_on="day", right_on="date",
                          by="symbol", tolerance=pd.Timedelta(days=PRICE_DAYS))
    return found.set_index("row")["close"].reindex(df.index)


def build(lake: Lake) -> pd.DataFrame:
    """Rebuild clean/insider_trades from 3 May 2026 on, from the raw files alone. Earlier days are not touched."""
    df, counts = parse(lake)
    if df.empty:
        log.warning(f"{SOURCE}: no filings saved; clean/{DATASET} left as it is")
        return df
    df = source.check_values(df, closes(lake, df))
    checks = df.loc[df["value_check"] != "", "value_check"].value_counts().to_dict()
    odd = {c: sorted(set(df[c]) - known) for c, known in source.KNOWN.items()}
    for column, words in odd.items():
        if words:
            log.warning(f"{SOURCE}: {column} has words the old feed didn't use: {', '.join(words[:10])}")
    df = df.sort_values(["disclosed_at", "app_id"], kind="stable").reset_index(drop=True)
    lake.write_parquet(df, DATASET, date_col="disclosed_at", refresh=False)
    days = {d.isoformat() for d in df["disclosed_at"].dt.date}
    for folder in (lake.clean / DATASET).glob(f"{PARTITION}=*"):
        day = folder.name.split("=")[1]
        if day >= source.FIRST_DAY.isoformat() and day not in days:  # its only filing was replaced
            for old in folder.glob("*.parquet"):
                old.unlink()
    lake.refresh_catalog()
    log.info(f"{DATASET}: {len(df)} rows from {source.FIRST_DAY} to {max(days)}; {counts}; values corrected: {checks}")
    return df


def run(lake: Lake | None = None, today: date | None = None, build_only: bool = False, rests: int = 0) -> pd.DataFrame:
    """Fetch what is new, then rebuild. If NSE stops answering, what was saved is still built before the error is raised."""
    lake = lake or Lake.from_settings()
    error = None
    if not build_only:
        try:
            saved, failed = fetch(lake, today, rests=rests)
            log.info(f"{SOURCE}: {saved} new filings" + (f"; {failed} lists could not be read" if failed else ""))
        except NseUnavailable as exc:
            error = exc
    df = build(lake)
    if error is not None:
        raise error
    return df
