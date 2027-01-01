"""
NSE corporate actions and symbol changes — the reference data that keeps a long
price history honest.

  • Corporate actions (www.nseindia.com/api/corporates-corporateActions): every
    dividend, bonus, split, rights issue, demerger… with its ex-date. One request
    returns the whole range (~35k rows since 2010). The SME board has a list of its own
    under the same address (index=sme, ~1,500 rows since 2013), which "equities" leaves out.
  • Symbol changes (nsearchives.nseindia.com/content/equities/symbolchange.csv):
    old symbol → new symbol with the effective date (ZOMATO → ETERNAL, 2025-04-09).

`share_multiplier` reads how many shares one old share became from the action's
wording, which NSE writes in ~120 different ways ("Bonus 3:1", "Face Value Split
(Sub-Division) - From Rs10/- Per Share To Re 1/- Per Share", both at once, …).
"""

from __future__ import annotations

import io
import re
from datetime import date, datetime

import httpx
import numpy as np
import pandas as pd

from .nse_ipo import _HEADERS as API_HEADERS

ACTIONS_URL = "https://www.nseindia.com/api/corporates-corporateActions"
BOARDS = ("equities", "sme")
SYMBOL_CHANGES_URL = "https://nsearchives.nseindia.com/content/equities/symbolchange.csv"

_NUM = r"(\d+(?:\.\d+)?)"
_RUPEES = r"(?:rs\.?|re\.?|₹)?\s*"
# Bonus on something other than ordinary equity shares doesn't change the share count.
_NOT_EQUITY_BONUS = re.compile(r"\bdeb|preference|ncrps|dvr", re.I)
_BONUS = re.compile(rf"bonus\D{{0,30}}?{_NUM}\s*:\s*{_NUM}", re.I)
_SPLIT = re.compile(rf"(?:split|sub-?\s?division).*?{_RUPEES}{_NUM}\s*(?:/-)?.*?\bto\b\s*(?:face value\s*)?{_RUPEES}{_NUM}", re.I)
_CONSOLIDATION = re.compile(rf"consolidation\D*?{_RUPEES}{_NUM}\D*?\bto\b\s*{_RUPEES}{_NUM}", re.I)
_DIVIDEND = re.compile(rf"dividend\D{{0,25}}?{_RUPEES}{_NUM}", re.I)
# A second amount named by its kind only: "Dividend - Final - Rs.23/- And Special - Rs.28/-".
_KIND_AMOUNT = re.compile(rf"\b(?:special|final|interim)\W{{0,12}}{_RUPEES}{_NUM}", re.I)
# The feed's short forms: "Fv Splt Frm Rs 10 To Rs 2", "Bon 1:1/Fv Spl Rs.5tore.1", "Div-Fin Rs.5+Spl Rs.10",
# "Agm/Div-Rs.3.70". "Spl" is a split after "Fv" and "special" elsewhere. A typed "Rs.0125" is 1¼ paise, not ₹125.
_SHORT_FORMS = [(re.compile(p, re.I), full) for p, full in (
    (r"\bfv\W{0,2}splt?\b", "Face Value Split"),
    (r"\bsplt\b", "Split"),
    (r"\bsub\W?div\b", "Sub-Division"),
    (r"(?<=\d)\s*to\s*r([se])(?![a-z])", r" To R\1"),
    (r"\bbon\b", "Bonus"),
    (r"\b(?:div|divdend)\b", "Dividend"),
    (r"\bspl\b", "Special"),
    (r"\bfin\b", "Final"),
    (r"\bint\b", "Interim"),
    (r"\b(r[se])\.(0\d+)(?![\d.])", r"\1 0.\2"),
)]


def spell_out(subject: str) -> str:
    """The action's wording with the feed's short forms written in full, for reading; the stored subject stays as NSE typed it."""
    for short, full in _SHORT_FORMS:
        subject = short.sub(full, subject)
    return subject


