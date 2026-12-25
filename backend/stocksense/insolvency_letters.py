"""
What a company's own letter says about an insolvency case: the first pages of the file behind a filing.

NSE shows a short text with each filing, and for insolvency it is often nothing but the category's name. The letter settles
it: "Aban Offshore Limited (Undergoing CIRP)", signed by the resolution professional; or "admission of CIRP against Subsidiary
Company"; or "order of the NCLT allowing withdrawal of CIRP Petition u/s 12A". `signal` reads the subject and the
text of the letter for the same signals as insolvency.py, and only for the company that filed it.

A letter counts as the company's own case only when it names the company as the one in the process, or is signed by its
insolvency manager or liquidator. Anything else is "unread", and says nothing.
"""

from __future__ import annotations

import re

DATASET = "insolvency_letters"
PAGES = 3
SUBJECT_CHARS = 420
BODY_CHARS = 1500
_WS = re.compile(r"\s+")
_ORDER = re.compile(r"(?:IN THE |BEFORE THE )?(?:HON.?BLE )?NATIONAL COMPANY LA\w+ (?:APPELLATE )?TRIBUNAL,?[^a-z]{0,80}(?:BENCH|COURT|CHENNAI|DELHI|MUMBAI|KOLKATA|HYDERABAD)")
_SUBJECT = re.compile(r"\b(?:Sub(?:ject)?|Re|Reg(?:arding)?)\s*(?:\.\s*)?[:;.\-–]+\s*[-–]*\s*", re.I)
_CASE = r"(?:c\s?i\s?r\s?p\b|corporate\s*insolvency(?:\s*(?:and\s*)?resolution(?:\s*process)?)?|insolvency\s*(?:resolution\s*)?(?:process|proceedings?))"
_TRIBUNAL = r"(?:nclt|nclat|tribunal|adjudicating\s*authority|supreme\s*court|high\s*court)"


def _re(*parts: str) -> re.Pattern:
    return re.compile("|".join(parts), re.I)


OTHER = _re(r"subsidiar", r"associate\s*(?:company|of)", r"joint\s*venture", r"customer", r"\bdebtor\s*of\s*the\s*company", r"guarantor", r"holding\s*company", r"promoter\s*(?:company|group\s*(?:company|entity))",
            r"successful\s*resolution\s*applicant\s*(?:for|in)", r"acquisition\s*of")
WITHDRAWN = _re(r"withdraw(?:al|n|ing)?\b(?:[^.]{0,80})" + _CASE, _CASE + r"(?:(?!\bwill\b)[^.]){0,80}\b(?:withdrawn|terminated|closed|set\s*aside|quashed)", r"(?<!to )(?<!be )set(?:ting|s)?\s*aside\s*(?:of\s*)?(?:the\s*)?(?:impugned\s*)?order",
                r"clos(?:ure|ing)\s*of\s*(?:the\s*)?" + _CASE, r"terminat\w*\s*(?:of\s*)?(?:the\s*)?" + _CASE, r"exit\s*from\s*(?:ibc|" + _CASE + ")",
                r"(?:dismiss\w*|reject\w*)[^.]{0,60}(?:petition|application)", r"(?:petition|application)[^.]{0,120}(?:dismissed|withdrawn|disposed)", r"u/s\s*12\s*\(?a")
NOT_WITHDRAWN = _re(r"(?:initiate|undertake|complet\w*|toward\w*|potential|permission)[^.]{0,80}(?:withdraw|12\s*\(?a)", r"(?:application|proposal|request|consider\w*|seeking|filed|filing|voting|vote)\s*(?:\w+\s*){0,4}(?:for|seeking|under|u/s|on|to)\s*(?:\w+\s*){0,3}(?:withdraw|12\s*\(?a)", r"dismiss\w*[^.]{0,40}appeal", r"appeal[^.]{0,120}dismiss")
STAYED = _re(r"\bstay(?:ed|ing)?\b(?!\s*tuned)", r"(?:professional|\bi?rp\b)[\"'“”() ]{0,6}shall\s*not\s*take\s*any\s*(?:further\s*)?steps?")
NOT_STAYED = _re(r"vacat\w*[^.]{0,40}stay", r"stay[^.]{0,60}(?:vacated|refused|declined|rejected)", r"(?:refus|declin|reject)\w*[^.]{0,40}stay", r"stay\s*application", r"(?:seeking|for)\s*(?:a\s*)?stay")
PLAN = _re(r"resolution\s*plan[^.]{0,200}(?:approved|sanctioned)\s*by[^.]{0,60}" + _TRIBUNAL, _TRIBUNAL + r"[^.]{0,200}(?:approv|sanction)\w*[^.]{0,120}resolution\s*plan",
           r"approval\s*of\s*(?:the\s*)?resolution\s*plan[^.]{0,120}by[^.]{0,40}" + _TRIBUNAL, r"pursuant\s*to\s*(?:the\s*)?approved\s*resolution\s*plan", r"(?:implementation\s*and\s*)?monitoring\s*committee",
           r"approved\s*resolution\s*plan", r"\bsection\s*31\b[^.]{0,100}approving\s*(?:the\s*)?resolution\s*plan")
