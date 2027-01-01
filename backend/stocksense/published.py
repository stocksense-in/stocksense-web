"""
How the data files reach a deployed API.

The engine PC rewrites backend/data/*.json every evening, but only there; the copies in git, and so in any
image built from it, are weeks old. `publish` packs the files into one zip (about 7 MB) and puts it, with a
small manifest, on a GitHub release that is overwritten each day. A deployed API with STOCKSENSE_DATA_URL
set reads the manifest at the start and every half hour, and takes the zip when it has changed:

    python -m stocksense data-publish            # what would be published, and anything too old
    python -m stocksense data-publish --apply    # upload it with the gh command line

Why a release: docs/launch-checklist.md. Nothing here runs unless it is switched on.
"""

from __future__ import annotations

import hashlib
import io
import json
import subprocess
import tempfile
import threading
import zipfile
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from typing import Callable

import httpx

from . import delayed, own_data
from .config import DATA_DIR, get_settings
from .files import write_atomic
from .log import get_logger

log = get_logger(__name__)

BUNDLE, MANIFEST = "stocksense-data.zip", "manifest.json"
REPO, RELEASE = "stocksense-in/stocksense-web", "data"
CHECK_SECONDS = 30 * 60
MAX_BUNDLE_BYTES, MAX_FILE_BYTES = 60 * 1024 * 1024, 80 * 1024 * 1024

DAILY, WEEKLY, SELDOM = 6, 16, None  # days a file may be old: a long weekend, a missed week, or it changes by hand
FILES: dict[str, int | None] = {
    "alerts.json": DAILY, "calendar.json": DAILY, "charts.json": DAILY, "etfs.json": DAILY, "events.json": DAILY,
    "extra_watch.json": DAILY, "insolvency.json": DAILY,
    "ipo_pipeline.json": DAILY, "ipo_record.json": DAILY, "mf.json": DAILY, "old_symbols.json": DAILY, "share_actions.json": DAILY, "share_names.json": DAILY, "sme.json": DAILY, "trading.json": DAILY,
    "business.json": WEEKLY, "concalls.json": WEEKLY, "crash_replay.json": WEEKLY, "dividends.json": WEEKLY, "economy.json": WEEKLY,
    "financials.json": WEEKLY, "geo_analogues.json": WEEKLY, "holders.json": WEEKLY, "promoters.json": WEEKLY,
    "sip_history.json": WEEKLY,
    "themes.json": WEEKLY, "valuation_context.json": WEEKLY,
    "earnings.json": WEEKLY, "ipo_prospectus.json": SELDOM, "rhp_evidence.json": SELDOM, "snapshot.json": SELDOM,
}


# With delayed prices on, the files with prices in them are left out and their twins go up instead (stocksense/delayed.py).
DELAYED_FILES = tuple(f"{delayed.FOLDER}/{name}" for name in (*delayed.TWINS, delayed.PRICES))


def bundled(delayed_prices: bool | None = None) -> tuple[str, ...]:
    on = get_settings().delayed_prices if delayed_prices is None else delayed_prices
    return (*(n for n in FILES if n not in delayed.PRICED), *DELAYED_FILES) if on else tuple(FILES)


def date_of(doc: dict | None) -> str | None:
    """The day a file's data runs to, or the day it was made when it doesn't say."""
    for key in ("as_of", "generated_at", "generated"):
        value = (doc or {}).get(key)
        if isinstance(value, str) and len(value) >= 10:
            return value[:10]
    return None


def too_old(dates: dict[str, str | None], today: date, delayed_prices: bool = False) -> list[str]:
    """Files that should have been rewritten by now, or are missing."""
    late = [f"{delayed.FOLDER}/{delayed.PRICES}"] if delayed_prices and delayed.is_late(dates.get(f"{delayed.FOLDER}/{delayed.PRICES}")) else []
    return late + [name for name, limit in FILES.items()
            if not (delayed_prices and name in delayed.PRICED) and limit is not None and (dates.get(name) is None or date.fromisoformat(dates[name]) < today - timedelta(days=limit))]


# ── the engine's side ────────────────────────────────────────────────────────