def classify(subject: str) -> str:
    s = spell_out(subject).lower()
    if "consolidat" in s:
        return "consolidation"
    if "split" in s or "sub-division" in s or "sub division" in s:
        return "split" if "bonus" not in s or _NOT_EQUITY_BONUS.search(s) else "bonus_split"
    if "bonus" in s and not _NOT_EQUITY_BONUS.search(s):
        return "bonus"
    if "dividend" in s:
        return "dividend"
    if "rights" in s:
        return "rights"
    if "demerger" in s or "arrangement" in s or "amalgamation" in s:
        return "restructuring"
    return "other"


def share_multiplier(subject: str) -> float | None:
    """
    Shares held after the action per share held before: Bonus 3:1 → 4.0, split
    Rs10 → Re1 → 10.0, consolidation Re1 → Rs10 → 0.1, bonus 1:1 plus split
    Rs10 → Rs5 → 4.0. None when the action doesn't change the share count (or the
    wording can't be read; the ex-date price jump is then the fallback).
    """
    m = 1.0
    found = False
    subject = spell_out(subject)
    if not _NOT_EQUITY_BONUS.search(subject):
        if b := _BONUS.search(subject):
            new, held = float(b.group(1)), float(b.group(2))
            if new > 0 and held > 0:
                m *= (new + held) / held
                found = True
    if s := _SPLIT.search(subject):
        old_fv, new_fv = float(s.group(1)), float(s.group(2))
        if 0 < new_fv < old_fv:
            m *= old_fv / new_fv
            found = True
    if c := _CONSOLIDATION.search(subject):
        old_fv, new_fv = float(c.group(1)), float(c.group(2))
        if 0 < old_fv < new_fv:
            m *= old_fv / new_fv
            found = True
    return round(m, 6) if found else None


_RIGHTS = re.compile(rf"rights\D{{0,12}}?{_NUM}\s*:\s*{_NUM}(?:.*?pre?m\w*\D{{0,12}}?{_RUPEES}{_NUM})?", re.I)


def rights_terms(subject: str) -> tuple[float, float, float | None] | None:
    """'Rights 19:67 @ Premium Rs 215 Per Share' → (19 new, for 67 held, premium 215). The premium is None when it isn't
    given ("Rights 2:7" was at ₹191, JMCPROJECT 2016), and 0 only when the wording says so. None if not a rights issue."""
    if re.search(r"ncd|warrant|debenture|entitlement", subject, re.I):
        return None
    r = _RIGHTS.search(subject)
    if not r:
        return None
    new, held = float(r.group(1)), float(r.group(2))
    premium = float(r.group(3)) if r.group(3) else 0.0 if re.search(r"(?:\bat|@) par\b", subject, re.I) else None
    return (new, held, premium) if new > 0 and held > 0 else None


def split_ratio(subject: str) -> float:
    """What the face value was divided by: Rs 10 → Re 1 is 10, whatever bonus came with it. 1 when there was no split."""
    s = _SPLIT.search(spell_out(subject))
    old, new = (float(s.group(1)), float(s.group(2))) if s else (1.0, 1.0)
    return old / new if 0 < new < old else 1.0


# Splits and bonuses that neither of NSE's lists has, read in the company's own filings after the price showed them.
# The ex-date is the day the price moved, which is the day NSE's rules give for the record date in the filing.
FILED = [
    # record date 15 Oct 2025; the split changed the ISIN from INE947T01014 to INE947T01022 the same day
    ("GICL", "SM", "INE947T01022", "Globe International Carriers Limited", date(2025, 10, 15), date(2025, 10, 15), 5,
     "Bonus 1:1 And Face Value Split (Sub-Division) - From Rs 10/- Per Share To Rs 5/- Per Share"),   # GICL_28082025151513, GICL_24092025171948
    ("KEERTI", "SM", "INE586X01012", "Keerti Knowledge and Skills Limited", date(2020, 7, 1), date(2020, 7, 2), 10,
     "Bonus 21:10"),                                                                                 # KEERTI_20052020115825, KEERTI_22062020164054
    ("NANDANI", "SM", "INE696V01013", "Nandani Creation Limited", date(2019, 4, 30), date(2019, 5, 2), 10,
     "Bonus 3:2"),                                                                                   # NANDANI_18032019184907, record date filed 20 Mar 2019
]


