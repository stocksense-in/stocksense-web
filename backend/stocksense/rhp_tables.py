"""
The facts a prospectus prints in the same place every time: who sells the shares (cover), the profit of each
period (restated statement of profit and loss), the cases pending (summary table of litigation) and the net worth.

Words alone mislead here. "Have incurred losses" is mostly said of a subsidiary, and an offer for sale of 8 crore
shares "aggregating up to ₹[●]" has no amount to find. So these are read from the figures, and a table that can't be
read gives None, which the rules must not report as "nothing found".

Each reader looks only at pages that `may_hold_table` picks from the letters without their spaces, so that the quick
way of reading a PDF (rhp.scan_pdf) sees exactly what the full one does.
"""

from __future__ import annotations

import re
import unicodedata
from dataclasses import dataclass

COVER_PAGES = 8  # the cover, in its two or three forms
TABLE_PAGES = 150  # how far into the document its summary tables are looked for
RESULTS_PAGES = 200  # the summary of the accounts comes after the risk factors, which can run to 100 pages


def letters_of(text: str) -> str:
    """Lower case, without spaces and joined letters ("oﬀer"): extraction breaks words anywhere."""
    return unicodedata.normalize("NFKC", re.sub(r"\s+", "", text)).lower()


def one_line(text: str) -> str:
    return re.sub(r"\s+", " ", text)


def crore(amount: str, unit: str) -> float:
    """'1,234.5', 'crore' → value in ₹ crore."""
    n, unit = float(amount.replace(",", "")), unit.lower()
    for start, per in (("million", 0.1), ("mn", 0.1), ("lakh", 0.01), ("lac", 0.01), ("billion", 100), ("thousand", 0.0001), ("0", 0.0001)):
        if unit.startswith(start):
            return n * per
    return n


_UNIT = re.compile(r"(?:\bin|₹|`|\brs\.?|\binr|\brupees)\s*(?:indian\s+)?(?:₹|`|rs\.?|inr|rupees)?\s*(?:in\s*)?(millions?|mn|lakhs?|lacs?|crores?|billions?|thousands?|0{3})\b", re.I)


def stated_unit(text: str) -> float | None:
    """₹ crore per unit of a table's amounts, from the last unit stated in `text`."""
    found = _UNIT.findall(text)
    return crore("1", found[-1]) if found else None


def unit_crore(text: str) -> float:
    """The same, for tables that nearly always state it; most prospectuses count in ₹ million."""
    return stated_unit(text) or 0.1


# ── which period a figure is of ──
# Most tables print the latest period first, some the oldest. Extraction can also give a heading's columns out of order, so
# only a heading that runs cleanly one way or the other is believed.

_MONTHS = ("jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec")
_PERIOD = re.compile(r"(?:\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]{0,6}[\s.,'’-]{0,3}(?:\d{1,2}(?!\d)[\s.,'’-]{0,4})?)?(?<![\d,.])(20[12]\d)(?![\d,]\d|\.\d)", re.I)
LATEST_FIRST, LATEST_LAST = 0, -1
HEADING = 1500


def periods_in(text: str) -> list[tuple[int, int]]:
    """(year, month) of each period named, in order; a fiscal year ends in March."""
    return [(int(year), _MONTHS.index(month.lower()) + 1 if month else 3) for month, year in _PERIOD.findall(text)]


def latest_place(heading: str) -> int | None:
    """Where the latest period's figure stands in a row: first (0), last (-1), or None when the periods named don't tell."""
    periods = periods_in(heading)
    if len(periods) < 2 or periods[0] == periods[-1]:
        return None
    if periods[0] == max(periods) and periods[-1] == min(periods):
        return LATEST_FIRST
    if periods[0] == min(periods) and periods[-1] == max(periods):
        return LATEST_LAST
    return None


