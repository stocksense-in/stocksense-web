"""
Investor calendar — what is coming up for companies, written to backend/data/calendar.json,
which the API serves at /calendar.

    python -m stocksense calendar-export

Every event from WINDOW_BACK days ago to WINDOW_AHEAD days ahead:

  results        the board meets to approve quarterly results (NSE board-meeting notices)
  dividend, split, bonus, rights
                 the ex-date: own the share before this day to be included. From NSE's corporate
                 actions; before NSE lists one, from the company's own record-date filing
  ipo_open, ipo_close, ipo_listing
                 from the prospectus on SEBI's register, and NSE's issue list for symbols, SME
                 issues and listing dates
  holiday        a weekday the share market is shut (NSE's list; expected dates for a year it hasn't published)
  rbi_policy     the day RBI announces its interest-rate decision (its published schedule)

`confirmed` is False when the date is our reading rather than a published one: an ex-date worked
out from a record date NSE hasn't listed yet, or an IPO's usual listing day.

What replaces what: a notice for the same quarter's results filed on or before the earlier
meeting's day moves that meeting; a cancellation removes it until a newer notice; a later
record date replaces an earlier one for the same action. Details describe, never recommend.
"""

from __future__ import annotations

import json
import re
from collections.abc import Iterable
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

import pandas as pd

from .config import DATA_DIR
from .ipo import today_ist
from .lake import Lake, write_atomic
from .log import get_logger
from .sources import nse_corporate, sebi_offers

log = get_logger(__name__)

OUTPUT = DATA_DIR / "calendar.json"
IPO_PIPELINE = DATA_DIR / "ipo_pipeline.json"
WINDOW_BACK = 7
WINDOW_AHEAD = 60
FILINGS_BACK = 120  # days of announcements read for record dates and cancellations
KINDS = ("holiday", "results", "dividend", "split", "bonus", "rights", "ipo_open", "ipo_close", "ipo_listing",
         "rbi_policy")

ACTIONS_PAGE = "https://www.nseindia.com/companies-listing/corporate-filings-actions"
HOLIDAY_PAGE = "https://www.nseindia.com/products-services/equity-market-timings-holidays"
IPO_PAGE = "https://www.nseindia.com/market-data/all-upcoming-issues-ipo"
LISTING_SESSIONS = 3  # SEBI's timetable: shares list three working days after an issue closes

# RBI's Monetary Policy Committee, 2026-27: the last day of each meeting, when the decision is announced.
# RBI publishes the next year's dates each March; add them here with that press release.
RBI_SCHEDULE_URL = "https://www.rbi.org.in/Scripts/BS_PressReleaseDisplay.aspx?prid=62422"
RBI_DECISIONS = (date(2026, 4, 8), date(2026, 6, 5), date(2026, 8, 5), date(2026, 10, 7), date(2026, 12, 4), date(2027, 2, 5))

# Holidays that fall on the same day every year, for a year NSE hasn't published its list for yet
FIXED_HOLIDAYS = {(1, 26): "Republic Day", (5, 1): "Maharashtra Day", (8, 15): "Independence Day",
                  (10, 2): "Mahatma Gandhi Jayanti", (12, 25): "Christmas"}
SHARE_SERIES = {"EQ", "BE", "BZ", "SM", "ST", "SZ"}
TRUST_SERIES = {"IV", "RR"}  # InvITs and REITs pay per unit

_MONTHS = {m: i for i, m in enumerate(("jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"), 1)}
_MONTH = r"(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*"
_DATE = re.compile(rf"\b(\d{{1,2}})(?:st|nd|rd|th)?[\s\-]*{_MONTH}[\s,\-]*(\d{{4}})|\b{_MONTH}\s*(\d{{1,2}})(?:st|nd|rd|th)?[\s,]*(\d{{4}})"
                   r"|\b(\d{1,2})[./](\d{1,2})[./](\d{4})", re.I)


def dates_in(text: str) -> list[date]:
    """Every date written in the text, in order: 18th December, 2026 · December 18, 2026 · 18-Dec-2026 · 18.12.2026."""
    out = []
    for m in _DATE.finditer(text or ""):
        g = m.groups()
        try:
            if g[0]:
                out.append(date(int(g[2]), _MONTHS[g[1][:3].lower()], int(g[0])))
            elif g[3]:
                out.append(date(int(g[5]), _MONTHS[g[3][:3].lower()], int(g[4])))
            else:
                out.append(date(int(g[8]), int(g[7]), int(g[6])))
        except ValueError:
            continue
    return out


