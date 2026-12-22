"""
NSE insider-trading disclosures since May 2026 (SEBI PIT Regulation 7), filed as XBRL.

  • GET /api/corporates-pit-gg?index=equities|sme|invitsreits&from_date=…&to_date=…
    the list of filings: company, broadcast time, original or revision, and a link to each file.
  • nsearchives…/corporate/xbrl/….xml (~8 KB) holds the figures: one filing can cover several
    people and several trades, each in its own "Disclosure<n>" context.

rows() gives the columns of nse_filings.insider_frame, in the old feed's words, so nothing that reads
clean/insider_trades has to know which feed a row came from. The XBRL words differ in three ways that matter:
  • "Promoter and Director" is new. The old feed had one role per person; here it counts as Promoters.
  • "Block Deal" and "Bulk Deal" are new modes. Both are trades on the exchange, so they become a market
    purchase or sale, as the side says.
  • Percentages are fractions (0.0733 is 7.33%).
"""

from __future__ import annotations

import math
import re
import xml.etree.ElementTree as ET
from datetime import date, datetime

import httpx
import pandas as pd

from .nse_filings import BASE, _num, client  # noqa: F401  (client: same headers and timeouts as the old feed)

FIRST_DAY = date(2026, 5, 3)  # the old feed's last disclosure is 2 May 2026, this list's first is 3 May
SEGMENTS = ("equities", "sme", "invitsreits")
FILE_HOST = "nsearchives.nseindia.in"


class NotXbrl(Exception):
    """NSE answered, but not with the filing: a dead link, an error page, a cut-off file."""


def _when(value) -> datetime | None:
    for fmt in ("%d-%b-%Y %H:%M:%S", "%d-%b-%Y %H:%M"):
        try:
            return datetime.strptime(str(value).strip(), fmt)
        except ValueError:
            continue
    return None


def fetch_index(c: httpx.Client, segment: str, start: date, end: date) -> list[dict]:
    resp = c.get(f"{BASE}/corporates-pit-gg",
                 params={"index": segment, "from_date": f"{start:%d-%m-%Y}", "to_date": f"{end:%d-%m-%Y}"})
    resp.raise_for_status()
    data = resp.json()
    return data.get("data") or [] if isinstance(data, dict) else data


def fetch_xml(c: httpx.Client, url: str) -> bytes:
    if httpx.URL(url).host != FILE_HOST or not url.lower().endswith(".xml"):
        raise NotXbrl(f"no file in {url!r}")
    resp = c.get(url)
    if resp.status_code in (404, 410):
        raise NotXbrl(f"{resp.status_code} for {url}")
    resp.raise_for_status()
    if b"</" not in resp.content or not resp.content.rstrip().endswith(b"xbrl>"):
        raise NotXbrl(f"not a whole XBRL file: {url}")
    return resp.content


def filing(row: dict) -> dict | None:
    """One row of the list, tidied. None without an id or a broadcast time."""
    when = _when(row.get("broadcastDateTime")) or _when(row.get("exchdisstime"))
    app_id = str(row.get("appId") or "").strip()
    if when is None or not app_id.isalnum():
        return None
    return {
        "app_id": app_id,
        "symbol": (row.get("symbol") or "").strip().upper(),
        "company": (row.get("companyName") or "").strip(),
        "broadcast_at": when,
        "regulation": (row.get("regulation") or "").strip(),
        "revision": (row.get("typeOfSubmission") or "").strip().lower() != "original",
        "remark": (row.get("revisionRemark") or "").strip(),
        "url": (row.get("xmlFileName") or "").strip(),
    }


# The filing's words -> the old feed's. A word that isn't here is kept as it is (and logged by the job).
CATEGORIES = {
    "promoter": "Promoters", "promoters": "Promoters", "promoter and director": "Promoters",
    "promoter group": "Promoter Group", "director": "Director", "kmp": "Key Managerial Personnel",
    "key managerial personnel": "Key Managerial Personnel",
    "designated person": "Employees/Designated Employees", "employee": "Employees/Designated Employees",
    "immediate relative": "Immediate relative", "directors immediate relative": "Immediate relative",
    "employees immediate relative": "Immediate relative", "promoter immediate relative": "Immediate relative",
    "connected person": "Connected Person", "trust": "Other", "other": "Other", "others": "Other",
}
SECURITIES = {"equity": "Equity Shares", "warrant": "Warrants", "warrants": "Warrants",
              "debenture": "Debentures", "debentures": "Debentures", "any other instrument": "Other"}
