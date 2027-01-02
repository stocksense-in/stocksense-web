"""
Prospectus (DRHP / RHP) scanner — finds the risk disclosures new investors most
often miss, and quotes the page each finding came from so it can be checked.

Pattern-based, not AI: every rule is a readable regular expression over the
prospectus text. It can miss risks that are worded unusually; it never replaces
reading the "Risk Factors" chapter.

    from stocksense.rhp import scan_pdf
    result = scan_pdf(open("drhp.pdf", "rb").read())
"""

from __future__ import annotations

import io
import json
import re
from dataclasses import asdict, dataclass, field
from functools import lru_cache
from typing import Callable

from . import rhp_tables as tables
from .config import DATA_DIR
from .quick_pdf import Letters

HIGH, MEDIUM, LOW = "high", "medium", "low"
# Each rule's record on past IPOs (ml/ipo_flags.py): how flagged issues did after listing.
EVIDENCE_FILE = DATA_DIR / "rhp_evidence.json"
_ORDER = {HIGH: 0, MEDIUM: 1, LOW: 2}
MAX_EVIDENCE = 3


class ScanError(ValueError):
    """The file can't be scanned; the message is safe to show to a user."""


@dataclass
class Evidence:
    page: int  # 1-based
    quote: str


@dataclass
class Finding:
    id: str
    title: str
    severity: str
    summary: str
    why: str
    evidence: list[Evidence]
    track_record: str | None = None  # how past IPOs with this flag did after listing


@dataclass
class ScanResult:
    pages: int
    findings: list[Finding] = field(default_factory=list)
    clear: list[dict] = field(default_factory=list)  # rules that ran and found nothing to warn of; `note` says what was read instead
    unread: list[dict] = field(default_factory=list)  # rules that couldn't read what they needed: not the same as nothing

    def to_dict(self) -> dict:
        return asdict(self)


@dataclass
class _Hit:
    page: int
    match: re.Match
    quote: str


class Sought:
    """
    Words that a rule looks for. `loose` is the same pattern for a page's letters without their spaces: where the pattern
    matches the page, `loose` matches its letters, so a page where no `loose` matches needn't be laid out (`may_matter`).
    """

    every: list[Sought] = []

    def __init__(self, pattern: str):
        self.regex = re.compile(pattern, re.IGNORECASE)
        loose = re.sub(r"\[\\s-\]\+?", "-*", pattern).replace("(?<![a-z])", "")
        in_a_set = re.search(r"\[[^\]]*\\[sS]", loose)
        loose = re.sub(r"\\s[+*?]?|\\b", "", loose)
        if in_a_set or re.search(r"\\[sSB]|\(\?[=!<]|[$ ]", loose):
            raise ValueError(f"This pattern can't be asked of letters without spaces: {pattern}")
        self.loose = re.compile(loose, re.IGNORECASE)
        self.every.append(self)


def _find(pages: list[str], sought: Sought, limit: int = 50) -> list[_Hit]:
    """Every match with ~220 characters of context and its page number."""
    hits: list[_Hit] = []
    for number, text in enumerate(pages, start=1):
        for match in sought.regex.finditer(text):
            if len(hits) >= limit:
                return hits
            start, end = max(0, match.start() - 80), min(len(text), match.end() + 140)
            quote = re.sub(r"\s+", " ", text[start:end]).strip()
            hits.append(_Hit(number, match, ("…" if start else "") + quote + ("…" if end < len(text) else "")))
    return hits


def _evidence(hits: list[_Hit]) -> list[Evidence]:
    """Up to three distinct quotes (the same sentence often matches more than once)."""
    seen: set[str] = set()
    out: list[Evidence] = []
    for h in hits:
        key = f"{h.page}:{h.quote[:120]}"
        if key not in seen:
            seen.add(key)
            out.append(Evidence(h.page, h.quote))
        if len(out) == MAX_EVIDENCE:
            break
    return out


def _places(hits: list[_Hit]) -> str:
    n = len({h.page for h in hits})
    return "on 1 page" if n == 1 else f"on {n} pages"


_WORD_NUMBERS = {"one": 1, "two": 2, "three": 3, "five": 5, "ten": 10, "twenty": 20}
MONEY = r"(?:₹|rs\.?|inr)\s?([\d,]+(?:\.\d+)?)\s?(crores?|million|lakhs?|billion)"


def _inr(crore: float) -> str:
    """₹1,234 crore; an amount under ₹10 crore keeps a decimal, as "₹0 crore" would say there is none."""
    if 0 < crore < 0.05:
        return "under ₹0.1 crore"
    return f"₹{crore:,.1f} crore" if 0 < crore < 9.95 else f"₹{round(crore):,} crore"


def _about(crore: float) -> str:
    return _inr(crore) if crore < 0.05 else f"about {_inr(crore)}"


MOST_LETTERS = 50_000  # on a real page: a full one has about 5,000


def may_matter(number: int, letters: str) -> int:
    """How many pages to lay out for this one (0-based), told from its letters without their spaces: 0 when no rule could find
    anything on it, 2 when the page before counts as well. When in doubt, 1: the rules then read it as ever."""
    if tables.may_hold_table(number, letters):
        return 2  # the unit of its figures can stand where the table began
    return int(len(letters) > MOST_LETTERS or any(s.loose.search(letters) for s in Sought.every))


def _on(page: int, text: str, match: re.Match | None, start: int, end: int) -> _Hit:
    """A hit on part of a page's text in one line."""
    return _Hit(page, match, ("…" if start else "") + text[start:end].strip() + ("…" if end < len(text) else ""))


