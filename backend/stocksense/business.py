"""
What a company does and how it earns its money, in its own filed words, written to backend/data/business.json,
which the API serves. The public API never reads the lake.

    python -m stocksense business-export

Everything shown is a quote or a filed figure with its date and a link:

  about      one plain sentence on what it does: the notes of its annual report, the notes of its latest results,
             or the business summary every prospectus must have
  sales      each part's share of a full year's sales, from the segment table filed with the results (XBRL), or
             the table of products in the annual report (BRSR, section A)
  listed     every line of that annual report table that reads cleanly, when `sales` comes from the results: finer words
             ("pistons", "sanitary napkins") than the parts a company reports. /stocks/work finds companies by them
  exports    the share of sales made outside India, from the same section of the annual report
  customers  who buys, from "a brief on types of customers" there
  risks      up to two things it says could hurt it: the risk pages of the annual report, or the headings of the
             prospectus's risk factors

No text is written by us or by a language model. A sentence is shown only when it passes every rule here, and a
table only when it adds up; everything else is left out. Method, sample and misses: docs/business-2026-12.md.
"""

from __future__ import annotations

import html
import json
import re
import unicodedata
import xml.etree.ElementTree as ET
from collections import Counter
from collections.abc import Iterable
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

import pandas as pd

from .config import DATA_DIR
from .events import full_link, short_link
from .files import write_atomic
from .log import get_logger
from .themes import product_table, stock_index

log = get_logger(__name__)

OUTPUT = DATA_DIR / "business.json"
QUOTE_CHARS = 260
MIN_WORDS = 7                # a shorter sentence rarely says more than the industry's name
PROSPECTUS_DAYS = 3 * 365    # an older prospectus describes another company
PROSPECTUS_FIRST_DAYS = 2 * 365  # up to this age its summary, written for the public, is preferred
RESULTS_QUARTERS = 7         # how far back a full year of segment sales is looked for
NOTES_QUARTERS = 3
YEAR_DAYS = 550              # a full year that ended longer ago than this is no longer "where its sales come from"
REPORT_FROM = 2025           # annual reports for years ending before this are too old
MAX_PARTS = 6
_I = re.I

# Read by hand and left out: true of the parent company alone, and misleading about the group, which no rule here can tell.
READ_AND_LEFT_OUT = {
    ("NYKAA", "about"),       # "through offline channels": the parent's own brands; the group sells online
    ("IIFL", "about"),        # leaves out gold loans, its largest business
    ("PREMIERENE", "about"),  # the parent trades solar modules; the group makes them
    ("BHEL", "about"),        # new technologies, not the power plants that bring three quarters of its sales
}


# The same for the one business a company names: all of them were read in December 2026, and these say nothing.
NAMES_SAYING_NOTHING = {"operational", "in line with", "revenue from operations", "manufacturing of product", "manufacturing of products", "manufcaturing", "contract", "contract work",
                        "the manufacturing of the products of same type/ class"}


# ── words ────────────────────────────────────────────────────────────────────

# Two- and three-letter pieces that are words. Any other one means the PDF broke a word in two ("ser vices").
_SHORT = set("""a i an as at be by do go he if in is it me my no of on or so to up us we the and are but can for from had has her his how its
key low may new non not now off oil old one our out own per pre pro raw sea see set she six sub ten tea tin too top two use via was way who why
you all any act add age ago aid air art bag ban bar bay bed big bio bus buy car cut day dry due end era etc eye far fee few fit fly fun gas get
gap gold gym hot ice inc job kit law led let lot low man map men met mid mix net nil odd pay pet pig pin pop pot put ram ran rat red rig rod row run
say sit sky son spa sum sun tap tax tie toy try van vat vs war wax web win won wet yes yet zip ii iii iv ie eg cum auto egg fat fan ore pvc nut fab
box die dye gum rug rum cab pad pen ply rim rye sew tar tub tug ash bin cow dam dig dip dot ear fig fin fir flu fur gun hay hen hip hub hut inn ink jam jar jet joy jug lab
leg lid lip log mat mud oak oat pan pea pie pit pub saw shy soy spy tag tan tee ton ups ups wig wok yam zoo ace arm ant ask awe bad bat bet bid bit bow boy bud bug bye cap cat
cod cop cup dad del des dew dog dry duo eat ego end est fed fix fog foe fro gig got gut guy ham hat hit hop hug ice ill ion jaw kin kit lay lie lit lob lot mum nap nor nun odd opt
owe own pat paw peg per ply pro ray ref rep rib rid rip rob rot rub rye sad sat sec sew sim sin sip ski sow sub sue tab ten via vet vie vow wan wed who wit won woo yen yep""".split())
_LIGATURES = re.compile(r"/?(?<![a-z])(?:f_f_i|f_f_l|f_f|f_i|f_l)(?![a-z])|/(f_f_i|f_f_l|f_f|f_i|f_l)")


def clean(text: str) -> str:
    """Page text as it reads on the page: ligatures, soft hyphens and spacing put right, no word changed."""
    text = html.unescape(text)
    text = re.sub(r"/(f(?:_f)?(?:_[il])?)", lambda m: m[1].replace("_", ""), text)
    text = unicodedata.normalize("NFKC", text.replace("\u00ad", "")).replace("\ufffd", "’")
    text = re.sub(r"(?<=[a-z]) -(?=[a-z])|(?<=[a-z])- (?=(?:driven|led|based|focused|related|specific|scale|end|wide)\b)", "-", text)
    text = re.sub(r"(?<=[a-z]) - (?=(?:line|specific|based|driven|led|related)\b)", "-", text)
    return re.sub(r"(?<=[“‘]) +| +(?=[”])| +(?=[.,;](?:\s|$))", "", text)


def vocabulary(pages: Iterable[str]) -> Counter:
    return Counter(w for page in pages for w in re.findall(r"(?<![A-Za-z])[a-z]{4,5}(?![a-z])", page))


def flat(text: str) -> str:
    return " ".join(text.split())


def broken(sentence: str, known: Counter | None = None) -> bool:
    """The PDF split a word ("ser vices", "operation s") or ran two together ("andSale"). `known` counts the words of
    the whole document: a short word it never uses again ("product ions") is taken for a piece of one."""
    tokens = re.findall(r"[^\s]+", sentence)
    for before, token in zip(["", *tokens], tokens):
        word = token.strip("“”\"'‘’().,;:-–&/*#")
        if word.isalpha() and word.islower() and len(word) <= 3 and word not in _SHORT:
            return True
        if known is not None and word.isalpha() and word.islower() and len(word) in (4, 5) and known[word] < 2:
            return True
        if len(word) == 1 and word.isalpha() and word not in "aAIi" and not before.endswith("&"):
            return True
        if re.search(r"[a-z]{3}[A-Z][a-z]|[a-z],[a-z]|[a-z]\.[A-Z]", word) and not re.search(r"www|https?", word):
            return True
        if len(word) > 28 and word.isalpha():
            return True
    return bool(re.search(r"[/_]f_|\(cid|[\u0900-\u0d7f]|[□■●•▪]", sentence))


def lines_joined(page: str) -> str:
    """Page text with wrapped lines joined and headings kept apart by a line break."""
    lines = [flat(x) for x in clean(page).split("\n")]
    lines = [x for x in lines if x]
    if not lines:
        return ""
    wide = sorted(len(x) for x in lines)[int(len(lines) * .8)]
    out = lines[0]
    for before, line in zip(lines, lines[1:]):
        heading = len(before) < .6 * wide and not re.search(r"[.;:,&–-]$|\b(?:and|of|the|in|to|for|with|or|a|by|on|from|its|our|is|are)$", before) and re.match(r"[A-Z0-9(•“]", line)
        out += "\n" + line if heading else line if re.search(r"[a-z]-$", before) and re.match("[a-z]", line) else " " + line
    return out


_ENDS = re.compile(r"(?<=[a-z0-9)”\"%’][.;])\s+(?=[A-Z“\"(•\d])|\n|(?<=\.)\s+(?=\d+[.)]\s)|\s•\s")
_ABBR = re.compile(r"\b(?:Ltd|Pvt|Co|Inc|No|Nos|Mr|Ms|Dr|St|viz|vs|i\.e|e\.g|approx|Rs)\.$", _I)


def sentences(text: str) -> list[str]:
    out: list[str] = []
    for piece in _ENDS.split(text):
        piece = flat(piece or "")
        if out and _ABBR.search(out[-1]) and piece:
            out[-1] += " " + piece
        elif piece:
            out.append(piece)
    return out