OTHER_SECURITIES = [(re.compile(p, re.I), name) for p, name in (  # typed by hand under "any other instrument"
    (r"\b(adr|gdr|fccb|ads)s?\b|depository receipt", "ADR/GDR/FCCB"),
    (r"^(fully paid[- ]?up )?equity( shares?)?$", "Equity Shares"),
)]
MODES = {
    "market sale": "Market Sale", "market purchase": "Market Purchase", "esop": "ESOP", "esos": "ESOP", "esps": "ESOP",
    "off market": "Off Market", "inter-se-transfer": "Inter-se-Transfer", "gift": "Gift", "others": "Others",
    "pledge creation": "Pledge Creation", "pledge release": "Revokation of Pledge",
    "revocation of pledge": "Revokation of Pledge", "revokation of pledge": "Revokation of Pledge",
    "invocation of pledge": "Invocation of pledge", "preferential offer": "Preferential Offer",
    "allotment": "Preferential Offer", "inheritance": "Others", "buy back": "Others", "conversion of security": "Conversion of security",
}
ON_EXCHANGE = {"block deal", "bulk deal"}
TRANSACTIONS = {"buy": "Buy", "sell": "Sell", "pledge": "Pledge", "pledge revoke": "Pledge Revoke",
                "pledge invoke": "Pledge Invoke"}
KNOWN = {"person_category": set(CATEGORIES.values()), "transaction": {*TRANSACTIONS.values(), "-"},
         "mode": {*MODES.values(), "Scheme of Amalgamation/Merger/Demerger/Arrangement", "Public Right", "Bonus", "-"}}

FIELDS = {
    "CategoryOfPerson": "category", "NameOfThePerson": "person", "TypeOfInstrument": "security",
    "TypeOfInstrumentOthers": "security_other", "ModeOfAcquisitionOrDisposal": "mode",
    "SecuritiesAcquiredOrDisposedTransactionType": "transaction",
    "SecuritiesAcquiredOrDisposedNumberOfSecurity": "quantity",
    "SecuritiesAcquiredOrDisposedValueOfSecurity": "value",
    "SecuritiesHeldPriorToAcquisitionOrDisposalNumberOfSecurity": "shares_before",
    "SecuritiesHeldPriorToAcquisitionOrDisposalPercentageOfShareholding": "pct_before",
    "SecuritiesHeldPostAcquistionOrDisposalNumberOfSecurity": "shares_after",  # sic: the taxonomy's spelling
    "SecuritiesHeldPostAcquistionOrDisposalPercentageOfShareholding": "pct_after",
    "DateOfAllotmentAdviceOrAcquisitionOfSharesOrSaleOfSharesSpecifyFromDate": "traded_from",
    "DateOfAllotmentAdviceOrAcquisitionOfSharesOrSaleOfSharesSpecifyToDate": "traded_to",
    "DateOfIntimationToCompany": "intimated",
}
COLUMNS = ["symbol", "company", "person", "person_category", "security_type", "transaction", "mode", "quantity", "value",
           "shares_before", "shares_after", "pct_before", "pct_after", "traded_from", "traded_to", "intimated",
           "disclosed_at"]


def _key(text: str | None) -> str:
    return re.sub(r"\s+", " ", (text or "").strip()).lower()


def _word(text: str | None, words: dict[str, str]) -> str:
    return words.get(_key(text), re.sub(r"\s+", " ", (text or "").strip()) or "-")


def mode(text: str | None, transaction: str) -> str:
    if _key(text) in ON_EXCHANGE:
        return {"Buy": "Market Purchase", "Sell": "Market Sale"}.get(transaction, "Others")
    return _word(text, MODES)


