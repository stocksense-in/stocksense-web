"""
Filings & flows job — NSE corporate announcements, insider trades and FII/DII flows
into the data lake.

    python -m stocksense ingest-filings                    # 2015 → this month, then today's FII/DII
    python -m stocksense ingest-filings --start 2026-09-01

Raw copies, one per month: raw/nse_announcements/<YYYY-MM-01>/announcements.json and
raw/nse_insider/<YYYY-MM-01>/insider.json. Past months are fetched once; the latest two
months of announcements are fetched again each run (late filings). NSE's old insider feed ends on
2 May 2026; disclosures since then are XBRL filings, read by ingest_insider.py. Clean datasets, one partition per day:
  • announcements   by broadcast date (IST)
  • insider_trades  by disclosure date (IST) — the day the market could know
  • fii_dii         provisional FII/DII cash flows, ₹ crore (history starts when this job first ran)
  • deals           bulk and block deals by trading day (history starts 27 Nov 2026; raw/nse_deals/<day>/)
"""

from __future__ import annotations

import json
import time
from datetime import date, timedelta

import pandas as pd

from ..lake import Lake, write_atomic
from ..log import get_logger
from ..sources import nse_filings, nse_insider_xbrl
from . import ingest_insider

log = get_logger(__name__)

START = date(2015, 1, 1)
REFETCH_MONTHS = 2
PAUSE_SECONDS = 1.0  # one request a second to NSE's API


def months(start: date, end: date) -> list[tuple[date, date]]:
    """[(first day, last day)] for every month touching [start, end]."""
    out, d = [], date(start.year, start.month, 1)
    while d <= end:
        nxt = date(d.year + (d.month == 12), d.month % 12 + 1, 1)
        out.append((d, min(nxt - timedelta(days=1), end)))
        d = nxt
    return out


def _sync(lake: Lake, source: str, name: str, fetch, frame, dataset: str, date_col: str,
          start: date, end: date, pause: float, refetch: int = REFETCH_MONTHS) -> int:
    windows = months(start, end)
    recent = {m for m, _ in windows[-refetch:]} if refetch else set()
    rows_written = 0
    with nse_filings.client() as c:
        for first, last in windows:
            path = lake.raw_dir(source, first) / name
            if not path.exists() or first in recent:
                try:
                    rows = fetch(c, first, last)
                except Exception as exc:  # NSE hiccup: keep going, the next run retries
                    log.warning(f"{source}: {first:%Y-%m} failed: {exc}")
                    continue
                write_atomic(path, json.dumps(rows))
                time.sleep(pause)
            else:
                continue  # already have this (older) month
            df = frame(json.loads(path.read_text(encoding="utf-8")))
            if not df.empty:
                lake.write_parquet(df, dataset, date_col=date_col, refresh=False)
                rows_written += len(df)
            log.info(f"{source}: {first:%Y-%m} — {len(df)} rows")
    lake.refresh_catalog()
    return rows_written


def run_announcements(lake: Lake, start: date, end: date, pause: float = PAUSE_SECONDS) -> int:
    return _sync(lake, "nse_announcements", "announcements.json", nse_filings.fetch_announcements,
                 nse_filings.announcements_frame, "announcements", "broadcast_at", start, end, pause)


def run_insider(lake: Lake, start: date, end: date, pause: float = PAUSE_SECONDS) -> int:
    """The old feed's months (Nov 2015 to 2 May 2026), once each, then the XBRL filings that replaced it."""
    last = nse_insider_xbrl.FIRST_DAY - timedelta(days=1)
    rows = 0
    if start <= last:  # never fetched again: NSE now answers these months with nothing
        rows = _sync(lake, "nse_insider", "insider.json", nse_filings.fetch_insider_trades, nse_filings.insider_frame,
                     "insider_trades", "disclosed_at", start, min(end, last), pause, refetch=0)
    if end > last:
        rows += len(ingest_insider.run(lake, today=end))
    return rows


FII_DII_ATTEMPTS = 3
FII_DII_RETRY_SECONDS = 30.0