# What NSE's wording leaves out and the company's filing gives: {(symbol, ex-date): words added to the subject}.
FILED_WORDS = {
    ("JMCPROJECT", date(2016, 1, 11)): "@ Premium Rs 191/-",    # allotment at ₹201, filed 12 Feb 2016
    ("PATINTLOG", date(2021, 2, 17)): "At Par",                 # ₹10 a share, PATINTLOG_22032021182227_BMOutcome
    ("PATINTLOG", date(2021, 10, 28)): "At Par",                # ₹10 a share in two calls, PATINTLOG_25102021130700_Outcome25102021
    ("TFL", date(2022, 11, 4)): "At Par",                       # ₹10 a share, TFL_12112022193215
    ("PRAXIS", date(2026, 11, 18)): "At Par",                   # ₹5 a share, PRAXIS_12112026174215
    ("STLTECH", date(2016, 6, 15)): "(Demerger)",               # Sterlite Power's shares went to holders, RD_STRTECH
    ("TALWALKARS", date(2018, 3, 27)): "(Demerger)",            # into Talwalkars Lifestyles, TBVFL_26032018133927
}


def add_filed(actions: pd.DataFrame) -> pd.DataFrame:
    """The table with FILED's rows, unless NSE has since listed a split or bonus for that share within a month of it, and
    with FILED_WORDS where NSE's wording still lacks them."""
    actions = actions.copy()
    for (symbol, ex_date), more in FILED_WORDS.items():
        said = r"premium|prm|(?:at|@) par|demerg"
        here = (actions["symbol"] == symbol) & (actions["ex_date"] == ex_date) & ~actions["subject"].str.contains(said, case=False, regex=True)
        here &= actions["kind"].isin(("rights", "restructuring"))
        actions.loc[here, "subject"] += " " + more
    shares = actions[actions["multiplier"].notna()]
    rows = []
    for symbol, series, isin, company, ex_date, record_date, face, subject in FILED:
        near = shares[(shares["symbol"] == symbol) & shares["ex_date"].map(lambda d, day=ex_date: abs((d - day).days) <= 31)]
        if near.empty:
            rows.append({"symbol": symbol, "series": series, "isin": isin, "company": company, "ex_date": ex_date, "record_date": record_date,
                         "face_value": float(face), "subject": subject, "kind": classify(subject), "multiplier": share_multiplier(subject),
                         "dividend": np.nan})
    return pd.concat([actions, pd.DataFrame(rows)], ignore_index=True) if rows else actions


def dividend_per_share(subject: str) -> float | None:
    """Total dividend per share on this ex-date. Subjects often announce two at once ("Final Rs 4
    And Special Rs 10" → 14); one that states a total and then its parts ("Rs 50 (Special Rs 25 And
    Final Rs 25)") counts the total once."""
    subject = spell_out(subject)
    if not _DIVIDEND.search(subject):
        return None
    found = {m.start(1): float(m.group(1)) for rx in (_DIVIDEND, _KIND_AMOUNT) for m in rx.finditer(subject)}
    amounts = [found[k] for k in sorted(found)]
    if len(amounts) >= 3 and abs(amounts[0] - sum(amounts[1:])) < 0.01:
        return amounts[0]
    return round(sum(amounts), 4)


def _date(value: str | None) -> date | None:
    if not value or value.strip() in ("-", ""):
        return None
    for fmt in ("%d-%b-%Y", "%d-%B-%Y", "%d-%m-%Y"):
        try:
            return datetime.strptime(value.strip(), fmt).date()
        except ValueError:
            continue
    return None