def cut(sentence: str) -> str:
    """At most QUOTE_CHARS, cut after a whole item of a list or a word, with the cut marked."""
    if len(sentence) <= QUOTE_CHARS:
        return sentence
    piece = sentence[:QUOTE_CHARS]
    comma = max(piece.rfind(", "), piece.rfind("; "))
    piece = piece[:comma] if comma > QUOTE_CHARS * .6 else piece.rsplit(" ", 1)[0]
    if piece.count("(") > piece.count(")"):
        piece = piece[:piece.rfind("(")]
    return re.sub(r"\s+(?:and|or|of|the|in|to|for|with|a)$", "", piece.rstrip(" ,;:-–")) + "…"


# Praise and rankings: true or not, they are the company advertising itself, and a beginner can't check them.
PRAISE = re.compile(
    r"\b(?:leading|leaders?|largest|biggest|foremost|fastest|premier|renowned|world.?class|best|pioneer\w*|most (?:trusted|admired|preferred)|trusted|"
    r"state.of.the.art|cutting.edge|unparalleled|unmatched|excellence|prestigious|reputed|well.known|innovative|strive\w*|committed|commitment|"
    r"unforgettable|exceptional|superior|proud\w*|passion\w*|strong presence|one of (?:the|india)|only company|first company|award\w*|"
    r"one.stop|destination|dynamic|solutions? partner|according to|crisil|f&s|frost|technopak|1lattice|market share|ranked|cagr|intricately|super.premium|source:|target customers|select companies)\b", _I)


# ── what it does ─────────────────────────────────────────────────────────────

_ADV = r"(?:\s+(?:primarily|principally|mainly|exclusively|solely|only|currently|presently|now|inter ?alia|predominantly|broadly|largely|majorly))*"
_WHO = r"(?:The|Our|Your)\s+(?:(?:Holding|Parent|Listed|Group)\s+)?(?:Company|Group|Bank|Corporation|Holding Company)"
_WITH = r"(?:\s*,?\s*(?:\([^)]{1,60}\)|(?:together|along)\s+with\s+its\s+(?:subsidiar\w+|associates?|joint ventures?)(?:,?\s*(?:and|&|,)\s*(?:its\s+)?(?:subsidiar\w+|associates?|joint ventures?))*|and its\s+subsidiar\w+)\s*,?)*"
_DOES = (rf"(?:is|are){_ADV}\s+(?:engaged{_ADV}\s+in|in{_ADV}\s+the\s+business\s+of|involved\s+in)|carr(?:ies|y)\s+on\s+the\s+business\s+of")
ENGAGED = re.compile(rf"(?P<who>{_WHO})(?P<with>{_WITH})\s+(?P<does>{_DOES})\s+(?P<what>.+)")
WE = re.compile(
    r"^(?:We|Our Company|The Company|Our company)\s+(?:(?:are|is)\s+(?:an?\s+|engaged\b|primarily\b|principally\b|in the business\b|manufacturers?\b|focus\w*\b|involved\b)|"
    r"(?:primarily |principally |mainly )?(?:manufactur|design|develop|offer|provid|operat|produc|process|sell|distribut|suppl|trad|specialis|specializ|undertak|own)\w*\b)")
# About something else: another company of the group, a rule that doesn't apply, a past or planned business.
NOT_ABOUT = re.compile(
    r"\bnot\b|\bno\b|non.banking financial or housing|infrastructur(?:e|al) facilit|service industry|discontinu|slump|demerg|merger|litigat|arbitrat|"
    r"\b(?:was|were|will|shall|would|proposes?|propos\w+|intends?|plans? to|erstwhile)\b|research activit|section \d|order is|clause|restoration|corporate social|\bCSR\b|"
    r"other companies|holding shares|energy.saving|accordingly|scrap|\bseason|\balso\b|registered (?:and|&|office)|corporate office|economic conditions|results of operations|\bdependent\b|"
    r"following (?:business )?segments|of same type|\blocated at\b|"
    r"\b(?:in|across) (?:Brazil|Italy|Germany|France|Indonesia|Vietnam|Thailand|Mexico|Spain|Poland|Turkey|Egypt|Kenya|Nigeria|South Africa|Australia|Singapore|China|the UK|the USA?)\.?$", _I)
SUBSIDIARY = re.compile(r"subsidiary|joint venture|associate company|step.?down|incorporated in|\bJV\b|100%|acquired", _I)
# Where the useful part of the sentence ends: accounting language after what it does.
_TAIL = re.compile(
    r"\s*(?:,|;|\(|–|-)?\s*(?:\b(?:which|this|and|that|hence|as)\s+(?:other products are|in the context|thus|with|our|is monitored|are monitored|is considered|are considered|constitut\w+|represents?|management|operates? in (?:a |only |one )|has (?:only |a single |one |no )|have (?:only |a single |one |no )|"
    r"comes? under|falls? (?:under|within)|there (?:is|are)|the entire|considers?|therefore|hence|accordingly|as such|all|per)\b|\bwith operations spread\b|\bin the context of\b|\bin accordance with\b|\bin terms of\b|"
    r"\bas per\b|\bas defined\b|\bunder (?:relevant|the provisions)\b|\bconstitut\w+\b|\bhence\b|\bthus\b|\btherefore\b|\bconsidering\b|\bgoverned by\b|\bInd ?AS\b|\bwhich is (?:a |the |its )?(?:single|only)|\bwhich (?:has|are|have) (?:been )?(?:a |the |its )?(?:single|only|similar)|"
    r"\bwhose\b|\bwhere operating\b|\band its performance\b|\band the (?:same|company[’']s)\b|\b(?:as )?reviewed by\b|\b(?:having|with) similar\b|\bwhich in\b|\bwhich is being\b|\band has identified\b|\band (?:generates?s? )?revenues?\b|\band may\b|"
    r"\band is (?:a|an|operated)\b|\band consequently\b|\bas detailed\b|\bduring the (?:period|year|quarter)\b|\band deals with\b|\s\.\s+(?=[A-Z])|"
    r"\breferred to\b|\bcollectively\b|\b(?:and|which) (?:is|are) (?:considered|governed|listed|registered)|\band (?:its|the) (?:operat\w+|activit\w+)\b|\bas (?:a|its|the) (?:single|only)).*$", _I)
_VAGUE = set("""the of in and or a an is are business businesses activities activity related allied other services service products product various manufacturing manufacture
manufactures sale selling trading trade dealing providing supply sales goods engaged primarily company group its different other segment industry sector india indian operations
infrastructure ancillary global connected incidental thereto all kinds types general single one such as well for to by with on""".split())


def _useful(what: str) -> bool:
    """Whether the words after "engaged in" name something: a product, a service or a kind of customer."""
    named = {w for w in re.findall(r"[a-z]{3,}", what.lower())} - _VAGUE
    return len(named) >= 2


_OWN = re.compile(rf"(?P<who>(?:[A-Z][\w&.’'()-]*\s+){{1,7}}(?:Limited|Ltd\.?))(?P<with>[\s,]*(?:\([^)]{{1,90}}\)[\s,]*|\[[^\]]{{1,60}}\][\s,]*){{0,4}})(?P<does>{_DOES})\s+(?P<what>.+)")
_LTD = re.compile(r"\b(?:limited|ltd|the)\b\.?|[^\w ]", _I)


def _same_name(a: str, b: str) -> bool:
    a, b = (" ".join(_LTD.sub(" ", x).lower().split()) for x in (a, b))
    return bool(a) and bool(b) and (a.endswith(b) or b.endswith(a))


def about_sentence(text: str, before: str = "", results: bool = False, name: str = "") -> str | None:
    """The sentence as filed from "The Company is engaged in" on, with accounting language after it cut away.
    A sentence that starts with the company's name keeps it, without the registration numbers that follow."""
    m = ENGAGED.search(text)
    own = _OWN.search(text) if name and not m else None
    if own and _same_name(own["who"], name):
        m, text = own, text[: own.end("who")] + (" … " if own["with"].strip(" ,") else " ") + text[own.start("does"):]
        m = re.search(rf"(?P<who>{re.escape(own['who'])})(?P<with> … | )(?P<does>{_DOES})\s+(?P<what>.+)", text)
    if not m:
        return None
    lead = text[:m.start()].rstrip()
    if lead and re.search(r"[a-z,]$", lead):        # "a subsidiary of the Company is engaged in", or the middle of a sentence
        return None
    if SUBSIDIARY.search(lead) or not results and SUBSIDIARY.search(before[-90:]) and not _NOTE_ONE.search(before) or SUBSIDIARY.search(m["what"]):
        return None
    if re.search(r"\b(?:Limited|Ltd)\b", m["what"]):  # work done for one named company, not the business
        return None
    said = text[m.start():]
    trimmed = _TAIL.sub("", said[: m.start("what") - m.start()] and m["what"])
    whole = trimmed == m["what"]
    said = flat(said[: m.start("what") - m.start()] + trimmed).rstrip(" ,;:-–.(")
    if NOT_ABOUT.search(said) or PRAISE.search(said) or not _useful(trimmed) or len(said.split()) < MIN_WORDS or broken(said):
        return None
    said = cut(said if not whole else said + ".")
    if said.count("(") != said.count(")") or said.count("“") != said.count("”") or "(i)" in said and "(ii)" not in said or re.search(r"\b(\w+) \1\b|\b(?:and|of|the|in|or|for)\W*$", said, _I):
        return None
    return said if whole or said.endswith("…") else said + "…"