NOT_PLAN = _re(r"\bproject\s*[\"'“”]?\s*of\s*(?:the\s*)?company", r"approv\w*[^.]{0,60}by\s*(?:the\s*)?(?:members\s*of\s*(?:the\s*)?)?(?:coc|committee\s*of\s*creditors)", r"(?:application|pending|seeking|filed|submi\w+)[^.]{0,100}(?:approval|approv)[^.]{0,60}(?:resolution\s*)?plan", r"plan[^.]{0,80}(?:application|filed|submitted|submission|pending)[^.]{0,80}" + _TRIBUNAL,
               r"reject\w*[^.]{0,40}plan", r"(?:\bcoc|committee\s*of\s*creditors)[\s\-–]*approved\s*(?:the\s*)?resolution\s*plan")
ADMITTED = _re(r"\badmi(?:t|ts|tted|tting|ssion)\b[^.]{0,200}", r"(?:initiat|commenc)\w*[^.]{0,60}" + _CASE, _CASE + r"[^.]{0,60}(?:initiated|commenced)")
ASKED = _re(r"(?:filed|filing|received|receipt|served|preferred|listed|heard|hearing)[^.]{0,160}(?:petition|application|section\s*[79]\b|section\s*10\b)", r"(?:petition|application)[^.]{0,120}(?:filed|received|seeking|pending)",
            r"yet\s*to\s*be\s*admitted")
SAID_ADMITTED = _re(r"\b(?:has|have|had|was|been|is|stands?|were)\s*(?:been\s*)?(?:admitted|initiated|commenced)", r"admitt(?:ed|ing)\s*(?:the\s*)?(?:company\s*)?(?:petition|application)", r"\badmits\b",
                    r"(?:ordered|directed)[^.]{0,60}(?:initiation|commencement|admission)", r"admission\s*of\s*(?:the\s*)?(?:company|petition|application|" + _CASE + ")")
MANAGER = r"(?:(?:interim|deemed|erstwhile\s*interim|appointed|the)\s*)?(?:resolution\s*professional|\bI?RP\b)"


# Read by hand, where a program can't: scans, and letters whose own words mislead it. File name → the signal.
READ_BY_HAND = {
    # the tribunal's order of 13 June 2025 in IREDA v. Gensol Engineering, a scan: "this Application is hereby admitted"
    "GENSOLRP_18062025172822_nclt.pdf": "running",
    # the tribunal's order of 5 January 2024 allows withdrawal under section 12A; the letter only says "the order copy"
    "CCCL_09012024152459_NCLTorderSEintimation.pdf": "ended",
    # the stay is on a case against Talent Unlimited ("Bobble"), in which Affle holds shares
    "_Intimation_regarding_Supreme_Court_Order.pdf": "other",
    # the last of its 20 pages, order of 4 February 2025: "Liquidation proceedings of the Corporate Debtor stands closed from the date of this order"
    "ABHISHEK_05022025174433_Order.pdf": "ended",
}


def flat(text: str) -> str:
    return _WS.sub(" ", text.replace("\ufffd", "-")).strip()


def cover(text: str) -> str:
    """The letter itself: up to the order or annexure stapled behind it."""
    text = flat(text)
    order = _ORDER.search(text, 500)
    return text[: order.start()] if order else text


def name_of(company: str) -> str:
    """The first words of a company's name as a pattern that lets a scan lose a space: enough to tell it from its group."""
    words = [w for w in re.findall(r"[A-Za-z0-9&]+", company) if w.lower() not in ("the", "m", "s", "ms", "limited", "ltd", "private", "pvt")]
    return r"\s*".join(re.escape(w) for w in words[:2])


# "For India Power Corporation Limited", though NSE still lists it as DPSC Limited: a letter is signed by the company that files it.
_SIGNED = re.compile(r"\b(?:for|on behalf of)\s*,?\s*(?:m/s\.?\s*)?((?-i:[A-Z])[\w&.()'\- ]{3,60}?)\s*(?:limited|ltd)\b", re.I)
_SELF = r"(?:the|our|your)\s*[\"'“”(]*\s*company\b[\"'“”)]*"
_IS_IN = _re(_SELF + r"\s*(?:is|being|has\s*been|which\s*is)?\s*(?:currently\s*|presently\s*|already\s*)?(?:in|under|undergoing)\s*(?:the\s*)?" + _CASE,
             r"powers?\s*of\s*(?:the\s*)?board(?:\s*of\s*directors)?\s*(?:of\s*" + _SELF + r"\s*)?(?:is|are|stands?|has\s*been|have\s*been|shall\s*stand)?\s*suspended",
             r"(?:resolution\s*professional|\bi?rp\b|committee\s*of\s*creditors|\bcoc\b)[\"'“”() ]{0,14}(?:of|for)\s*" + _SELF)