def _side(row: dict) -> dict:
    """A market purchase marked "Sell", or a sale marked "Buy": the holdings before and after say which it was."""
    says = {"Market Purchase": "Buy", "Market Sale": "Sell"}.get(row["mode"])
    before, after = row["shares_before"], row["shares_after"]
    if says and row["transaction"] in ("Buy", "Sell") and row["transaction"] != says and None not in (before, after) and before != after:
        bought = after > before
        row["transaction"], row["mode"] = ("Buy", "Market Purchase") if bought else ("Sell", "Market Sale")
    return row


def _day(text: str | None) -> datetime | None:
    try:
        return datetime.strptime((text or "").strip()[:10], "%Y-%m-%d")
    except ValueError:
        return None


def _percent(text: str | None) -> float | None:
    """A fraction of all shares, as a percentage. Over 1 it can only have been typed as a percentage."""
    value = _num(text)
    if value is None or value < 0 or value > 100:
        return None
    return round(value * 100, 4) if value <= 1 else value


def rows(xml: bytes, f: dict) -> list[dict]:
    """One row per disclosure in the filing `f` (see filing). The symbol and time come from NSE's list,
    not from the file, where the company types them."""
    root = ET.fromstring(xml)
    found: dict[str, dict[str, str]] = {}
    for el in root:
        name, context = FIELDS.get(el.tag.split("}")[-1]), el.get("contextRef")
        if name and context:
            found.setdefault(context, {}).setdefault(name, el.text or "")
    out = []
    for d in found.values():
        if _num(d.get("quantity")) is None:  # options and futures, described in other fields
            continue
        transaction = _word(d.get("transaction"), TRANSACTIONS)
        security = _word(d.get("security"), SECURITIES)
        if security == "Other" and _key(d.get("security_other")):
            typed = re.sub(r"\s+", " ", d["security_other"].strip())
            security = next((name for pattern, name in OTHER_SECURITIES if pattern.search(typed)), typed)
        out.append(_side({
            "symbol": f["symbol"], "company": f["company"],
            "person": re.sub(r"\s+", " ", (d.get("person") or "").strip()),
            "person_category": _word(d.get("category"), CATEGORIES), "security_type": security,
            "transaction": transaction, "mode": mode(d.get("mode"), transaction),
            "quantity": _num(d.get("quantity")), "value": _num(d.get("value")),
            "shares_before": _num(d.get("shares_before")), "shares_after": _num(d.get("shares_after")),
            "pct_before": _percent(d.get("pct_before")), "pct_after": _percent(d.get("pct_after")),
            "traded_from": _day(d.get("traded_from")), "traded_to": _day(d.get("traded_to")),
            "intimated": _day(d.get("intimated")), "disclosed_at": f["broadcast_at"],
        }))
    return out


# A revision names no original that can be looked up (prevAppId is empty, or a number from another list),
# so the filing it replaces is found by what the two say.
SAME = ("transaction", "mode", "quantity", "value", "shares_before", "shares_after", "traded_from", "traded_to", "intimated")
SAME_ENOUGH = 5  # of the nine above; a revision usually corrects one or two
REVISION_DAYS = 180


def _likeness(revised: list[dict], earlier: list[dict]) -> float:
    """How many of SAME agree, on average, between each revised row and that person's closest earlier row."""
    if not revised or not earlier:
        return 0.0
    total = 0
    for r in revised:
        total += max((sum(r[k] is not None and r[k] == e[k] for k in SAME)
                      for e in earlier if _key(e["person"]) == _key(r["person"])), default=0)
    return total / len(revised)


def replaced(parsed: list[tuple[dict, list[dict]]]) -> tuple[set[str], list[str]]:
    """(ids of filings a later revision replaces, ids of revisions whose original wasn't found).
    `parsed` is every filing with its rows, oldest first."""
    gone: set[str] = set()
    lost: list[str] = []
    by_symbol: dict[str, list[tuple[dict, list[dict]]]] = {}
    for f, trades in parsed:
        earlier = by_symbol.setdefault(f["symbol"], [])
        if f["revision"]:
            scored = [(_likeness(trades, was), e["broadcast_at"], e["app_id"]) for e, was in earlier
                      if e["app_id"] not in gone and (f["broadcast_at"] - e["broadcast_at"]).days <= REVISION_DAYS]
            best = max(scored, default=(0.0, None, ""))
            if best[0] >= SAME_ENOUGH:
                gone.add(best[2])
            else:
                lost.append(f["app_id"])
        earlier.append((f, trades))
    return gone, lost