# negations, and hypotheticals ("adjusted for the audit qualifications, if any"; "may issue a qualified opinion")
_NEGATION = re.compile(r"\b(?:no|not|nil|neither|nor|without|none|if any|may|could|might|would)\b", re.I)


def _sentence(pages: list[str], hit: _Hit) -> tuple[str, int]:
    """The sentence around a match's own position in the raw page (matches can span line breaks), and where the match starts in it."""
    text = pages[hit.page - 1]
    start = max((m.end() for m in _SENTENCE_END.finditer(text, 0, hit.match.start())), default=0)
    after = _SENTENCE_END.search(text, hit.match.end())
    return text[start: after.start() + 1 if after else len(text)], hit.match.start() - start


def _stated(pages: list[str], pattern: Sought) -> list[_Hit]:
    """Hits in sentences that say something happened, not that it didn't ("there are no qualifications")."""
    return [h for h in _find(pages, pattern) if not _NEGATION.search(_sentence(pages, h)[0])]


_SENTENCE_END = re.compile(r"\.\s")


# ── Rules ────────────────────────────────────────────────────────────────────
# Each rule returns (severity, summary, hits), None when it looked and found nothing, or UNREAD when it
# couldn't find the figures it needs. "We couldn't tell" must never be shown as "we found nothing".
# CLEAR in place of a severity: nothing to warn of, with a sentence on what was read.

UNREAD, CLEAR = "unread", "clear"
RuleResult = tuple[str, str, list[_Hit]] | str | None


_HOW_MANY = r"(?:top|largest|biggest)\s+(?:\(?(\d{1,2}|one|two|three|five|ten|twenty)\)?\s+(?:\(\d{1,2}\)\s+)?)?"
_CUSTOMERS = Sought(_HOW_MANY + r"(customers?|clients?)\b")
_SUPPLIERS = Sought(_HOW_MANY + r"(suppliers?|vendors?)\b")
_SALES = re.compile(r"revenue|sales|turnover|income|invoic", re.I)
_BUYING = re.compile(r"purchase|material|procure|\bcosts?\b|expense|suppl(?:y|ies)\b", re.I)
_NOT_A_SHARE = re.compile(r"receivable|debtor|payable|creditor|order\s*book|related\s+part|compared|increase|decrease|growth", re.I)
_A_TABLE = re.compile(r"%|\bNotes?\b|\bParticulars\b", re.I)  # between the words and the figure: it is another row's
_PERCENT = r"\d{1,3}(?:\.\d{1,3})?\s?%"
_THRESHOLD = re.compile(r"(?:more|less|greater|higher|lower)\s+than\s*$|exceed\w{0,3}\s*$|at\s+least\s*$|up\s?to\s*$", re.I)
_MONEY_OR_SHARE = re.compile(MONEY + r"|" + _PERCENT, re.I)
_BARE = re.compile(r"(?<![\d,.])[\d,]{1,20}\.\d{1,2}(?![\d.])")
# a table's row, with an amount and a percentage for each period: "Top 10 customers 1,422.74 42.61 1,074.96 36.87 875.56 48.01"
_PAIRS = re.compile(r"[\s*#^@()\d]{0,8}?((?:\s[\d,]{1,20}\.\d{1,2}\s\d{1,3}(?:\.\d{1,2})?\s?%?(?=\s|$)){2,6})")
_PAIR = re.compile(r"\s([\d,]{1,20}\.\d{1,2})\s(\d{1,3}(?:\.\d{1,2})?)\s?%?(?=\s|$)")
_RANKED = re.compile(r"(?:second|third|fourth|fifth|2nd|3rd|4th|5th|next)[\s-]+$", re.I)
_LOST_SPACE = re.compile(r"(?<![\d.,])([1-9])\s(\d\.\d{1,3}\s?%)")  # "7 0.9%"
_ANOTHER_GROUP = re.compile(r"\b(?:top|largest)\s+(?:\w{1,8}|\d{1,2})\s*(?:\(\d{1,2}\)\s*)?(?:customers?\s*|suppliers?\s*)?(?:and|&)\s+(?:our\s+)?$", re.I)
_PERCENTS = re.compile(_PERCENT + r"(?:\s?(?:,|and|&|,\s?and)\s?" + _PERCENT + r"){0,7}")
_ONE_PERCENT = re.compile(r"(\d{1,3}(?:\.\d{1,3})?)\s?%")
_FULL_STOP = re.compile(r"\.\s+[A-Z]")
_FROM = re.compile(r"(?:from|by|to|on)\s+(?:our\s+|the\s+|its\s+)?$", re.I)