_AGAINST = _re(r"filed\s*(?:an?\s*)?(?:application|petition)[^.]{0,80}against\s*" + _SELF)
# A builder's case can be cut down to some of its projects on appeal; the company itself then isn't in insolvency.
_CONFINED = _re(_CASE + r"[^.]{0,160}\bconfined\s*to\b")
_CLOSED = _re(r"\b(?:the\s*)?c\s?i\s?r\s?p\b(?:\s*process)?(?:\s*(?:against|of)\s*" + _SELF + r")?\s*(?:is|stands)\s*(?:hereby\s*)?(?:closed|terminated)")
_WINDING = _re(r"\bliquidator\s*(?:of|for)\s*" + _SELF, _SELF + r"\s*(?:is\s*)?(?:in|under)\s*(?:the\s*)?liquidation", r"liquidation\s*process\s*of\s*" + _SELF)


def names_of(letter: str, company: str) -> list[str]:
    """The company's name in the exchange's list, and the one its letter is signed with."""
    signed = _SIGNED.search(letter, 200)
    return list(dict.fromkeys(name_of(c) for c in (company, signed.group(1) if signed else "") if name_of(c)))


def own_running(letter: str, company: str) -> str | None:
    """"liquidation" or "running" when the letter calls this company the one in the process, or its manager signs it."""
    found = [_named(letter, n) for n in names_of(letter, company)]
    head = letter[:3500]
    if "liquidation" in found or _WINDING.search(head):
        return "liquidation"
    return "running" if "running" in found or _IS_IN.search(head) else None


def _named(letter: str, n: str) -> str | None:
    gap = r"(?:(?!was\b|were\b|filed|petition|against\b)[^.;]|(?<=ltd)\.|(?<=Ltd)\.){0,90}?"
    if re.search(n + gap + r"\(?\s*\b(?:in|under|undergoing)\s*(?:the\s*)?(?:process\s*of\s*)?(?:compulsory\s*)?liquidation", letter, re.I) \
            or re.search(r"(?<!proposed )\bliquidator\b[\s,\-–:()]*(?:of|for|in\s*the\s*matter\s*of)?[\s,\-–:]*(?:m/s\.?\s*)?" + n, letter, re.I):
        return "liquidation"
    if re.search(n + gap + r"\(?\s*\b(?:in|under|undergoing|undergone|having\s*an?)\s*(?:the\s*)?(?:process\s*of\s*)?" + _CASE, letter, re.I):
        return "running"
    if re.search(MANAGER + r"[\s,\-–:()]*(?:of|for|in\s*the\s*matter\s*of)?[\s,\-–:]*(?:m/s\.?\s*)?" + n, letter, re.I) \
            or re.search(r"(?:committee\s*of\s*creditors|\bcoc\b)[^.;]{0,60}\bof\s*(?:the\s*)?(?:m/s\.?\s*)?" + n, letter, re.I) \
            or re.search(n + r"[^.;]{0,120}\bis\s*(?:currently\s*|presently\s*)?undergoing", letter, re.I):
        return "running"
    return None


def subject_of(letter: str) -> str:
    m = _SUBJECT.search(letter)
    return letter[m.end(): m.end() + SUBJECT_CHARS] if m else ""


def by_hand(attachment: str | None) -> str | None:
    return next((said for name, said in READ_BY_HAND.items() if (attachment or "").endswith(name)), None)


def signal(text: str | None, company: str) -> str:
    """The one thing this letter says of the company's own case, as insolvency.Filing has it; "other" for somebody else's; "unread"."""
    letter = cover(text or "")
    if len(letter) < 80:
        return "unread"
    start = _SUBJECT.search(letter)
    at = start.start() if start else 0
    head, said = subject_of(letter), letter[at: at + BODY_CHARS]
    if _CLOSED.search(letter):
        return "ended"
    if _CONFINED.search(letter):
        return "projects"
    own = own_running(letter, company)
    if not own and _AGAINST.search(said):
        return "petition"
    if OTHER.search(head) and not own:
        return "other"
    for part in (head, said):
        if WITHDRAWN.search(part) and not NOT_WITHDRAWN.search(part):
            return "ended"
        if STAYED.search(part) and not NOT_STAYED.search(part):
            return "stay"
        if PLAN.search(part) and not NOT_PLAN.search(part):
            return "plan"
        if own:
            return own
    if ADMITTED.search(said) and SAID_ADMITTED.search(said) and not re.search(r"yet\s*to\s*be\s*admitted|not\s*(?:been\s*)?admitted", said, re.I):
        return "other" if OTHER.search(said) else "admitted"
    if ASKED.search(said):
        return "other" if OTHER.search(said) else "petition"
    return "unread"
