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
    clear: list[dict] = field(default_factory=list)  # rules that ran and found nothing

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


def _crore(amount: str, unit: str) -> float:
    """'₹ 1,234.5 crore' / 'Rs. 120 million' → value in ₹ crore."""
    n = float(amount.replace(",", ""))
    unit = unit.lower()
    if unit.startswith("million"):
        return n / 10
    if unit.startswith("lakh"):
        return n / 100
    if unit.startswith("billion"):
        return n * 100
    return n


def _inr(crore: float) -> str:
    return f"₹{round(crore):,} crore"


# ── The offer document's litigation summary table ───────────────────────────
# SEBI's ICDR format: for the company, its directors, promoters and subsidiaries, cases filed
# BY and AGAINST each, by type — criminal, tax, statutory/regulatory, SEBI or exchange
# disciplinary action against promoters, material civil — and the aggregate amount involved.
# Facts, unlike the words "criminal proceedings", which every prospectus prints somewhere.

LIT_COLUMNS = ("criminal", "tax", "regulatory", "sebi", "civil", "amount")
_CELL = r"(?:[\d,]+(?:\.\d+)?|Nil|N\.?\s?A\.?|-|–|—)(?:\(\d+\)|[#*^@$]+)?"
_CELLS = re.compile(_CELL, re.I)  # "Nil", "NIL", "N.A.", "2(2)", "1**"
_FOOTNOTE = r"(?:\(\d+\)|[#*^@$]+)?"  # "Against the Company**", "Promoters$"
_LIT_ROW = re.compile(
    rf"Against\s+(?:our|the)\s+(Company|Directors?|Promoters?|Subsidiar(?:y|ies)){_FOOTNOTE}\s+((?:{_CELL}\s+){{5}}{_CELL})(?=\s|$)",
    re.I)
_UNIT = re.compile(r"(?:₹|rs\.?|inr)?\s*in\s+(?:₹|rs\.?|inr)?\s*(million|lakhs?|crores?|billion)", re.I)
# "Net Worth 3449.79", "Net Worth**** 13,771.05", "Net worth (4) (in ₹ million) 59,237.40"; not "Return on Net Worth"
_NET_WORTH = re.compile(r"(?<!on )Net\s*Worth(?:\d{1,2}(?=\s))?(?:\s*\([^)]{0,30}\)){0,2}[^\d(]{0,20}?(\d[\d,]*\.\d+)", re.I)
_WHO = {"company": "company", "director": "directors", "directors": "directors", "promoter": "promoters",
        "promoters": "promoters", "subsidiary": "subsidiaries", "subsidiaries": "subsidiaries"}


def _cell_value(cell: str) -> float:
    m = re.match(r"[\d,]+(?:\.\d+)?", cell)
    return float(m.group(0).replace(",", "")) if m else 0.0


def _unit_crore(text: str) -> float:
    """₹ crore per unit of the table's amounts; prospectuses mostly state ₹ million."""
    m = None
    for m in _UNIT.finditer(text):
        pass  # the last unit stated before the amounts
    return _crore("1", m.group(1)) if m else 0.1


MOST_LETTERS = 50_000  # on a real page: a full one has about 5,000
TABLE_PAGES = 150  # how far into the document its summary tables are looked for
_AGAINST = re.compile(r"Against(?:our|the)(?:Company|Director|Promoter|Subsidiar)", re.I)


def may_matter(number: int, letters: str) -> bool:
    """Whether a rule could find anything on this page (0-based), told from its letters without their spaces.
    When in doubt, yes: the page is then laid out and the rules read it as ever."""
    if len(letters) > MOST_LETTERS or any(s.loose.search(letters) for s in Sought.every):
        return True
    if number >= TABLE_PAGES:
        return False
    if "riminal" in letters and "ggregate" in letters and _AGAINST.search(letters):  # litigation_table
        return True
    small = letters.lower()  # net_worth_crore
    return "networth" in small and "summary" in small and ("restated" in small or "financialinformation" in small)


def litigation_table(pages: list[str], search: int = TABLE_PAGES) -> dict | None:
    """{page, rows: {company|directors|promoters|subsidiaries: {criminal, tax, regulatory, sebi, civil,
    amount_cr}}, hits} from the summary table of cases against each, or None if it isn't found."""
    for i, page in enumerate(pages[:search]):
        text = re.sub(r"\s+", " ", page)
        if "riminal" not in text or "ggregate" not in text:
            continue
        rows, hits = {}, []
        for m in _LIT_ROW.finditer(text):
            who = _WHO[m.group(1).lower()]
            if who in rows:
                continue
            values = [_cell_value(c) for c in _CELLS.findall(m.group(2))][:6]
            if len(values) < 6:
                continue
            row = dict(zip(LIT_COLUMNS, values))
            row["amount_cr"] = row.pop("amount") * _unit_crore(text[: m.start()][-1500:] or text)
            rows[who] = row
            hits.append(_Hit(i + 1, m, m.group(0)))
        if "company" in rows:
            return {"page": i + 1, "rows": rows, "hits": hits}
    return None