def _dependence(pages: list[str], sought: Sought, of: re.Pattern) -> dict[int, tuple[list[float], _Hit, float | None]]:
    """{how many: (their share in each period, hit, the latest of them if it can be told)}: the first statement of what the top 10, the top 5 or the largest one bring."""
    found: dict[int, tuple[list[float], _Hit, float | None]] = {}
    for hit in _find(pages, sought, limit=120):
        said, many = hit.match.group(1), hit.match.group(2).lower().endswith("s")
        if many and not said:
            continue  # "our largest customers": of how many it doesn't say
        n = (_WORD_NUMBERS.get(said.lower()) or int(said)) if said else 1
        if n in found or not n:
            continue
        text = pages[hit.page - 1]
        if _RANKED.search(text[max(0, hit.match.start() - 12): hit.match.start()]):
            continue
        after = _LOST_SPACE.sub(r"\1\2", text[hit.match.end(): hit.match.end() + 420])
        stop = _FULL_STOP.search(after)
        after = after[: stop.start()] if stop else after
        row = _PAIRS.match(text, hit.match.end())
        if row and "%" in text and of.search(text) and not _NOT_A_SHARE.search(text[max(0, hit.match.start() - 60): hit.match.start()]):
            pairs = [(float(a.replace(",", "") or 0), float(b)) for a, b in _PAIR.findall(row.group(1))]
            # an amount is always more than its percentage, so swapped or unrelated columns are left alone
            if all(0 < b <= 100 and a > b for a, b in pairs):
                found[n] = _latest([b for _, b in pairs], hit, tables.latest_place(tables.table_heading(tables.one_line(text[: hit.match.start()]))))
                continue
        another = sought.regex.search(after)  # "our top ten customers, with our largest customer contributing 30%"
        figures = _PERCENTS.search(after, 0, another.start() if another else len(after))
        about = after[: figures.end() + 120] if figures else ""
        if another:
            about = about[: another.start()]
        before = text[max(0, hit.match.start() - 260): hit.match.start()]
        if re.search(r"\b(?:among|amongst|loss\s+of|the\s+said)\s+(?:our\s+)?$", before, re.I):
            continue  # some of them, not all
        if not figures:  # "57% of our revenue came from our top ten customers"
            figures = next(iter(reversed(list(_PERCENTS.finditer(before)))), None) if _FROM.search(before) else None
            about = before[figures.start():] if figures else ""
            if _FULL_STOP.search(about) or (figures and not re.match(r"[\s,]*of\b", before[figures.end():])):
                continue
        between = after[: figures.start()] if figures and figures.string is after else ""
        if figures and _THRESHOLD.search(between) and "." not in figures.group(0):
            continue  # "don't contribute more than 50%" gives a limit, not their share
        if not figures or _A_TABLE.search(between) or _NEGATION.search(between) or len(_BARE.findall(_MONEY_OR_SHARE.sub("", between))) >= 3 or not of.search(about) or _NOT_A_SHARE.search(about):
            continue
        shares = [float(x) for x in _ONE_PERCENT.findall(figures.group(0))]
        if len(shares) > 1 and _ANOTHER_GROUP.search(before):  # "our top five and top 10 customers contributed 38.60% and 55.70%"
            shares = shares[-1:]
        if 0 < max(shares) <= 100:
            began = max((m.end() - 1 for m in _FULL_STOP.finditer(before)), default=0)  # the years stand before the words or after the figures
            found[n] = _latest(shares, hit, tables.latest_said(before[began:] + " " + after, len(shares)))
    return found


def _latest(shares: list[float], hit: _Hit, place: int | None) -> tuple[list[float], _Hit, float | None]:
    return shares, hit, shares[0] if len(shares) == 1 else None if place is None else shares[place]


def _level(shares: list[float], latest: float | None, high: float, medium: float, low: float = 0) -> str | None:
    """By the latest period. When it can't be told, the largest counts, but as high only if every period is:
    the largest may be long past."""
    top = max(shares) if latest is None else latest
    return HIGH if (min(shares) if latest is None else top) >= high else MEDIUM if top >= medium else LOW if top >= low else None


def _between(shares: list[float], latest: float | None, whole: str = "") -> str:
    """"about 57% of revenue"; "59% of revenue in the latest period (54% to 59% over all shown)"; only the range, when the latest can't be told."""
    low, high = round(min(shares)), round(max(shares))
    if len(shares) == 1:
        return f"about {shares[0]:g}%{whole}"
    if latest is None:
        return f"{low}% to {high}%{whole} over the periods shown (we couldn't tell which is the latest)" if low != high else f"about {high}%{whole} in the periods shown"
    return f"{round(latest)}%{whole} in the latest period" + (f" ({low}% to {high}% over all shown)" if low != high else "")


def _few(pages: list[str], sought: Sought, of: re.Pattern, who: str, verb: str, whole: str, levels: tuple[float, float, float], alone: tuple[float, float, float]) -> RuleResult:
    found = _dependence(pages, sought, of)
    if not found:  # "top ten customers" somewhere, with a share that couldn't be read, isn't "it says nothing about them"
        return UNREAD if any(h.match.group(1) for h in _find(pages, sought)) else None
    if 1 in found:  # a group can't bring less than its largest one: then it was something else that was counted
        found = {n: f for n, f in found.items() if n == 1 or max(f[0]) >= max(found[1][0])}
    group = 10 if 10 in found else max(found)
    shares, hit, latest = found[group]
    high, medium, low = levels if group > 1 else alone
    level = _level(shares, latest, high, medium, low)
    text = (f"The top {group} {who}s {verb} " if group > 1 else f"The largest {who} alone {verb}s ") + _between(shares, latest, f" of {whole}") + "."
    hits = [hit]
    if group > 1 and 1 in found:
        one, one_hit, one_latest = found[1]
        text += f" The largest one alone: {_between(one, one_latest)}."
        own = _level(one, one_latest, *alone[:2])
        hits.append(one_hit)
        if own == HIGH:
            level = HIGH
        elif own == MEDIUM and level != HIGH:
            level = MEDIUM
    return (level, text, hits) if level else None


def _customer_concentration(pages: list[str]) -> RuleResult:
    return _few(pages, _CUSTOMERS, _SALES, "customer", "bring", "revenue", (50, 25, 0), (30, 15, 0))


def _supplier_concentration(pages: list[str]) -> RuleResult:
    return _few(pages, _SUPPLIERS, _BUYING, "supplier", "provide", "purchases", (60, 30, 30), (40, 20, 20))