# One trade, whoever files it and however often: the same person ends the same day with the same holding.
TRADE = ["symbol", "_person", "quantity", "shares_after", "traded_to"]


def once(df: pd.DataFrame, earlier: pd.DataFrame | None = None) -> pd.DataFrame:
    """Each trade once. Companies often file the same form again within minutes, without calling it a
    revision: identical rows keep the first filing's (when the market could know), corrected ones the last's.
    Trades in `earlier` (rows of the old feed) are left out. Rows repeated inside one filing are kept: they
    can be separate lots."""
    df = df.assign(_person=df["person"].map(_key))
    if earlier is not None and len(earlier):
        known = set(earlier.assign(_person=earlier["person"].map(_key))[TRADE].itertuples(index=False, name=None))
        df = df[[t not in known for t in df[TRADE].itertuples(index=False, name=None)]]
    figures = [c for c in COLUMNS if c not in ("symbol", "company", "person", "intimated", "disclosed_at")]
    drop: set = set()
    moved = df["shares_before"] != df["shares_after"]  # a pledge leaves the holding alone, so it needs every figure to match
    for keys, part, last_wins in ((["symbol", "_person", *figures], df, False),
                                  ([*TRADE, "shares_before", "transaction", "security_type", "traded_from"], df[moved], True)):
        part = part[~part.index.isin(drop)]
        for _, g in part[part.duplicated(keys, keep=False)].groupby(keys, dropna=False, sort=False):
            if g["app_id"].nunique() > 1:
                order = g.sort_values("disclosed_at", kind="stable")["app_id"]
                keep = order.iloc[-1] if last_wins else order.iloc[0]
                drop |= set(g.index[g["app_id"] != keep])
    return df[~df.index.isin(drop)].drop(columns="_person").reset_index(drop=True)


# What a market trade can be worth, against quantity x that day's price. Prices move within a day and over
# a trade's dates, so the band is wide; it is there to catch units and typing mistakes, not to judge a price.
VALUE_BAND = (0.5, 2.0)
UNITS = (1e5, 1e7)  # typed in lakh or in crore
UNIT_BAND = (0.8, 1.25)


def check_values(df: pd.DataFrame, close: pd.Series) -> pd.DataFrame:
    """Market trades whose value can't be right. `close` is each row's share price on its trade day.
    Adds value_filed (what the company typed) and value_check:
      ""                              fine, or not checked (no price that day; gifts, options and the like have no market price)
      "lakh" / "crore" / "per share"  put right: the figure fits quantity x price in that unit
      "estimated"                     nothing fits, but the holdings before and after confirm the quantity: quantity x price
      "dropped"                       nothing fits and the quantity isn't confirmed either: no value"""
    df = df.copy()
    df["value_filed"], df["value_check"] = df["value"], ""
    checked = df["mode"].isin(["Market Purchase", "Market Sale"]) & df["security_type"].eq("Equity Shares")
    expected = df["quantity"] * close
    for i in df.index[checked & expected.gt(0) & df["value"].notna()]:
        value, right = float(df.at[i, "value"]), float(expected[i])
        if VALUE_BAND[0] <= value / right <= VALUE_BAND[1]:
            continue
        scales = [(value * UNITS[0], "lakh"), (value * UNITS[1], "crore"), (value * float(df.at[i, "quantity"]), "per share")]
        nearest = min(scales, key=lambda x: abs(math.log(x[0] / right)) if x[0] > 0 else math.inf)
        fixed = nearest if UNIT_BAND[0] <= nearest[0] / right <= UNIT_BAND[1] else None
        if fixed is None:
            confirmed = abs(df.at[i, "shares_after"] - df.at[i, "shares_before"]) == df.at[i, "quantity"]
            fixed = (round(right, 2), "estimated") if confirmed else (float("nan"), "dropped")
        df.at[i, "value"], df.at[i, "value_check"] = fixed
    return df