def latest_said(sentence: str, figures: int) -> int | None:
    """The same for a sentence, whose order can be trusted: "in the five months ended August 31, 2024 and Fiscals 2022, 2023
    and 2024 was 6.69%, 96.68%, ..." has its latest first, though the rest run upwards."""
    periods = periods_in(sentence)
    if len(periods) == figures and periods.count(max(periods)) == 1:
        return periods.index(max(periods))
    return latest_place(sentence)


def table_heading(above: str, before: str = "") -> str:
    """What names the periods of a row, from the text above it: from the last "Particulars", on the page `before` if the table began there."""
    for text in (above, before):
        began = text.lower().rfind("particulars")
        if began >= 0:
            return text[began: began + HEADING]
    return above[-HEADING:]


# ── who sells the shares ─────────────────────────────────────────────────────

@dataclass(frozen=True)
class Offer:
    """What the cover says. Amounts are None where it prints "[●]", to be known only when the price is."""
    new_shares: int | None
    new_crore: float | None
    old_shares: int | None
    old_crore: float | None
    new: bool  # the company issues new shares
    old: bool  # owners sell theirs

    @property
    def owners_part(self) -> float | None:
        """The owners' part of the issue, 0 to 1; None when the cover doesn't settle it."""
        if not self.old:
            return 0.0
        if not self.new:
            return 1.0
        for new, old in ((self.new_crore, self.old_crore), (self.new_shares, self.old_shares)):
            if new and old:
                return old / (new + old)
        return None


_COUNT = r"(?:\[.{0,3}\]|([\d,]{5,20}))"
_MARK = r"[*#^$@&]{0,3}"
_TO_ALL = _COUNT + _MARK + r"(?:fullypaid-?up)?(?:equityshares|shares)"
_NEW = re.compile(r"fresh(?:issue|offer|issuance)(?:of)?(?:upto)?" + _TO_ALL)
_OLD = re.compile(r"offerforsaleof:?(?:\(\w\))?(?:upto)?" + _TO_ALL)
_OLD_BY = re.compile(r"offerforsale(?:of|by)[^.]{1,80}?ofupto" + _TO_ALL)  # "an offer for sale by X of up to 745,676 equity shares"
# the table on the first page: "Fresh Issue and Offer for Sale | up to N shares | up to N shares | the total"
_BOTH = re.compile(r"fresh(?:issue|offer)(?:and|&|cum)(?:an)?offerforsale(?=(?:fresh(?:issue|offer)of)?(?:upto)?(?:\[|[\d,]{5}))")
_ENTRY = re.compile(_TO_ALL)
_WORTH = re.compile(r"aggregating(?:upto|to)?(?:₹|`|rs\.?|inr)?([\d,]{1,20}(?:\.\d+)?)" + _MARK + r"(million|crores?|lakhs?|lacs?|billion)")
_OTHER_PART = re.compile(r"offerforsale|fresh(?:issue|offer)of")
_BY_OWNERS = re.compile(r"(?:throughan?|bywayofan?|consistingofan?|comprisingan?|comprisesan?)offerforsale")
_OWNERS_SELL = re.compile(r"offeredbythe[a-z]{0,40}sellingshareholder|pursuanttotheofferforsale|offerandofferforsale|issueandofferforsale|andanofferforsale")
_WHOLE = re.compile(r"public(?:issue|offer|offering)of(?:upto)?" + _TO_ALL)  # "Public issue of up to 29,300,000 equity shares"
_NO_MONEY = re.compile(r"(?:company|bank|corporation|issuer)willnotreceiveany(?:ofthe)?(?:proceeds|amount)from(?:the)?(?:offer|issue)(?!forsale)")
NO_MONEY_PAGES = range(40, 260)  # the chapter on the objects of the offer


def _entry(text: str, m: re.Match, ends: int) -> tuple[int | None, float | None]:
    """(shares, ₹ crore) of one count of shares, its amount being printed after it and before `ends`."""
    worth = _WORTH.search(text, m.end(), ends)
    shares = int(m.group(1).replace(",", "") or 0) if m.group(1) else 0
    return shares or None, crore(worth.group(1), worth.group(2)) if worth else None


