"""
Daily engine run — one command that brings the lake up to date and checks it, for a
scheduler to call once a day (M0.4). Nothing here installs a scheduler.

    python -m stocksense engine-daily              # last 10 days of every daily source (prices, indices,
                                                   # macro, GDELT, F&O), corporate actions, the calendar
    python -m stocksense engine-daily --weekly     # also the event study, sector
                                                   # valuation, SIP history, new quarterly results,
                                                   # shareholding
    python -m stocksense engine-daily --days 30    # catch up after the machine was off

Steps run in order; one failing doesn't stop the rest (each source is independent).
Every run appends one JSON line to <lake>/runs.jsonl: when, how long, each step's
result or error, and the data-check problems. The exit code is non-zero if any step
failed or a check found problems, so a scheduler can alert on it.

Run it after ~19:00 IST: NSE publishes the bhavcopy and index file in the evening.
Every step is resumable and rewrites only the days it touches, so rerunning is safe.
"""

from __future__ import annotations

import json
import time
import traceback
from collections.abc import Callable
from dataclasses import dataclass, field
from datetime import date, datetime, timedelta, timezone

from .. import alerts, business, calendar_export, charts, concalls, crash_replay, delayed, dividends, eod, etf, events, extra_watch, filed_sector, financials, holders, insolvency, ipo_record, lake_checks, mf, old_symbols, published, share_actions, share_names, sip_history, sme, themes, trading, valuation
from ..config import get_settings
from ..lake import Lake
from ..log import get_logger

log = get_logger(__name__)

RUNS_FILE = "runs.jsonl"


@dataclass
class Step:
    name: str
    run: Callable[[], object]
    weekly: bool = False  # only with --weekly


@dataclass
class RunReport:
    started_at: str
    steps: list[dict] = field(default_factory=list)
    problems: dict[str, list[str]] = field(default_factory=dict)
    notes: dict[str, list[str]] = field(default_factory=dict)  # worth knowing, not a fault (e.g. late filers)
    seconds: float = 0.0

    @property
    def ok(self) -> bool:
        return all(s["ok"] for s in self.steps) and not any(self.problems.values())


RESULTS_RECENT = 2  # quarters of integrated filings the weekly run checks, for every company (~1 h)
RESULTS_RESTS = 4  # NSE throttles long runs; rest 15 min and resume up to this many times
SHAREHOLDING_RESTS = 6  # NSE throttles long runs; rest and resume up to this many times


def default_steps(lake: Lake, days: int, today: date) -> list[Step]:
    from . import (event_study, ingest_bhavcopy, ingest_calendar, ingest_mf, ipo_pipeline, ingest_corporate_actions, ingest_filings, ingest_fno, ingest_india_macro, ingest_insolvency_letters,
                   ingest_gdelt, ingest_market, ingest_results, ingest_shareholding, ingest_transcripts, ingest_watch)

    start = today - timedelta(days=days)
    return [
        Step("bhavcopy", lambda: ingest_bhavcopy.run(start, today, lake=lake)),
        Step("indices", lambda: ingest_market.run_indices(start, today, lake=lake)),
        Step("macro", lambda: ingest_market.run_macro(lake=lake, today=today)),
        Step("gdelt", lambda: ingest_gdelt.run(start, today, lake=lake)),
        Step("fno", lambda: ingest_fno.run(start, today, lake=lake)),
        Step("filings", lambda: ingest_filings.run(start, today, lake=lake)),
        # Daily and before the exports: a split or bonus going ex tomorrow must be adjusted out of the
        # charts and alerts that day, and the calendar needs ex-dates as NSE lists them
        Step("corporate_actions", lambda: ingest_corporate_actions.run(lake=lake, today=today)),
        Step("share_actions_export", lambda: share_actions.write(lake, today=today)),
        Step("share_names_export", lambda: share_names.write(lake)),
        # What renamed, split and merged companies became, from the day's filings and symbol changes above
        Step("old_symbols_export", lambda: old_symbols.write(lake)),
        Step("alerts_export", lambda: alerts.write(lake)),
        # The letters behind new insolvency filings (about five a day), which the two exports below read
        Step("insolvency_letters", lambda: ingest_insolvency_letters.run(lake=lake, today=today)),
        Step("events_export", lambda: events.write(lake, today=today)),
        Step("insolvency_export", lambda: insolvency.write(lake, today=today)),
        # NSE's extra-watch lists for the next trading day: a few requests a day, plus the open suspension notices.
        # If it fails, the export still writes the last copy with its own date, and the API drops it once it is too old
        Step("extra_watch", lambda: ingest_watch.run(lake=lake, today=today)),
        Step("extra_watch_export", lambda: extra_watch.write(lake)),
        Step("charts_export", lambda: charts.write(lake, today=today)),
        Step("trading_export", lambda: trading.write(lake)),
        # The same few figures for shares on NSE's SME board, with NSE's watch lists from the step above
        Step("sme_export", lambda: sme.write(lake)),
        # A few requests to SEBI a day; each new prospectus is downloaded and scanned once
        Step("ipo_pipeline", lambda: ipo_pipeline.run(lake=lake, today=today)),
        # Board meetings, holidays and issue dates: five small requests to NSE. If they fail, the calendar is
        # still written from yesterday's copy; it reads the prospectuses, so it comes after ipo_pipeline
        Step("calendar", lambda: ingest_calendar.run(lake=lake, today=today)),
        # How past IPOs have done: reads the issue list the step above refreshes, and the day's prices
        Step("ipo_record", lambda: ipo_record.write(lake)),
        Step("calendar_export", lambda: calendar_export.write(lake, today=today)),
        # AMFI's NAVAll (1.5 MB) and only the history days not on disk yet: a few requests a day
        Step("mutual_funds", lambda: ingest_mf.run(lake=lake, today=today)),
        Step("mf_export", lambda: mf.write(lake)),
        # ETFs' market prices beside the NAVs of the step above
        Step("etf_export", lambda: etf.write(lake)),
        Step("dividends_export", lambda: dividends.write(lake), weekly=True),
        Step("india_macro", lambda: ingest_india_macro.run(lake=lake, today=today), weekly=True),
        Step("event_study", lambda: event_study.run(lake=lake), weekly=True),
        Step("valuation_context", lambda: valuation.write(lake), weekly=True),
        # What monthly SIPs into NIFTY 50 returned from every start month; changes once a month
        Step("sip_history", lambda: sip_history.write(lake), weekly=True),
        # Past falls, step by step: fixed dates, so this only picks up corrections to the index history
        Step("crash_replay", lambda: crash_replay.write(lake), weekly=True),
        # Results arrive quarterly; weekly picks up each company's new filing within days. Every
        # result since Mar 2025 is an integrated filing, so one list request per company finds it.
        Step("results", lambda: ingest_results.run(everything=True, recent=RESULTS_RECENT, by_size=True, lake=lake,
                                                   rests=RESULTS_RESTS), weekly=True),
        # Each company's sector, read in the same filings (two minutes). financials_export takes the last one there is
        Step("sectors_export", lambda: filed_sector.write(lake), weekly=True),
        Step("financials_export", lambda: financials.write(lake), weekly=True),
        # Two requests per company, every NSE equity (~2 h); pledge history builds from these snapshots.
        Step("shareholding", lambda: ingest_shareholding.run(everything=True, lake=lake, rests=SHAREHOLDING_RESTS),
             weekly=True),
        Step("holders_export", lambda: holders.write(lake), weekly=True),
        # Calls follow results by a week or two; only filings not yet saved are downloaded
        Step("transcripts", lambda: ingest_transcripts.run(lake=lake, rests=RESULTS_RESTS), weekly=True),
        Step("concalls_export", lambda: concalls.write(lake), weekly=True),
        # Reads the annual reports and the results again (a few minutes), nothing downloaded
        Step("business_export", lambda: business.write(lake, today=today), weekly=True),
        # Reads three years of filings, the annual reports, the calls and the file above (two minutes), so it comes after it
        Step("themes_export", lambda: themes.write(lake, today=today), weekly=True),
        # Only while the site shows prices at least 30 days old (STOCKSENSE_DELAYED_PRICES). Some are made from files written above
        *([Step("delayed_export", lambda: delayed.write(lake))] if get_settings().delayed_prices else []),
        # Off until the site is public (STOCKSENSE_PUBLISH_DATA). Last, so the bundle holds everything written above
        *([Step("data_publish", published.publish)] if get_settings().publish_data else []),
    ]