def net_worth_crore(pages: list[str], search: int = TABLE_PAGES) -> float | None:
    """The latest net worth in the offer document's summary of restated financial information."""
    for page in pages[:search]:
        text = re.sub(r"\s+", " ", page)
        if not (re.search(r"\bsummary\b", text, re.I) and re.search(r"restated|financial information", text, re.I)):
            continue
        m = _NET_WORTH.search(text)
        if m:
            # the unit may sit in the row label ("Net worth (4) (in ₹ million)") or the table heading
            value = float(m.group(1).replace(",", "")) * _unit_crore(text[: m.end()][-2500:] or text)
            if value > 0:
                return value
    return None


# negations, and hypotheticals ("adjusted for the audit qualifications, if any"; "may issue a qualified opinion")
_NEGATION = re.compile(r"\b(?:no|not|nil|neither|nor|without|none|if any|may|could|might|would)\b", re.I)


def _stated(pages: list[str], pattern: str) -> list[_Hit]:
    """Hits in sentences that say something happened, not that it didn't ("there are no qualifications")."""
    out = []
    for h in _find(pages, pattern):
        # the sentence around this match's own position in the raw page (matches can span line breaks)
        text = pages[h.page - 1]
        before = [m.end() for m in _SENTENCE_END.finditer(text, 0, h.match.start())]
        after = _SENTENCE_END.search(text, h.match.end())
        sentence = text[(before[-1] if before else 0): (after.start() + 1 if after else len(text))]
        if not _NEGATION.search(sentence):
            out.append(h)
    return out


_SENTENCE_END = re.compile(r"\.\s")


# ── Rules ────────────────────────────────────────────────────────────────────
# Each rule returns (severity, summary, hits) or None.

RuleResult = tuple[str, str, list[_Hit]] | None


_TOP_CUSTOMERS = Sought(r"top\s+(\d+|one|five|ten|twenty)\s+customers?[^.%]{0,220}?(\d{1,3}(?:\.\d+)?)\s?%")


def _customer_concentration(pages: list[str]) -> RuleResult:
    hits = _find(pages, _TOP_CUSTOMERS)
    if not hits:
        return None
    worst = max(hits, key=lambda h: float(h.match.group(2)))
    pct = float(worst.match.group(2))
    n = _WORD_NUMBERS.get(worst.match.group(1).lower(), worst.match.group(1))
    severity = HIGH if pct >= 50 else MEDIUM if pct >= 25 else LOW
    return severity, f"The top {n} customers account for about {pct:g}% of revenue.", [worst, *[h for h in hits if h is not worst]]


_TOP_SUPPLIERS = Sought(r"top\s+(\d+|one|five|ten|twenty)\s+suppliers?[^.%]{0,220}?(\d{1,3}(?:\.\d+)?)\s?%")


def _supplier_concentration(pages: list[str]) -> RuleResult:
    hits = _find(pages, _TOP_SUPPLIERS)
    if not hits:
        return None
    pct = max(float(h.match.group(2)) for h in hits)
    if pct < 30:
        return None
    return (HIGH if pct >= 60 else MEDIUM), f"The largest suppliers provide about {pct:g}% of purchases.", hits


_CRIMINAL = Sought(r"criminal\s+(?:proceedings?|cases?|complaints?)[^.]{0,160}?(?:against|involving)\s+(?:our\s+)?(?:company|promoters?|directors?)")


def _criminal_proceedings(pages: list[str]) -> RuleResult:
    table = litigation_table(pages)
    if table:
        rows = table["rows"]
        top = int(rows["company"]["criminal"] + rows.get("promoters", {}).get("criminal", 0))
        directors = int(rows.get("directors", {}).get("criminal", 0))
        if top:
            return HIGH, (f"{top} criminal case{'s are' if top > 1 else ' is'} pending against the company or its "
                          f"promoters (litigation summary, page {table['page']})."), table["hits"]
        if directors:
            return MEDIUM, (f"{directors} criminal case{'s are' if directors > 1 else ' is'} pending against its "
                            f"directors (litigation summary, page {table['page']})."), table["hits"]
        return None  # the table lists none against the company, its promoters or directors
    hits = _find(pages, _CRIMINAL)
    return (LOW, f"Criminal proceedings are mentioned {_places(hits)}; the litigation summary table wasn't found, "
                 "so check the litigation chapter.", hits) if hits else None