_NOTE_ONE = re.compile(r"corporate information|general information|company overview|company background|reporting entity|group information|nature of (?:business|operations)|background", _I)
_SEGMENT_NOTE = re.compile(r"segment", _I)


def about_in_report(pages: list[str], name: str = "", known: Counter | None = None) -> list[tuple[int, int, str]]:
    """[(rank, page, sentence)], the likeliest first: 0 is the note that opens the accounts, 1 the note on segments, and 2
    anywhere else, where it counts only when the filed sales agree with it (`agrees`)."""
    found: list[tuple[int, int, str]] = []
    for number, page in enumerate(pages, 1):
        if not re.search(r"engaged|business of", page):
            continue
        parts = sentences(lines_joined(page))
        for i, text in enumerate(parts):
            before = " ".join(parts[max(0, i - 3):i])
            said = about_sentence(text, before, name=name)
            if said and not broken(said, known):
                near = before + text[: text.find(said[:20])]
                rank = 0 if _NOTE_ONE.search(near) else 1 if _SEGMENT_NOTE.search(before + text) else 2
                if rank < 2 or len(SUBSIDIARY.findall(page)) < 3:  # else the page describes the group's companies one by one
                    found.append((rank, number, said))

    def score(f):
        rank, page, said = f
        return (said.endswith("…") and len(said) > QUOTE_CHARS * .6, -min(len(_named(said)), 10), rank, page)
    return sorted(found, key=score)


def agrees(said: str, name: str) -> bool:
    """Whether the sentence speaks of the company's main business as its filed figures name it. What comes after
    "to its" is who buys: a card company also sells insurance "to its credit card customers"."""
    def stems(text: str) -> set[str]:
        return {w[:5] for w in re.findall(r"[a-z]{4,}", text.lower()) if w not in _VAGUE}
    main = stems(name)
    return bool(main) and 2 * len(main & stems(re.split(r"\bto (?:its|the|our)\b", said)[0])) >= len(main)


def touches(said: str, *names: str) -> bool:
    """Whether the sentence shares at least one telling word with the filed names or the industry."""
    words = {w[:5] for n in names for w in re.findall(r"[a-z]{4,}", n.lower()) if w not in _VAGUE}
    return bool(words & {w[:5] for w in re.findall(r"[a-z]{4,}", re.split(r"\bto (?:its|the|our)\b", said)[0].lower())})


def covers(said: str, table: dict | None) -> bool:
    """Whether a sentence about "the Company" alone speaks of every large part of a group's sales. Adani Enterprises'
    own business is resources and mining; its group's is airports, copper and solar panels as well."""
    if not table or not table.get("group") or re.search(r"\bGroup\b|\bsubsidiar", said) or said.startswith(("We ", "Our ")):
        return True
    large = [n for n, share in table["rows"] if share >= 15 and _named(n) and not _OTHERS.match(n)]
    return all(touches(said, n) for n in large)


def _named(s: str) -> set[str]:
    return {w for w in re.findall(r"[a-z]{4,}", s.lower())} - _VAGUE


_SUMMARY = re.compile(r"\b(?:summary\s+of\s+(?:the\s+|our\s+)?(?:primary\s+|principal\s+)?business(?:\s+of\s+(?:our|the)\s+(?:company|issuer|bank))?|primary\s+business\s+of\s+(?:our|the)\s+(?:company|issuer))\s*\n", _I)
_SUMMARY_END = re.compile(r"\n\s*(?:summary\s+of|primary\s+industry|industry\s+in\s+which|our\s+promoters|names?\s+of)", _I)


def about_in_prospectus(pages: list[str], known: Counter | None = None) -> tuple[int, str] | None:
    """The first plain sentence of the summary of the business that every prospectus must give near its start."""
    for number, page in enumerate(pages[:70], 1):
        m = _SUMMARY.search(page)
        if number < 9 or not m:
            continue
        text = page[m.end():]
        end = _SUMMARY_END.search(text)
        text = text[: end.start()] if end else text[:2500]
        for i, s in enumerate(sentences(flat(clean(text)))[:6]):
            if i > 1 and not re.match(r"We (?:offer|provide)\b", s):  # further on come the details: one step of the work, one plant
                continue
            s = re.sub(r"^\d+[.)]\s*", "", s)
            if WE.match(s) and not PRAISE.search(s) and not NOT_ABOUT.search(s) and len(s.split()) >= MIN_WORDS and not broken(s, known) and _useful(s):
                plain = re.sub(r"[\s,]+(?:with (?:an? )?(?:aggregate|total|installed|capacity|network|\d)|as (?:of|on|at) |having |(?:and )?leverag\w+ |with (?:our|a) |with fully )[^.]*\.?$", "", s)
                said = cut(s) if plain == s else cut(plain).rstrip("…") + "…"
                if said.count("(") == said.count(")") and len(said.split()) >= MIN_WORDS and _useful(said):
                    return number, said
        return None
    return None


# ── its results: segments and notes ──────────────────────────────────────────

_REGION = re.compile(
    r"^(?:(?:with|out)in |outside |rest of |other |north |south |latin |central |west |east |the )*(?:india|domestic|exports?|overseas|international|foreign|world|row|europe|america|americas|usa?|u\.s\.a?\.?|united (?:states|kingdom|arab emirates)[\w ]*|uk|uae|"
    r"africa|asia|asia.pacific|apac|middle east|amesa|eap|emea|mena|germany|china|singapore|australia|japan|canada|france|brazil|countries|region|regions|sri lanka|bangladesh|nepal|apmea|saudi arabia|kenya|egypt|nigeria|oman|qatar|kuwait|bahrain|indonesia|malaysia|thailand|vietnam|philippines|mexico|russia|cis|italy|spain|poland|turkey|netherlands|belgium|switzerland|hong kong|"
    r"mauritius|tanzania|uganda|ghana|zambia|ethiopia|south korea|korea|new zealand|usa and canada)"
    r"(?:[\s,&/()-]+(?:and |& )?(?:india|the|rest|of|world|countries|others?|america|africa|asia|middle east|sales?|revenue|market|pacific|uk|usa|states|exports?|business))*$", _I)
_OTHERS = re.compile(r"^(?:(?:all )?others?|un[- ]?alloca\w*|corporate(?: ?[/&(-]? ?(?:un[- ]?alloca\w*|others?|office)\)?)?|other (?:non.?reportable segments?|segments?|business\w*|operations?|income|un[- ]?alloca\w*)|un[- ]?alloca\w* (?:corporate|revenue|income|expen\w+)|residual\w*|miscellaneous)(?: ?[/&(-] ?(?:others?|un[- ]?alloca\w*|corporate|elimination\w*)\)?)?$", _I)
_JUNK = re.compile(r"^(?:|0|-+|na|n\.?a\.?|nil|not applicable|segment ?-? ?[\da-z]?|others? \d|total|reportable segments?|geographical|single segment|\d+)$", _I)
_INTERNAL = re.compile(r"inter.?segment|eliminat|less\b", _I)
_ACRONYMS = {"FMCG", "EPC", "NBFC", "IMFL", "TMT", "PVC", "CNG", "LNG", "LPG", "API", "APIS", "PET", "LED", "BPO", "OEM", "AC", "UPS", "PCB", "EMS", "HFC", "IT", "ITES", "DI", "ERW", "MS", "SS", "GI", "BOPP", "BOPET", "DAP",
             "SSP", "NPK", "SAAS", "TV", "FM", "DTH", "PSF", "PFY", "PTA", "HDPE", "RMC", "AAC", "HR", "CRM", "GP", "GC", "UK", "US", "USA", "UAE", "EMEA", "APAC", "ROW", "AMESA", "EAP", "O&M", "R&D", "B2B", "B2C", "ESDM", "MEP", "BFSI", "EV", "II", "III", "APMEA", "CDMO", "CRO", "BOT", "TOT", "HAM", "CV", "PV", "NBFC-MFI", "MFI", "AMC", "IOT", "BPM", "KPO", "FMEG", "BPS", "RF", "CNC", "OTT", "SEZ", "MRO", "EMU", "HVAC", "CPVC", "UPVC", "ATM"}


