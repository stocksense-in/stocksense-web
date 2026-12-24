"""
NSE's extra-watch lists — which shares the exchange has put under stricter trading rules, from its own files.

  • Surveillance indicators (nsearchives…/content/cm/REG1_IND<ddmmyy>.csv, about 19:30 IST): every security that will trade
    on the next trading day, with one column per list. 100 means "not on it", any other number is the stage. The file
    of the 23rd holds what NSE's list pages (/api/reportASM, reportESM, reportGSM) show on the 24th.
    Status S means it can't be traded that day. A suspended company that may trade once a week turns A for that day.
  • Price bands (…/content/equities/sec_list_<ddmmyyyy>.csv): how far each share may move in a day, in %.
  • Circulars (www.nseindia.com/api/circulars): notices that trading in a company will be suspended, or moved to the
    Z category (series BZ, SZ), weeks before it happens, and their cancellations. The companies are in the PDF.

What each list and stage means is in NSE's published FAQs: docs/extra-watch-2026-12.md.
"""

from __future__ import annotations

import io
import re
from datetime import date, datetime

import httpx
import pandas as pd

from .nse_filings import BASE, _range, client  # noqa: F401 — client is part of this source's interface

ARCHIVE = "https://nsearchives.nseindia.com/content"
NOT_ON_IT = "100"
# Our name for each list, and how its column's name starts in NSE's file.
LISTS = {"gsm": "GSM", "asm_long": "Long_Term_Additional", "asm_short": "Short_Term_Additional", "esm": "ESM",
         "ibc": "Insolvency_Resolution", "ica": "ICA"}
COLUMNS = ["symbol", "series", "suspended", *LISTS]
SERIES = ("EQ", "BE", "BZ", "SM", "ST", "SZ")  # shares; not rights, warrants or partly paid ones
MIN_ROWS = 1500  # the file holds about 3,600; far fewer means a broken one
CIRCULAR = re.compile(r"^(?P<undo>cancellation of |revocation of )?(?:(?P<stop>suspension of trading in (?:securities|equity shares))"
                      r"|(?P<z>shifting of (?:trading in )?securities to z category))", re.I)
_MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"]
_DATE = re.compile(rf"({'|'.join(_MONTHS)})\s+(\d\s?\d?)\s*,\s*(2\s?0\s?\d\s?\d)", re.I)


class SurveillanceFormatError(ValueError):
    """The file isn't what this module knows how to read; better no list than a wrong one."""


def _file(c: httpx.Client, url: str) -> bytes | None:
    """None when NSE has no such file: a holiday, or not published yet."""
    resp = c.get(url, headers={"Accept": "*/*"})
    if resp.status_code == 404:
        return None
    resp.raise_for_status()
    return resp.content


def fetch_indicators(c: httpx.Client, day: date) -> bytes | None:
    return _file(c, f"{ARCHIVE}/cm/REG1_IND{day:%d%m%y}.csv")


def fetch_bands(c: httpx.Client, day: date) -> bytes | None:
    return _file(c, f"{ARCHIVE}/equities/sec_list_{day:%d%m%Y}.csv")


def _csv(content: bytes) -> pd.DataFrame:
    df = pd.read_csv(io.BytesIO(content), dtype=str, keep_default_na=False, encoding="latin-1")
    df.columns = [c.strip() for c in df.columns]
    return df.apply(lambda col: col.str.strip())


def parse_indicators(content: bytes, min_rows: int = MIN_ROWS) -> pd.DataFrame:
    """One row per share: its series, whether it can't be traded, and its stage on each list (missing when not on it)."""
    raw = _csv(content)

    def col(start: str) -> pd.Series:
        found = [c for c in raw.columns if c.startswith(start)]
        if len(found) != 1:
            raise SurveillanceFormatError(f"NSE's indicator file has {len(found)} columns starting with {start!r}")
        return raw[found[0]]

    if unknown := set(col("Status")) - {"A", "S"}:
        raise SurveillanceFormatError(f"unknown status {sorted(unknown)}")
    df = pd.DataFrame({"symbol": col("Symbol").str.upper(), "series": col("Series").str.upper(), "suspended": col("Status") == "S"})
    for name, start in LISTS.items():
        values = col(start)
        if unknown := set(values) - {NOT_ON_IT, *"0123456"}:
            raise SurveillanceFormatError(f"unknown {name} stage {sorted(unknown)}")
        df[name] = pd.to_numeric(values.where(values != NOT_ON_IT, None)).astype("Int64")
    df = df[df["series"].isin(SERIES) & (df["symbol"] != "")].drop_duplicates("symbol")
    if len(df) < min_rows:
        raise SurveillanceFormatError(f"only {len(df)} shares in NSE's indicator file")
    return df[COLUMNS].reset_index(drop=True)