_PENDING = Sought(r"(?:outstanding|pending)\s+(?:legal\s+)?(?:litigations?|proceedings|tax\s+proceedings)")
_CASE_AMOUNTS = Sought(rf"(?:litigation|proceedings|claims?)[^.]{{0,120}}?aggregat\w{{0,20}}[^.]{{0,40}}?{MONEY}")


def _litigation(pages: list[str]) -> RuleResult:
    table = litigation_table(pages)
    if table:
        rows = table["rows"].values()
        amount = sum(r["amount_cr"] for r in rows)
        cases = int(sum(r["tax"] + r["civil"] + r["regulatory"] + r["criminal"] for r in rows))
        if not cases and amount <= 0:
            return None
        worth = net_worth_crore(pages)
        share = amount / worth if worth else None
        if share is not None:
            severity = HIGH if share >= 0.10 else MEDIUM if share >= 0.02 else LOW
            size = f"about {_inr(amount)}, {100 * share:.1f}% of its net worth of {_inr(worth)}"
        else:
            severity = HIGH if amount > 100 else MEDIUM if amount > 10 else LOW
            size = f"about {_inr(amount)}"
        return severity, (f"{cases} case{'s' if cases != 1 else ''} pending against the company, its promoters, "
                          f"directors or subsidiaries, involving {size} (litigation summary, page {table['page']})."), table["hits"]
    hits = _find(pages, _PENDING)
    if not hits:
        return None
    amounts = _find(pages, _CASE_AMOUNTS)
    total = sum(_crore(h.match.group(1), h.match.group(2)) for h in amounts)
    if total > 0:
        return (HIGH if total > 100 else MEDIUM), f"Pending cases are disclosed, with amounts adding up to about {_inr(total)}.", amounts
    return LOW, (f"Pending legal or tax proceedings are mentioned {_places(hits)}; the litigation summary table "
                 "wasn't found, so check the litigation chapter for amounts."), hits


_FRESH_ISSUE = Sought(rf"fresh\s+issue\s+of[^.]{{0,120}}?{MONEY}")
_FOR_SALE = Sought(rf"offer\s+for\s+sale\s+of[^.]{{0,160}}?{MONEY}")


def _offer_for_sale(pages: list[str]) -> RuleResult:
    fresh = _find(pages, _FRESH_ISSUE, limit=5)
    ofs = _find(pages, _FOR_SALE, limit=5)
    if not ofs:
        return None
    ofs_cr = _crore(ofs[0].match.group(1), ofs[0].match.group(2))
    fresh_cr = _crore(fresh[0].match.group(1), fresh[0].match.group(2)) if fresh else 0.0
    share = ofs_cr / (ofs_cr + fresh_cr)
    if share < 0.5:
        return None
    return (
        HIGH if share >= 0.8 else MEDIUM,
        f"About {round(share * 100)}% of the issue ({_inr(ofs_cr)}) is an offer for sale by existing shareholders.",
        ofs + fresh,
    )


_GENERAL_THEN_SUM = Sought(rf"general\s+corporate\s+purposes[^.]{{0,120}}?{MONEY}")
_SUM_THEN_GENERAL = Sought(rf"{MONEY}[^.]{{0,60}}?(?:towards|for)\s+general\s+corporate\s+purposes")


def _general_corporate_purposes(pages: list[str]) -> RuleResult:
    hits = _find(pages, _GENERAL_THEN_SUM) + _find(pages, _SUM_THEN_GENERAL)
    if not hits:
        return None
    amount = max(_crore(h.match.group(1), h.match.group(2)) for h in hits)
    return LOW, f"Up to about {_inr(amount)} is set aside for general corporate purposes.", hits


_LOSSES = Sought(r"(?:have|has)\s+(?:in\s+the\s+past\s+)?incurred\s+(?:net\s+)?losses|restated\s+(?:net\s+)?loss\s+(?:for|of)")


def _losses(pages: list[str]) -> RuleResult:
    hits = _find(pages, _LOSSES)
    return (MEDIUM, "The prospectus discloses losses in recent years.", hits) if hits else None


_NEGATIVE_CASH_FLOW = Sought(r"negative\s+cash\s+flows?\s+(?:from|in)")


def _negative_cash_flow(pages: list[str]) -> RuleResult:
    hits = _find(pages, _NEGATIVE_CASH_FLOW)
    return (MEDIUM, "Periods of negative cash flow are disclosed.", hits) if hits else None


_PLEDGED = Sought(r"(?:promoters?|promoter\s+group)[^.]{0,120}?(?:shares?|equity)[^.]{0,60}?(?:are|have\s+been|were)\s+pledged")


