"""
Annual reports (M3.5) — the reports companies file with NSE each year under SEBI's LODR Reg. 34.

    python -m stocksense ingest-annual-reports --top 500          # latest report of the 500 largest
    python -m stocksense ingest-annual-reports --symbols TCS --years 3

  1. List each company's reports (www.nseindia.com/api/annual-reports): one row per financial
     year, with the file on NSE's archive, a PDF or a ZIP of PDFs. One request a second.
  2. Download the latest `years` reports once. A ZIP is opened in memory and each PDF in it is
     saved as its own part; nothing else in it is kept. Files go to
     raw/nse_annual_reports/<year end>/<SYMBOL>_<from>_<to>[-<part>].pdf, each with a .json
     beside it saying where it came from.
  3. Extract each page's text once, in parallel (the transcripts job's worker).
  4. Rebuild clean/annual_reports: one row per PDF with its year, pages and words.

Only the companies' own filings are used; the text stays in the lake for search.
"""

from __future__ import annotations

import io
import json
import re
import time
import zipfile
from datetime import date
from pathlib import Path, PurePosixPath

import httpx
import pandas as pd

from ..lake import Lake, write_atomic
from ..log import get_logger
from ..sources.nse_ipo import _HEADERS as API_HEADERS
from ..sources.nse_ipo import BASE
from . import ingest_transcripts
from .ingest_results import Breaker, NseUnavailable

log = get_logger(__name__)

SOURCE = "nse_annual_reports"
LIST_URL = BASE + "/api/annual-reports?index=equities&symbol={symbol}"
PAUSE_SECONDS = 1.0
REST_SECONDS = 15 * 60
YEARS = 1
MAX_PDF_BYTES = 200 * 1024 * 1024  # the largest reports run to ~60 MB; anything bigger in a ZIP is refused


def latest(reports: list[dict], years: int = YEARS) -> list[dict]:
    """The latest `years` financial years' reports, newest first; one per year (the last filed)."""
    by_year: dict[tuple[str, str], dict] = {}
    for r in reports:
        if not (str(r.get("fromYr", "")).isdigit() and str(r.get("toYr", "")).isdigit() and r.get("fileName")):
            continue
        key = (r["fromYr"], r["toYr"])
        by_year[key] = by_year.get(key) or r  # NSE lists the latest filing first
    return [by_year[k] for k in sorted(by_year, key=lambda k: (int(k[1]), int(k[0])), reverse=True)[:years]]


def year_end(report: dict) -> date:
    return date(int(report["toYr"]), 3, 31)


def stem(symbol: str, report: dict) -> str:
    return f"{symbol}_{report['fromYr']}_{report['toYr']}"


def pdfs_in(data: bytes) -> list[tuple[str, bytes]]:
    """(name, bytes) of each PDF a download holds: itself, or the PDFs in a ZIP, read in memory
    (no member is written under its own name, so a crafted path can't escape the folder)."""
    if data.startswith(b"%PDF-"):
        return [("", data)]
    if not data.startswith(b"PK"):
        return []
    out = []
    with zipfile.ZipFile(io.BytesIO(data)) as z:
        for info in sorted(z.infolist(), key=lambda i: i.filename):
            if info.is_dir() or not info.filename.lower().endswith(".pdf") or info.file_size > MAX_PDF_BYTES:
                continue
            body = z.read(info)
            if body.startswith(b"%PDF-"):
                out.append((PurePosixPath(info.filename).name, body))
    return out


def list_reports(c, symbol: str) -> list[dict]:
    resp = c.get(LIST_URL.format(symbol=symbol))
    resp.raise_for_status()
    body = resp.json()
    return body.get("data", []) if isinstance(body, dict) else body


def _have(lake: Lake, symbol: str, report: dict) -> bool:
    folder = lake.raw / SOURCE / year_end(report).isoformat()
    name = stem(symbol, report)
    return folder.is_dir() and (any(folder.glob(f"{name}.*")) or any(folder.glob(f"{name}-*.pdf")))


def _save(lake: Lake, symbol: str, report: dict, data: bytes) -> int:
    folder, name = lake.raw_dir(SOURCE, year_end(report)), stem(symbol, report)
    try:
        parts = pdfs_in(data)
    except zipfile.BadZipFile:
        parts = []
    if not parts:
        (folder / f"{name}.missing").write_text(f"no PDF in {report['fileName']}", encoding="utf-8")
        return 0
    for n, (member, body) in enumerate(parts, 1):
        path = folder / (f"{name}.pdf" if len(parts) == 1 else f"{name}-{n}.pdf")
        meta = {"symbol": symbol, "company": report.get("companyName"), "from_yr": report["fromYr"],
                "to_yr": report["toYr"], "url": report["fileName"], "member": member,
                "filed": report.get("disseminationDateTime") or report.get("broadcast_dttm")}
        write_atomic(path.with_suffix(".json"), json.dumps(meta))
        write_atomic(path, body)
    return len(parts)