def _part(text: str, *patterns: re.Pattern) -> tuple[bool, int | None, float | None]:
    """(said, shares, ₹ crore) of the first mention with a figure."""
    said = False
    for pattern in patterns:
        for m in pattern.finditer(text):
            said = True
            ends = m.end() + 110
            other = _OTHER_PART.search(text, m.end(), ends)
            shares, worth = _entry(text, m, other.start() if other else ends)
            if shares or worth:
                return True, shares, worth
    return said, None, None


def _first_page_table(cover: str) -> Offer | None:
    for both in _BOTH.finditer(cover):
        found = list(_ENTRY.finditer(cover, both.end(), both.end() + 700))[:3]
        if len(found) == 3:  # new shares, old shares, and the two together
            (new_shares, new_crore), (old_shares, old_crore), _ = (
                _entry(cover, m, following.start() if following else m.end() + 110) for m, following in zip(found, [*found[1:], None]))
            if (new_shares or new_crore) and (old_shares or old_crore):
                return Offer(new_shares, new_crore, old_shares, old_crore, new=True, old=True)
    return None


def says_no_money(letters: str) -> bool:
    return _NO_MONEY.search(letters) is not None


def offer(pages: list[str]) -> Offer | None:
    """Who sells, from the cover; None when it can't be told."""
    cover = "".join(letters_of(p) for p in pages[:COVER_PAGES])
    table = _first_page_table(cover)
    if table:
        return table
    new, new_shares, new_crore = _part(cover, _NEW)
    old, old_shares, old_crore = _part(cover, _OLD, _OLD_BY)
    sells = old or bool(_BY_OWNERS.search(cover) or _OWNERS_SELL.search(cover))
    if new:
        return Offer(new_shares, new_crore, old_shares, old_crore, new=True, old=sells)
    if sells:
        for i in NO_MONEY_PAGES:  # the cover can print "fresh issue" in a way that isn't read, so the objects must agree
            if i < len(pages) and says_no_money(letters_of(pages[i])):
                return Offer(None, None, old_shares, old_crore, new=False, old=True)
        return None
    whole, shares, worth = _part(cover, _WHOLE)
    return Offer(shares, worth, None, None, new=True, old=False) if whole else None


# ── profit or loss of each period ────────────────────────────────────────────

_FIGURE = r"(?:\(\s?-?[\d,]{0,20}\d\.\d{1,3}\s?\)|\(\s?-?\d{1,3}(?:,\d{2,3}){1,5}\s?\)|-?[\d,]{0,20}\d\.\d{1,3}|-?\d{1,3}(?:,\d{2,3}){1,5}|-|–|Nil)"
_FIGURES = re.compile(_FIGURE + r"(?=[*#^]{0,2}(?:\s|$))", re.I)
_RESULT_ROW = re.compile(r"\b((?:profit|loss|\(loss\))[^.\d]{0,120}?(?:\(?[A-Z\d]{1,5}\s?[-–+=][^.]{0,25}?\)?[^.\d]{0,8}?)?)\s((?:" + _FIGURE + r"[*#^]{0,2}\s){2,7})", re.I)
_NOT_THE_RESULT = re.compile(r"before|discontinu|controlling|minority|associate|joint venture|transfer|brought|carried|balance|opening|"
                             r"exceptional|computed|basis|margin|sale of|disposal|revaluation|foreign|operating|share|earnings|comprehensive", re.I)
_IS_RESULT = re.compile(r"after\s*tax|for\s*the\s*(?:financial\s*)?(?:year|period)|as\s*restated", re.I)


def _figure(text: str) -> float:
    digits = re.sub(r"[^\d.]", "", text)
    if not digits:
        return 0.0
    return -float(digits) if "(" in text or text.startswith("-") else float(digits)


@dataclass(frozen=True)
class Results:
    page: int  # 1-based
    stated: bool  # the page says what the figures are counted in; if not, only their signs mean anything
    values: tuple[float, ...]  # ₹ crore, in the order printed: nearly always the latest first, a part-year before the full ones
    start: int  # where the row stands in the page's text in one line
    end: int