def _cases(pages: list[str]) -> tuple[dict, int, list[_Hit]] | None:
    """(cases against each, page, hits) from the litigation summary table."""
    table = tables.cases(pages)
    if not table:
        return None
    return table["rows"], table["page"], [_Hit(table["page"], m, m.group(0)) for m in table["matches"]]


def _count(n: float, one: str, many: str) -> str:
    return f"{int(n):,} {one if n == 1 else many}"


def _listed(parts: list[str]) -> str:
    return parts[0] if len(parts) == 1 else ", ".join(parts[:-1]) + " and " + parts[-1]


_CRIMINAL = Sought(r"criminal\s+(?:proceedings?|cases?|complaints?)[^.]{0,160}?(?:against|involving)\s+(?:our\s+)?(?:company|promoters?|directors?)")


def _criminal_proceedings(pages: list[str]) -> RuleResult:
    found = _cases(pages)
    if found:
        rows, page, hits = found
        against = {who: rows[who]["criminal"] for who in ("company", "promoters", "directors", "subsidiaries") if who in rows and rows[who]["criminal"]}
        if not against:
            return None  # the table lists none
        names = {"company": "the company", "promoters": "its promoters", "directors": "its directors", "subsidiaries": "its subsidiaries"}
        told = _listed([f"{int(n):,} against {names[who]}" for who, n in against.items()])
        return (HIGH if "company" in against or "promoters" in against else MEDIUM), f"Criminal cases pending: {told} (litigation summary, page {page}).", hits
    hits = _find(pages, _CRIMINAL)
    return (LOW, f"Criminal proceedings are mentioned {_places(hits)}; the litigation summary table wasn't found, "
                 "so check the litigation chapter.", hits) if hits else UNREAD


_PENDING = Sought(r"(?:outstanding|pending)\s+(?:legal\s+)?(?:litigations?|proceedings|tax\s+proceedings)")
_CASE_AMOUNTS = Sought(rf"(?:litigation|proceedings|claims?)[^.]{{0,120}}?aggregat\w{{0,20}}[^.]{{0,40}}?{MONEY}")


def _litigation(pages: list[str]) -> RuleResult:
    found = _cases(pages)
    if found:
        rows, page, hits = found
        own = [rows[who] for who in ("company", "subsidiaries") if who in rows]
        others = [rows[who] for who in ("promoters", "directors") if who in rows]
        cases, theirs = (sum(r["tax"] + r["civil"] + r["regulatory"] + r["criminal"] for r in some) for some in (own, others))
        amount, their_amount = (sum(r["amount_cr"] for r in some) for some in (own, others))
        if not cases and not theirs and amount <= 0 and their_amount <= 0:
            return None
        worth = tables.net_worth(pages)
        # a case against a director is the director's to pay, so the company's own cases set the level
        steps = (0.10 * worth, 0.02 * worth) if worth else (100, 10)
        level = HIGH if amount >= steps[0] else MEDIUM if amount >= steps[1] or their_amount >= steps[0] else LOW
        part = f", {max(100 * amount / worth, 0.1):.1f}% of its net worth of {_inr(worth)}" if worth and amount else ""
        text = (_count(cases, "case", "cases") if cases else "No case") + " pending against the company and its subsidiaries" + (f", involving {_about(amount)}{part}" if amount else "")
        if theirs:
            text += f"; {_count(theirs, 'case', 'cases')} against its promoters or directors" + (f", {_about(their_amount)}" if their_amount else "")
        return level, f"{text} (litigation summary, page {page}).", hits
    hits = _find(pages, _PENDING)
    if not hits:
        return UNREAD
    amounts = _find(pages, _CASE_AMOUNTS)
    most = max((tables.crore(h.match.group(1), h.match.group(2)) for h in amounts), default=0)
    if most > 0:  # not their sum: the same case is told in several chapters
        return (MEDIUM if most > 100 else LOW), (f"Pending cases are disclosed; the largest total named is about {_inr(most)}. The litigation summary table "
                                                 "wasn't found, so check the litigation chapter."), amounts
    return LOW, (f"Pending legal or tax proceedings are mentioned {_places(hits)}; the litigation summary table "
                 "wasn't found, so check the litigation chapter for amounts."), hits


_FRESH_ISSUE = Sought(rf"fresh\s+issue\s+of[^.]{{0,120}}?{MONEY}")
_FOR_SALE = Sought(rf"offer\s+for\s+sale\s+of[^.]{{0,160}}?{MONEY}")
_SELLING = Sought(r"offer\s+for\s+sale\s+(?:of|by)\b")
_NO_MONEY = Sought(r"will\s+not\s+receive\s+any\s+(?:of\s+the\s+)?(?:proceeds|amount)\s+from\s+(?:the\s+)?(?:offer|issue)")