def label(name: str) -> str:
    """A part's name as filed, but not shouted: "IRON & STEEL" → "Iron & steel"."""
    name = flat(clean(name)).strip(" .:-*")
    name = re.sub(r"^(?:(?:\(?(?:[a-h]|[ivx]+|\d)\s*(?:\)|\.(?=\s|\())\s*|\d\.\s*)+|segment\s*[-–:]\s*[a-h\d]\b\s*[-–:]?\s*(?=\w)|segment\s*[a-h\d]\s*[-–:]?\s*(?=\())", "", name, flags=_I).strip(" .")
    name = re.sub(r"(?<=\w) segments?$", "", name, flags=_I) if not re.match(r"^\W*(?:other|reportable|single|non.?report)", name, _I) else name
    if name.startswith("(") and name.endswith(")"):
        name = name[1:-1].strip()
    letters = [c for c in re.sub(r"\([^)]*\)", "", name) if c.isalpha()]
    if len(letters) > 3 and all(c.isupper() for c in letters):
        name = " ".join(w if w.strip("(),/&.-") in _ACRONYMS or w != w.upper() or re.fullmatch(r"\W*(?=\w{2,6}\W*$)\w*[B-DF-HJ-NP-TV-XZ]{4}\w*\W*", w) else w.lower() for w in name.split(" "))
        name = name[:1].upper() + name[1:]
    return name[:1].upper() + name[1:]


def full_year(xml: str) -> dict | None:
    """The filing's twelve months: {from, to, parts: [(name, sales)], total, internal, sales}. None when it has no such year."""
    root = ET.fromstring(xml)
    year: dict[str, tuple[str, str]] = {}
    for ctx in root:
        if not ctx.tag.endswith("}context"):
            continue
        period = {p.tag.split("}")[1]: (p.text or "").strip() for p in ctx.iter() if p.tag.split("}")[-1] in ("startDate", "endDate")}
        try:
            days = (date.fromisoformat(period["endDate"]) - date.fromisoformat(period["startDate"])).days
        except (KeyError, ValueError):
            continue
        if 350 <= days <= 380:
            year[ctx.get("id")] = (period["startDate"], period["endDate"])
    names: dict[str, str] = {}
    sales: dict[str, float] = {}
    whole: dict[str, float] = {}
    single = kind = None
    for el in root:
        name, ref, text = el.tag.split("}")[-1], el.get("contextRef") or "", (el.text or "").strip()
        if name == "DescriptionOfSingleSegment" and text:
            single = text
        elif name == "IsCompanyReportingMultisegmentOrSingleSegment":
            kind = text
        if ref not in year or not text:
            continue
        part = re.search(r"Reportable\d+D?$", ref)
        if name == "DescriptionOfReportableSegment" and part:
            names[ref] = text
        elif name in ("SegmentRevenue", "InterSegmentRevenue", "SegmentRevenueFromOperations", "RevenueFromOperations", "InterestEarned", "Income"):
            try:
                (sales if part and name == "SegmentRevenue" else {} if "Reportable" in ref else whole).setdefault(ref if part else name, float(text))
            except ValueError:
                continue
    if not whole:
        return {"single": single, "kind": kind} if single else None
    start, end = max(year.values(), key=lambda v: v[1])
    return {"from": start, "to": end, "parts": [(names.get(r, ""), v) for r, v in sales.items()], "whole": whole, "single": single, "kind": kind}


def shares(year: dict) -> dict | None:
    """{by, rows: [[name, % of sales]], internal} of a year's segment table, or None unless it adds up:
    the parts to its total, and the total to the sales in the profit and loss account. A single row means
    that one part brings practically all of it."""
    whole, parts = year.get("whole") or {}, list(year.get("parts") or [])
    total, net = whole.get("SegmentRevenue"), whole.get("SegmentRevenueFromOperations")
    income = [whole[k] for k in ("RevenueFromOperations", "InterestEarned", "Income") if whole.get(k, 0) > 0]
    if not parts or not total or total <= 0 or not income:
        return None
    net = net if net else total
    # Some tables count the tax collected on sales (Reliance: 9% more than its sales), which hardly moves the shares.
    if abs(sum(v for _, v in parts) - total) > .01 * total or not any(-.05 <= net / i - 1 <= .1 for i in income):
        return None
    internal = max(whole.get("InterSegmentRevenue") or 0, total - net, 0)
    taken = [v for n, v in parts if v < 0 and _INTERNAL.search(n)]
    parts = [(label(n), v) for n, v in parts if not (v < 0 and _INTERNAL.search(n))]
    internal += -sum(taken)
    gross = sum(v for _, v in parts)
    if gross <= 0 or any(v < -.001 * gross for _, v in parts):
        return None
    parts = [(n, v) for n, v in parts if v >= .0005 * gross]
    if any(_JUNK.match(n) or len(n) > 90 for n, _ in parts) or len({n.lower() for n, _ in parts}) < len(parts):
        return None
    named = sorted(((n, v) for n, v in parts if not _OTHERS.match(n)), key=lambda p: -p[1])
    if not named or len(named) == 1 and named[0][1] < .5 * gross:
        return None
    shown = named[:MAX_PARTS]
    rest = gross - sum(v for _, v in shown)
    if rest > .4 * gross:
        return None
    rows = [[n, round(100 * v / gross, 1)] for n, v in shown if v >= .005 * gross]
    left = round(100 - sum(p for _, p in rows), 1)
    if rows[0][1] >= 99.5:
        rows, left = rows[:1], 0.0
    if left >= .1:
        rows.append(["Others", left])
    return {"by": "region" if sum(bool(_REGION.match(n)) for n, _ in named) >= .6 * len(named) else "business", "rows": rows, "internal": round(100 * internal / gross, 1) if internal > .05 * gross else None}


_NO_NAME = re.compile(r"^(?:|0|-+|\.|na|n\.?/?a\.?|nil|none|not applicable|(?:(?:one|only|a|the|is|operates? in|company|business|reportable|operating|primary|in|has|have)\s*)*(?:single|one)\b.*|segments?|business|services?|products?|equity|debt|company|limited|product company|"
                      r"manufactur\w+|trading|others?|.*\bInd ?AS\b.*|.*consolidated.*|.*\bsegment (?:information|report\w*)\b.*|.*evaluated.*|.*\bapplicable\b.*|.*mentioned.*|.*\bnotes?\b.*|[A-Z]{1,4}[- ]?S[\dI]|[a-z]{1,2})$", _I)


# A sentence about segments where the name of one belongs.
_SAYS = re.compile(r"\b(?:is|are|has|have|do|does|falls?|relates?|holds?|limited|there|segments?|terms|disclosures?|operating in|business activity|discontinued)\b|^(?:operating|exports?|investment company|service industry)$|\bof$", _I)


def single_part(text: str | None) -> str | None:
    """The name of the only business of a company that reports one, when the filing gives a name."""
    name = label(re.sub(r"^(?:the (?:company|group) (?:is|operates) (?:primarily |mainly |exclusively )?(?:engaged )?in |(?:the )?business of )", "", flat(text or ""), flags=_I))
    name = label(re.sub(r"^.*\b(?:i\.?e\.?|namely|viz\.?)[\s,:–-]+(?:the )?(?:business of )?", "", name, flags=_I))
    name = re.sub(r"^business of ", "", _TAIL.sub("", name), flags=_I).strip(" ,;:-")
    name = name[:1].upper() + name[1:]
    name = re.sub(r"\s*\b(?:segment|division)\.?$", "", name, flags=_I)
    return None if _NO_NAME.match(name) or _SAYS.search(name) or name.lower() in NAMES_SAYING_NOTHING or len(name) < 4 or len(name) > 110 or broken(name) else name


def notes_text(xml: str) -> str:
    """The notes a company files below its results, as plain text."""
    m = re.search(r"<[\w-]+:DisclosureOfNotesOnFinancialResultsExplanatoryTextBlock [^>]*>(.*?)</[\w-]+:DisclosureOfNotesOnFinancialResultsExplanatoryTextBlock>", xml, re.S)
    if not m:
        return ""
    text = html.unescape(html.unescape(m[1]))
    return clean(re.sub(r"<[^>]+>", " ", re.sub(r"</(?:p|div|li|tr|h\d)>|<br\s*/?>", "\n", text)))


# ── annual report: customers, exports, products ──────────────────────────────

