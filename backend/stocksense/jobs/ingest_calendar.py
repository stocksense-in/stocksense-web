"""
Calendar job — the dates NSE has published for the coming weeks, into the lake.

    python -m stocksense ingest-calendar        # daily: five small requests to NSE

Raw copies: raw/nse_calendar/<today>/{board_meetings,market_holidays,ipo_issues}.json. Clean
tables, each replaced (older versions stay in raw):
  • board_meetings     every notice for meetings from LOOK_BACK days ago to LOOK_AHEAD days ahead
  • market_holidays    days without trading, and days without settlement. NSE lists one year at a time, so the years
                       it no longer lists are kept: in January the site still asks about December
  • ipo_issues         public issues with open, close and listing dates

`calendar_export.py` turns these, corporate actions and record-date filings into data/calendar.json.
"""

from __future__ import annotations

import json
import time
from datetime import date, timedelta

import pandas as pd

from ..lake import Lake, write_atomic
from ..log import get_logger
from ..sources import nse_calendar

log = get_logger(__name__)

SOURCE = "nse_calendar"
LOOK_BACK = 15    # days: further than the export, so a meeting moved out of its window is still seen
LOOK_AHEAD = 75
PAUSE_SECONDS = 1.0  # one request a second to NSE's API


def _with_earlier_years(lake: Lake, df: pd.DataFrame) -> pd.DataFrame:
    """NSE's holidays, and the ones we had for the years it no longer lists."""
    if "market_holidays" not in set(lake.datasets()):
        return df
    had = lake.query("select date, name, trading from market_holidays")
    had["date"] = pd.to_datetime(had["date"]).dt.date
    listed = {d.year for d in df["date"]}
    kept = had[~had["date"].map(lambda d: d.year).isin(listed)]
    return pd.concat([kept, df], ignore_index=True).sort_values("date", ignore_index=True) if len(kept) else df


def run(lake: Lake | None = None, today: date | None = None, source=nse_calendar, pause: float | None = None) -> dict:
    """Fetches each feed on its own: one failing (or coming back empty) keeps the table from the last
    run, lets the others save, and then fails the step so it shows in the engine report."""
    lake = lake or Lake.from_settings()
    today = today or date.today()
    pause = PAUSE_SECONDS if pause is None else pause
    start, end = today - timedelta(days=LOOK_BACK), today + timedelta(days=LOOK_AHEAD)
    folder = lake.raw_dir(SOURCE, today)
    counts, failed = {}, []
    with nse_calendar.client() as c:
        for name, fetch, frame in (
            ("board_meetings", lambda: source.fetch_board_meetings(c, start, end), nse_calendar.board_meetings_frame),
            ("market_holidays", lambda: source.fetch_holidays(c), nse_calendar.holidays_frame),
            ("ipo_issues", lambda: source.fetch_ipo_issues(c), nse_calendar.ipo_frame),
        ):
            try:
                data = fetch()
                df = frame(data)
                if df.empty:  # there are always meetings, holidays and past issues: NSE gave us nothing useful
                    raise ValueError("NSE returned no rows")
            except Exception as exc:
                failed.append(f"{name}: {exc}")
                log.warning(f"{SOURCE}: {name} not updated ({exc}); keeping the last copy")
            else:
                write_atomic(folder / f"{name}.json", json.dumps(data, ensure_ascii=False).encode("utf-8"))
                if name == "market_holidays":
                    df = _with_earlier_years(lake, df)
                lake.write_table(df, name, refresh=False)
                counts[name] = len(df)
            time.sleep(pause)
    lake.refresh_catalog()
    log.info(f"{SOURCE}: {counts}")
    if failed:
        raise RuntimeError("; ".join(failed))
    return counts
