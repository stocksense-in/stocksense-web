"""
Upcoming IPOs from SEBI's register of red herring prospectuses, each scanned before it opens.

    python -m stocksense ipo-pipeline        # daily: newest register pages, new RHPs downloaded and scanned

A company files its red herring prospectus (RHP) with SEBI days to weeks before the issue opens,
and files a price-band addendum just before. Both are public on SEBI's register, so the IPO page
can list what is coming and what the prospectus checker found in each, from filings alone (the
publishable-layer audit's Change 4), without NSE's site API.

Steps, each cheap when nothing is new:
  1. The register's first pages (raw/sebi_offers_recent/<day>/listing.json).
  2. Companies whose RHP was filed in the last PIPELINE_DAYS, with any later price-band filing.
  3. Each new RHP downloaded once (raw/sebi_rhp_upcoming/<filing day>/<slug>.pdf) and its text
     extracted in this process, one at a time, so the job stays light.
  4. Scanned with rhp.RULES, written to data/ipo_pipeline.json for /ipos/pipeline.
"""

from __future__ import annotations

import gzip
import json
import re
import time
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

from .. import rhp
from ..config import DATA_DIR
from ..lake import Lake, write_atomic
from ..log import get_logger
from ..sources import sebi_offers
from . import ingest_rhp

log = get_logger(__name__)

SOURCE = "sebi_rhp_upcoming"
LISTING_SOURCE = "sebi_offers_recent"
EXPORT = DATA_DIR / "ipo_pipeline.json"
PIPELINE_DAYS = 45      # issues open within a few weeks of the RHP; older ones have listed or lapsed
REGISTER_PAGES = 2      # 25 filings a page: about two months at today's pace
PAUSE_SECONDS = 2.0     # between requests to SEBI
_PRICE_BAND = re.compile(r"price\s*band", re.I)


def fetch_register(c, pages: int | None = None, pause: float | None = None) -> list[dict]:
    """The newest filings: the register's first `pages` pages, or fewer when it holds less."""
    pages = REGISTER_PAGES if pages is None else pages
    pause = PAUSE_SECONDS if pause is None else pause
    rows: list[dict] = []
    for page in range(pages):
        got, total = ingest_rhp._listing_page(c, page, pause)
        rows += got
        if not got or (total and len(rows) >= total):
            break
        time.sleep(pause)
    return rows