_CUSTOMERS = re.compile(r"types?\s+of\s+customers?\s*(?:served)?\s*[:–-]*", _I)
_SECTION_END = re.compile(r"\bemployees\b\s*\n|details\s+as\s+(?:at|on)\s+(?:the\s+)?(?:end|march)|differently\s+abled|\n\s*(?:IV|I V)\b", _I)
_BUYS = re.compile(r"\b(?:customers?|clients?|serves?|serving|caters?|catering|suppl(?:y|ies|ied)|sells?|sold|buyers?|borrowers?|consumers?|guests?|tenants?)\b", _I)
_BUYER = re.compile(
    r"\b(?:OEMs?|original equipment|hospitals?|pharmac\w+|doctors?|patients?|distributors?|dealers?|wholesalers?|retail\w*|governments?|municipal\w*|individuals?|households?|farmers?|industr\w+|utilities|discoms?|distribution companies|"
    r"railways?|defen[cs]e|contractors?|builders?|developers?|corporates?|enterprises?|businesses|MSMEs?|SMEs?|banks?|insurers?|institution\w*|airlines?|hotels?|restaurants?|manufacturers?|companies|traders?|exporters?|"
    r"stud\w+|travell?ers?|tourists?|home ?buyers?|families|salaried|self.employed|professionals|refiner\w+|telecom\w*|automotive|automobile|brands?|B2B|B2C|merchants?|shippers?|operators?|women|men|children|kids|youth|investors?)\b", _I)


_LEADING_BUYERS = re.compile(r"\bleading(?= (?:\w+ ){0,2}(?:OEMs?|original|compan\w+|manufacturers?|brands?|banks?|clients?|customers?|corporat\w+))", _I)
# A side business, a promise, or a heading that lost its table.
_NOT_BUYERS = re.compile(r"\bnot\b|\bnil\b|below|following|as under|^Within|(?<!Our )(?<!our )(?<!The Company’s )\b(?:business|segment|division|vertical|arm)s? (?:primarily |mainly )?(?:caters?|serves?|supplies)|preferred|efficient|evolving|solutions provider|\btable\b|crore|\d{4}|%|\balso\b|expand\w*|^In |social|need|require|:|aim\w*|ensur\w*|strateg\w*|experience|solutions? (?:for|to) (?:your|every)|awareness|satisfaction", _I)


def section_a(pages: list[str]) -> tuple[int, str] | None:
    """The page of the annual report's BRSR with "types of customers", where products and exports are as well."""
    for number, page in enumerate(pages, 1):
        if _CUSTOMERS.search(page) and re.search(r"markets?\s+served|contribution\s+of\s+exports|export", page, _I):
            return number, page
    return None


def customers(page: str, symbol: str = "") -> str | None:
    """The first plain sentence that names who buys."""
    m = list(_CUSTOMERS.finditer(page))[-1:] and next(iter(_CUSTOMERS.finditer(page)))
    if not m:
        return None
    text = page[m.end():]
    end = _SECTION_END.search(text)
    text = lines_joined(text[: end.start()] if end else text[:1500])
    for s in sentences(text)[:8]:
        s = re.sub(r"^(?:[a-z0-9ivx]{1,3}[.)]|[-–:•*]+)\s*", "", s).strip()
        first = s.split(" ", 1)[0]
        if first.isupper() and first != symbol and symbol.endswith(first):  # a large first letter went missing: "VNL serves"
            continue
        kinds = {k.lower() for k in _BUYER.findall(s)}
        if (_BUYS.search(s) and _BUYER.search(s, _BUYS.search(s).end()) and len(kinds) >= 2 and re.match(r"[A-Z]", s) and re.search(r"[.;]$", s) and 8 <= len(s.split()) <= 60
                and not PRAISE.search(_LEADING_BUYERS.sub(" ", s)) and not _NOT_BUYERS.search(s) and not broken(s)):
            said = cut(s.rstrip(";") + ("." if s.endswith(";") else ""))
            if said.count("(") == said.count(")"):
                return said
    return None


_EXPORTS = re.compile(r"contribution\s+of\s+exports?\s+as\s+(?:a|per)[\s\S]{0,40}?turnover(?:\s+of\s+the\s+(?:entity|company|bank))?\s*[?:.]*", _I)


def exports(page: str) -> float | None:
    """The one percentage given as the answer to "contribution of exports". None unless there is exactly one."""
    m = _EXPORTS.search(page)
    if not m:
        return None
    rest = page[m.end():]
    stop = re.search(r"\n\s*\(?(?:c|iii)[.)]|brief\s+on|types?\s+of\s+customers", rest, _I)
    answer = flat(clean(rest[: stop.start()] if stop else rest[:120]))
    if len(answer) > 160 or re.search(r"consolidated|subsidiar|previous|group|accounting|products?/|operations|plants", answer, _I):
        return None
    if re.match(r"^[-–:. ]*(?:nil|zero|no exports?|none)\b[.\s]*$", answer, _I):
        return 0.0
    found = re.findall(r"(\d{1,3}(?:\.\d+)?)\s*(?:%|per ?cent)", answer, _I)  # "3.39" without a sign could be a fraction
    return float(found[0]) if len(found) == 1 and float(found[0]) <= 100 else None


def products(page: str) -> list[list] | None:
    """The table of products, largest first, when it reads cleanly and has at least two lines that tell something."""
    rows = [(label(n), p) for n, p in product_table(page) if p > 0]
    if len(rows) < 2 or sum(p for _, p in rows) < 80 or any(broken(n) or _JUNK.match(n) or len(n) > 110 for n, _ in rows) or len({n.lower() for n, _ in rows}) < len(rows):
        return None
    if any(re.search(r"\b(?:NIC|code|turnover|S\. ?No)\b|^\W|^[a-z]", n) for n, _ in rows):
        return None
    rows.sort(key=lambda r: -r[1])
    shown = [[n, round(p, 1)] for n, p in rows[:MAX_PARTS]]
    left = round(100 - sum(p for _, p in shown), 1)
    return shown + ([["Others", left]] if left >= .5 else [])


_CODES = re.compile(r"\s*(?:\b(?:NIC|ITC[\s-]*HS|ITC|HSN?)\b(?:\s*codes?)?[\s:–-]*)?\b\d{3,8}\b(?:\s*(?:,|&|/|and)(?=\s|$))*(?:\s+\d{3,8}\b)*|\b(?:Sub-?\s?)?(?:class|division)\s*:.*$|\s+(?:\d{1,2}|[a-z])$|[*$#]+$", _I)


def listed(page: str) -> list[list] | None:
    """Every line of the same table that reads cleanly, for finding a company by what it sells. Unlike `products` it may be
    one line, or leave part of the sales unnamed: each line stands by itself, so it is no picture of the whole."""
    rows = []
    for name, share in product_table(re.sub(r"[\x00-\x08\x0b-\x1f]", " ", page)):
        name = label(re.sub(r"^(?:.{1,90}?)\s[yK]\s(?=[A-Z])", "", _CODES.sub(" ", name)))
        if .05 <= share <= 100 and 4 <= len(name) <= 170 and re.match(r"[A-Z‘“]", name) and not (broken(name) or _JUNK.match(name) or _OTHERS.match(name) or _NO_NAME.match(name) or re.search(r"\b(?:turnover|S\. ?No)\b|^Others\b|\b(?:Limited|Ltd)\.?$", name)):
            rows.append([name, round(share, 1)])
    return sorted(rows, key=lambda r: -r[1]) or None


# The same table where a page sets it another way: a name over three lines, several codes, "~97%", no line numbers, or the table above its heading.
_COLUMNS = re.compile(r"(?:products?\s*/\s*services?(?:\s+sold\s+by\s+the\s+entity)?|name\s+of\s+products?\s*/\s*services?)\s+NIC\b", _I)
_SOLD = re.compile(r"services?\s+sold\s+by\s+the", _I)
_AFTER = re.compile(r"\n\W*(?:(?:III|IV)\b[ .-]*)?oper\s?ations\b|number\s+of\s+locations|marke\s?ts\s+served|details\s+of\s+business|names?\s+of\s+(?:the\s+)?holding|II\.?\s+products", _I)
_HEADING = set("""s sr sl sn no product products service services nic code codes of total turnover contributed contribute contribution the entity entity’s company company’s accounting for by sold percentage
need to collect fy on a consolidated basis standalone category name ed description business activity main or turnove r contribut total* % 90% 90 26 number in as per""".split())
_SHARE = re.compile(r"(?:^|(?<=\s))[~≈]?\s*(\d{1,3}(?:\.\d{1,2})?)\s*(%?)\s*[*#]*$")
_CODE = re.compile(r"\s*(?:\bNIC\b.*|\bAs per (?:the )?National.*|\bGroup\s?\d.*|\b[A-Z]?\s?\d{3,8}\b.*|\b\d{2}\s?(?:\(|&\s?\d{2}\b).*|(?:\s\d{1,2}){2,}|\s\d{2})$", _I | re.S)
_NUMBER = re.compile(r"^\(?(?:\d{1,2}|[a-h]|[ivx]{1,4})[.)]?\s+(?=[A-Z(•])")
_NOT_A_PRODUCT = re.compile(r"\b(?:turnover|same as|question|locations?|plants?\b.*\boffices?|segment revenue|total)\b|products?\s*/\s*service|^nos?\.|\b(?:limited|ltd)\.?$|\d,\d|\bNIC\b", _I)
_SAME_AGAIN = re.compile(r",?\s*(?:are|is) the (?:predominant|main|major)\b.*$|\.\s*This activity accounts\b.*$", _I | re.S)


