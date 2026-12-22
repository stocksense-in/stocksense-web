"""
Mutual-fund NAVs from AMFI into the lake: every scheme's NAV once a week going back years, every
day from now on, and a scheme master.

    python -m stocksense ingest-mf                       # today's NAVs, recent weeks, the 1/3/5-year anchors
    python -m stocksense ingest-mf --backfill-years 10   # one day a week back 10 years (~520 requests, resumable)
    python -m stocksense ingest-mf --build-only --rebuild

1. Download, one request at a time with a pause (sources/amfi.py), gzipped as fetched:
   - raw/amfi_nav/<day>/NAVAll.txt.gz: today's file, under the day its NAVs are for.
   - raw/amfi_nav/<day>/history.txt.gz: the NAV history report for one past day. One day per week
     (the week's last trading day: Friday, else the day before, ...), and the days exactly 1, 3 and 5
     years before the latest NAV, so point-to-point returns use the same dates as factsheets.
     Liquid and overnight funds publish a NAV every calendar day, so a holiday's file isn't empty: a
     day with no equity NAVs is a holiday, kept with a `not_a_trading_day` marker so it isn't asked again.
   - raw/amfi_schemes/<day>/schemes.csv.gz: AMFI's scheme master (launch date, minimum investment),
     refreshed weekly.
2. Build:
   - clean/mf_nav/date=<day>/: code, nav for every scheme with a NAV that day.
   - clean/mf_schemes/data.parquet: one row per scheme code, as AMFI last described it: name, AMC,
     structure (open/close/interval), SEBI category and group (amfi.category_of), plan (direct/regular),
     option (growth/idcw/bonus), ISINs, whether it is a side pocket or unclaimed-money plan (special),
     the last day it appeared (last_seen), and from the scheme master its launch date and minimum investment.
"""

from __future__ import annotations

import gzip
import re
import time
from collections.abc import Callable
from datetime import date, timedelta
from pathlib import Path

import httpx
import pandas as pd

from ..lake import Lake, write_atomic
from ..log import get_logger
from ..sources import amfi

log = get_logger(__name__)

SOURCE = "amfi_nav"
SCHEMES_SOURCE = "amfi_schemes"
DATASET = "mf_nav"
MASTER = "mf_schemes"
NAVALL_FILE = "NAVAll.txt.gz"
HISTORY_FILE = "history.txt.gz"
SCHEMES_FILE = "schemes.csv.gz"
HOLIDAY = "not_a_trading_day"
PAUSE_SECONDS = 2.0          # between requests to AMFI
RECENT_WEEKS = 6             # the daily run fills any of these weeks it is missing
ANCHOR_YEARS = (1, 3, 5)
SCHEMES_EVERY_DAYS = 7
SETTLE_DAYS = 3              # a day this old with no equity NAVs is a holiday, not "not published yet"
MIN_EQUITY_ROWS = 100        # equity NAVs on a trading day: ~1,100 in 2016, ~2,400 now
WEEKDAYS_BACK = 5            # Friday, then Thursday ... Monday
TRIES = 3


def _fetch(client: httpx.Client, url: str, pause: float, sleep: Callable[[float], None]) -> bytes:
    """GET with a few tries on network errors and 5xx; always pauses after the request."""
    for attempt in range(1, TRIES + 1):
        try:
            resp = client.get(url)
            if resp.status_code < 500:
                resp.raise_for_status()
                return resp.content
            error: Exception = httpx.HTTPStatusError(f"{resp.status_code}", request=resp.request, response=resp)
        except httpx.TransportError as exc:
            error = exc
        finally:
            sleep(pause)
        if attempt == TRIES:
            raise error
        sleep(max(pause, 1.0) * 5 * attempt)
    raise RuntimeError("unreachable")


def _read(path: Path) -> str:
    return amfi.decode(gzip.decompress(path.read_bytes()))


def _save(path: Path, data: bytes) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    write_atomic(path, gzip.compress(data, compresslevel=6))


def equity_rows(rows: list[dict]) -> int:
    return sum(1 for r in rows if r["category_raw"] and "equity" in r["category_raw"].lower())