def _promoter_pledge(pages: list[str]) -> RuleResult:
    hits = _find(pages, _PLEDGED)
    return (HIGH, "Some promoter shareholding is pledged.", hits) if hits else None


# The usual Risk Factors sentence: "the percentage of related party transactions to our revenue from
# operations in Fiscal 2021, 2022 and 2023 was 13.34%, 11.07% and 12.14%, respectively".
_RPT_SHARE = Sought(r"related[\s-]+party\s+transactions?(?:\s*\([^)]{0,40}\))?\s+(?:to|as\s+(?:a\s+)?percentage\s+of)\s+"
              r"(?:our\s+)?(?:total\s+)?(?:restated\s+)?(?:consolidated\s+)?"
              r"(?:revenue\s+from\s+oper\s?ations|total\s+income|revenue|income)"
              r"[^%]{0,260}?\b(?:was|were|amounted\s+to|stood\s+at|is|are)\s+"
              r"((?:\d{1,3}(?:\.\d+)?\s?%(?:\s*,\s*|\s+and\s+|\s*)){1,6})")
_PCT = re.compile(r"(\d{1,3}(?:\.\d+)?)\s?%")


_RPT_PART = Sought(r"related\s+party\s+transactions?[^.]{0,200}?(\d{1,3}(?:\.\d+)?)\s?%\s+of\s+(?:our\s+)?(?:total\s+)?(?:revenue|income|expenses)")


def _related_party(pages: list[str]) -> RuleResult:
    hits = _find(pages, _RPT_SHARE)
    if hits:
        shares = [float(x) for x in _PCT.findall(hits[0].match.group(1))]
        top = max(float(x) for h in hits for x in _PCT.findall(h.match.group(1)))
        listed = ", ".join(f"{x:g}%" for x in shares)
        level = HIGH if top >= 25 else MEDIUM if top >= 10 else LOW
        what = ("Related-party transactions came to " + listed + " of revenue in the periods shown"
                if len(shares) > 1 else f"Related-party transactions came to {listed} of revenue")
        return level, f"{what} (page {hits[0].page}).", hits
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
    table = litigation_table(pages)
    if table:
        rows = table["rows"]
        sebi = int(rows.get("promoters", {}).get("sebi", 0))
        regulatory = int(sum(r["regulatory"] for r in rows.values()))
        if sebi:
            return HIGH, (f"SEBI or the stock exchanges have taken {sebi} disciplinary action{'s' if sebi > 1 else ''} "
                          f"against the promoters (litigation summary, page {table['page']})."), table["hits"]
        if regulatory:
            return (MEDIUM if regulatory >= 3 else LOW), (
                f"{regulatory} statutory or regulatory proceeding{'s are' if regulatory > 1 else ' is'} pending against the "
                f"company, its promoters, directors or subsidiaries (litigation summary, page {table['page']})."), table["hits"]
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
    Rule("offer-for-sale", "Most of the money goes to existing shareholders", "In an offer for sale, existing investors cash out; the company itself receives none of that money.", _offer_for_sale),
    Rule("general-corporate-purposes", "Money raised without a specific plan", "'General corporate purposes' lets management spend the money as it chooses. SEBI caps it at 25% of the fresh issue.", _general_corporate_purposes),
    Rule("losses", "Has been making losses", "A loss-making company needs future profits to justify its price, and may need to raise money again.", _losses),
    Rule("negative-cash-flow", "Negative cash flow", "Burning cash means the business can't yet fund itself from operations.", _negative_cash_flow),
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
        if outcome:
            severity, summary, hits = outcome
            result.findings.append(Finding(rule.id, rule.title, severity, summary, rule.why, _evidence(hits),
                                           track_record(rule.id)))
        else:
            result.clear.append({"id": rule.id, "title": rule.title})
    result.findings.sort(key=lambda f: _ORDER[f.severity])
    return result


LEAST_LETTERS = 200  # in a whole document; with fewer it is a scan


def pdf_pages(data: bytes, page_done: Callable[[int, int], None] = lambda done, pages: None,
              wanted: Callable[[int, str], bool] | None = None) -> list[str]:
    """
    Text of each page. With `wanted`, the letters of every page are read first (quick_pdf), and a page it turns down comes
    back empty. `page_done` hears before each page how many have been read, of how many: a second round, of the pages that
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
            to_lay_out, quick = [], Letters()
            for number, page in enumerate(reader.pages):
                page_done(number, count)
                letters = quick.of(page)
                if letters is None or wanted(number, letters):
                    to_lay_out.append(number)
                else:
                    found += len(letters)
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