def listed_anyhow(page: str) -> list[list] | None:
    """The table of products where `listed` can't read it. A page that leaves any numbered line without its own share says nothing here:
    that share may belong to the line above."""
    page = re.sub(r"/(zero|one|two|three|four|five|six|seven|eight|nine)\.tf", lambda m: str("zero one two three four five six seven eight nine".split().index(m[1])), page)
    page = re.sub(r"(?<=\d)\ufffd(?=[\d ])", ".", re.sub(r"[\x00-\x08\x0b-\x1f]", " ", page))
    for start in (*_COLUMNS.finditer(page), *_SOLD.finditer(page)):
        text = page[start.end():][:2500]
        end = _AFTER.search(text)
        rows, name, good = [], [], True
        for line in (text[:end.start()] if end else text).split("\n"):
            line = flat(line)
            if re.match(r"total\b", line, _I) or sum(p for _, p in rows) >= 99.5:
                more = _SHARE.search(line)
                good = not re.match(rf"{len(rows) + 1}[.)]?\s+[A-Z]", line) or bool(more) and float(more[1]) <= 1  # one share for several lines
                break
            if (not name or re.search(r"\bNIC\b|turnover", line, _I)) and all(w.strip(" .:/()*'’") in _HEADING for w in re.split(r"[\s/]+", line.lower()) if w.strip(" .:/()*'’")):
                continue
            share = _SHARE.search(line)
            before = flat(" ".join([*name, line[: share.start()] if share else line]))
            # A bare number is a share only behind a code; "across 40" isn't one
            if share and (share[2] or "." in share[1] or re.search(r"\d{2,}\*?\)?$|\)$", before)) and 0 < float(share[1]) <= 100:
                rows.append((before, float(share[1])))
                name = []
            else:
                if name and _NUMBER.match(line) and _NUMBER.match(name[0]) or len(name) > 12:
                    good = False  # a numbered line began before the one above had its share
                    break
                name.append(line)
        if not good or not rows or name and _NUMBER.match(name[0]) or not 40 <= sum(p for _, p in rows) <= 101.5:
            continue
        out = []
        for said, share in rows:
            said = label(_SAME_AGAIN.sub("", _CODE.sub("", _NUMBER.sub("", said))))
            said = said[:1].upper() + said[1:]
            if _OTHERS.match(said) or re.match(r"others\b(?!\s*:)", said, _I):
                continue
            if not re.match(r"[A-Z‘“]", said) or len(said) < 4 or len(said) > 700 or broken(said) or _JUNK.match(said) or _NO_NAME.match(said) or _NOT_A_PRODUCT.search(said):
                good = False
                break
            out.append([cut(said), round(share, 1)])
        if good and out:
            return sorted(out, key=lambda r: -r[1])
    return None


# ── risks ────────────────────────────────────────────────────────────────────

# (topic, what the sentence must name as the cause). Things every company says (cyber attacks, key staff) are not here.
TOPICS: tuple[tuple[str, re.Pattern], ...] = tuple((name, re.compile(p, _I)) for name, p in (
    ("A few customers", r"\b(?:top|largest|few|limited number of|key|major) (?:\w+ ){0,3}(?:customers?|clients?)\b|customer concentration|dependen\w+ on (?:\w+ ){0,3}(?:customers?|clients?)\b"),
    ("A few suppliers", r"\b(?:few|limited number of|key|top|single) (?:\w+ ){0,3}(?:suppliers?|vendors?)\b|dependen\w+ on (?:\w+ ){0,3}(?:suppliers?|imports?)\b"),
    ("One product or place", r"\b(?:single|one|our) (?:\w+ ){0,2}(?:manufacturing facility|plant|state|region)\b|geographic\w* concentrat|concentrated in|revenues? (?:\w+ ){0,3}from (?:a |one |the )(?:single|limited|sale of)"),
    ("Loans not repaid", r"\bdefaults?\b.{0,60}\bborrowers?|\bborrowers?\b.{0,60}\bdefault|non.performing|\bNPAs?\b|asset quality|unsecured loans"),
    ("Interest rates", r"\binterest rates?\b|borrowing costs?|cost of (?:funds|borrowings?)"),
    ("Cost of materials", r"(?:raw materials?|commodit(?:y|ies)|input (?:costs?|prices?)|crude|steel|metal|cotton|coal|fuel|milk|gold|rubber|palm oil|polymer)\b.{0,50}\b(?:prices?|costs?|volatil\w+|fluctuat\w+|availab\w+)|\b(?:prices?|costs?|volatil\w+|fluctuations?) (?:of|in) (?:\w+ ){0,3}(?:raw materials?|commodit\w+|crude|steel|metals?|cotton|coal|fuel|milk|gold|energy|inputs?)"),
    ("Price controls", r"price control|\bDPCO\b|\bNLEM\b|scheduled medicines|pricing pressure|price erosion|pricing erosion|tariff (?:orders?|revision|caps?)"),
    ("Weather", r"\bmonsoon|rainfall|weather|\bel ni[nñ]o|summers?\b|climate patterns"),
    ("World events and trade", r"\btariffs?\b|anti.dumping|import dut|trade (?:restrictions?|barriers?|polic\w+)|geopolitic\w+|geo.political"),
    ("Exchange rates", r"\bcurrency\b|foreign exchange|exchange rates?|rupee"),
    ("Rules and licences", r"\b(?:regulatory (?:changes?|actions?|approvals?|requirements?)|changes? in (?:\w+ ){0,3}(?:regulations?|laws?|polic\w+)|government polic\w+|polic(?:y|ies) (?:change|shift)\w*|licen[cs]es?|USFDA|subsid(?:y|ies))\b"),
    ("Demand", r"\b(?:econom\w+ (?:\w+ )?(?:slowdown|downturn|weakness)|(?:slowdown|downturn|cyclical\w*) (?:in|of) (?:the |our |consum|econom)\w*(?! manufactur)|demand|discretionary|consumer (?:spending|sentiment|preferences?))\b"),
    ("Competition", r"\bcompetiti\w+|competitors?\b|new entrants"),
    ("Delays in projects", r"\bdelays? in (?:\w+ ){0,3}(?:projects?|execution|approvals?|construction|commission\w+|transmission)|project delays?|cost overruns?|land acquisition|time overruns?|\bprojects? (?:\w+ )?delays?"),
    ("Supply hold-ups", r"\bsupply.chains?\b|\bsupply disruption"),
))
_MAY = re.compile(r"\b(?:may|could|can|might)\b", _I)
_HURTS = re.compile(
    r"\b(?:may|could|can|might)\b.{0,70}\b(?:advers\w+|negativ\w+|impact\w*|affect\w*|erod\w+|pressur\w+|disrupt\w*|reduc\w+|hurt\w*|compress\w*|weaken\w*|delay\w*|lower\w*|declin\w+|increase\w* (?:the )?(?:our )?costs?|losses|harm\w*|slow\w*|limit\w*|constrain\w*)\b", _I)
_ON_WHAT = re.compile(r"\b(?:profit\w*|margins?|revenues?|sales|earnings|demand|growth|business|results|operations?|cash flows?|costs?|volumes?|financial (?:condition|position|performance)|deliver\w+|market share|project\w*|performance)\b", _I)
_NOT_RISK = re.compile(
    r"\b(?:mitigat\w+|framework|policy (?:of|on)|committee|board|we (?:monitor|manage|ensure)|assess\w*|identif\w+|stakeholders?|independent directors?|auditors?|opportunit\w+|positive\w*|fair value|sensitivity|carrying|biodivers\w+|"
    r"emissions?|ESG|forward.looking|statements?|investors? (?:are|should)|hedg\w+|human rights|well.being|employees?|benefit\w*|improv\w+|table|figure|scenario|resilien\w+|sustainab\w+|which are|such as those|compliance|violations?|breach\w*|manpower|labou?r|toleran\w+|tolerable|appetite|no orders?|reported profit|opinion|director\w*|reputation\w*|implications?|leadership|staffing|capabilit\w+)\b|:", _I)