def slug(key: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", key).strip("-")[:60] or "issue"


def recent(rows: list[dict], today: date, days: int = PIPELINE_DAYS) -> list[dict]:
    """[{key, company, filed, url, price_band, price_band_url}] newest first: each company's latest RHP
    filed in the window, and the latest price-band filing on or after it."""
    since = (today - timedelta(days=days)).isoformat()
    by_key: dict[str, dict] = {}
    bands: dict[str, dict] = {}
    for r in rows:
        if r["date"] < since:
            continue
        title = r["title"].replace("\ufffd", " - ")  # SEBI's dash sometimes arrives as U+FFFD
        company = sebi_offers.company_of(re.sub(r"\s*[-–:]?\s*(addendum|corrigendum).*$", "", title, flags=re.I))
        key = sebi_offers.name_key(company)
        if not key:
            continue
        if _PRICE_BAND.search(title):
            if key not in bands or r["date"] > bands[key]["date"]:
                bands[key] = r
        elif sebi_offers.is_prospectus(title):
            if key not in by_key or r["date"] > by_key[key]["filed"]:
                by_key[key] = {"key": key, "company": company.strip(" -–:"), "filed": r["date"], "url": r["url"]}
    out = []
    for key, item in by_key.items():
        band = bands.get(key)
        ok = band is not None and band["date"] >= item["filed"]
        out.append({**item, "price_band": band["date"] if ok else None, "price_band_url": band["url"] if ok else None})
    return sorted(out, key=lambda x: (x["filed"], x["company"]), reverse=True)


def pdf_path(lake: Lake, item: dict) -> Path:
    return lake.raw_dir(SOURCE, date.fromisoformat(item["filed"])) / f"{slug(item['key'])}.pdf"


def download(c, lake: Lake, items: list[dict], pause: float = PAUSE_SECONDS) -> int:
    """Each RHP once. A filing page without a PDF is noted and tried again only when the finder improves."""
    got = 0
    for item in items:
        path = pdf_path(lake, item)
        missing = path.with_suffix(".missing")
        if path.exists() or (missing.exists() and missing.read_text(encoding="utf-8").startswith(f"v{sebi_offers.PDF_FINDER} ")):
            continue
        try:
            page = c.get(item["url"])
            page.raise_for_status()
            url = sebi_offers.pdf_url(page.text)
            time.sleep(pause)
            if not url:
                missing.write_text(f"v{sebi_offers.PDF_FINDER} {item['url']}", encoding="utf-8")
                log.warning(f"{SOURCE}: {item['company']}: no PDF on {item['url']}")
                continue
            resp = ingest_rhp._get_whole(c, url, pause)
        except Exception as exc:  # SEBI hiccup: skip, tomorrow's run retries
            log.warning(f"{SOURCE}: {item['company']}: {exc}")
            time.sleep(pause)
            continue
        part = path.with_suffix(".part")
        part.write_bytes(resp.content)
        part.replace(path)
        got += 1
        log.info(f"{SOURCE}: {item['company']} — {len(resp.content) / 1e6:.1f} MB")
        time.sleep(pause)
    return got


def pages_of(lake: Lake, item: dict) -> list[str] | None:
    """The RHP's page text, extracted on first use; None when not downloaded or unreadable."""
    pdf = pdf_path(lake, item)
    pages_file = ingest_rhp._pages_file(pdf)
    if not pages_file.exists():
        if not pdf.exists() or pdf.with_suffix(".error").exists():
            return None
        _, n, error = ingest_rhp._extract(str(pdf))
        if error:
            log.warning(f"{SOURCE}: {item['company']}: {error}")
            return None
        log.info(f"{SOURCE}: {item['company']} — {n} pages")
    with gzip.open(pages_file, "rt", encoding="utf-8") as f:
        return json.load(f)


_ISSUE = r"(?:bid\s*/?\s*)?(?:issue|offer)"
_COVER_DATE = r"\W{0,12}(?:\(\d\)\W{0,6})*(?:\w+day\W{1,3})?([a-z]{3,9}\s+\d{1,2}\s*,?\s*\d{4})"
_OPENS = re.compile(rf"{_ISSUE}\s+open(?:s|ed)\s+on{_COVER_DATE}", re.I)
_CLOSES = re.compile(rf"{_ISSUE}\s+close(?:s|d)\s+on{_COVER_DATE}", re.I)
COVER_PAGES = 5


def _cover_date(match: re.Match | None) -> date | None:
    if match is None:
        return None
    try:
        return datetime.strptime(re.sub(r"[\s,]+", " ", match.group(1)).title(), "%B %d %Y").date()
    except ValueError:
        return None


def issue_dates(pages: list[str] | None) -> tuple[str | None, str | None]:
    """(opens, closes) as printed on the prospectus's first pages, or (None, None) unless both read cleanly."""
    text = " ".join(" ".join(p.split()) for p in (pages or [])[:COVER_PAGES])
    opens, closes = _cover_date(_OPENS.search(text)), _cover_date(_CLOSES.search(text))
    if opens is None or closes is None or not opens <= closes <= opens + timedelta(days=15):
        return None, None
    return opens.isoformat(), closes.isoformat()


def scanned(item: dict, pages: list[str] | None) -> dict:
    out = {k: item[k] for k in ("company", "filed", "url", "price_band", "price_band_url")}
    out["opens"], out["closes"] = issue_dates(pages)
    if not pages:
        return {**out, "pages": 0, "flags": [], "clear": 0, "low": 0}
    result = rhp.scan_pages(pages)
    flags = [{"id": f.id, "title": f.title, "severity": f.severity, "summary": f.summary,
              "track_record": f.track_record}
             for f in result.findings if f.severity in (rhp.HIGH, rhp.MEDIUM)]
    flags.sort(key=lambda f: rhp._ORDER[f["severity"]])
    minor = [{"id": f.id, "summary": f.summary} for f in result.findings if f.severity == rhp.LOW]
    return {**out, "pages": result.pages, "flags": flags, "clear": len(result.clear), "low": len(minor),
            "minor": minor, "clear_ids": [c["id"] for c in result.clear], "unread_ids": [c["id"] for c in result.unread],
            "notes": {c["id"]: c["note"] for c in result.clear if c.get("note")}}


def export(issues: list[dict], output: Path | None = None, now: datetime | None = None) -> dict:
    output = output or EXPORT
    doc = {"generated": (now or datetime.now(timezone.utc)).isoformat(timespec="seconds"),
           "window_days": PIPELINE_DAYS,
           "source": "Red herring prospectuses on SEBI's register, scanned with StockSense's prospectus checker",
           "issues": issues}
    output.parent.mkdir(parents=True, exist_ok=True)
    write_atomic(output, json.dumps(doc, separators=(",", ":"), ensure_ascii=False).encode("utf-8"))
    return doc


def run(lake: Lake | None = None, today: date | None = None, download_new: bool = True, client=None) -> dict:
    lake = lake or Lake.from_settings()
    today = today or date.today()
    c = client or sebi_offers.client()
    rows = fetch_register(c)
    write_atomic(lake.raw_dir(LISTING_SOURCE, today) / "listing.json", json.dumps(rows, ensure_ascii=False).encode("utf-8"))
    items = recent(rows, today)
    if download_new:
        download(c, lake, items)
    issues = [scanned(item, pages_of(lake, item)) for item in items]
    doc = export(issues)
    log.info(f"ipo_pipeline: {len(issues)} RHPs in the last {PIPELINE_DAYS} days, "
             f"{sum(1 for i in issues if i['pages'])} scanned")
    return doc