def pack(folder: Path = DATA_DIR, delayed_prices: bool | None = None) -> tuple[bytes, dict]:
    """(zip, manifest). Refuses to pack a file that isn't whole JSON. The release is public: with delayed prices on, nothing newer
    goes in, and with STOCKSENSE_NO_YAHOO on, the parts of a file that rest on Yahoo's prices stay out."""
    out, dates = io.BytesIO(), {}
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as z:
        for name in bundled(delayed_prices):
            path = folder / name
            if path.exists():
                raw = path.read_bytes()
                doc = json.loads(raw)
                if name in DELAYED_FILES and not delayed.old_enough(doc):
                    raise ValueError(f"{name} holds prices that are too new to publish")
                dates[name] = date_of(doc)
                if name.endswith("geo_analogues.json") and get_settings().no_yahoo:
                    raw = json.dumps(own_data.analogues(doc), ensure_ascii=False).encode()
                z.writestr(name, raw)
    data = out.getvalue()
    return data, {"sha256": hashlib.sha256(data).hexdigest(), "bytes": len(data), "files": dates,
                  "made_at": datetime.now(timezone.utc).isoformat(timespec="seconds")}


def publish(folder: Path = DATA_DIR, run=subprocess.run) -> dict:
    """Upload today's files. The zip goes first: a reader that sees the old manifest beside it finds that they
    don't match, and waits for its next look."""
    data, manifest = pack(folder)
    with tempfile.TemporaryDirectory() as tmp:
        bundle, listing = Path(tmp) / BUNDLE, Path(tmp) / MANIFEST
        bundle.write_bytes(data)
        listing.write_text(json.dumps(manifest, indent=1), encoding="utf-8")
        for path in (bundle, listing):
            run(["gh", "release", "upload", RELEASE, str(path), "--clobber", "-R", REPO], check=True, stdin=subprocess.DEVNULL)
    return manifest


# ── the deployed API's side ──────────────────────────────────────────────────


def fetch(base_url: str, folder: Path = DATA_DIR, have: str | None = None, client: httpx.Client | None = None) -> str | None:
    """
    Bring `folder` up to date from `base_url`; returns the hash of the bundle it now holds. A file replaces the
    one here only if it is whole JSON and not older, so neither a broken upload nor an old one can undo a deploy.
    """
    with client or httpx.Client(timeout=30, follow_redirects=True) as http:
        manifest = http.get(f"{base_url}/{MANIFEST}").raise_for_status().json()
        if manifest["sha256"] == have:
            return have
        if manifest["bytes"] > MAX_BUNDLE_BYTES:
            raise ValueError(f"the bundle says it is {manifest['bytes']} bytes")
        data = http.get(f"{base_url}/{BUNDLE}").raise_for_status().content
    if hashlib.sha256(data).hexdigest() != manifest["sha256"]:
        raise ValueError("the bundle doesn't match its manifest; it may be being replaced")
    taken = []
    with zipfile.ZipFile(io.BytesIO(data)) as z:
        for info in z.infolist():
            if info.filename not in (*FILES, *DELAYED_FILES) or info.file_size > MAX_FILE_BYTES:
                continue
            raw, path = z.read(info), folder / info.filename
            new = json.loads(raw)
            try:
                old = date_of(json.loads(path.read_text(encoding="utf-8")))
            except (OSError, ValueError):
                old = None
            if old and (date_of(new) or "") < old:
                continue
            path.parent.mkdir(exist_ok=True)
            write_atomic(path, raw)
            taken.append(info.filename)
    log.info(f"Data files of {manifest.get('made_at')}: {len(taken)} brought up to date")
    return manifest["sha256"]


def keep_current(base_url: str, stop: threading.Event, folder: Path = DATA_DIR, every: float = CHECK_SECONDS, changed: Callable[[], None] = lambda: None) -> None:
    """Runs in a thread for as long as the API does. A failed look leaves the files as they are. `changed` is called when new ones are in place."""
    have = None
    while not stop.is_set():
        try:
            had, have = have, fetch(base_url.rstrip("/"), folder, have)
            if have != had:
                changed()
        except Exception as exc:  # noqa: BLE001 — the files here are still good
            log.warning(f"Couldn't fetch the data files: {type(exc).__name__}: {exc}")
        stop.wait(every)