_RISK_PAGE = re.compile(r"risks?\s+(?:and|&)\s+(?:concerns|mitigat\w+|uncertaint\w+|challenges)|(?:key|principal|major|business|enterprise)\s+risks?|risk\s+management|threats", _I)
_ACCOUNTS = re.compile(r"fair\s+value|carrying\s+amount|independent\s+auditor|Ind\s?AS|financial\s+(?:assets|instruments|liabilities)|notes\s+to\s+(?:the\s+)?(?:standalone|consolidated|financial)", _I)


def risk_topic(sentence: str) -> tuple[str, str] | None:
    """(topic, sentence) when the sentence says what could hurt the business and how, or None."""
    # a heading on the same line: "Currency Risk Fluctuations in …", "Demand Moderation Due to Weakness A prolonged …"
    s = re.sub(r"^(?:[A-Z][\w&/-]*,? (?:and |of |& )?){1,6}Risks? (?=[A-Z])", "", sentence)
    s = re.sub(r"^[A-Z][\w-]*(?: (?:[A-Z][\w-]*|to|of|and|in|for|&)){2,} (?=(?:A|An|Any|The|Higher|Rising|Changes?|Increas\w+|Volatil\w+|Fluctuat\w+|Dependence|Delays?) [a-z])", "", s)
    if sum(w[0].isupper() for w in s.split()[:5]) >= 4:
        return None
    if not (55 <= len(s) <= QUOTE_CHARS and re.match(r"(?:[A-Z][a-z]*|[A-Z]{2,})\b", s) and s.endswith(".")):
        return None
    if not _HURTS.search(s) or not _ON_WHAT.search(s) or _NOT_RISK.search(s) or PRAISE.search(s) or broken(s) or "(" in s or re.search(r"\b(?:such|these|those|this|inability|than competitors|any one or all)\b", s, _I):
        return None
    if re.match(r"(?:This|These|It|They|Such|Any such|However|Further\w*|Additionally|Also|Moreover|In addition|While|Although|Similarly|Consequently|Thus|Therefore|Hence|That|Those|Risks?)\b", s):
        return None  # leans on a sentence the reader doesn't see
    cause = s[: _MAY.search(s).start()]
    hits = [(m.start(), i) for i, (_, p) in enumerate(TOPICS) for m in [p.search(cause)] if m]
    return (TOPICS[min(hits)[1]][0], s) if hits else None  # the cause named first


def pick_risks(found: list[tuple[int, str, str]]) -> list[tuple[int, str, str]]:
    """At most two, on different topics, those at the top of TOPICS first: they are about this company more than about the times."""
    order = {name: i for i, (name, _) in enumerate(TOPICS)}
    best: dict[str, tuple[int, str, str]] = {}
    for f in found:
        if f[1] not in best or len(f[2]) < len(best[f[1]][2]):
            best[f[1]] = f
    return sorted(best.values(), key=lambda f: order[f[1]])[:2]


def risks_in_report(pages: list[str], known: Counter | None = None) -> list[tuple[int, str, str]]:
    found = []
    for number, page in enumerate(pages, 1):
        if not _RISK_PAGE.search(page) or _ACCOUNTS.search(page):
            continue
        for s in sentences(lines_joined(page)):
            risk = risk_topic(s)
            if risk and not broken(risk[1], known):
                found.append((number, *risk))
    return pick_risks(found)


_FACTORS = re.compile(r"internal\s+risk\s+factors?|risks?\s+(?:relating|related)\s+to\s+(?:our|the)\s+(?:business|company|bank)", _I)
_NUMBERED = re.compile(r"(?:^|\n)\s*(\d{1,2})\.\s+((?:(?!\n\s*\d{1,2}\.\s)[\s\S]){60,700}?\.)\s*(?=\n)")


def risks_in_prospectus(pages: list[str], known: Counter | None = None) -> list[tuple[int, str, str]]:
    """The numbered headings of the first pages of its risk factors: each is one risk in one or two sentences."""
    start = next((i for i, p in enumerate(pages) if i > 15 and _FACTORS.search(p) and _NUMBERED.search(p)), None)
    if start is None:
        return []
    found = []
    for number, page in enumerate(pages[start:start + 12], start + 1):
        for m in _NUMBERED.finditer(page):
            for s in sentences(flat(clean(m[2])))[:2]:
                risk = risk_topic(s)
                if risk and not broken(risk[1], known):
                    found.append((number, *risk))
                    break
    return pick_risks(found)


# ── putting it together ──────────────────────────────────────────────────────


def _filed(text) -> str | None:
    day = pd.to_datetime(str(text).split(" ")[0], format="%d-%b-%Y", errors="coerce")
    return None if pd.isna(day) else day.date().isoformat()


def _bit(quote: str, source: str, day: str | None, link: str | None) -> dict:
    return {"quote": quote, "source": source, "date": day, "link": link}


def from_report(pages: list[str], years: str, day: str | None, link: str, symbol: str = "", company: str = "") -> dict:
    link = short_link(link) or ""
    out: dict = {"report": {"years": years, "link": link}}
    name = f"Annual report {years}"
    known = vocabulary(pages)
    out["abouts"] = [(rank, _bit(said, f"{name}, page {n}", day, link)) for rank, n, said in about_in_report(pages, company, known)]
    page = section_a(pages)
    if page:
        number, text = page
        before = pages[number - 2] if number > 1 else ""  # the products table often ends the page before
        who, abroad = customers(text, symbol), exports(text)
        rows = products(text) or products(before)
        each, here = (listed(text), True) if product_table(text) else (listed(before), False)
        if who:
            out["customers"] = _bit(who, f"{name}, page {number}", day, link)
        if abroad is not None:
            out["exports"] = {"share": abroad, "source": f"{name}, page {number}", "date": day, "link": link}
        if rows:
            out["products"] = {"by": "product", "rows": rows, "internal": None, "group": False, "source": f"{name}, page {number if products(text) else number - 1}", "date": day, "link": link}
        if each:
            out["listed"] = {"rows": each, "source": f"{name}, page {number if here else number - 1}", "date": day, "link": link}
    if "listed" not in out:
        at, each = next(((n, rows) for n, text in enumerate(pages, 1) if _COLUMNS.search(text) or _SOLD.search(text) if (rows := listed_anyhow(text))), (0, None))
        if each:
            out["listed"] = {"rows": each, "source": f"{name}, page {at}", "date": day, "link": link}
    risks = risks_in_report(pages, known)
    if risks:
        out["risks"] = [{"topic": t, **_bit(s, f"{name}, page {n}", day, link)} for n, t, s in risks]
    return out


def from_prospectus(pages: list[str], day: str, link: str) -> dict:
    out: dict = {}
    known = vocabulary(pages)
    said = about_in_prospectus(pages, known)
    if said:
        out["about"] = _bit(said[1], f"Prospectus, page {said[0]}", day, link)
    risks = risks_in_prospectus(pages, known)
    if risks:
        out["risks"] = [{"topic": t, **_bit(s, f"Prospectus, page {n}", day, link)} for n, t, s in risks]
    return out


def from_results(filings: Iterable[tuple[str, bool, dict]], has_group: bool, today: date) -> dict:
    """From a company's results filings, newest first: (quarter end, the group's?, {filing, xml}). When it files for a
    group, only the group's sales count: its parent's own table would show a part of the business as all of it."""
    out: dict = {}
    year_seen = False
    quarters: set[str] = set()
    for quarter, group, doc in filings:
        quarters.add(quarter)
        filing, xml = doc["filing"], doc["xml"]
        link, day = short_link(filing.get("ixbrl") or filing.get("xbrl")), _filed(filing.get("broadcast_Date"))
        when = f"{date.fromisoformat(quarter):%b %Y}"
        if group == has_group and not year_seen:
            try:
                year = full_year(xml) or {}
            except ET.ParseError:
                continue
            one = single_part(year.get("single")) if year.get("kind") == "Single segment" else None
            if one and "only" not in out:
                out["only"] = {"name": one, "source": f"Results for {when}", "date": day, "link": link}
            if year.get("whole"):
                year_seen = True  # only the latest full year: an older table may show businesses since sold
                old = date.fromisoformat(year["to"]) < today - timedelta(days=YEAR_DAYS)
                table = None if old or year["kind"] == "Single segment" else shares(year)
                if table and len(table["rows"]) == 1:
                    if table["by"] == "business" and not _NO_NAME.match(table["rows"][0][0]):
                        out["only"] = {"name": table["rows"][0][0], "source": f"Results for {when}", "date": day, "link": link}
                elif table:
                    out["sales"] = {**table, "to": year["to"], "group": group, "source": f"Results for the year to {date.fromisoformat(year['to']):%b %Y}", "date": day, "link": link}
        if "about" not in out and len(quarters) <= NOTES_QUARTERS:
            for s in sentences(notes_text(xml)):
                said = about_sentence(re.sub(r"^\(?(?:\d{1,2}|[a-z])[.)]\s*", "", s), results=True)
                if said:
                    out["about"] = _bit(said, f"Notes to the results for {when}", day, link)
                    break
        if year_seen and ("about" in out or len(quarters) > NOTES_QUARTERS):
            break
    return out