def _offer_for_sale(pages: list[str]) -> RuleResult:
    offer = tables.offer(pages)
    if offer is None:  # not a prospectus's cover: amounts in a sentence
        fresh, ofs = _find(pages, _FRESH_ISSUE, limit=5), _find(pages, _FOR_SALE, limit=5)
        if not ofs:
            return UNREAD
        offer = tables.Offer(None, tables.crore(*fresh[0].match.groups()[-2:]) if fresh else None,
                             None, tables.crore(*ofs[0].match.groups()[-2:]), new=bool(fresh), old=True)
        hits = ofs + fresh
    else:
        hits = _find(pages[: tables.COVER_PAGES], _SELLING, limit=5) or _find(pages[: tables.COVER_PAGES], _FOR_SALE, limit=5)
    part = offer.owners_part
    if part == 0:
        return CLEAR, "All the shares are new ones, so the money goes to the company.", []
    if part == 1:
        return HIGH, "All of it is an offer for sale by existing shareholders. The company itself gets none of the money.", _find(pages, _NO_MONEY, limit=5)[:1] + hits
    if part is not None:
        size = f" ({_inr(offer.old_crore)})" if offer.old_crore else f" ({offer.old_shares:,} shares)"
        return (HIGH if part >= 0.8 else MEDIUM if part >= 0.5 else LOW,
                f"About {round(part * 100)}% of the issue{size} is an offer for sale by existing shareholders. That part of the money doesn't go to the company.", hits)
    selling = f"up to {offer.old_shares:,} shares" if offer.old_shares else f"shares worth {_inr(offer.old_crore)}" if offer.old_crore else "shares too"
    raising = f"{_inr(offer.new_crore)} for the company" if offer.new_crore else f"{offer.new_shares:,} new shares" if offer.new_shares else "new shares"
    return LOW, f"Existing shareholders are selling {selling}, beside {raising}. Which part is larger depends on the price, so work it out when the price is announced.", hits


_GENERAL = Sought(r"general\s+corporate\s+purposes")
_PROCEEDS = re.compile(r"intend\s+to\s+(?:use|utili[sz]e)|net\s+proceeds|gross\s+proceeds|objects\s+of\s+the|from\s+the\s+(?:fresh\s+)?(?:issue|offer)", re.I)
_GENERAL_THEN_SUM = re.compile(rf"general\s+corporate\s+purposes[^.\[\]•●*]{{0,80}}?{MONEY}", re.I)
_SUM_THEN_GENERAL = re.compile(rf"{MONEY}[^.]{{0,60}}?(?:towards|for)\s+general\s+corporate\s+purposes", re.I)
_GENERAL_IN_TABLE = re.compile(r"general\s+corporate\s+purposes(?:\s?\(\d\)|[*#^@$]){0,3}\s+([\d,]{1,20}\.\d{1,2})\b", re.I)


def _general_corporate_purposes(pages: list[str]) -> RuleResult:
    hits, amounts = [], []
    for h in _find(pages, _GENERAL, limit=80):
        text, at = pages[h.page - 1], h.match.start()
        near = text[max(0, at - 700): at + 500]
        if not _PROCEEDS.search(near) or re.search(r"pre\s?-?\s?ipo", text[max(0, at - 200): at + 200], re.I):
            continue  # a loan's purpose, or money raised before the issue
        hits.append(h)
        row = _GENERAL_IN_TABLE.match(text, at)
        if row:
            amounts.append(float(row.group(1).replace(",", "")) * tables.unit_crore(text[:at]))
        for said in (_GENERAL_THEN_SUM.match(text, at), next((m for m in _SUM_THEN_GENERAL.finditer(text, max(0, at - 90)) if m.end() >= h.match.end() > m.start()), None)):
            if said:
                amounts.append(tables.crore(said.group(1), said.group(2)))
    if not hits:
        return None
    if amounts:
        return LOW, f"Up to about {_inr(max(amounts))} is set aside for general corporate purposes.", hits
    return LOW, "Part of the money is for general corporate purposes. How much isn't stated yet.", hits


_LOSSES = Sought(r"(?:have|has|had)\s+(?:also\s+)?(?:in\s+the\s+past\s+|,\s+in\s+the\s+past,\s+)?(?:incurred|experienced|reported|recorded)\s+(?:a\s+)?(?:restated\s+)?(?:net\s+)?loss(?:es)?|restated\s+(?:net\s+)?loss\s+(?:for|of)")
_ITSELF = re.compile(r"\b(?:we|(?:our|the)\s+(?:company|bank|corporation|issuer))\W{0,3}(?:\w+\W+){0,3}$", re.I)
_ANOTHER = re.compile(r"subsidiar|group\s+compan|group\s+entit|associate|joint\s+venture|promoter\s+group|peers?\b|industry", re.I)
_ONLY_IF = re.compile(r"\b(?:if|whenever|where|in\s+case|in\s+the\s+event|may|could|might|not|no)\b", re.I)


_ORDER_OF = {tables.LATEST_FIRST: "the latest first", tables.LATEST_LAST: "the oldest first", None: "in the order printed"}


def _losses(pages: list[str]) -> RuleResult:
    own, others = [], []
    for h in _find(pages, _LOSSES):
        said, at = _sentence(pages, h)
        before = said[max(0, at - 220): at]
        if _ANOTHER.search(before):
            if not re.search(r"\b(?:none|no|not)\b", before, re.I):
                others.append(h)
        elif not _ONLY_IF.search(before) and (_ITSELF.search(before) or h.match.group(0).lower().startswith("restated")):
            own.append(h)
    results = tables.results(pages)
    if results is None:
        return (MEDIUM, "The prospectus says the company has made losses. The amounts for each year couldn't be read, so look at them.", own) if own else UNREAD
    lost = [v for v in results.values if v < 0]
    text = tables.one_line(pages[results.page - 1])
    row = _on(results.page, text, None, results.start, results.end)
    each = "" if not results.stated else f" Profit after tax, {_ORDER_OF[tables.latest_place(tables.table_heading(text[: results.start]))]}: " + ", ".join(f"a loss of {_inr(-v)}" if v < 0 else _inr(v) for v in results.values) + "."
    if lost:
        return MEDIUM, f"The company made a loss in {len(lost)} of the {len(results.values)} periods shown (page {results.page}).{each}", [row, *own]
    if others:
        return LOW, f"The company itself made a profit in all {len(results.values)} periods shown (page {results.page}), but a company connected with it has made losses.{each}", others
    return CLEAR, f"The company made a profit in all {len(results.values)} periods shown (page {results.page}).{each}", [row]