def _results_page(letters: str) -> bool:
    return ("beforetax" in letters or "provisionsandcontingencies" in letters) and ("comprehensive" in letters or "totalexpen" in letters) and ("restated" in letters or "fortheyear" in letters or "fortheperiod" in letters)


def results(pages: list[str]) -> Results | None:
    """The company's own profit or loss after tax in each period, from the statement of profit and loss."""
    for i, page in enumerate(pages[:RESULTS_PAGES]):
        if not _results_page(letters_of(page)):
            continue
        text = one_line(page) + " "
        if not re.search(r"\b(?:expenses|expenditure)\b", text, re.I):  # a table of ratios, not the statement
            continue
        rows = []
        for m in _RESULT_ROW.finditer(text):
            label = m.group(1)
            if _NOT_THE_RESULT.search(label) or not _IS_RESULT.search(label) or re.search(r"comprehensive|computed|basis of", text[max(0, m.start() - 40): m.start()], re.I):
                continue
            values = [_figure(x) for x in _FIGURES.findall(m.group(2))]
            if len(values) >= 2 and sum(1 for v in values if v) >= 2:
                rows.append((m, values))
        if rows:
            m, values = min(rows, key=lambda row: re.search(r"attributable|continuing", row[0].group(1), re.I) is not None)  # the whole result, if it is there
            per = stated_unit(text[: m.start()]) or stated_unit(one_line(pages[i - 1]) if i else "")
            return Results(i + 1, per is not None, tuple(v * (per or 1) for v in values), m.start(), m.end())
    return None


# ── cases pending ────────────────────────────────────────────────────────────
# SEBI's format: for the company, its directors, promoters and subsidiaries, cases filed BY and AGAINST each, by type,
# and the amount involved. The columns come in any order, and some prospectuses leave one out or add one.

COLUMNS = ("criminal", "tax", "regulatory", "sebi", "civil", "amount")
_NOTES = r"(?:\s?\(\d{1,2}\)|[#*^@$&~+%]{1,4}){0,5}"
_CELL = (r"(?:[#*^@$]{1,3})?(?:\(?Not\s+applicable\)?|Not\s+(?:quantifiable|ascertainable)|N\.?\s?/?\s?A\b\.?|\(?Nil\)?|[\d,]{0,20}\d(?:\.\d+)?|-|–|—)")
_CELLS = re.compile(_CELL + _NOTES, re.I)
_PARTY = r"(Company|Bank|Corporation|Directors?|Promoters?|Subsidiar(?:y\s?\(ies\)|y|ies))"
_ROW = re.compile(r"(Against|By)\s+(?:our|the)?\s*" + _PARTY + _NOTES + r"\s+((?:" + _CELL + _NOTES + r"\s+){3,7}" + _CELL + _NOTES + r")(?=\s|$)", re.I)
_WHO = {"c": "company", "b": "company", "d": "directors", "p": "promoters", "s": "subsidiaries"}
# of a heading's letters without their spaces: narrow columns break words anywhere
_HEADING = re.compile(r"(?P<criminal>criminal)|(?P<tax>tax(?:ation)?(?:proceeding|matter|case|litigation|\(|-?related))|(?P<regulatory>statutory(?:or|and|/|&)regulatory|regulatory(?:or|and|/|&)statutory|regulatory|statutory)"
                      r"|(?P<sebi>disciplinary)|(?P<civil>(?:non-?material|other|material){0,2}civil|(?:other)?(?:pending)?material(?:pending)?(?:proceeding|litigation|case|matter)|othermatters)|(?P<other>medico|labou?r)")
HEADING_LETTERS = 900

