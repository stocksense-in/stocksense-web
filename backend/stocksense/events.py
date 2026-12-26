"""
Company events (M2.3) — what a company has told the exchange over the past year, and what
its promoters and directors did with their own shares — written to backend/data/events.json,
which the API serves at /stocks/{symbol}/events. The public API never reads the lake.

    python -m stocksense events-export

Announcements: NSE files ~180k a year, most of them routine (newspaper copies, trading-window
notices, investor-meet schedules). Only the kinds a beginner should notice are kept, each
tagged with a group:

  warning     defaults, fraud, forensic audits, insolvency, an auditor resigning, trading
              suspended, operations disrupted or closed, results delayed
  legal       regulatory actions, litigation, licences granted or withdrawn
  results     board-meeting outcomes and financial-result filings
  orders      orders and contracts won
  deals       acquisitions, mergers, demergers, disposals, restructuring, tie-ups, open offers
  capital     dividends, bonuses, splits, buybacks, rights, preferential issues, QIPs
  rating      credit ratings
  management  appointments, resignations, changes in directors or auditors
  business    press releases, capacity, new products, monthly business updates
  exchange    the exchange asking about a price or volume spike or a news report

Insider trades: market purchases and sales by promoters, directors and key managers over
the year to the newest disclosure in the lake.

Bulk and block deals: the past year's largest-holder-sized trades (over 0.5% of the company in
a day, or ₹10 crore+ in the block window), with who bought or sold. Collected daily from
27 Nov 2026, so the history is short at first.
"""

from __future__ import annotations

import json
import re
from collections import Counter
from datetime import date, datetime, timedelta, timezone
from fractions import Fraction
from pathlib import Path

import pandas as pd

from .config import DATA_DIR
from .exact import exact, half_up, total
from .files import write_atomic

OUTPUT = DATA_DIR / "events.json"
WINDOW_DAYS = 365        # announcements kept from the past year
PER_COMPANY = 8          # announcements per company (warnings always make the cut)
INSIDER_DAYS = 365       # insider trades over a year, the window insider_record.py tested
# Bought or sold on the exchange too, but no sign of what insiders think of the share: Bajaj Finance's
# debentures at Rs 1 lakh each came to a "purchase" of Rs 300 crore. Units of a REIT or InvIT are its shares.
NOT_SHARES = r"(?i)debenture|bond|preference|warrant|rights|government|loan"
INSIDER_TRADES = 6       # most recent insider trades listed
TITLE_CHARS = 160
RUPEES_PER_CRORE = 10_000_000
INSIDERS = ("Promoters", "Promoter Group", "Director", "Key Managerial Personnel")
SIDES = {"Market Purchase": "buy", "Market Sale": "sell"}
DEALS = 6                # most recent bulk/block deals listed

# First match wins, so the red flags and exchange queries are tested before the broad groups.
GROUPS: list[tuple[str, re.Pattern]] = [(g, re.compile(p, re.I)) for g, p in [
    ("warning", r"default|fraud|forensic|insolvency|resignation of statutory auditor|suspension of trading|"
                r"strikes|disruption of operations|closure of operations|delayed/non-submission|rescission"),
    ("exchange", r"spurt in volume|price movement|verification|clarification"),
    ("legal", r"action\(s\)|litigation|material issue|licenses"),
    ("results", r"outcome of board meeting|financial result|integrated filing- financial|board meeting cancelled|"
                r"revision of financial"),
    ("orders", r"bagging|awarding of order"),
    ("deals", r"acquisition|amalgamation|merger|sale or disposal|scheme of arrangement|diversification|"
              r"restructuring|memorandum of understanding|^agreements$|tie up|open offer|delisting"),
    ("capital", r"dividend|^bonus$|stock split|buy ?back|rights issue|preferential issue|qualified institutional|"
                r"offer for sale|issue of securities"),
    ("rating", r"credit rating"),
    ("management", r"appointment|change in management|resignation|change in director|cessation|retirement|"
                   r"demise|change in auditors"),
    ("business", r"press release|capacity addition|commencement of commercial|product launch|"
                 r"monthly business updates|new line\(s\) of business|postponement of commercial"),
]]

