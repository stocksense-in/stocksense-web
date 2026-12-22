"""
Dates still to come, from NSE's public feeds — the raw material of the investor calendar.

  • Board meetings (www.nseindia.com/api/corporate-board-meetings): every meeting a company has
    given notice of, with its date, purpose and the letter. Companies must give notice before a
    meeting that will approve results, so this is where results dates come from. The range filters
    on the meeting date. One meeting usually has two rows: the letter (PDF) and its XBRL form.
    A cancelled or postponed meeting gets a row "Board meeting Rescheduled" under its old date.
  • Holidays (…/api/holiday-master): days the share market is shut (type=trading) and days it trades
    but banks don't settle (in type=clearing only). The current calendar year only.
  • Public issues (sources/nse_ipo.py): open and upcoming, and past ones with listing dates.
"""

from __future__ import annotations

from datetime import date

import httpx
import pandas as pd

from .. import ipo
from . import nse_ipo
from .nse_filings import _dt, _get, _range, client  # noqa: F401 — client is part of this source's interface

MEETING_COLUMNS = ["symbol", "company", "meeting_date", "purpose", "description", "filed_at", "attachment", "ixbrl"]
IPO_COLUMNS = ["symbol", "company", "board", "opens", "closes", "listing", "price_low", "price_high", "issue_price"]
SHARE_MARKET = "CM"  # the capital-market segment in NSE's holiday list
_BOARDS = {"equity": "mainboard", "eq": "mainboard", "be": "mainboard", "sme": "sme"}


def fetch_board_meetings(c: httpx.Client, start: date, end: date) -> list[dict]:
    data = _get(c, "corporate-board-meetings", {"index": "equities", **_range(start, end)})
    return data if isinstance(data, list) else data.get("data", [])


def fetch_holidays(c: httpx.Client) -> dict:
    return {name: _get(c, "holiday-master", {"type": kind}) for name, kind in (("trading", "trading"), ("settlement", "clearing"))}


def fetch_ipo_issues(c: httpx.Client) -> dict:
    return {"upcoming": nse_ipo.upcoming_issues(), "past": nse_ipo.past_issues()}


def _day(value) -> date | None:
    stamp = _dt(value, ("%d-%b-%Y", "%d-%B-%Y"))
    return stamp.date() if stamp else None


def board_meetings_frame(rows: list[dict]) -> pd.DataFrame:
    df = pd.DataFrame([{
        "symbol": (r.get("bm_symbol") or "").strip().upper(),
        "company": (r.get("sm_name") or "").strip(),
        "meeting_date": _day(r.get("bm_date")),
        "purpose": (r.get("bm_purpose") or "").strip(),
        "description": (r.get("bm_desc") or "").strip(),
        "filed_at": _dt(r.get("bm_timestamp"), ("%d-%b-%Y %H:%M:%S",)),
        "attachment": (r.get("attachment") or "").strip(),
        "ixbrl": (r.get("ixbrl") or "").strip(),
    } for r in rows], columns=MEETING_COLUMNS)
    df = df[(df["symbol"] != "") & df["meeting_date"].notna() & df["filed_at"].notna()]
    return df.drop_duplicates().sort_values(["meeting_date", "symbol", "filed_at"]).reset_index(drop=True)


def holidays_frame(data: dict) -> pd.DataFrame:
    """date, name, trading: True on a day shares trade but nothing settles."""
    closed: dict[date, dict] = {}
    for name in ("settlement", "trading"):  # a day in both lists is a full holiday, so trading goes last
        for r in (data.get(name) or {}).get(SHARE_MARKET, []):
            if day := _day(r.get("tradingDate")):
                closed[day] = {"date": day, "name": (r.get("description") or "").strip(), "trading": name == "settlement"}
    return pd.DataFrame([closed[d] for d in sorted(closed)], columns=["date", "name", "trading"])


def ipo_frame(data: dict) -> pd.DataFrame:
    """Both lists as one table, a row per issue. Debt issues are left out; `listing` is None until NSE sets it."""
    rows = []
    for r in data.get("past") or []:
        rows.append((r, r.get("company"), r.get("securityType"), r.get("ipoStartDate"), r.get("ipoEndDate"),
                     r.get("listingDate"), r.get("priceRange"), r.get("issuePrice")))
    for r in data.get("upcoming") or []:  # after the past issues, so its fresher dates win below
        rows.append((r, r.get("companyName"), r.get("series"), r.get("issueStartDate"), r.get("issueEndDate"),
                     None, r.get("issuePrice"), None))
    out = {}
    for raw, company, kind, opens, closes, listing, band, price in rows:
        symbol, board = (raw.get("symbol") or "").strip().upper(), _BOARDS.get((kind or "").strip().lower())
        opens = _day((opens or "").title())
        if not symbol or board is None or opens is None or ipo._DEBT_SYMBOL.match(symbol):
            continue
        low, high = ipo.parse_band(band) or (None, None)
        # Keyed by symbol and opening day: a symbol can be reused by a withdrawn issue that returns
        out[(symbol, opens)] = {
            "symbol": symbol, "company": (company or "").strip(), "board": board, "opens": opens,
            "closes": _day((closes or "").title()), "listing": _day((listing or "").title()),
            "price_low": low, "price_high": high, "issue_price": ipo.parse_number(price),
        }
    df = pd.DataFrame(list(out.values()), columns=IPO_COLUMNS)
    df["listing"] = df["listing"].astype(object).where(df["listing"].notna(), None)
    return df.sort_values(["opens", "symbol"]).reset_index(drop=True)