class TradingDays:
    """Which days the share market is open, and which of those settle trades. `holidays` are days without
    trading; on `settlement` days shares trade but banks are shut, so nothing settles; `sessions` are weekend days and
    holidays that had a session all the same, which only NSE's prices tell: a Budget on a Sunday, the hour on Diwali."""

    def __init__(self, holidays: Iterable[date] = (), settlement: Iterable[date] = (), sessions: Iterable[date] = ()):
        self.holidays = set(holidays)
        self.sessions = set(sessions)
        self.settlement = set(settlement)
        self.years = {d.year for d in self.holidays}

    def is_open(self, day: date) -> bool:
        if day in self.sessions:
            return True
        if day.weekday() >= 5 or day in self.holidays:
            return False
        return day.year in self.years or (day.month, day.day) not in FIXED_HOLIDAYS

    def before(self, day: date) -> date:
        """The last session before `day`."""
        day -= timedelta(days=1)
        while not self.is_open(day):
            day -= timedelta(days=1)
        return day

    def after(self, day: date, sessions: int) -> date:
        """The `sessions`-th session after `day`."""
        while sessions > 0:
            day += timedelta(days=1)
            sessions -= self.is_open(day)
        return day

    def settles(self, traded: date) -> date:
        """The day a trade reaches the buyer's account: the next one that is open and settles (T+1)."""
        day = self.after(traded, 1)
        while day in self.settlement:
            day = self.after(day, 1)
        return day

    def ex_date(self, record: date) -> date:
        """The first session whose buyers get their shares after the record date, too late to be counted.
        Usually the record date itself; the session before when nothing settles that day."""
        day = record if self.is_open(record) else self.before(record)
        while self.settles(self.before(day)) > record:
            day = self.before(day)
        return day


def _event(day: date, kind: str, symbol: str | None, company: str | None, detail: str, source_url: str | None,
           confirmed: bool = True, amount: float | None = None, last_day: date | None = None) -> dict:
    return {"date": day.isoformat(), "kind": kind, "symbol": symbol or None, "company": company or None, "detail": detail,
            "amount": None if amount is None or pd.isna(amount) else round(float(amount), 4),
            "last_day": last_day.isoformat() if last_day else None, "confirmed": confirmed, "source_url": source_url or None}


def _as_day(value) -> date | None:
    return None if value is None or pd.isna(value) else pd.Timestamp(value).date()


# ── results ─────────────────────────────────────────────────────────────────

_RESULTS = re.compile(r"financial\s+results?|(?:un)?-?\s?audited\s+(?:\w+\s+){0,3}results?|quarterly\s+results?", re.I)
_PERIOD = re.compile(rf"(?:ended|ending|quarterly?\s+end\w*)\s+(?:on\s+)?(?:the\s+)?(?:(\d{{1,2}})(?:st|nd|rd|th)?\s+(?:of\s+)?)?{_MONTH}[\s,\-]*(?:\d{{1,2}}(?:st|nd|rd|th)?[\s,]+)?(\d{{4}})", re.I)
_OFF = re.compile(r"cancel|postpone|re-?schedul|deferr", re.I)
_BOARD = re.compile(r"board\s+meeting|meeting\s+of\s+(?:the\s+)?board", re.I)
_CREDITORS = re.compile(r"\bcoc\b|committee of creditors|insolvency and bankruptcy", re.I)  # filed as results by firms in insolvency
_NOT_THE_BOARD = re.compile(r"analyst|investor|committee of creditors|general meeting", re.I)
_ALSO = (("dividend", re.compile(r"dividend", re.I)), ("bonus issue", re.compile(r"\bbonus\b", re.I)),
         ("share split", re.compile(r"stock split|share split|sub-?\s?division", re.I)),
         ("buyback", re.compile(r"buy\s?-?back", re.I)), ("fund raising", re.compile(r"fund\s?-?\s?rais", re.I)))


XBRL_FORM = "Board Meeting Intimation"  # the purpose NSE gives the XBRL copy of a notice