def fetch_actions(start: date, end: date, client: httpx.Client | None = None, board: str = "equities") -> list[dict]:
    """Raw API rows for corporate actions with ex-dates in [start, end], for one of BOARDS."""
    params = {"index": board, "from_date": f"{start:%d-%m-%Y}", "to_date": f"{end:%d-%m-%Y}"}
    own = client is None
    client = client or httpx.Client(headers=API_HEADERS, timeout=120, follow_redirects=True)
    try:
        resp = client.get(ACTIONS_URL, params=params)
        resp.raise_for_status()
        rows = resp.json()
        return rows if isinstance(rows, list) else rows.get("data", [])  # "no data found" comes as an object
    finally:
        if own:
            client.close()


def _wording(subject: str) -> str:
    """A dividend's kind, without the meeting that decides it or how the amount is typed: NSE lists some again as
    "Annual General Meeting/Dividend - Rs 0.3 Per Share" (Pioneer Embroideries, July 2022)."""
    words = re.sub(r"(annual|extra[- ]?ordinary) general meeting|\b(agm|egm|rs|re|per share)\b|[\d.]+", " ", subject.lower())
    return " ".join(re.findall(r"[a-z]+", words))


def actions_frame(rows: list[dict]) -> pd.DataFrame:
    """API rows → typed table with kind, share multiplier and dividend per share."""
    df = pd.DataFrame(
        [
            {
                "symbol": (r.get("symbol") or "").strip().upper(),
                "series": (r.get("series") or "").strip().upper(),
                "isin": isin if (isin := (r.get("isin") or "").strip().upper()).startswith("IN") else "",  # the SME list has a number here
                "company": (r.get("comp") or "").strip(),
                "ex_date": _date(r.get("exDate")),
                "record_date": _date(r.get("recDate")),
                "face_value": pd.to_numeric(r.get("faceVal"), errors="coerce"),
                "subject": (r.get("subject") or "").strip(),
            }
            for r in rows
        ],
        columns=["symbol", "series", "isin", "company", "ex_date", "record_date", "face_value", "subject"],
    )
    df["face_value"] = df["face_value"].astype("float64")
    df["kind"] = df["subject"].map(classify)
    df["multiplier"] = df["subject"].map(share_multiplier).astype("float64")
    df["dividend"] = df["subject"].map(dividend_per_share).astype("float64")
    df = df.dropna(subset=["ex_date"]).drop_duplicates(subset=["symbol", "series", "ex_date", "subject"])
    # One dividend, worded twice. A final and an interim one on the same day stay two, even for the same amount (Dr Lal PathLabs, August 2023)
    once = df.assign(said=df["subject"].map(_wording), no_record=df["record_date"].isna())
    paid = once[df["dividend"] > 0].sort_values("no_record", kind="stable")
    df = df.drop(paid.index[paid.duplicated(["symbol", "series", "ex_date", "dividend", "said"])])
    return df.sort_values(["ex_date", "symbol"]).reset_index(drop=True)


def fetch_symbol_changes(client: httpx.Client | None = None) -> bytes:
    own = client is None
    from ..symbols import _HEADERS as ARCHIVE_HEADERS  # needs requests, which the API's container goes without; eod.py reads this module

    client = client or httpx.Client(headers=ARCHIVE_HEADERS, timeout=60, follow_redirects=True)
    try:
        resp = client.get(SYMBOL_CHANGES_URL)
        resp.raise_for_status()
        return resp.content
    finally:
        if own:
            client.close()


def symbol_changes_frame(content: bytes) -> pd.DataFrame:
    raw = pd.read_csv(io.BytesIO(content), dtype=str, keep_default_na=False)
    raw.columns = [c.strip().upper() for c in raw.columns]
    df = pd.DataFrame({
        "company": raw["NAME OF THE COMPANY"].str.strip(),
        "old_symbol": raw["OLD SYMBOL"].str.strip().str.upper(),
        "new_symbol": raw["NEW SYMBOL"].str.strip().str.upper(),
        "effective_date": raw["EFFECTIVE DATE"].map(_date),
    })
    df = df[(df["old_symbol"] != "") & (df["new_symbol"] != "") & df["effective_date"].notna()]
    return df.drop_duplicates().sort_values("effective_date").reset_index(drop=True)