def nav_day(rows: list[dict]) -> date | None:
    """The day a NAVAll file is for: the most common date among its equity NAVs (liquid funds also
    list the coming weekend's NAVs, and funds that missed a day keep an older date)."""
    days = pd.Series([r["date"] for r in rows if r["category_raw"] and "equity" in r["category_raw"].lower()])
    if len(days) < MIN_EQUITY_ROWS:
        return None
    counts = days.value_counts()
    return max(counts[counts == counts.max()].index)  # a tie goes to the later day


def _day_dir(lake: Lake, day: date) -> Path:
    return lake.raw / SOURCE / day.isoformat()


def day_state(lake: Lake, day: date) -> str | None:
    """trading / holiday from what is on disk, None if the day hasn't been fetched."""
    folder = _day_dir(lake, day)
    if (folder / HOLIDAY).exists():
        return "holiday"
    if (folder / HISTORY_FILE).exists() or (folder / NAVALL_FILE).exists():
        return "trading"
    return None


def fetch_day(client, lake: Lake, day: date, today: date, pause: float, sleep=time.sleep) -> str:
    """trading, holiday or pending (no equity NAVs yet, too recent to call it a holiday)."""
    state = day_state(lake, day)
    if state:
        return state
    data = _fetch(client, amfi.history_url(day), pause, sleep)
    rows = amfi.parse_nav(amfi.decode(data))
    folder = _day_dir(lake, day)
    if equity_rows(rows) >= MIN_EQUITY_ROWS:
        _save(folder / HISTORY_FILE, data)
        return "trading"
    if (today - day).days < SETTLE_DAYS:
        return "pending"
    _save(folder / HISTORY_FILE, data)
    (folder / HOLIDAY).touch()
    return "holiday"


def fridays(end: date, weeks: int) -> list[date]:
    """The last `weeks` Fridays on or before `end`, newest first."""
    last = end - timedelta(days=(end.weekday() - 4) % 7)
    return [last - timedelta(weeks=i) for i in range(weeks)]


def fill_week(client, lake: Lake, friday: date, today: date, pause: float, sleep=time.sleep) -> date | None:
    """The week's last trading day, fetching days from Friday back until one has equity NAVs."""
    for back in range(WEEKDAYS_BACK):
        day = friday - timedelta(days=back)
        if day >= today:
            continue  # today's NAVs come from NAVAll
        state = fetch_day(client, lake, day, today, pause, sleep)
        if state == "trading":
            return day
        if state == "pending":
            return None
    return None


def years_before(day: date, years: int) -> date:
    try:
        return day.replace(year=day.year - years)
    except ValueError:  # 29 Feb
        return day.replace(year=day.year - years, day=28)


def fill_anchor(client, lake: Lake, day: date, today: date, pause: float, sleep=time.sleep) -> date | None:
    """The last trading day on or before `day` (a week at most), as a factsheet return would use."""
    for back in range(7):
        d = day - timedelta(days=back)
        if fetch_day(client, lake, d, today, pause, sleep) == "trading":
            return d
    return None


def fetch_navall(client, lake: Lake, pause: float, sleep=time.sleep) -> date | None:
    data = _fetch(client, amfi.NAV_ALL, pause, sleep)
    day = nav_day(amfi.parse_nav(amfi.decode(data)))
    if day is None:
        log.warning("amfi: NAVAll.txt has no equity NAVs; not saved")
        return None
    _save(_day_dir(lake, day) / NAVALL_FILE, data)  # a later fetch for the same day replaces it
    return day


def latest_schemes_file(lake: Lake) -> Path | None:
    files = sorted((lake.raw / SCHEMES_SOURCE).glob(f"*/{SCHEMES_FILE}"))
    return files[-1] if files else None


def full_names(lake: Lake) -> dict[int, str]:
    """AMFI's full plan names by code, from the latest scheme master fetched; empty before the first."""
    schemes = latest_schemes_file(lake)
    return amfi.parse_full_names(_read(schemes)) if schemes else {}


def fetch_schemes(client, lake: Lake, today: date, pause: float, sleep=time.sleep) -> bool:
    last = latest_schemes_file(lake)
    if last and (today - date.fromisoformat(last.parent.name)).days < SCHEMES_EVERY_DAYS:
        return False
    _save(lake.raw_dir(SCHEMES_SOURCE, today) / SCHEMES_FILE, _fetch(client, amfi.SCHEME_DATA, pause, sleep))
    return True