def quarter_of(text: str, meeting: date) -> tuple[date, bool]:
    """(month the quarter ends in, whether the text says so). Unstated, or a quarter that isn't over by the
    meeting (a typo): the last one that is."""
    stated = [date(int(m.group(3)), _MONTHS[m.group(2)[:3].lower()], 1) for m in _PERIOD.finditer(text)]
    stated = [q for q in stated if q < meeting and q.month % 3 == 0]  # other months are some other date in the letter
    if stated:
        return max(stated), True
    month = (meeting.month - 1) // 3 * 3
    return (date(meeting.year, month, 1) if month else date(meeting.year - 1, 12, 1)), False


_HAS_BEEN_OFF = re.compile(r"scheduled.*?\bhas been (?:cancelled|postponed|re-?scheduled)", re.I | re.S)


def _calls_off(purpose: str, description: str, day: date) -> bool:
    """A meeting row that reports its own date is off, not a letter giving the new date of a moved meeting."""
    if _OFF.search(purpose):
        return True
    m = _HAS_BEEN_OFF.search(description)
    return bool(m) and day in dates_in(m.group(0))


def _cancellations(meetings: pd.DataFrame, notices: pd.DataFrame) -> list[tuple[str, date, datetime]]:
    """(symbol, meeting day called off, when that was filed)."""
    out = [(r.symbol, _as_day(r.meeting_date), r.filed_at) for r in meetings.itertuples()
           if _calls_off(r.purpose, r.description, _as_day(r.meeting_date))]
    if notices is None or not len(notices):
        return out
    days_of = meetings.groupby("symbol")["meeting_date"].agg(lambda s: {_as_day(d) for d in s}).to_dict()
    for r in notices.itertuples():
        if r.symbol not in days_of or not _OFF.search(r.summary) or not _BOARD.search(r.summary):
            continue
        if _NOT_THE_BOARD.search(r.category) or _NOT_THE_BOARD.search(r.summary):
            continue
        # "scheduled on 20 January is postponed to 27 January" names both days: the first is the one called off
        named = [d for d in dates_in(r.summary) if d in days_of[r.symbol]]
        if named:
            out.append((r.symbol, named[0], r.broadcast_at))
    return out


def _link(filings: pd.DataFrame) -> str | None:
    """The newest letter a person can read; failing that NSE's readable form, then whatever there is."""
    newest = filings.sort_values(["filed_at", "attachment"], ascending=False)
    urls = [u for u in newest["attachment"] if u]
    letters = [u for u in urls if not u.lower().endswith(".xml")]
    forms = [u for u in newest["ixbrl"] if u]
    return next(iter(letters + forms + urls), None)


def results_events(meetings: pd.DataFrame, notices: pd.DataFrame | None = None) -> list[dict]:
    if meetings is None or not len(meetings):
        return []
    called_off: dict[tuple[str, date], datetime] = {}
    for symbol, day, at in _cancellations(meetings, notices):
        called_off[(symbol, day)] = max(at, called_off.get((symbol, day), at))
    m = meetings.assign(day=meetings["meeting_date"].map(_as_day), text=meetings["purpose"] + ". " + meetings["description"])
    # Notice comes before a meeting, so rows filed after the day are mistakes
    m = m.loc[[r.Index for r in m.itertuples() if r.filed_at.date() <= r.day and not _calls_off(r.purpose, r.description, r.day)]]
    if m.empty:
        return []
    found = []
    for (symbol, day), g in m.groupby(["symbol", "day"]):
        off = called_off.get((symbol, day))
        if off is not None and not ((g["filed_at"] > off) & (g["purpose"] != XBRL_FORM)).any():
            continue  # the form is filed again to report the postponement itself; only a new letter restores the date
        about = g[g["text"].str.contains(_RESULTS)]
        if about.empty or g["text"].str.contains(_CREDITORS).any():
            continue
        text = " ".join(g["text"])
        quarter, stated = quarter_of(" ".join(about["text"]), day)
        found.append({"symbol": symbol, "day": day, "quarter": quarter, "stated": stated, "text": text, "company": g["company"].iloc[-1],
                      "first": g["filed_at"].min(), "last": g["filed_at"].max(), "url": _link(g)})
    out = []
    for f in found:
        moved = any(o["symbol"] == f["symbol"] and o["quarter"] == f["quarter"] and o["day"] != f["day"]
                    and o["last"] > f["last"] and o["first"].date() <= f["day"] for o in found)
        if moved:
            continue
        detail = "The board meets to approve " + (f"results for the quarter to {f['quarter']:%B %Y}" if f["stated"] else "quarterly results")
        detail += ", which are published the same day."
        also = [name for name, rx in _ALSO if rx.search(f["text"])]
        if also:
            detail += f" Also on the agenda: {', '.join(also)}."
        out.append(_event(f["day"], "results", f["symbol"], f["company"], detail, f["url"]))
    return out