def merge(report: dict, prospectus: dict, results: dict, today: date, industry: str = "") -> dict | None:
    """One company's page: the best source for each question."""
    sales = results.get("sales") or report.get("products")
    table = next((t for t in (results.get("sales"), report.get("products")) if t and t["by"] != "region"), None)
    main = table["rows"][0][0] if table else results.get("only", {}).get("name") or industry
    alone = results.get("only", {}).get("name")
    in_report = next((bit for rank, bit in report.get("abouts", []) if covers(bit["quote"], table) and (not alone or touches(bit["quote"], alone, industry)) and (rank == 0 or rank == 1 and touches(bit["quote"], main, industry) or agrees(bit["quote"], main))), None)
    fresh = prospectus.get("about") and prospectus["about"]["date"] >= (today - timedelta(days=PROSPECTUS_FIRST_DAYS)).isoformat()
    about = (prospectus.get("about") if fresh else None) or in_report or (results.get("about") if covers(results.get("about", {}).get("quote", ""), table) else None) or prospectus.get("about")
    listed_too = None if sales and sales["by"] == "product" else report.get("listed")  # otherwise it is the sales table already
    out = {"about": about, "sales": sales, "only": None if sales else results.get("only"), "listed": listed_too, "exports": report.get("exports"), "customers": report.get("customers"),
           "risks": report.get("risks") or prospectus.get("risks") or [], "report": report.get("report")}
    if not any(out[k] for k in ("about", "sales", "only", "customers")) and not out["risks"] and out["exports"] is None and not out["report"]:
        return None
    return {k: v for k, v in out.items() if v}


def collect(lake, symbols: dict[str, dict], today: date) -> dict[str, dict]:
    """symbol → what its filings say. `symbols` gives each company's name and industry."""
    from .jobs.ingest_transcripts import load_pages
    present = set(lake.datasets())
    reports: dict[str, dict] = {}
    if "annual_reports" in present:
        rows = lake.query(f"select symbol, from_yr, to_yr, file, url, filed from annual_reports where to_yr >= {REPORT_FROM} order by to_yr, part desc")
        for r in rows.itertuples():
            if r.symbol in symbols:
                reports[r.symbol] = from_report(load_pages(lake.raw / "nse_annual_reports" / r.file), f"{r.to_yr - 1}-{str(r.to_yr)[2:]}", _filed(r.filed), r.url, r.symbol, symbols[r.symbol]["name"] or "")
    prospectuses: dict[str, dict] = {}
    if "ipo_prospectus" in present:
        rows = lake.query("select symbol, filed, url from ipo_prospectus where filed >= ? order by filed", [(today - timedelta(days=PROSPECTUS_DAYS)).isoformat()])
        for r in rows.itertuples():
            day = pd.Timestamp(r.filed).date().isoformat()
            path = lake.raw / "sebi_rhp" / day / f"{r.symbol}.pages.json.gz"
            if r.symbol in symbols and path.exists():
                prospectuses[r.symbol] = from_prospectus(load_pages(path), day, r.url)
    results: dict[str, dict] = {}
    if "financial_results" in present:
        rows = lake.query("select symbol, period_end, consolidated, seq from financial_results where source = 'nse_integrated' order by symbol, period_end desc, consolidated desc")
        for symbol, group in rows.groupby("symbol"):
            if symbol in symbols:
                results[symbol] = from_results(_filings(lake, symbol, group), bool(group["consolidated"].any()), today)
    out = {}
    for symbol in sorted(symbols):
        doc = merge(reports.get(symbol, {}), prospectuses.get(symbol, {}), results.get(symbol, {}), today, symbols[symbol]["industry"] or "")
        doc = {k: v for k, v in (doc or {}).items() if (symbol, k) not in READ_AND_LEFT_OUT}
        if doc:
            out[symbol] = doc
    return out


def _filings(lake, symbol: str, rows: pd.DataFrame) -> Iterable[tuple[str, bool, dict]]:
    quarters: list[str] = []
    for r in rows.itertuples():
        quarter = pd.Timestamp(r.period_end).date().isoformat()
        if quarter not in quarters:
            quarters.append(quarter)
        path = lake.raw / "nse_integrated" / quarter / f"{symbol}_{r.seq}.json"
        if len(quarters) > RESULTS_QUARTERS or not path.exists():
            continue
        yield quarter, bool(r.consolidated), json.loads(path.read_text(encoding="utf-8"))


_SPLIT = re.compile(r"\s*(.+?) (\d{1,3})%(?:, |$)")
_TOO_LITTLE = re.compile(r"discontinued|unalloca|^others?\b|^corporate\b|^investments?\b|segment is reflected|^products?$|^services?$|^manufactured products$", _I)
OLD_WORDS_DAYS = 6 * 365  # a prospectus older than this may speak of work since given up; the page shows its date
REAL_PART = 10  # % of a quarter's sales: a smaller line can't be called a real part of it from one quarter alone


def more(sectors: dict[str, dict] | None, companies: dict[str, dict], today: date) -> dict[str, dict]:
    """What sectors.json holds for a company whose filings gave this file no words of its own: the business its latest results name, or
    their split, which doesn't cover a whole year so its shares are left out; and NSE's old kind of business for it. Only for finding
    a company by its work (work.py), never its page."""
    out = {}
    for symbol, sector in (sectors or {}).items():
        entry, seen = companies.get(symbol, {}), {s["by"]: s for s in reversed(sector["seen"])}
        if any(k in entry for k in ("about", "listed")) or "only" in entry and not ("results" in seen and re.search(r"\d%", seen["results"]["said"])):
            continue
        found = {}
        filed = next((seen[k] for k in ("results", "report", "about") if k in seen), None)
        if filed and (filed.get("date") or "9") < (today - timedelta(days=OLD_WORDS_DAYS)).isoformat():
            filed = None
        if filed and ("sales" not in entry or entry["sales"]["by"] == "region"):
            rows = [(n, int(p)) for n, p in _SPLIT.findall(filed["said"])] if re.search(r"\d%", filed["said"]) else [(filed["said"], 100)]
            # Beside a word it gave, only rows that say something new: "Mining" is also "Coal"
            known = set(re.findall(r"[a-z]{4}", entry.get("only", {}).get("name", "").lower()))
            rows = [n for n, p in rows if p >= REAL_PART and not _TOO_LITTLE.search(n) and not known & set(re.findall(r"[a-z]{4}", n.lower()))]
            if rows:
                day = f", {date.fromisoformat(filed['date']):%d %b %Y}" if filed.get("date") else ""
                found["named"] = {"rows": rows, "source": ("Its own filing" if filed["by"] == "about" else "Results") + day, "link": short_link(filed.get("link")) or ""}
        if "label" in seen and "only" not in entry:
            found["label"] = seen["label"]["said"]
        if found:
            out[symbol] = found
    return out


def write(lake, output: Path = OUTPUT, today: date | None = None, symbols: dict[str, dict] | None = None) -> dict:
    from . import filed_sector  # it reads this module
    today = today or date.today()
    symbols = symbols or stock_index()
    companies = collect(lake, symbols, today)
    extra = {s: m for s, m in more(filed_sector.load(), companies, today).items() if s in symbols}
    doc = {"generated_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
           "source": "Annual reports, prospectuses and results filed by the companies", "companies": companies, "more": extra}
    output.parent.mkdir(parents=True, exist_ok=True)
    write_atomic(output, json.dumps(doc, separators=(",", ":"), ensure_ascii=False))
    return doc


def unpack(entry: dict) -> dict:
    """One company from the file as the API gives it: whole links, and names instead of short keys."""
    def linked(bit: dict) -> dict:
        return {**bit, "link": full_link(bit.get("link"))}
    out = {k: linked(v) for k, v in entry.items() if isinstance(v, dict)}
    out["risks"] = [linked(r) for r in entry.get("risks", [])]
    for k in ("sales", "listed"):
        if k in out:
            out[k] = {**out[k], "parts": [{"name": n, "share": v} for n, v in out[k].pop("rows")]}
    return out