# Routine: a partly paid-up series or a debenture reaching its end is "suspended", which isn't a red flag.
_ROUTINE_SUSPENSION = re.compile(r"partly paid|debenture|commercial paper|bonds?\b|\bNCD", re.I)
LINK_PREFIX = "https://nsearchives.nseindia.com/corporate/"  # the .in mirror's links are kept whole

_QUOTED = re.compile(r"(?:regarding|about|on)\s+'(.+)'\.?\s*$", re.S)
_TITLED = re.compile(r'titled\s+(?:as\s+)?["“](.+?)["”]', re.S)
# NSE's and the companies' wrappers around what actually happened, removed from the front.
_WRAPPERS = [re.compile(p, re.I) for p in (
    r"^.*?has informed the Exchange\s*(?:about|regarding|that|on)?\s*",
    r"^.*?has submitted to the Exchange,?\s*",
    r"^Members of the Exchange are hereby informed that\s*",
    r"^(?:the\s+)?(?:outcome of (?:the\s+)?board meeting\s*[-–:]?\s*)?disclosure (?:under|pursuant to) regulation 30 "
    r"(?:\(\d+\)\s*)?(?:read with [^,]*?)?of (?:the\s+)?SEBI \(Listing Obligations and Disclosure Requirements\) "
    r"Regulations,?\s*2015\s*(?:\(\s*(?:SEBI\s+)?Listing Regulations\s*\)|\(\s*LODR\s*\))?\s*[-–:,]*\s*",
    r"^(?:intimation for submission of\s+)?media release (?:on|for) the subject\s*",
)]


RANK = {name: i for i, name in enumerate(("warning", "legal", "results", "orders", "deals", "capital", "rating", "management", "business", "exchange"))}


def group_of(category: str | None, summary: str | None = None) -> str | None:
    if category == "Suspension of Trading" and _ROUTINE_SUSPENSION.search(summary or ""):
        return None
    for name, pattern in GROUPS:
        if category and pattern.search(category):
            return name
    return None


# NSE's text has a "?" where a character was lost. Two of them can only have been one thing: the rupee sign before an
# amount in crore, lakh or "/-", and the apostrophe before an s. The rest stay as filed: "? 800 kV" may have been ± or
# nothing at all, and a guess would put words in the company's mouth.
_LOST_RUPEE = re.compile(r"(?<![\w.?])\?\s?(?=\d[\d,.]*(?:\s*(?:cr|crores?|lakhs?|lacs?)\b|\s*/-))", re.I)
_LOST_APOSTROPHE = re.compile(r"(?<=[A-Za-z])\?(?=s\b)")


def repaired(text: str) -> str:
    return _LOST_APOSTROPHE.sub("’", _LOST_RUPEE.sub("₹", text))


def title_of(summary: str | None, category: str) -> str:
    """The announcement's own words without NSE's "X Limited has informed the Exchange regarding" wrapper."""
    text = " ".join((summary or "").split())
    quoted = _QUOTED.search(text)
    if quoted:
        text = quoted.group(1)
    titled = _TITLED.search(text)
    if titled:
        text = titled.group(1)
    for wrapper in _WRAPPERS:
        text = wrapper.sub("", text)
    text = repaired(text).strip(" .'-–:,\ufffd") or category
    text = text[0].upper() + text[1:]
    return text if len(text) <= TITLE_CHARS else text[: TITLE_CHARS - 1].rstrip() + "…"


def short_link(url: str | None) -> str | None:
    """Filing PDFs all live under NSE's archive folder; keep only the file name (the API restores the address)."""
    if not isinstance(url, str) or not url:  # missing attachments come through as NaN
        return None
    return url[len(LINK_PREFIX):] if url.startswith(LINK_PREFIX) else url


def full_link(link: str | None) -> str | None:
    return None if not link else link if link.startswith("http") else LINK_PREFIX + link


def _cr(value) -> float | None:
    """Rupees, a figure or an exact sum, in crore."""
    return None if value is None or value != value else half_up((value if isinstance(value, Fraction) else exact(value)) / RUPEES_PER_CRORE)