# ── dividends, splits, bonuses, rights ──────────────────────────────────────

# Where the date is, best wording first: "… is 11th January", then "as Friday, …"/"on …" ("meeting held on …" is not it)
_RECORD_IS = [re.compile(rf"record\s+date.{{0,200}}?{word}\s+(?:\w+day,?\s+)?(?={_DATE.pattern})", re.I | re.S)
              for word in (r"(?:revised\s+to|\bis)", r"\bas", r"(?<!held)\s+on")]
_WAS = re.compile(r"had\s+intimated\s+the\s+(\S+)\s+as\s+the\s+record\s+date", re.I)
_PURPOSE = re.compile(r"purpose\s+of\s+(.*?)(?=\s+is\s+\d|\s*\.\s*$|\.\s|$)", re.I | re.S)
_CODES = {"DI": "dividend", "BO": "bonus", "SP": "split", "RH": "rights"}
_PURPOSES = (("bonus", re.compile(r"bonus(?!\s+(?:preference|debenture))", re.I)), ("split", re.compile(r"split|sub-?\s?division", re.I)),
             ("rights", re.compile(r"\brights\b", re.I)), ("dividend", re.compile(r"dividend", re.I)))
_NAMED_FIRST = re.compile(rf"(?:{_DATE.pattern})\s*,?\s*as\s+(?:the|a)\s+[\"“']?record\s+date", re.I)
_READ_AS = re.compile(r"(?:read\s+as|revis\w+.{0,60}?\b(?:as|to))\s+(?:\w+day,?\s+)?", re.I | re.S)
SAME_ACTION_DAYS = 45  # two record dates this close for the same kind of action are one action, moved
_IF_APPROVED = re.compile(r"if\s+(?:declared|approved|any)|subject\s+to\s+(?:the\s+)?(?:approval|declaration)", re.I)


def record_filings(filings: pd.DataFrame | None) -> list[dict]:
    """[{symbol, company, kind, record, filed, url, conditional, was}] from record-date announcements, the revised ones too."""
    out = []
    if filings is None or not len(filings):
        return out
    for r in filings[filings["category"].str.contains("record date", case=False)].sort_values(["broadcast_at", "summary", "attachment"]).itertuples():
        revised = "revised" in r.category.lower()
        m = (_READ_AS.search(r.summary) if revised else None) or next((m for rx in _RECORD_IS if (m := rx.search(r.summary))), None)
        named = _NAMED_FIRST.search(r.summary)
        days = dates_in(r.summary[m.end():m.end() + 30]) if m else dates_in(named.group(0)) if named else []
        if not days:
            continue
        purpose = p.group(1) if (p := _PURPOSE.search(r.summary)) else r.summary
        if nse_corporate._NOT_EQUITY_BONUS.search(r.summary):
            continue  # preference shares or debentures handed out: the number of ordinary shares doesn't change
        codes = {_CODES[c] for c in re.findall(r"\b[A-Z]{2}\b", purpose) if c in _CODES}
        kinds = codes or {kind for kind, rx in _PURPOSES if rx.search(purpose)}
        if revised and not kinds:  # "the record date shall be read as …" names no purpose: it is the first filing's
            kinds = {f["kind"] for f in out if f["symbol"] == r.symbol and abs((f["record"] - days[0]).days) <= SAME_ACTION_DAYS}
        was = dates_in(w.group(1)) if (w := _WAS.search(r.summary)) else []
        for kind in sorted(kinds):
            out.append({"symbol": r.symbol, "company": r.company, "kind": kind, "record": days[0], "filed": r.broadcast_at,
                        "url": r.attachment or None, "conditional": bool(_IF_APPROVED.search(r.summary)),
                        "was": was[0] if was and was[0] != days[0] else None})
    return out


def _money(value: float) -> str:
    return f"₹{value:,.2f}".removesuffix(".00")


def _last_day(day: date) -> str:
    return f" (last trading day: {day:%a} {day.day} {day:%b})"