def parse_bands(content: bytes) -> dict[str, float]:
    """Symbol → the most its price may move in a day, in %. Shares without a fixed band are left out."""
    raw = _csv(content)
    if not {"Symbol", "Series", "Band"} <= set(raw.columns):
        raise SurveillanceFormatError("NSE's price band file has other columns now")
    raw = raw[raw["Series"].isin(SERIES)]
    band = pd.to_numeric(raw["Band"], errors="coerce")
    return {s: float(b) for s, b in zip(raw["Symbol"].str.upper(), band) if pd.notna(b)}


def fetch_circulars(c: httpx.Client, start: date, end: date) -> list[dict]:
    resp = c.get(f"{BASE}/circulars", params=_range(start, end))
    resp.raise_for_status()
    data = resp.json()
    return data if isinstance(data, list) else data.get("data", [])


def notices_in(circulars: list[dict]) -> list[dict]:
    """The circulars about suspending companies or moving them to the Z category, oldest first."""
    out = {}
    for r in circulars:
        m = CIRCULAR.match((r.get("sub") or "").strip())
        link = r.get("circFilelink") or ""
        if m and link.lower().endswith(".pdf"):
            out[r["circDisplayNo"]] = {"ref": r["circDisplayNo"], "date": datetime.strptime(r["cirDate"], "%Y%m%d").date(),
                                       "kind": "suspension" if m["stop"] else "z", "undo": bool(m["undo"]), "link": link}
    return sorted(out.values(), key=lambda n: (n["date"], n["ref"]))


def fetch_circular_text(c: httpx.Client, link: str) -> str:
    from pypdf import PdfReader  # only here: the rest of the backend starts without it
    # The API links to a second address of the same archive; ask the one everything else comes from.
    content = _file(c, link.replace("nsearchives.nseindia.in", "nsearchives.nseindia.com"))
    if content is None:
        raise SurveillanceFormatError(f"no circular at {link}")
    return "\n".join(p.extract_text() or "" for p in PdfReader(io.BytesIO(content)).pages)


def _days(text: str) -> list[date]:
    out = []
    for m in _DATE.finditer(text):
        try:
            out.append(date(int(re.sub(r"\s", "", m[3])), _MONTHS.index(m[1].lower()) + 1, int(re.sub(r"\s", "", m[2]))))
        except ValueError:
            continue
    return out


def read_notice(text: str, known: set[str]) -> dict:
    """
    The companies a circular names, the day it takes effect and the day they have to comply by. `known` are NSE's
    symbols: only those count, so a stray word can't become a company.
    """
    flat = " ".join(text.split())
    # Companies already in the Z category are listed below the new ones, in a table of their own.
    flat = re.split(r"have also been identified", flat, maxsplit=1)[0]
    rows = re.findall(r"(?<!\S)\d{1,3} ([A-Z0-9&-]{2,20})(?=\s)", flat) + re.findall(r"\b([A-Z0-9&-]{2,20}) (?:EQ|BE|BZ|SM|ST|SZ)\b", flat)
    effective = [d for m in re.finditer(r"(?:w\.e\.f\.?|with effect from|effective from)\s*(.{0,30})", flat, re.I) for d in _days(m[1])[:1]]
    comply = [d for m in re.finditer(r"on or before\s*(.{0,30})", flat, re.I) for d in _days(m[1])[:1]]
    return {"symbols": list(dict.fromkeys(s for s in rows if s in known)), "effective": max(effective) if effective else None,
            "comply_by": max(comply) if comply else None}


def pending(notices: list[dict], after: date) -> dict[str, dict]:
    """Symbol → the notice that still lies ahead of it: takes effect after `after` and wasn't cancelled. Suspension first,
    then the soonest: a company can have one for each rule it hasn't met."""
    open_: dict[tuple[str, str], list[dict]] = {}
    for n in notices:  # oldest first
        for s in n["symbols"]:
            if n["undo"]:
                open_.pop((s, n["kind"]), None)
            elif n["effective"] and n["effective"] > after:
                open_.setdefault((s, n["kind"]), []).append(n)
    out: dict[str, dict] = {}
    for (s, kind), several in open_.items():
        if s not in out or kind == "suspension":
            n = min(several, key=lambda x: x["effective"])
            out[s] = {"kind": kind, "effective": n["effective"], "comply_by": n["comply_by"], "link": n["link"]}
    return out