def money(crore: float) -> str:
    """₹ amounts the way Indian readers say them: lakh under a crore."""
    if 0 < abs(crore) < 1:
        return f"₹{crore * 100:,.1f} lakh".replace(".0 lakh", " lakh")
    return f"₹{crore:,.1f} cr".replace(".0 cr", " cr")


def cases_not_its_own(df: pd.DataFrame, letters: dict[str, str] | None) -> pd.Series:
    """True for filings under NSE's insolvency categories that aren't a red flag about this company: a subsidiary's or a
    customer's case, one that ended, or a filing whose words and letter don't say what happened."""
    from . import insolvency  # it reads links with this module

    def quiet(r) -> bool:
        if not insolvency.CATEGORY.match(r.category or ""):
            return False
        signal, _, _ = insolvency.signal_with_letter(r.category, r.summary, getattr(r, "company", None) or "", r.attachment, letters)
        return signal in ("other", "ended", "bare", "none")

    return pd.Series([quiet(r) for r in df.itertuples()], index=df.index, dtype=bool)


def announcements(df: pd.DataFrame, today: date, letters: dict[str, str] | None = None) -> dict[str, dict]:
    """symbol -> {"items": [...], "counts": {group: n}} over the past year."""
    if not len(df):
        return {}
    df = df.copy()
    known = {c: group_of(c) for c in df["category"].unique()}  # some hundred categories, 180,000 announcements
    df["group"] = [group_of(c, s) if c == "Suspension of Trading" else known[c] for c, s in zip(df["category"], df["summary"])]
    df = df[df["group"].notna() & df["symbol"].notna()]
    df.loc[cases_not_its_own(df, letters), "group"] = "legal"
    df["at"] = pd.to_datetime(df["broadcast_at"])
    df = df[df["at"] >= pd.Timestamp(today - timedelta(days=WINDOW_DAYS))]
    df["title"] = [title_of(s, c) for s, c in zip(df["summary"], df["category"])]
    # NSE sometimes posts the same filing twice a few minutes apart; keep a copy with the PDF.
    df["has_link"] = df["attachment"].map(lambda u: isinstance(u, str) and bool(u))
    # Many are filed in the same minute, often under two categories: the graver group comes first, then the rest by name
    df["rank"] = df["group"].map(RANK)
    same_minute = ["rank", "category", "title", "attachment", "summary"]
    df = (df.sort_values(["has_link", "at", *same_minute], ascending=[False, False] + [True] * len(same_minute))
          .drop_duplicates(["symbol", "title"])
          .sort_values(["at", *same_minute], ascending=[False] + [True] * len(same_minute)))
    by_symbol: dict[str, list] = {}
    for r in df[["symbol", "at", "group", "category", "title", "attachment"]].itertuples(index=False):
        by_symbol.setdefault(r.symbol, []).append(r)
    out = {}
    for symbol, rows in by_symbol.items():
        warnings = [i for i, r in enumerate(rows) if r.group == "warning"][:PER_COMPANY // 2]
        others = [i for i, r in enumerate(rows) if r.group != "warning"][:PER_COMPANY - len(warnings)]
        out[symbol] = {
            "items": [{"at": r.at.isoformat(timespec="minutes"), "group": r.group, "category": r.category,
                       "title": r.title, "link": short_link(r.attachment)} for r in (rows[i] for i in sorted(warnings + others))],
            "counts": dict(Counter(r.group for r in rows).most_common()),
        }
    return out


def insider_trades(df: pd.DataFrame) -> tuple[dict[str, dict], str | None]:
    """symbol -> {"bought_cr", "sold_cr", "buys", "sells", "trades": [...]}, and the feed's last day."""
    if not len(df):
        return {}, None
    df = df.copy()
    df["day"] = pd.to_datetime(df["date"])
    last = df["day"].max()
    df = df[df["person_category"].isin(INSIDERS) & df["mode"].isin(SIDES) & df["symbol"].notna()
            & (df["day"] > last - pd.Timedelta(days=INSIDER_DAYS))]
    if "security_type" in df:
        df = df[~df["security_type"].fillna("").str.contains(NOT_SHARES)]
    df["side"] = df["mode"].map(SIDES)
    df["value"] = pd.to_numeric(df["value"], errors="coerce")
    # Only a few are listed, and many can share a day: the largest say most. The rest of the order only keeps it the same every time
    df = df.sort_values(["day", "value", "side", "person", "person_category", "pct_after"], ascending=[False, False, True, True, True, False])
    out = {}
    for symbol, g in df.groupby("symbol", sort=False):
        value = g["value"]
        out[symbol] = {
            "bought_cr": _cr(total(value[g["side"] == "buy"])), "sold_cr": _cr(total(value[g["side"] == "sell"])),
            "buys": int((g["side"] == "buy").sum()), "sells": int((g["side"] == "sell").sum()),
            "trades": [{"date": r.day.date().isoformat(), "person": person_name(r.person), "role": r.person_category,
                        "side": r.side, "value_cr": _cr(r.value),
                        "pct_after": None if pd.isna(r.pct_after) else round(float(r.pct_after), 2)}
                       for r in g.head(INSIDER_TRADES).itertuples()],
        }
    return out, last.date().isoformat()


INITIALISMS = {"HUF", "LIC", "SBI", "UTI", "ICICI", "IIFL", "AIF", "FPI", "NPS", "PPFAS", "BNP", "JM", "UBS", "BOFA",
               "II", "III", "IV", "VI", "VII", "VIII", "IX", "XI", "XII"}
ABBREVIATIONS = {"LTD", "PVT", "CO", "MFG", "SVCS"}  # no vowels, but words: Ltd., Pvt.
SHORT_WORDS = {"OF", "IN", "TO", "BY", "AT", "ON", "AN", "OR", "AS"}  # two letters but ordinary words


def client_name(raw: str) -> str:
    """NSE's upper-case client name, readable: OLD BRIDGE MUTUAL FUND -> Old Bridge Mutual Fund,
    keeping initialisms (BCP, HDFC, LLC: no vowels; HUF, SBI, II…: known; QE, JM: two letters) as they are."""
    words = []
    for w in str(raw).split():
        core = w.strip(".,()&-")
        up = core.upper()
        if words and up in SHORT_WORDS:
            words.append(w.replace(core, core.lower()))
            continue
        initialism = core.isalpha() and up not in ABBREVIATIONS and (
            up in INITIALISMS or not set(up) & set("AEIOUY") or (len(up) == 2 and up not in SHORT_WORDS))
        words.append(w if initialism or not core.isalpha() else w.replace(core, core.capitalize()))
    return " ".join(words)


TITLES = {"MR", "MRS", "MS", "DR", "SMT", "SHRI", "SH", "KUM", "JR", "SR"}
SHORT_NAMES = {"OM", "JI", "DE", "LA", "DA"}  # two letters, but a name and not initials
_LOST_SPACE = re.compile("(?<=[a-z])\ufffd+(?=[A-Z])")


def person_name(raw: str) -> str:
    """An insider's name as filed, except that one all in capitals is made readable: MRS. OM DEVI JAIN -> Mrs. Om Devi Jain.
    Letters that may be initials stay (B N AGARWAL -> B N Agarwal), and so does any name already in small letters."""
    name = " ".join(_LOST_SPACE.sub(" ", str(raw)).split())
    if name != name.upper():
        return name
    words = []
    for w in client_name(name).split():
        core = w.strip(".,()&-")
        words.append(w.replace(core, core.capitalize()) if core.upper() in TITLES | SHORT_NAMES else w)
    return " ".join(words)


def deals_by_company(df: pd.DataFrame | None) -> tuple[dict[str, list[dict]], str | None]:
    """symbol -> the latest bulk/block deals, and the first day of deals in the data. A block
    trade over 0.5% of the company is reported in both files: it's listed once, as a block deal."""
    if df is None or not len(df):
        return {}, None
    df = df.copy()
    df["day"] = pd.to_datetime(df["date"])
    first = df["day"].min()
    df["_block"] = df["kind"] == "block"
    df = (df.sort_values("_block", ascending=False)
            .drop_duplicates(["day", "symbol", "client", "side", "quantity", "price"])
            .sort_values(["day", "value_cr", "side", "client", "kind", "quantity", "price"], ascending=[False, False] + [True] * 5))
    out = {}
    for symbol, g in df.groupby("symbol", sort=False):
        out[symbol] = [{"date": r.day.date().isoformat(), "kind": r.kind, "client": client_name(r.client), "side": r.side,
                        "quantity": int(r.quantity), "price": round(float(r.price), 2),
                        "value_cr": round(float(r.value_cr), 2)}
                       for r in g.head(DEALS).itertuples()]
    return out, first.date().isoformat()


def build(ann: pd.DataFrame, insiders: pd.DataFrame, today: date | None = None,
          deals: pd.DataFrame | None = None, letters: dict[str, str] | None = None) -> dict:
    today = today or date.today()
    notices = announcements(ann, today, letters)
    trades, insider_until = insider_trades(insiders)
    big, deals_since = deals_by_company(deals)
    companies = {s: {"announcements": notices.get(s, {}).get("items", []),
                     "counts": notices.get(s, {}).get("counts", {}),
                     "insiders": trades.get(s), **({"deals": big[s]} if s in big else {})}
                 for s in sorted(set(notices) | set(trades) | set(big))}
    return {"generated_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
            "source": "NSE corporate announcements, insider-trading disclosures (SEBI PIT) and bulk/block deals",
            "since": (today - timedelta(days=WINDOW_DAYS)).isoformat(),
            "insiders_until": insider_until, "deals_since": deals_since, "companies": companies}


def insiders_buying(entry: dict | None) -> bool:
    """Promoters and directors put more of their own money in than they took out."""
    ins = (entry or {}).get("insiders")
    return bool(ins and ins["buys"] and (ins["bought_cr"] or 0) > (ins["sold_cr"] or 0))


def red_flags(entry: dict | None) -> int:
    """Red-flag filings (defaults, insolvency, forensic audits, an auditor resigning…) in the past year."""
    return int(((entry or {}).get("counts") or {}).get("warning", 0))


def insider_note(entry: dict | None, until: str | None) -> str | None:
    """One plain sentence on what the promoters and directors did, with the usual caution."""
    ins = (entry or {}).get("insiders")
    if not ins or not (ins["buys"] or ins["sells"]):
        return None
    when = f" in the year to {date.fromisoformat(until).strftime('%b %Y')}" if until else ""
    bought, sold = ins["bought_cr"] or 0, ins["sold_cr"] or 0
    text = (f"Promoters, directors and key managers bought {money(bought)} and sold {money(sold)} "
            f"of shares on the market{when}.")
    if bought > sold:
        return text + (" From 2016 to 2025, shares whose insiders had bought went on to do better over the next year than others "
                       "their size, by about 7 points on average. They lost money about as often, though, at 45 in 100, "
                       "so it is a reason to look closer and not a reason to buy.")
    return text + (" Insiders sell for many reasons (taxes, spreading their wealth, a family split), "
                   "so selling alone says less than buying.")


def write(lake, output: Path = OUTPUT, today: date | None = None) -> dict:
    today = today or date.today()
    since = (today - timedelta(days=WINDOW_DAYS)).isoformat()
    present = set(lake.datasets())
    ann = (lake.query("select symbol, company, category, summary, attachment, broadcast_at from announcements "
                      "where date >= ?", [since]) if "announcements" in present else pd.DataFrame())
    # A company that changed its symbol keeps the trades disclosed under the old one
    symbol, renames = "i.symbol", ""
    if "symbol_map" in present:
        symbol = "coalesce(m.current_symbol, i.symbol)"
        renames = "left join symbol_map m on m.traded_symbol = i.symbol and i.date >= m.valid_from and i.date < m.until "
    ins = (lake.query(f"select {symbol} as symbol, person, person_category, security_type, mode, value, pct_after, i.date from insider_trades i {renames}"
                      f"where i.date >= (select max(date) from insider_trades) - interval {INSIDER_DAYS} day")
           if "insider_trades" in present else pd.DataFrame())
    deals = (lake.query("select date, kind, symbol, client, side, quantity, price, value_cr from deals "
                        "where date >= ?", [since]) if "deals" in present else None)
    from . import insolvency

    doc = build(ann, ins, today, deals, insolvency.load_letters(lake))
    output.parent.mkdir(parents=True, exist_ok=True)
    write_atomic(output, json.dumps(doc, separators=(",", ":"), ensure_ascii=False))
    return doc