# ── build ────────────────────────────────────────────────────────────────────

def _clean_name(name: str, plan_raw: str | None) -> str:
    """The fund's name without the plan and option older rows carry in it."""
    if plan_raw:
        return name
    return re.split(r"\s*[-–(]?\s*\b(?:direct|regular)\b", name, maxsplit=1, flags=re.I)[0].strip(" -–(") or name


def describe(info: pd.DataFrame) -> pd.DataFrame:
    """Derived master columns from AMFI's own: category, group, plan, option, special."""
    def text(col: str) -> list:  # missing values come back from Parquet as NaN
        return [v if isinstance(v, str) else None for v in info[col]]

    name, plan_raw, option_raw = [n or "" for n in text("name")], text("plan_raw"), text("option_raw")
    cats = [amfi.category_of(c, n) for c, n in zip(text("category_raw"), name)]
    out = info.copy()
    out["group"] = [c[0] if c else None for c in cats]
    out["category"] = [c[1] if c else None for c in cats]
    out["plan"] = [amfi.plan_of(p, n) for p, n in zip(plan_raw, name)]
    out["option"] = [amfi.option_of(o, n) for o, n in zip(option_raw, name)]
    out["special"] = [amfi.is_special(n, o) for n, o in zip(name, option_raw)]
    out["fund"] = [_clean_name(n, p) for n, p in zip(name, plan_raw)]
    return out


INFO_COLUMNS = ["code", "name", "amc", "structure", "category_raw", "plan_raw", "option_raw",
                "isin_growth", "isin_reinvest", "last_seen"]


LATE_DAYS = 7  # NAVAll keeps a fund's last NAV when it hasn't published that day's yet


def _day_rows(folder: Path) -> tuple[dict[int, float], dict[date, dict[int, float]], list[dict]]:
    """NAVs dated the folder's day (code -> nav); NAVAll's NAVs for the days before it, from funds
    that publish a day late (FoFs, funds holding foreign shares); and every row for the master."""
    day = date.fromisoformat(folder.name)
    navs, late, rows = {}, {}, []
    for name in (HISTORY_FILE, NAVALL_FILE):  # NAVAll last: the newer fetch wins
        path = folder / name
        if not path.exists():
            continue
        parsed = amfi.parse_nav(_read(path))
        rows += parsed
        for r in parsed:
            if r["date"] == day:
                navs[r["code"]] = r["nav"]
            elif name == NAVALL_FILE and day - timedelta(days=LATE_DAYS) <= r["date"] < day:
                late.setdefault(r["date"], {})[r["code"]] = r["nav"]
    return navs, late, rows


def _frame(navs: dict[int, float]) -> pd.DataFrame:
    return pd.DataFrame({"code": list(navs), "nav": list(navs.values())}).astype({"code": "int32", "nav": "float64"})


def _add_late(lake: Lake, day: date, navs: dict[int, float]) -> None:
    """Add late NAVs to that day's partition, keeping any NAV it already has."""
    target = lake.partition_path(DATASET, day)
    if target.exists():
        have = pd.read_parquet(target)
        navs = {c: v for c, v in navs.items() if c not in set(have["code"].tolist())}
        if not navs:
            return
        df = pd.concat([have, _frame(navs)], ignore_index=True)
    else:
        df = _frame(navs)
    lake.write_parquet(df, DATASET, day=day, refresh=False)