_NEGATIVE_CASH_FLOW = Sought(r"(?:negative\s+(?:net\s+)?(?:operating\s+)?cash\s+flows?|net\s+cash\s+outflows?)")
_HAPPENED = re.compile(r"\b(?:have|has|had|we|company|bank)\b(?:\W+\w+){0,7}?\W+(?:experienced|incurred|recorded|reported|had|sustained|faced|generated|witnessed|been)\b", re.I)
_OPERATING = re.compile(r"operating|cash\s+(?:out)?flows?\s+from\s+(?:our\s+)?operations", re.I)
_LENDS = re.compile(r"loan\s+(?:portfolio|book)|assets\s+under\s+management|\bAUM\b|loan\s+disbursement|onward\s+lending|advances\s+to\s+customers|our\s+borrowers|micro\s?finance", re.I)


# its own name, before those of the banks that run the issue
_LENDERS_NAME = re.compile(r"\b(?:financ\w{0,3}|financial\s+services|fincorp|\w{0,12}fin|bank|micro\s?fin\w{0,5})\s+(?:company\s+|corporation\s+|\(?india\)?\s+)?limited", re.I)


def _negative_cash_flow(pages: list[str]) -> RuleResult:
    hits, lender = [], _LENDERS_NAME.search("".join(pages[:1])[:1500]) is not None
    for h in _find(pages, _NEGATIVE_CASH_FLOW):
        said, at = _sentence(pages, h)
        if _HAPPENED.search(said[max(0, at - 160): at]) and _OPERATING.search(said[at: at + 160]):  # not investing, nor "may have"
            hits.append(h)
            lender = lender or _LENDS.search(pages[h.page - 1]) is not None
    if not hits:
        return None
    if lender:
        return LOW, "More cash went out than came in from its operations in some periods. A lender that is growing looks like this, because the loans it makes count as money going out.", hits
    return MEDIUM, "In some periods the business itself used more cash than it brought in.", hits


_PLEDGED = Sought(r"promoters?\b(?:[^.;]|\.\d){0,240}?(?:are|is|been|were)\s+pledged")


_RELEASED = re.compile(r"(?:pledges?|shares|encumbrances?)\b[^.]{0,120}?\b(?:been|were|was|be|stands?)\s+(?:released|revoked)|de-?pledged|releas\w{1,3}\s+(?:of\s+)?(?:the\s+|such\s+)?pledge", re.I)


def _closer(text: str) -> str:
    """"n one of" as "none of": extraction parts a word's first letter."""
    return re.sub(r"\bn\s(?=one\b)", "n", text, flags=re.I)


def _promoter_pledge(pages: list[str]) -> RuleResult:
    hits = [h for h in _stated(pages, _PLEDGED) if re.search(r"shares?\b|shareholding", pages[h.page - 1][max(0, h.match.start() - 40): h.match.end()], re.I)]
    hits = [h for h in hits if not re.search(r"none\s?of|provided\s+that|only\s+if", _closer(_sentence(pages, h)[0]), re.I)]
    if not hits:
        return None
    if all(_RELEASED.search(pages[h.page - 1][max(0, h.match.start() - 300): h.match.end() + 400]) for h in hits):
        return LOW, "Some promoter shareholding was pledged to a lender, and the prospectus speaks of a release. Check whether it is pledged again after the listing.", hits
    return HIGH, "Some promoter shareholding is pledged to a lender.", hits


# The usual Risk Factors sentence: "the percentage of related party transactions to our revenue from
# operations in Fiscal 2021, 2022 and 2023 was 13.34%, 11.07% and 12.14%, respectively".
_RPT_SHARE = Sought(r"related[\s-]+party\s+transactions?(?:\s*\([^)]{0,40}\))?\s+(?:to|as\s+(?:a\s+)?percentage\s+of)\s+"
              r"(?:our\s+)?(?:total\s+)?(?:restated\s+)?(?:consolidated\s+)?"
              r"(?:revenue\s+from\s+oper\s?ations|total\s+income|revenue|income)"
              r"[^%]{0,260}?\b(?:was|were|amounted\s+to|stood\s+at|is|are)\s+"
              r"((?:\d{1,3}(?:\.\d+)?\s?%\s*(?:,\s*)?(?:and\s+)?){1,6})")
_PCT = re.compile(r"(\d{1,3}(?:\.\d+)?)\s?%")
# the same as a table's row: "… as a percentage of Revenue from Operations (%) 25.98 26.44 36.68 43.50"
_RPT_ROW = Sought(r"related[\s-]+party\s+transactions?\s+as\s+(?:a\s+)?(?:%|percentage)\s+of\s+(?:our\s+)?(?:total\s+)?revenue(?:\s+from\s+operations)?\s*(?:\(\s?(?:in\s+)?%\s?\))?((?:\s+\d{1,3}\.\d{1,2}(?:\s?%)?){2,6})")


_RPT_PART = Sought(r"related\s+party\s+transactions?[^.]{0,200}?(\d{1,3}(?:\.\d+)?)\s?%\s+of\s+(?:our\s+)?(?:total\s+)?(?:revenue|income|expenses)")