def _action_detail(kind: str, subjects: list[str], amount: float | None, multiplier: float | None, face: float | None,
                   last: date, unit: str) -> tuple[str, float | None]:
    before = _last_day(last)
    if kind == "dividend":
        what = f"Dividend of {_money(amount)} a {unit}" if amount else "Dividend (amount not stated)"
        return f"{what}: own it before this date to get it{before}.", amount
    if kind == "rights":
        terms = next((t for s in subjects if (t := nse_corporate.rights_terms(s))), None)
        if terms:
            new, held, premium = terms
            price = premium + face if face and premium is not None else None
            return (f"Rights issue: the right to buy {new:g} new shares for every {held:g} held"
                    + (f" at {_money(price)} each" if price else "") + f". Own it before this date to get the offer{before}."), price
        return f"Rights issue: a chance to buy new shares in proportion to what you hold. Own it before this date to get the offer{before}.", None
    text = " ".join(subjects)
    if kind == "bonus":
        b = nse_corporate._BONUS.search(text)
        what = (f"Bonus issue: {float(b.group(1)):g} free share{'' if float(b.group(1)) == 1 else 's'} for every {float(b.group(2)):g} held"
                if b else "Bonus issue: free shares in proportion to what you hold")
        return f"{what}, for those who own it before this date{before}. The price falls to match, so the holding's value doesn't change.", None
    s = nse_corporate._SPLIT.search(text)
    times = float(s.group(1)) / float(s.group(2)) if s and float(s.group(2)) else multiplier
    what = f"Each share becomes {times:g}" if times and times > 1 else "Each share becomes several"
    return f"Share split: {what}. The price falls to match, so the holding's value doesn't change.", None


_FILED_ONLY = {
    "dividend": "Dividend{maybe}, amount not listed yet: own it before this date to get it{last}.",
    "bonus": "Bonus issue{maybe}, ratio not listed yet: free shares for those who own it before this date{last}.",
    "split": "Share split{maybe}, ratio not listed yet: each share becomes several, and the price falls to match.",
    "rights": "Rights issue{maybe}, terms not listed yet: own it before this date to get the offer{last}.",
}


def action_events(actions: pd.DataFrame | None, filings: pd.DataFrame | None, days: TradingDays, today: date) -> list[dict]:
    filed = record_filings(filings)
    # A later filing for the same action moves the date if it came by the earlier date; NSE's revision names the old one.
    replaced: dict[tuple[str, str, date], dict] = {}
    for i, f in enumerate(filed):
        if f["was"]:
            replaced[(f["symbol"], f["kind"], f["was"])] = f
        for later in filed[i + 1:]:
            if (later["symbol"], later["kind"]) == (f["symbol"], f["kind"]) and later["record"] != f["record"] \
                    and abs((later["record"] - f["record"]).days) <= SAME_ACTION_DAYS and later["filed"].date() <= f["record"]:
                replaced[(f["symbol"], f["kind"], f["record"])] = later
    out, listed = [], set()
    if actions is not None and len(actions):
        a = actions[actions["series"].isin(SHARE_SERIES | TRUST_SERIES)]
        a = a.assign(kind=a["kind"].map(lambda k: ("bonus", "split") if k == "bonus_split" else (k,))).explode("kind")
        a = a[a["kind"].isin(("dividend", "split", "bonus", "rights"))]
        a = a.assign(ex=a["ex_date"].map(_as_day), record=a["record_date"].map(_as_day))
        for (symbol, ex, kind), g in a.groupby(["symbol", "ex", "kind"]):
            g = g.drop_duplicates("subject")  # one action can be listed under two series
            record = next((r for r in g["record"] if r), ex)
            if (symbol, kind, record) in replaced:
                continue
            listed.add((symbol, kind, record))
            listed.add((symbol, kind, ex))
            amount = g["dividend"].sum(min_count=1) if kind == "dividend" else None
            amount = None if amount is None or pd.isna(amount) else round(float(amount), 4)
            last = days.before(ex)
            face = g["face_value"].iloc[0]
            multiplier = g["multiplier"].iloc[0]
            detail, amount = _action_detail(kind, g["subject"].tolist(), amount, None if pd.isna(multiplier) else multiplier,
                                            None if pd.isna(face) else float(face), last,
                                            "unit" if g["series"].iloc[0] in TRUST_SERIES else "share")
            url = next((f["url"] for f in reversed(filed) if (f["symbol"], f["kind"], f["record"]) == (symbol, kind, record) and f["url"]), None)
            out.append(_event(ex, kind, symbol, g["company"].iloc[0], detail, url or ACTIONS_PAGE, amount=amount, last_day=last))
    latest = {(f["symbol"], f["kind"], f["record"]): f for f in filed}
    for (symbol, kind, record), f in latest.items():
        ex = days.ex_date(record)
        # NSE lists every action before its ex-date, so a past one it never listed didn't happen that way
        if (symbol, kind, record) in replaced or (symbol, kind, record) in listed or (symbol, kind, ex) in listed or ex < today:
            continue
        last = days.before(ex)
        detail = _FILED_ONLY[kind].format(maybe=" if it is approved" if f["conditional"] else "", last=_last_day(last))
        out.append(_event(ex, kind, symbol, f["company"], detail, f["url"] or ACTIONS_PAGE, confirmed=False, last_day=last))
    return out