def run_steps(lake: Lake, steps: list[Step], weekly: bool, today: date | None = None) -> RunReport:
    today = today or date.today()
    t0 = time.monotonic()
    report = RunReport(started_at=datetime.now(timezone.utc).isoformat(timespec="seconds"))
    for step in steps:
        if step.weekly and not weekly:
            continue
        s0 = time.monotonic()
        try:
            step.run()
            report.steps.append({"step": step.name, "ok": True, "seconds": round(time.monotonic() - s0, 1)})
            log.info(f"engine: {step.name} done in {time.monotonic() - s0:.0f}s")
        except Exception as exc:  # one source failing mustn't stop the others
            report.steps.append({"step": step.name, "ok": False, "seconds": round(time.monotonic() - s0, 1),
                                 "error": f"{type(exc).__name__}: {exc}", "trace": traceback.format_exc(limit=3)})
            log.error(f"engine: {step.name} failed: {exc}")
    try:
        checks = lake_checks.check_all(lake, today)
        report.problems = {name: r["problems"] for name, r in checks.items()}
        report.notes = {name: r["notes"] for name, r in checks.items() if r.get("notes")}
        if "eod_prices" in lake.datasets():
            last = eod.check(lake).get("last_day")
            if last and (today - date.fromisoformat(last)).days > lake_checks.STALE_AFTER_DAYS:
                report.problems["eod_prices"] = [f"latest day {last} is stale"]
    except Exception as exc:
        report.problems = {"checks": [f"checks failed: {type(exc).__name__}: {exc}"]}
    report.seconds = round(time.monotonic() - t0, 1)
    with (lake.root / RUNS_FILE).open("a", encoding="utf-8") as f:
        f.write(json.dumps({"started_at": report.started_at, "seconds": report.seconds, "weekly": weekly,
                            "ok": report.ok, "steps": report.steps, "problems": report.problems,
                            "notes": report.notes}) + "\n")
    return report


def run(days: int = 10, weekly: bool = False, lake: Lake | None = None, today: date | None = None) -> int:
    """Returns the process exit code: 0 when every step worked and the checks are clean."""
    lake = lake or Lake.from_settings()
    today = today or date.today()
    report = run_steps(lake, default_steps(lake, days, today), weekly, today)
    failed = [s["step"] for s in report.steps if not s["ok"]]
    found = {k: v for k, v in report.problems.items() if v}
    log.info(f"engine: {'OK' if report.ok else 'NEEDS ATTENTION'} in {report.seconds:.0f}s"
             + (f"; failed: {', '.join(failed)}" if failed else "") + (f"; problems: {found}" if found else ""))
    for name, notes in report.notes.items():
        log.info(f"engine: note on {name}: {' | '.join(notes)}")
    return 0 if report.ok else 1