def _related_latest(pages: list[str], hits: list[_Hit]) -> tuple[_Hit, list[float], float | None]:
    """(hit, share of each period, the latest if it can be told) of the first statement that tells it, else of the first one."""
    read = []
    for h in hits:
        shares = [float(x) for x in re.findall(r"\d{1,3}(?:\.\d+)?", h.match.group(1))]
        said = h.match.string[h.match.start(): h.match.start(1)]  # "in Fiscal 2021, 2022 and 2023 was"
        place = (tables.latest_said(said, len(shares)) if len(tables.periods_in(said)) > 1
                 else tables.latest_place(tables.table_heading(tables.one_line(h.match.string[: h.match.start()]))))
        read.append((h, shares, shares[0] if len(shares) == 1 else None if place is None else shares[place]))
    return next((r for r in read if r[2] is not None and len(r[1]) > 1), read[0])


def _related_party(pages: list[str]) -> RuleResult:
    hits = _find(pages, _RPT_SHARE) + _find(pages, _RPT_ROW)
    if hits:
        hit, shares, latest = _related_latest(pages, hits)
        listed = ", ".join(f"{x:g}%" for x in shares)
        level = _level(shares, latest, 25, 10)
        if len(shares) == 1:
            what = f"Related-party transactions came to {listed} of revenue"
        elif latest is None:
            what = f"Related-party transactions came to {listed} of revenue in the periods shown; we couldn't tell which is the latest"
        else:
            what = f"Related-party transactions came to {latest:g}% of revenue in the latest period. All those shown, in the order printed: {listed}"
        return level, f"{what} (page {hit.page}).", [hit, *(h for h in hits if h is not hit)]
    hits = _find(pages, _RPT_PART)
    if not hits:
        return None
    pct = max(float(h.match.group(1)) for h in hits)
    if pct < 10:
        return None
    return (HIGH if pct >= 25 else MEDIUM), f"Related-party transactions reach about {pct:g}% of revenue or expenses.", hits


_QUALIFIED = Sought(r"(?<![a-z])qualified\s+opinion|adverse\s+opinion|disclaimer\s+of\s+opinion|"
                    r"auditors?\s+(?:have\s+)?(?:included|given|made)[^.]{0,60}?qualifications?")
_EMPHASIS = Sought(r"emphasis\s+of\s+matters?")


def _auditor_remarks(pages: list[str]) -> RuleResult:
    # not the bare words "audit qualifications": restatement tables print them as a row label;
    # and not "unqualified opinion", which is the clean sign-off
    qualified = _stated(pages, _QUALIFIED)
    if qualified:
        return HIGH, f"The auditors qualified or disclaimed part of their reports {_places(qualified)}. Check what about: the accounts themselves, or internal controls and CARO compliance.", qualified
    emphasis = _stated(pages, _EMPHASIS)
    if emphasis:
        return LOW, f"The auditors added emphasis-of-matter notes {_places(emphasis)}: points they want read, not a qualification.", emphasis
    return None


_NOTICES = Sought(r"show[\s-]cause\s+notices?|(?:penalty|penalties)\s+(?:was|were|has\s+been|have\s+been)\s+(?:imposed|levied)")


def _regulatory_action(pages: list[str]) -> RuleResult:
    found = _cases(pages)
    if found:
        rows, page, hits = found
        sebi = int(rows.get("promoters", {}).get("sebi", 0))
        regulatory = int(sum(r["regulatory"] for r in rows.values()))
        if sebi:
            return HIGH, (f"SEBI or the stock exchanges have taken {sebi} disciplinary action{'s' if sebi > 1 else ''} "
                          f"against the promoters (litigation summary, page {page})."), hits
        if regulatory:
            return (MEDIUM if regulatory >= 3 else LOW), (
                f"{regulatory} statutory or regulatory proceeding{'s are' if regulatory > 1 else ' is'} pending against the "
                f"company, its promoters, directors or subsidiaries (litigation summary, page {page})."), hits
        return None
    hits = _find(pages, _NOTICES)
    return (LOW, f"Regulatory notices or penalties are mentioned {_places(hits)}.", hits) if hits else None


@dataclass(frozen=True)
class Rule:
    id: str
    title: str
    why: str
    run: Callable[[list[str]], RuleResult]


RULES: list[Rule] = [
    Rule("customer-concentration", "Depends on a few customers", "If one large customer leaves, revenue can drop overnight.", _customer_concentration),
    Rule("supplier-concentration", "Depends on a few suppliers", "A supplier problem can stop production.", _supplier_concentration),
    Rule("criminal-proceedings", "Criminal cases involving the company or its leaders", "Criminal proceedings against promoters or directors can damage the business and its reputation.", _criminal_proceedings),
    Rule("litigation", "Outstanding litigation", "Large pending cases can turn into payouts that the financials don't yet show.", _litigation),
    Rule("offer-for-sale", "Existing owners are selling shares", "In an offer for sale, existing investors cash out; the company itself receives none of that money.", _offer_for_sale),
    Rule("general-corporate-purposes", "Money raised without a specific plan", "'General corporate purposes' lets management spend the money as it chooses. SEBI caps it at 25% of the fresh issue.", _general_corporate_purposes),
    Rule("losses", "Has been making losses", "A loss-making company needs future profits to justify its price, and may need to raise money again.", _losses),
    Rule("negative-cash-flow", "Negative cash flow", "A business that uses more cash than it brings in has to borrow or sell more shares. For a lender it is usual: each loan it makes counts as cash going out.", _negative_cash_flow),
    Rule("promoter-pledge", "Promoter shares are pledged", "Pledged shares can be sold by lenders if the price falls, pushing it down further.", _promoter_pledge),
    Rule("related-party", "Large related-party dealings", "Deals with companies owned by insiders can move money out of the listed company.", _related_party),
    Rule("auditor-remarks", "Auditor raised concerns", "Qualified opinions or emphasis-of-matter notes flag things the auditor wants investors to notice.", _auditor_remarks),
    Rule("regulatory-action", "Regulatory notices or penalties", "Past action by SEBI, RBI or other regulators can signal compliance problems.", _regulatory_action),
]