def run_fii_dii(lake: Lake, today: date | None = None, attempts: int = FII_DII_ATTEMPTS,
                wait: float | None = None) -> pd.DataFrame:
    """Today's provisional FII/DII flows. NSE serves only the latest day, so a refusal (403) is
    retried with a fresh session before giving up: a day not fetched is a day missing for good."""
    wait = FII_DII_RETRY_SECONDS if wait is None else wait
    for attempt in range(1, attempts + 1):
        try:
            with nse_filings.client() as c:
                rows = nse_filings.fetch_fii_dii(c)
            break
        except Exception as exc:
            if attempt == attempts:
                raise
            log.warning(f"FII/DII: attempt {attempt} failed ({exc}); retrying in {wait:.0f} s")
            time.sleep(wait)
    folder = lake.raw_dir("nse_fii_dii", today or date.today())
    (folder / "fii_dii.json").write_text(json.dumps(rows), encoding="utf-8")
    df = nse_filings.fii_dii_frame(rows)
    if not df.empty:
        lake.write_parquet(df, "fii_dii", date_col="date")
    return df


def run_deals(lake: Lake, fetch=nse_filings.fetch_deals) -> pd.DataFrame:
    """The latest trading day's bulk and block deals. Raw CSVs are kept under the deals' own
    date (on a holiday NSE still serves the last trading day's files), and that day's
    partition of `deals` is replaced with both kinds together."""
    frames, texts = [], {}
    with nse_filings.client() as c:
        for kind in nse_filings.DEAL_KINDS:
            texts[kind] = fetch(c, kind)
            frames.append(nse_filings.deals_frame(texts[kind], kind))
            time.sleep(PAUSE_SECONDS)
    df = pd.concat(frames, ignore_index=True)
    if df.empty:
        return df
    day = df["date"].max().date()
    folder = lake.raw_dir("nse_deals", day)
    for kind, text in texts.items():
        (folder / f"{kind}.csv").write_text(text, encoding="utf-8")
    df = df[df["date"].dt.date == day]
    lake.write_parquet(df, "deals", day=day)
    return df


def run(start: date | None = None, end: date | None = None, lake: Lake | None = None) -> None:
    lake = lake or Lake.from_settings()
    start, end = start or START, end or date.today()
    log.info(f"announcements: {run_announcements(lake, start, end)} rows written")
    errors = []  # each part runs even if one before it failed; the step then fails, so it shows
    try:
        log.info(f"insider trades: {run_insider(lake, start, end)} rows written")
    except Exception as exc:
        errors.append(exc)
        log.warning(f"insider trades: not updated ({exc}); the next run picks up from here")
    try:
        df = run_fii_dii(lake)
        log.info(f"FII/DII: {len(df)} rows for {', '.join(sorted({str(d.date()) for d in df['date']}))}")
    except Exception as exc:  # fetch the deals anyway
        errors.append(exc)
        log.warning(f"FII/DII: not fetched ({exc}); today's flows are lost")
    try:  # a missing deals file shouldn't fail the announcements already saved
        deals = run_deals(lake)
        log.info(f"deals: {len(deals)} bulk/block deals" + (f" on {deals['date'].max():%Y-%m-%d}" if len(deals) else ""))
    except Exception as exc:
        log.warning(f"deals: not fetched ({exc}); the next run tries again, but that day's deals are lost")
    if errors:
        raise errors[-1]  # FII/DII last: its lost day can't be fetched later


def show(symbol: str, since: date | None = None, limit: int = 20, lake: Lake | None = None) -> None:
    """Print a company's latest announcements and insider trades from the lake."""
    lake = lake or Lake.from_settings()
    symbol = symbol.upper()
    since = since or date.today() - timedelta(days=365)
    present = set(lake.datasets())
    with pd.option_context("display.width", 200, "display.max_colwidth", 90, "display.max_columns", 12):
        if "announcements" in present:
            ann = lake.query("select broadcast_at, category, summary from announcements "
                             "where symbol = ? and date >= ? order by broadcast_at desc limit ?", [symbol, since, limit])
            print(f"\n{symbol} — announcements since {since} ({len(ann)} shown)")
            print(ann.to_string(index=False) if len(ann) else "  none")
        if "insider_trades" in present:
            ins = lake.query("select disclosed_at, person, person_category, transaction, mode, quantity, value "
                             "from insider_trades where symbol = ? and date >= ? order by disclosed_at desc limit ?",
                             [symbol, since, limit])
            print(f"\n{symbol} — insider trades since {since} ({len(ins)} shown)")
            print(ins.to_string(index=False) if len(ins) else "  none")
        if "deals" in present:
            deals = lake.query("select date, kind, client, side, quantity, price, value_cr from deals "
                               "where symbol = ? and date >= ? order by date desc, value_cr desc limit ?",
                               [symbol, since, limit])
            print(f"\n{symbol} — bulk/block deals since {since} ({len(deals)} shown)")
            print(deals.to_string(index=False) if len(deals) else "  none")