def download(lake: Lake, symbols: list[str], years: int = YEARS, pause: float = PAUSE_SECONDS, rests: int = 0,
             rest_seconds: float = REST_SECONDS) -> int:
    """List and fetch each company's latest reports not yet saved. Returns PDFs saved."""
    got, position = 0, 0
    while True:
        breaker = Breaker()
        try:
            with httpx.Client(headers=API_HEADERS, timeout=180, follow_redirects=True) as c:
                while position < len(symbols):
                    symbol = symbols[position]
                    position += 1
                    got += _company(c, lake, symbol, years, pause, breaker)
                    if position % 50 == 0:
                        log.info(f"{SOURCE}: {position} of {len(symbols)} companies, {got} PDFs saved")
            return got
        except NseUnavailable as exc:
            if rests <= 0:
                log.warning(f"{SOURCE}: stopping — NSE is not responding ({exc}); a later run resumes")
                return got
            rests -= 1
            log.warning(f"{SOURCE}: NSE is not responding ({exc}); resting {rest_seconds / 60:.0f} min ({rests} left)")
            time.sleep(rest_seconds)


def _company(c, lake: Lake, symbol: str, years: int, pause: float, breaker: Breaker) -> int:
    try:
        reports = latest(list_reports(c, symbol), years)
        breaker.ok()
    except Exception as exc:
        breaker.fail(f"{SOURCE}: {symbol} list", exc)
        return 0
    time.sleep(pause)
    got = 0
    for report in reports:
        if _have(lake, symbol, report):
            continue
        try:
            resp = c.get(report["fileName"])
            resp.raise_for_status()
            breaker.ok()
        except Exception as exc:
            if isinstance(exc, httpx.HTTPStatusError) and exc.response.status_code == 404:
                folder = lake.raw_dir(SOURCE, year_end(report))
                (folder / f"{stem(symbol, report)}.missing").write_text(report["fileName"], encoding="utf-8")
            breaker.fail(f"{SOURCE}: {symbol} {report['fromYr']}-{report['toYr']}", exc)
            continue
        got += _save(lake, symbol, report, resp.content)
        time.sleep(pause)
    return got


def build(lake: Lake) -> pd.DataFrame:
    """Rebuild clean/annual_reports from every extracted report."""
    rows = []
    for path in sorted((lake.raw / SOURCE).glob("*/*.pages.json.gz")):
        name = path.name[: -len(".pages.json.gz")]
        try:
            pages = ingest_transcripts.load_pages(path)
            meta = json.loads(path.with_name(name + ".json").read_text(encoding="utf-8"))
        except (OSError, ValueError) as exc:
            log.warning(f"{SOURCE}: could not read {path}: {exc}")
            continue
        part = int(m.group(1)) if (m := re.search(r"_\d{4}-(\d+)$", name)) else 1  # BAJAJ-AUTO_2025_2026
        rows.append({"symbol": meta["symbol"], "company": meta.get("company"), "from_yr": int(meta["from_yr"]),
                     "to_yr": int(meta["to_yr"]), "part": part, "member": meta.get("member") or "",
                     "pages": len(pages), "words": sum(len(p.split()) for p in pages),
                     "file": f"{path.parent.name}/{path.name}", "url": meta["url"], "filed": meta.get("filed")})
    df = pd.DataFrame(rows)
    if df.empty:
        log.info(f"{SOURCE}: no reports extracted yet")
        return df
    df = df.sort_values(["symbol", "to_yr", "part"]).reset_index(drop=True)
    lake.write_table(df, "annual_reports")
    log.info(f"{SOURCE}: {len(df)} PDFs, {df.groupby(['symbol', 'to_yr']).ngroups} reports for "
             f"{df['symbol'].nunique()} companies; {int(df['pages'].sum()):,} pages")
    return df


def run(symbols: list[str] | None = None, top: int | None = 500, years: int = YEARS, lake: Lake | None = None,
        rests: int = 0, workers: int = 4) -> pd.DataFrame:
    lake = lake or Lake.from_settings()
    if symbols:
        targets = [s.upper() for s in symbols]
    else:
        from .ingest_results import top_symbols

        targets = top_symbols(top or 500)
    log.info(f"{SOURCE}: latest {years} report(s) of {len(targets)} companies")
    saved = download(lake, targets, years, rests=rests)
    log.info(f"{SOURCE}: {saved} PDFs saved")
    ingest_transcripts.extract(lake, workers=workers, source=SOURCE)
    return build(lake)


def pages_path(lake: Lake, file: str) -> Path:
    return lake.raw / SOURCE / file
