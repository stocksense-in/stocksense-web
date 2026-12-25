"""
Insolvency letters job: the text of the letter behind each filing that may be about a company's insolvency.

    python -m stocksense ingest-insolvency-letters            # the last three years' that are missing, newest first
    python -m stocksense ingest-insolvency-letters --most 3000

NSE's short text for such a filing is often only the category's name, so insolvency.py reads the letter too
(insolvency_letters.py). A file is fetched once, one a second, and only the text of its first pages is kept, in
clean/insolvency_letters: attachment, symbol, filed, text, and `problem` when there was no text to keep (a scan, a dead
link, a zip). The PDFs stay on NSE's site, where each filing links to them. About five new ones on a usual day; the first
run fetches some thousands and takes an hour or more. A run stops at `most`, so the evening run never waits longer than that.
"""

from __future__ import annotations

import io
import time
from datetime import date, timedelta

import httpx
import pandas as pd

from .. import insolvency, insolvency_letters
from ..lake import Lake
from ..log import get_logger
from .ingest_results import Breaker, NseUnavailable
from .ingest_transcripts import HEADERS

log = get_logger(__name__)

DATASET = insolvency_letters.DATASET
COLUMNS = ["attachment", "symbol", "filed", "text", "problem"]
PAUSE_SECONDS = 1.0
MOST = 600          # files a run: ten minutes
KEEP_CHARS = 9000
SAVE_EVERY = 100


def read_pdf(data: bytes) -> tuple[str, str | None]:
    """(text of the first pages, None), or ("", why there is none)."""
    from pypdf import PdfReader

    if not data.startswith(b"%PDF-"):
        return "", "not a PDF"
    try:
        reader = PdfReader(io.BytesIO(data))
        text = "\n".join((page.extract_text() or "") for page in reader.pages[: insolvency_letters.PAGES])
    except Exception as exc:  # damaged or locked
        return "", f"unreadable: {type(exc).__name__}"
    text = insolvency_letters.flat(text)[:KEEP_CHARS]
    return (text, None) if len(text) >= 80 else ("", "scan")


def wanted(lake: Lake, today: date, held: pd.DataFrame) -> pd.DataFrame:
    """Filings of the last QUIET_DAYS that say something of a case, or come from a company with one, not fetched yet."""
    ann = insolvency.load(lake)
    if ann.empty:
        return ann
    ann = ann[pd.to_datetime(ann["broadcast_at"]) >= pd.Timestamp(today - timedelta(days=insolvency.QUIET_DAYS))]
    ann = ann[ann["attachment"].fillna("").str.startswith("http") & ~ann["attachment"].isin(set(held["attachment"]))]
    said = pd.Series([insolvency.signal_of(r.category, r.summary, r.company or "") for r in ann.itertuples()], index=ann.index, dtype=object)
    case = pd.Series([bool(insolvency.CATEGORY.match(c or "")) for c in ann["category"]], index=ann.index, dtype=bool) & (said != "other")
    ann = ann[case | ann["symbol"].isin(set(ann.loc[case, "symbol"])) | said.isin(("running", "admitted", "liquidation", "stay", "ended", "petition", "plan"))]
    return ann.sort_values("broadcast_at", ascending=False).drop_duplicates("attachment")


def run(lake: Lake | None = None, today: date | None = None, most: int = MOST, pause: float = PAUSE_SECONDS) -> int:
    lake = lake or Lake.from_settings()
    today = today or date.today()
    held = lake.query(f"select {', '.join(COLUMNS)} from {DATASET}") if DATASET in lake.datasets() else pd.DataFrame(columns=COLUMNS)
    todo = wanted(lake, today, held)
    rows, saved, breaker = [], 0, Breaker()

    def save() -> None:
        nonlocal held, rows, saved
        if rows:
            new = pd.DataFrame(rows, columns=COLUMNS)
            held = pd.concat([held, new], ignore_index=True) if len(held) else new
            held["filed"] = pd.to_datetime(held["filed"]).dt.date
            lake.write_table(held, DATASET)
            saved, rows = saved + len(rows), []

    try:
        with httpx.Client(headers=HEADERS, timeout=90, follow_redirects=True) as c:
            for r in todo.head(most).itertuples():
                try:
                    resp = c.get(r.attachment)
                    if resp.status_code == 404:
                        text, problem = "", "not found"
                    else:
                        resp.raise_for_status()
                        text, problem = read_pdf(resp.content)
                    breaker.ok()
                except httpx.HTTPError as exc:
                    breaker.fail(f"{DATASET}: {r.symbol} {r.attachment}", exc)
                    continue
                rows.append({"attachment": r.attachment, "symbol": r.symbol, "filed": pd.Timestamp(r.broadcast_at).normalize(), "text": text, "problem": problem})
                if len(rows) >= SAVE_EVERY:
                    save()
                time.sleep(pause)
    except NseUnavailable as exc:
        log.warning(f"{DATASET}: stopping, NSE is not responding ({exc}); a later run resumes")
    save()
    log.info(f"{DATASET}: {saved} letters read, {len(todo) - saved} left for a later run")
    return saved