# ── IPOs and RBI ────────────────────────────────────────────────────────────

def _band(low, high) -> str:
    if high is None or pd.isna(high):
        return ""
    return f" Price: {_money(high)} a share." if pd.isna(low) or low == high else f" Price band: {_money(low)} to {_money(high)} a share."


def ipo_events(issues: pd.DataFrame | None, pipeline: dict | None, days: TradingDays) -> list[dict]:
    """NSE's list joined with the prospectuses by company name. The prospectus gives the link, and the dates
    of an issue NSE doesn't list yet; for the rest NSE's dates stand, as they include extensions."""
    rows: dict[str, dict] = {}
    for r in issues.sort_values(["opens", "company"]).to_dict("records") if issues is not None and len(issues) else []:
        rows[sebi_offers.name_key(r["company"])] = {**r, "url": None}
    for item in (pipeline or {}).get("issues") or []:
        opens, closes = item.get("opens"), item.get("closes")
        if not opens or not closes:
            continue
        key = sebi_offers.name_key(item["company"])
        known = rows.get(key)
        if known and abs((_as_day(known["opens"]) - date.fromisoformat(opens)).days) <= 30:
            known["url"] = item.get("url")
        else:
            rows[key] = {"symbol": None, "company": item["company"], "board": "mainboard", "opens": date.fromisoformat(opens),
                         "closes": date.fromisoformat(closes), "listing": None, "price_low": None, "price_high": None,
                         "issue_price": None, "url": item.get("url")}
    out = []
    for r in rows.values():
        opens, closes, listing = _as_day(r["opens"]), _as_day(r["closes"]), _as_day(r["listing"])
        name, url = r["company"], r["url"] or IPO_PAGE
        sme = " (an SME issue: smaller companies, larger minimum lots)" if r["board"] == "sme" else ""
        price = r["issue_price"] if r["issue_price"] is not None and pd.notna(r["issue_price"]) else r["price_high"]
        band = _band(r["price_low"], r["price_high"])
        until = f" until {closes.day} {closes:%b}" if closes else ""
        out.append(_event(opens, "ipo_open", r["symbol"], name, f"IPO opens for applications{until}{sme}.{band}", url, amount=r["price_high"]))
        if not closes:
            continue
        out.append(_event(closes, "ipo_close", r["symbol"], name, f"Last day to apply for the IPO{sme}.{band}", url, amount=r["price_high"]))
        if listing:
            out.append(_event(listing, "ipo_listing", r["symbol"], name, "Shares start trading on the exchange."
                              + (f" Issue price: {_money(price)}." if price is not None and pd.notna(price) else ""), url, amount=price))
        else:
            out.append(_event(days.after(closes, LISTING_SESSIONS), "ipo_listing", r["symbol"], name,
                              "Shares are expected to start trading: three working days after the IPO closes is the usual timetable.",
                              url, confirmed=False, amount=price))
    return out


def rbi_events() -> list[dict]:
    return [_event(d, "rbi_policy", None, "Reserve Bank of India",
                   "RBI announces its interest-rate decision. The repo rate feeds into loan and deposit rates, so banks, "
                   "property and car makers often react.", RBI_SCHEDULE_URL) for d in RBI_DECISIONS]