def build(lake: Lake, rebuild: bool = False) -> int:
    """Parse new or changed day folders into clean/mf_nav and update the master. Returns days written."""
    root = lake.raw / SOURCE
    folders = sorted(p for p in root.iterdir() if p.is_dir()) if root.exists() else []
    written, info = 0, {}  # code -> its latest row (folders run oldest first)
    for folder in folders:
        if (folder / HOLIDAY).exists():
            continue
        raws = [folder / f for f in (HISTORY_FILE, NAVALL_FILE) if (folder / f).exists()]
        if not raws:
            continue
        target = lake.partition_path(DATASET, folder.name)
        if not rebuild and target.exists() and target.stat().st_mtime >= max(p.stat().st_mtime for p in raws):
            continue
        navs, late, rows = _day_rows(folder)
        if not navs:
            continue
        lake.write_parquet(_frame(navs), DATASET, day=folder.name, refresh=False)
        for day, more in late.items():
            _add_late(lake, day, more)
        for r in rows:
            if r["code"] not in info or info[r["code"]]["date"] <= r["date"]:
                info[r["code"]] = r
        written += 1
        if written % 100 == 0:
            log.info(f"{DATASET}: built {written} days (up to {folder.name})")
    if written:
        update_master(lake, list(info.values()), rebuild=rebuild)
    lake.refresh_catalog()
    log.info(f"{DATASET}: built {written} day(s)")
    return written


def update_master(lake: Lake, rows: list[dict], rebuild: bool = False) -> pd.DataFrame:
    new = pd.DataFrame(rows).rename(columns={"date": "last_seen"})
    new = new[[c for c in INFO_COLUMNS if c in new.columns]]
    old_path = lake.clean / MASTER / "data.parquet"
    if old_path.exists() and not rebuild:
        old = pd.read_parquet(old_path)[INFO_COLUMNS]
        new = pd.concat([old, new], ignore_index=True)
    new["last_seen"] = pd.to_datetime(new["last_seen"]).dt.date
    info = new.sort_values("last_seen", kind="stable").drop_duplicates("code", keep="last")
    master = describe(info.reset_index(drop=True))
    schemes = latest_schemes_file(lake)
    if schemes is not None:
        extra = pd.DataFrame(amfi.parse_scheme_data(_read(schemes)))
        if not extra.empty:
            master = master.merge(extra.drop_duplicates("code"), on="code", how="left")
    for col in ("amc_company", "min_investment", "launched"):
        if col not in master.columns:
            master[col] = None
    master = master.sort_values("code").reset_index(drop=True)
    lake.write_table(master, MASTER, refresh=False)
    return master


# ── run ──────────────────────────────────────────────────────────────────────

def run(lake: Lake | None = None, today: date | None = None, backfill_years: int | None = None, *,
        build_only: bool = False, rebuild: bool = False, client: httpx.Client | None = None,
        pause: float | None = None, sleep: Callable[[float], None] = time.sleep) -> dict:
    """Fetch what is missing, then build. Returns counts for the log."""
    lake = lake or Lake.from_settings()
    today = today or date.today()
    pause = PAUSE_SECONDS if pause is None else pause
    stats = {"latest": None, "weeks": 0, "weeks_missing": 0, "anchors": 0, "schemes_file": False, "failed": 0}
    if not build_only:
        own = client is None
        client = client or httpx.Client(headers=amfi.HEADERS, follow_redirects=True, timeout=120)
        try:
            latest = fetch_navall(client, lake, pause, sleep)
            stats["latest"] = latest and latest.isoformat()
            stats["schemes_file"] = fetch_schemes(client, lake, today, pause, sleep)
            weeks = RECENT_WEEKS if backfill_years is None else backfill_years * 52 + 1
            for i, friday in enumerate(fridays(today - timedelta(days=1), weeks), 1):
                try:
                    got = fill_week(client, lake, friday, today, pause, sleep)
                except httpx.HTTPError as exc:
                    log.warning(f"amfi: week of {friday} failed: {exc}")
                    stats["failed"] += 1
                    continue
                stats["weeks" if got else "weeks_missing"] += 1
                if i % 50 == 0:
                    log.info(f"amfi: {i}/{weeks} weeks checked (back to {friday})")
            # The days 1/3/5 years before the latest NAV, and before the day before it (the latest NAV
            # of funds that publish a day late); after the first run the second set is already on disk.
            base = latest or today - timedelta(days=1)
            for end in (base, base - timedelta(days=1)):
                for years in ANCHOR_YEARS:
                    if fill_anchor(client, lake, years_before(end, years), today, pause, sleep):
                        stats["anchors"] += 1
        finally:
            if own:
                client.close()
    stats["built"] = build(lake, rebuild=rebuild)
    log.info(f"amfi: {stats}")
    return stats