_TWO = r"[^.\d]{0,60}?\s(" + _CELL + r")" + _NOTES + r"\s+(" + _CELL + r")" + _NOTES + r"(?=\s|$)"
_CRIMINAL_ROW = re.compile(r"criminal\s+(?:proceedings?|cases?|matters?|litigations?)\s+(?:filed\s+)?against\s+(?:our|the)\s+" + _PARTY + _TWO, re.I)
_KINDS = {
    "civil": re.compile(r"civil\s+(?:proceedings?|cases?|matters?|litigations?)\s+(?:filed\s+)?against" + _TWO, re.I),
    "regulatory": re.compile(r"actions?\s+(?:taken\s+)?by\s+(?:statutory|regulatory)" + _TWO, re.I),
    "tax": re.compile(r"(?:indirect\s+)?tax\s+(?:proceedings?|cases?|matters?)" + _TWO, re.I),
}


def _cases_page(letters: str) -> bool:
    return "criminal" in letters and "amount" in letters and re.search(r"(?:against|involving)(?:our|the)?(?:company|bank|corporation)", letters) is not None


def _number(cell: str) -> float:
    m = re.match(r"[\d,]*\d(?:\.\d+)?", cell.strip().lstrip("#*^@$"))
    return float(m.group(0).replace(",", "") or 0) if m else 0.0


def _order(heading: str, cells: int) -> list[str]:
    """Which kind of case each of a row's cells counts, from the heading above it; SEBI's own order when it can't be read."""
    letters = letters_of(heading)
    ends = letters.rfind("amount")
    share = ends >= 0 and re.search(r"%of|percentageof", letters[ends:]) is not None  # a last column with the amount as a part of the net worth
    if share:
        ends = letters.rfind("amount", 0, ends)
    last = ["amount", "share"] if share else ["amount"]
    kinds = [m.lastgroup for m in _HEADING.finditer(letters[: max(ends, 0)])]
    picked = kinds[len(last) - cells:]
    civil = [i for i, kind in enumerate(picked) if kind == "civil"]
    if (len(picked) == cells - len(last) and picked.count("criminal") == 1 and all(picked.count(k) <= 1 for k in ("tax", "regulatory", "sebi"))
            and (len(civil) < 2 or civil[-1] - civil[0] == len(civil) - 1)):
        return ["civil" if kind == "other" else kind for kind in picked] + last
    left = iter(COLUMNS)
    if not all(kind in left for kind in dict.fromkeys(picked)):
        return []  # the names that can be read stand in another order than SEBI's: don't guess
    return [c for c in COLUMNS if not (cells == 5 and c == "sebi")] if cells in (5, 6) else []


def _by_entity(text: str) -> dict:
    """{who: (row, match)} from the table with one row for each side of each party."""
    found = list(_ROW.finditer(text))
    if not found:
        return {}
    heading = text[max(0, found[0].start() - HEADING_LETTERS): found[0].start()]
    width = max(len(_CELLS.findall(m.group(3))) for m in found)
    order, rows = _order(heading, width), {}
    per = unit_crore(text[: found[0].start()][-1500:] or text)
    for m in found:
        who = _WHO[m.group(2)[0].lower()]
        if m.group(1).lower() != "against" or who in rows or not order:
            continue
        cells, kinds = [_number(c) for c in _CELLS.findall(m.group(3))], list(order)
        if len(cells) == width - 1 and "sebi" in kinds:
            kinds.remove("sebi")  # a cell left blank: it is the one that only promoters have
        if len(cells) != len(kinds):
            continue
        row = dict.fromkeys(("criminal", "tax", "regulatory", "sebi", "civil"), 0.0)
        for kind, value in zip(kinds[: kinds.index("amount")], cells):
            row[kind] += value
        rows[who] = ({**row, "amount_cr": cells[kinds.index("amount")] * per}, m)
    return rows