def holiday_events(named: dict[date, str], days: TradingDays, start: date, end: date) -> list[dict]:
    """Weekdays without trading. In a year NSE hasn't listed yet, only the holidays with a fixed date, as expected."""
    known = {d.year for d in named}
    dates = dict(named)
    for year in range(start.year, end.year + 1):
        if year not in known:
            dates |= {date(year, m, d): name for (m, d), name in FIXED_HOLIDAYS.items()}
    out = []
    for day, name in sorted(dates.items()):
        if day.weekday() >= 5 or not start <= day <= end:
            continue
        opens = days.after(day, 1)
        # NSE marks Laxmi Pujan with a star: the market opens for about an hour (Muhurat trading), in the afternoon in 2025 and 2026
        shut = ("There is no normal trading. The share market opens only for about an hour, a Diwali custom called Muhurat trading. "
                "NSE gives the time nearer the day. " if "*" in name or "laxmi pujan" in name.lower() else
                "The share market is shut all day, so nothing can be bought or sold and prices don't move. ")
        out.append(_event(day, "holiday", None, name.strip(" *"),
                          f"{shut}{'Normal trading starts' if 'Muhurat' in shut else 'It opens'} again on {opens:%A} {opens.day} {opens:%B}.", HOLIDAY_PAGE, confirmed=day.year in known))
    return out


# ── the export ──────────────────────────────────────────────────────────────

def build(lake: Lake, today: date, pipeline: dict | None = None) -> dict:
    present = set(lake.datasets())
    start, end = today - timedelta(days=WINDOW_BACK), today + timedelta(days=WINDOW_AHEAD)

    def table(name: str, sql: str, params: list | None = None) -> pd.DataFrame | None:
        return lake.query(sql, params) if name in present else None

    holidays = table("market_holidays", "select date, name, trading from market_holidays")
    closed, unsettled = ([], []) if holidays is None else (
        [_as_day(d) for d in holidays.loc[holidays["trading"] == kind, "date"]] for kind in (False, True))
    traded = table("eod_prices", "select distinct date from eod_prices where date >= ?", [start - timedelta(days=30)])
    traded = [] if traded is None else sorted(_as_day(d) for d in traded["date"])
    extra = [d for d in traded if d.weekday() >= 5 or d in set(closed)]
    days = TradingDays(closed, unsettled, extra)
    shut = [] if holidays is None else holidays.loc[~holidays["trading"]].itertuples()
    named = {_as_day(h.date): h.name for h in shut}
    filings = table("announcements", "select symbol, company, category, summary, attachment, broadcast_at from announcements "
                    "where date >= ? and regexp_matches(summary || category, '(?i)record date|cancel|postpone|schedul|deferr')",
                    [today - timedelta(days=FILINGS_BACK)])
    actions = table("corporate_actions", "select * from corporate_actions where ex_date between ? and ?",
                    [start - timedelta(days=30), end + timedelta(days=30)])
    if today > RBI_DECISIONS[-1]:
        log.warning("calendar: RBI's policy schedule has run out; add the new year's dates to RBI_DECISIONS")
    events = (results_events(table("board_meetings", "select * from board_meetings"), filings)
              + action_events(actions, filings, days, today)
              + ipo_events(table("ipo_issues", "select * from ipo_issues where opens >= ?", [start - timedelta(days=60)]), pipeline, days)
              + rbi_events() + holiday_events(named, days, start, end))
    events = [e for e in events if start.isoformat() <= e["date"] <= end.isoformat()]
    events.sort(key=lambda e: (e["date"], KINDS.index(e["kind"]), e["symbol"] or "", e["company"] or ""))
    return {"generated_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
            "source": "NSE board-meeting notices, corporate actions and issue list; SEBI prospectuses; RBI's meeting schedule",
            "start": start.isoformat(), "end": end.isoformat(), "sessions": [d.isoformat() for d in extra], "events": events}


def write(lake: Lake, today: date | None = None, output: Path | None = None, pipeline: Path | None = None) -> dict:
    output, pipeline = output or OUTPUT, pipeline or IPO_PIPELINE
    prospectuses = json.loads(pipeline.read_text(encoding="utf-8")) if pipeline.exists() else None
    doc = build(lake, today or today_ist(), prospectuses)
    output.parent.mkdir(parents=True, exist_ok=True)
    write_atomic(output, json.dumps(doc, separators=(",", ":"), ensure_ascii=False).encode("utf-8"))
    counts = pd.Series([e["kind"] for e in doc["events"]]).value_counts().to_dict()
    log.info(f"calendar: {len(doc['events'])} events {counts}")
    return doc