@lru_cache(maxsize=1)
def _evidence_doc() -> dict | None:
    try:
        return json.loads(EVIDENCE_FILE.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return None


def _pct(x: float) -> str:
    return f"{100 * x:+.0f}%".replace("+0%", "0%").replace("-0%", "0%")


def track_record(rule_id: str, doc: dict | None = None) -> str | None:
    """One sentence on how past IPOs with this flag did in the six months after listing,
    against NIFTY 50, from ml/ipo_flags.py's study; None when there's no study or too few cases."""
    doc = doc if doc is not None else _evidence_doc()
    entry = (doc or {}).get("rules", {}).get(rule_id)
    if not entry or entry.get("verdict") == "too few to judge":
        return None
    span = f"{doc['listed_from'][:4]}–{doc['listed_to'][:4]}"
    base = (f"In {entry['flagged'] + entry['clear']} IPOs listed {span}, the {entry['flagged']} with this flag returned a "
            f"median {_pct(entry['median_flagged'])} against NIFTY 50 over the six months after listing, against "
            f"{_pct(entry['median_clear'])} for the rest; {entry['weak_flagged']:.0%} trailed the market by more than "
            f"10 points, against {entry['weak_clear']:.0%}.")
    if entry["verdict"] == "worse":
        base += " Flagged issues did measurably worse."
    elif entry["verdict"] == "better":
        base += " On past IPOs this flag hasn't meant weaker shares; still worth reading."
    else:
        base += " The difference is within what chance would give, so on its own it hasn't predicted weaker shares."
    listing = entry.get("listing") or {}
    if listing.get("verdict") in ("worse", "better"):
        gap = abs(listing["diff"]) * 100
        way = "lower" if listing["verdict"] == "worse" else "higher"
        base += (f" On listing day, flagged issues closed a median {gap:.0f} points {way} against the issue price than the "
                 f"rest, a gap too large to be chance.")
    return base


def scan_pages(pages: list[str]) -> ScanResult:
    result = ScanResult(pages=len(pages))
    for rule in RULES:
        outcome = rule.run(pages)
        if outcome and outcome[0] == CLEAR:
            result.clear.append({"id": rule.id, "title": rule.title, "note": outcome[1]})
        elif outcome == UNREAD:
            result.unread.append({"id": rule.id, "title": rule.title})
        elif outcome:
            severity, summary, hits = outcome
            result.findings.append(Finding(rule.id, rule.title, severity, summary, rule.why, _evidence(hits),
                                           track_record(rule.id)))
        else:
            result.clear.append({"id": rule.id, "title": rule.title})
    result.findings.sort(key=lambda f: _ORDER[f.severity])
    return result


LEAST_LETTERS = 200  # in a whole document; with fewer it is a scan


def pdf_pages(data: bytes, page_done: Callable[[int, int], None] = lambda done, pages: None,
              wanted: Callable[[int, str], int] | None = None) -> list[str]:
    """
    Text of each page. With `wanted`, the letters of every page are read first (quick_pdf), and a page it turns down comes
    back empty; it says how many pages, this one the last, are to be laid out. `page_done` hears before each page how many have been read, of how many: a second round, of the pages that
    are laid out, starts again at 0. It may end the reading with a ScanError. Raises ScanError with a user-facing message
    when the PDF can't be read.
    """
    from pypdf import PdfReader

    if not data.startswith(b"%PDF-"):
        raise ScanError("That isn't a PDF. Upload the prospectus as a .pdf file.")
    try:
        reader = PdfReader(io.BytesIO(data))
        if reader.is_encrypted:
            raise ScanError("This PDF is password-protected. Use the public version from the SEBI or exchange website.")
        count, found = len(reader.pages), 0
        pages, to_lay_out = [""] * count, range(count)
        if wanted:
            chosen, counts, quick = set(), [], Letters()
            for number, page in enumerate(reader.pages):
                page_done(number, count)
                letters = quick.of(page)
                chosen.update(range(max(0, number + 1 - (2 if letters is None else wanted(number, letters))), number + 1))
                counts.append(len(letters or ""))
            to_lay_out = sorted(chosen)
            found = sum(n for number, n in enumerate(counts) if number not in chosen)
            del quick
        for done, number in enumerate(to_lay_out):
            page_done(done, len(to_lay_out))
            pages[number] = reader.pages[number].extract_text() or ""
            found += len(pages[number].strip())
        page_done(count, count)
    except ScanError:
        raise
    except Exception as exc:  # noqa: BLE001 — a damaged file fails in many ways; none is the visitor's to read
        raise ScanError("Couldn't read this PDF. It may be damaged.") from exc
    if found < LEAST_LETTERS:
        raise ScanError("No text found. This PDF looks scanned; use the text PDF from the SEBI or exchange website.")
    return pages


def scan_pdf(data: bytes, page_done: Callable[[int, int], None] = lambda done, pages: None) -> ScanResult:
    """The same result as scan_pages(pdf_pages(data)), without laying out the pages that no rule can match."""
    return scan_pages(pdf_pages(data, page_done, may_matter))