def _by_kind(text: str) -> dict:
    """The same from the table with one row for each kind of case, under a heading for each party."""
    heads, rows = list(_CRIMINAL_ROW.finditer(text)), {}
    for m, following in zip(heads, [*heads[1:], None]):
        who = _WHO[m.group(1)[0].lower()]
        found = {kind: pattern.search(text, m.end(), following.start() if following else m.end() + 700) for kind, pattern in _KINDS.items()}
        if who in rows or sum(1 for f in found.values() if f) < 2:
            continue
        per = unit_crore(text[: m.start()][-1500:] or text)
        row = {"criminal": _number(m.group(2)), "sebi": 0.0, **{kind: _number(f.group(1)) if f else 0.0 for kind, f in found.items()}}
        rows[who] = ({**row, "amount_cr": per * (_number(m.group(3)) + sum(_number(f.group(2)) for f in found.values() if f))}, m)
    return rows


def cases(pages: list[str], search: int = TABLE_PAGES) -> dict | None:
    """{page, rows: {company|directors|promoters|subsidiaries: {criminal, tax, regulatory, sebi, civil, amount_cr}}, matches}
    of the cases against each, or None when the table isn't found."""
    for i, page in enumerate(pages[:search]):
        if not _cases_page(letters_of(page)):
            continue
        text = one_line(page)
        rows = _by_entity(text)
        if "company" not in rows:
            rows = _by_kind(text)
        if "company" in rows:
            return {"page": i + 1, "rows": {who: row for who, (row, _) in rows.items()}, "matches": [m for _, m in rows.values()]}
    return None


# ── net worth ────────────────────────────────────────────────────────────────

# "Net Worth 3449.79", "Net Worth**** 13,771.05", "Net worth (4) (in ₹ million) 59,237.40"; not "Return on Net Worth"
_NET_WORTH = re.compile(r"(?<!on )Net\s*Worth(?:\d{1,2}(?=\s))?(?:\s*\([^)]{0,30}\)){0,2}[^\d(]{0,20}?(\(?\d[\d,]{0,20}\.\d{1,3}\)?(?:\s\(?\d[\d,]{0,20}\.\d{1,3}\)?){0,7})(?!\d|\s?%)", re.I)
_EQUITY = re.compile(r"Total\s+Equity(?:\s*\([^)]{0,20}\)){0,2}\s+(\d[\d,]{0,20}\.\d{1,3}(?:\s\d[\d,]{0,20}\.\d{1,3}){1,7})(?=\s)", re.I)


def _worth_page(letters: str) -> bool:
    return "networth" in letters and "summary" in letters and ("restated" in letters or "financialinformation" in letters)


def _balance_page(letters: str) -> bool:
    return "totalequity" in letters and "totalassets" in letters and ("equityandliabilities" in letters or "totalliabilities" in letters) and "otherequity" in letters


def net_worth(pages: list[str], search: int = TABLE_PAGES) -> float | None:
    """The latest net worth, ₹ crore: from the summary of restated financial information, else the balance sheet's total equity.
    None when the latest period can't be told, as a case's share of an old net worth can be ten times too large."""
    for wanted, pattern, last in ((_worth_page, _NET_WORTH, search), (_balance_page, _EQUITY, RESULTS_PAGES)):
        for i, page in enumerate(pages[:last]):
            if not wanted(letters_of(page)):
                continue
            text = one_line(page)
            m = pattern.search(text)
            if m:
                # the unit may sit in the row label ("Net worth (4) (in ₹ million)"), the table's heading or the page before
                per = stated_unit(text[: m.end()]) or stated_unit(one_line(pages[i - 1]) if i else "")
                values = [_figure(x) for x in m.group(1).split()]
                place = LATEST_FIRST if len(values) == 1 else latest_place(table_heading(text[: m.start()], one_line(pages[i - 1]) if i else ""))
                if place is not None and per and values[place] > 0:
                    return values[place] * per
    return None


def may_hold_table(number: int, letters: str) -> bool:
    """Whether any reader here looks at this page (0-based), told from its letters without their spaces."""
    if number < COVER_PAGES:
        return True
    small = letters_of(letters)
    return ((number in NO_MONEY_PAGES and says_no_money(small))
            or (number < TABLE_PAGES and (_cases_page(small) or _worth_page(small)))
            or (number < RESULTS_PAGES and (_results_page(small) or _balance_page(small))))
