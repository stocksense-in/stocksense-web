"""
Companies in insolvency — which listed companies a tribunal has put into insolvency or liquidation, read
from what they told the exchange, written to backend/data/insolvency.json, which the API serves on every
company. The public API never reads the lake.

    python -m stocksense insolvency-export

NSE's category "Corporate Insolvency Resolution Process" isn't proof: it also holds petitions that were never
admitted, cases stayed, settled or set aside, subsidiaries' cases, and companies that lent to or bid for someone
else. So each filing's own words are read for one signal, and the signals are followed in order of time:

  running    a manager or the lenders' committee is at work: a CoC meeting, a resolution professional, "(In CIRP)"
  admitted   the tribunal has admitted the case, or the process has begun
  stay       a higher tribunal has paused it
  liquidation  the company is being wound up
  plan       the tribunal has approved a rescue plan (only counts after a case of its own)
  projects   its case is confined to some of its projects (a builder's, on appeal)
  ended      withdrawn, settled, set aside, dismissed, closed
  petition   someone has asked the tribunal; nothing decided
  bare       the category and nothing else in the text

The short text is only NSE's summary. The letter behind the filing is read too (insolvency_letters.py, collected by
`ingest-insolvency-letters`), and where the two differ the letter counts: it names the company in the process.

"In insolvency" needs a running filing, not older than RECENT_DAYS, with nothing later that ends or pauses it, and a
letter of the same period that names this company as the one in the process or is signed by its manager.
Everything less certain is a "caution" or a "note" that says only what was filed. A false "in insolvency" on a
sound company is the worst mistake, so doubt always goes that way. Method, hand-read sample and misses:
docs/insolvency-2026-12.md.
"""

from __future__ import annotations

import html
import json
import re
from dataclasses import dataclass
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

import pandas as pd

from . import insolvency_letters
from .config import DATA_DIR
from .events import short_link
from .files import write_atomic

OUTPUT = DATA_DIR / "insolvency.json"
RECENT_DAYS = 730      # a running case files at least this often; after that we can't tell
NOTE_DAYS = 730        # petitions and endings stay on the company's page this long
PLAN_DAYS = 365        # a rescue plan changes the shares within about a year
BARE_DAYS = 365
QUIET_DAYS = 3 * 365   # an old case nobody has mentioned for longer than this is only a note
START_GAP_DAYS = 60    # a wordless filing this close before the first clear one is the start of the case
QUOTE_CHARS = 220

STOP, CAUTION, NOTE = "stop", "caution", "note"
CIRP = r"(?:cirp|corporate insolvency(?: resolution(?: process)?)?|insolvency (?:resolution )?(?:process|proceedings?))"
TRIBUNAL = r"(?:nclt|nclat|tribunal|adjudicating authority)"


def _re(*parts: str) -> re.Pattern:
    return re.compile("|".join(parts), re.I | re.S)


# The case is about someone else: a subsidiary, a customer, or a company this one is bidding for or lent to.
OTHER = _re(r"subsidiar", r"joint venture", r"\bJV\b", CIRP + r" against the m/s", r"\bassociate (?:company|of)", r"\bpromoter company", r"\bcustomer",
            r"successful (?:resolution applicant|bidder)\b(?!.*of (?:the )?company)", r"letter of intent", r"\bclaims? against\b",
            r"acqui(?:re|sition) of", r"resolution plan (?:submitted|proposed) by", r"company s resolution plan", r"\bbid(?:der|ding)?\b", r"e-?auction", r"voluntary (?:liquidation|winding)",
            r"official liquidator", r"\bguarantor", r"code of conduct", r"operational creditor of (?!the company)")
RUNNING = _re(r"committee of creditors", r"\bcoc\b", r"resolution professional", r"\birp\b", r"\brp\b",
              r"\bundergoing (?:the )?" + CIRP,
              r"(?:limited|ltd\.?|company|debtor)[\s\"'”“)(,.-]*(?:is |currently |which |a company )*\(?(?:in|under) (?:the )?" + CIRP,
              r"\(?\bin cirp\)", r"power[s]? (?:of (?:the )?board )?(?:is |are |stand |stands )?\(?suspended",
              r"suspended (?:board|director)", r"list of creditors", r"\bform[ -]g\b", r"prospective resolution applicant",
              r"stakeholders.? consultation committee", r"extension of (?:the )?" + CIRP)
ADMITTED = _re(r"admission of (?:the )?(?:insolvency |company )?(?:petition|application|" + CIRP + ")",
               r"admission of (?:the )?company under", r"\badmit(?:s|ted|ting)\b", r"commencement of (?:the )?(?:" + CIRP + "|corporate insolvency)",
               r"(?:initiation|start) of (?:the )?" + CIRP, CIRP + r"[^.]{0,30} (?:has|have) been initiated", r"has initiated " + CIRP)
ASKED = _re(r"(?:application|petition|case|notice)[^.]{0,120}(?:seeking|for) (?:the )?(?:initiation|admission|initiating|commencement)",
            r"yet to be admitted", r"should not be admitted", r"(?:filing|filed|receipt|received|receiving|served?|serving)\b.{0,80}(?:application|petition|notice)",
            r"(?:application|petition)s?\b.{0,80}\bfiled", r"(?:application|petition) (?:under|u/s) (?:section|sec)", r"petition received")
STAY = _re(r"\bstay(?:ed|s)?\b(?! tuned)")
NOT_STAY = _re(r"vacat\w+ (?:of )?(?:the )?stay", r"stay (?:is |has been )?(?:vacated|refused|rejected)", r"(?:refused|declined) .{0,20}stay")
ENDED = _re(r"withdr[ae]w\w*", r"set(?:ting)?[- ]aside", r"quash", r"\bterminat", r"\bclosure of " + CIRP, r"exit from ibc",
            r"moratorium is lifted", r"\bdismiss", r"\brecall", r"reject\w* (?:of )?(?:the )?(?:company )?petition", r"dispos\w+[- ]?of+ ")
# Endings that aren't: an appeal thrown out leaves the case running, and an application to withdraw isn't yet a withdrawal.
NOT_ENDED = _re(r"dismiss\w* (?:the |an )?appeal", r"appeal[^.]{0,160}(?:has been |was |is |stands )?dismissed", r"withdrawal application",
                r"application (?:for|seeking) (?:the )?withdrawal", r"memo for withdrawal", r"withdrawal of (?:the )?(?:resolution plan|appeal|nomination)",
                r"allowing withdrawal of resolution plan", r"sought (?:for )?termination")
WITHDRAWN = _re(r"allow\w* (?:of )?(?:the )?application", r"order")
LIQUIDATION = _re(r"\bliquidator\b", r"(?:commencement|initiation|order) of (?:the )?liquidation", r"\b(?:in|under) (?:the )?liquidation\b",
                  r"^liquidation$", r"liquidation (?:order|commenc)")
NOT_LIQUIDATION = _re(r"application (?:for|in relation to|seeking) .{0,20}liquidation", r"turning over liquidation", r"liquidation value", r"set aside")
PLAN = _re(r"approv\w+[^.]{0,120}resolution plans?[^.]{0,160}" + TRIBUNAL, TRIBUNAL + r"[^.]{0,120}approv\w+[^.]{0,80}resolution plan",
           r"resolution plans?[^.]{0,60}approved by[^.]{0,30}" + TRIBUNAL, r"approved resolution plan", r"monitoring committee",
           r"implementation of (?:the )?(?:approved )?resolution plan", r"(?:pursuant to|as per|in terms of) (?:the )?(?:approved )?resolution plan",
           r"approval of resolution plan by tribunal")
NOT_PLAN = _re(r"(?:application|pending|hearing|filed|submi\w+|seeking|next date)[^.]{0,120}approval", r"approval[^.]{0,60}(?:is |has been )?(?:pending|listed|awaited)",
               r"approv\w+[^.]{0,60}by (?:the )?(?:members of (?:the )?)?(?:coc|committee of creditors)", r"\bproject", r"\bapproval of (?:the )?resolution plans\b", r"reject", r"rights? issue",
               r"subject to[^.]{0,40}approval", r"submission of resolution plan", r"(?:\bcoc|committee of creditors)[\s-]*approved (?:the )?resolution plan")
CATEGORY = re.compile(r"^corporate insolvency resolution process$|^cirp - |^liquidation$", re.I)
CATEGORY_SIGNAL = {"cirp - commencement": "admitted", "cirp - change in resolutional professional": "running", "cirp - filing of application": "petition",
                   "cirp - revocation/rejection": "ended", "liquidation": "liquidation"}
# What the lake is asked for: the categories, and any filing that speaks of a case.
WORDS = (r"insolvency|\bcirp\b|resolution professional|liquidator|liquidation|committee of creditors|resolution plan|\bcoc\b|monitoring committee")

_WRAPPER = re.compile(r"^.*?(?:has |have )?(?:informed|submitted to|intimated) (?:to )?(?:the )?(?:stock )?exchanges?,?\s*(?:about|regarding|that|on)?\s*", re.I | re.S)
_NAMED = re.compile(r"\b(?:of|against|by|for|matter of|respect of|viz\.?|M/s\.?)\s+(?:the\s+)?(?:M/s\.?\s*)?([A-Z][\w&.'-]*(?:\s+(?:and|of|&|[A-Z(][\w&.()'-]*)){0,7}?)\s+(?:Limited|Ltd)\b")
_LENDERS = re.compile(r"\bcoc\b|committee of creditors|in cirp", re.I)  # they meet only while a case is open and not in liquidation
_NEWS = re.compile(r"news item captioned\W*(.+?)\W*(?:The response|In this regard|$)", re.I | re.S)
_REG = re.compile(r"^(?:disclosure |intimation |information )?(?:pursuant to |under |in terms of |as per )?(?:the )?(?:provisions of )?regulations?\s*\d+[^,]*?"
                  r"regulations?,?\s*2015[\s,.:-]*(?:\(\s*[\w\s]{0,24}\)[\s,.:-]*)?(?:,? as amended,?)?"
                  r"(?:and in accordance with the requirements? of [^,]*,\s*)?(?:we (?:hereby |would like to |wish to )?inform (?:you )?that\s*)?(?:in |- ?)?", re.I)
_FULL = re.compile(r"corporate\s*insolvency\s*resolution\s*process", re.I)


@dataclass(frozen=True)
class Filing:
    day: date
    signal: str
    quote: str
    link: str | None
    filed_as_case: bool = True  # under one of NSE's insolvency categories
    own: bool = False           # its letter calls this company the one in the process


def words(summary: str | None) -> str:
    """The filing's own words: NSE's wrapper, HTML codes and broken characters taken out."""
    text = " ".join(re.sub(r"[�\x80-\x9f]+", "'", html.unescape(html.unescape(summary or ""))).split())
    text = re.sub(r"Resolu\W?on\b", "Resolution", text)  # a ligature some PDFs lose
    return _WRAPPER.sub("", text, count=1).strip(" '\".")


def _own(name: str, company: str) -> bool:
    a, b = (re.sub(r"^(?:the|m/s\.?)\s+", "", x.strip().lower()).split() for x in (name, company))
    return bool(a and b) and a[0].strip(".,") == b[0].strip(".,")


def about_other(text: str, company: str) -> bool:
    if OTHER.search(text):
        return True
    named = [m.group(1) for m in _NAMED.finditer(text) if "insolvency profession" not in m.group(1).lower()]  # the manager's own firm
    return bool(named) and not any(_own(n, company) for n in named) and not re.search(r"\bcompany\b|\bcorporate debtor\b", _drop(text, named), re.I)


def _drop(text: str, names: list[str]) -> str:
    for n in names:
        text = text.replace(n, "")
    return text


def signal_of(category: str, summary: str | None, company: str) -> str:
    """The one thing this filing says about the company's own case; "other" when it is about another company's."""
    text = words(summary)
    kind = CATEGORY.match(category or "")
    plan = PLAN.search(text) and not NOT_PLAN.search(text) and not re.search(r"subsidiar|joint venture", text, re.I)
    if plan:  # names the bidder as often as the company, so the check for other companies comes after
        return "plan"
    if about_other(text, company):
        return "other"
    if LIQUIDATION.search(text) and not NOT_LIQUIDATION.search(text):
        return "liquidation"
    if ENDED.search(text) and (not NOT_ENDED.search(text) or re.search(r"\ballow(?:ed|ing)\b", text, re.I)):
        return "ended"
    if STAY.search(text) and not NOT_STAY.search(text):
        return "stay"
    # NSE's own form words come first: "filing of application of CIRP - Admission of the Insolvency Petition filed by…"
    short = _FULL.sub("CIRP", text)
    clear_admission = re.search(r"admission of (?:the )?insolvency petition|^(?:cirp\W+|intimation of )?admission of (?:the )?(?:petition|application)|\bhas (?:been )?admitted|admission of cirp|initiation of cirp\W+and appointment", short, re.I)
    asked = ASKED.search(text)
    if RUNNING.search(text) and not (asked and not clear_admission and not re.search(r"\bcoc\b|committee|\((?:in|under) ", text, re.I)):
        return "running"
    if ADMITTED.search(short) and (clear_admission or not asked):
        return "admitted"
    if asked:
        return "petition"
    if kind:
        return CATEGORY_SIGNAL.get(category.lower(), "bare")
    return "none"


_LETTERHEAD = re.compile(r"^\W*(?:Reg(?:istration|n)?\.?\s*)?No\W*IBBI/", re.I)


def letterhead(quote: str) -> bool:
    """The manager's registration number and address, from the top of a letter: nothing about the case."""
    return bool(_LETTERHEAD.match(quote))


def quote_of(text: str) -> str:
    news = _NEWS.search(text)
    if news:
        text = f"News the exchange asked it about: {news.group(1)}"
    text = _REG.sub("", text, count=1).strip(" -:,.'") or text
    text = re.sub(r"^of (?:the )?", "", text)
    text = text[:1].upper() + text[1:] if text else ""
    return text if len(text) <= QUOTE_CHARS else text[:QUOTE_CHARS - 1].rsplit(" ", 1)[0] + "…"


def settle(short: str, letter: str) -> str:
    """The signal of a filing from its short text and its letter. The letter counts, except where it can only be older news:
    a letter about a case set aside or approved also tells how it began."""
    if letter == "unread":
        return short
    if short == "running" and letter == "admitted":
        return short  # it tells how the case began, and names the manager
    if short in ("ended", "stay", "plan") and letter not in ("other", "ended", "stay", "plan"):
        return short
    return letter


def signal_with_letter(category: str, summary: str | None, company: str, attachment: str | None, letters: dict[str, str] | None) -> tuple[str, str, str]:
    """(the filing's signal, by its short text alone, by its letter alone)."""
    text = (letters or {}).get(attachment)
    short = signal_of(category, summary, company)
    letter = insolvency_letters.by_hand(attachment) or (insolvency_letters.signal(text, company) if text else "unread")
    return settle(short, letter), short, letter


def read(rows: pd.DataFrame, letters: dict[str, str] | None = None) -> list[Filing]:
    """One company's filings, oldest first, each with its signal. `letters`: attachment link → the letter's text."""
    out = []
    for r in rows.sort_values(["broadcast_at", "category", "summary", "attachment"]).itertuples():
        company, text = r.company or "", (letters or {}).get(r.attachment)
        signal, short, letter = signal_with_letter(r.category, r.summary, company, r.attachment, letters)
        if signal == "none":
            continue
        quote = quote_of(words(r.summary)) or r.category
        if short in ("bare", "none", "other") and letter != "unread" and text:
            said = quote_of(insolvency_letters.subject_of(insolvency_letters.cover(text)))
            quote = quote if not said or letterhead(said) else said
        out.append(Filing(pd.Timestamp(r.broadcast_at).date(), signal, quote, short_link(r.attachment),
                          bool(CATEGORY.match(r.category or "")), letter in ("running", "liquidation", "admitted")))
    return out


def decide(filings: list[Filing], today: date, letters_read: bool = False) -> dict | None:
    """Where the company's own case stands, with the filing that decides it; None when there is nothing to say.
    With `letters_read`, only a letter that names the company as the one in the process makes it "in insolvency"."""
    state, by, since = None, None, None
    first_bare = None
    case_days = [f.day for f in filings if f.filed_as_case and f.signal != "other"]
    for f in filings:
        s = f.signal
        if s == "bare":
            if state in (None, "ended", "petition", "plan") and (first_bare is None or (f.day - first_bare.day).days > START_GAP_DAYS):
                first_bare = f
            continue
        open_ = state in ("running", "admitted", "stay", "liquidation", "projects")
        if s in ("running", "admitted", "liquidation"):
            if state == "plan" and s == "running":
                after = (f.day - by.day).days
                if after <= START_GAP_DAYS or (after <= PLAN_DAYS and not _LENDERS.search(f.quote)):
                    continue  # the manager's last papers after the plan, minutes of the lenders' last meetings among them
            if state == "ended" and s == "running" and (f.day - by.day).days <= START_GAP_DAYS and not _LENDERS.search(f.quote):
                continue  # the copy of the order that ended it, or the manager's last papers
            if state == "projects":
                by = f
                continue
            if s == "admitted" and state in ("running", "liquidation"):
                continue
            if s == "running" and state == "liquidation" and not _LENDERS.search(f.quote):
                by = f
                continue
            if not open_ and s != "admitted" and not any(abs((f.day - d).days) <= START_GAP_DAYS for d in case_days):
                continue  # a manager named in passing doesn't open a case; an admission or NSE's category does
            if not open_:
                near = first_bare and 0 <= (f.day - first_bare.day).days <= START_GAP_DAYS
                since = first_bare.day if near else f.day
            state, by = s, f
        elif s == "projects":
            state, by = "projects", f
        elif s == "stay":
            if open_:
                state, by = "stay", f
        elif s == "plan":
            if state in ("running", "stay", "liquidation", "admitted"):
                state, by = "plan", f
        elif s == "ended":
            if state == "plan":
                continue
            state, by, since, first_bare = "ended", f, None, None
        elif s == "petition" and not open_ and state != "plan":
            state, by = "petition", f
    age = (today - by.day).days if by else None
    # A case that was read as ended and then went on, or one before it: the start we have isn't the first word of it.
    if since and any(f.day < since and f.signal in ("running", "admitted", "liquidation") for f in filings):
        since = None

    def out(status: str, level: str, why: str | None, f: Filing, start: date | None = None) -> dict:
        return {"status": status, "level": level, "why": why, "since": start.isoformat() if start else None,
                "date": f.day.isoformat(), "quote": f.quote, "link": f.link}

    bare = [f for f in filings if f.signal == "bare"]
    if state in ("running", "liquidation"):
        named = not letters_read or any(f.own and (today - f.day).days <= RECENT_DAYS for f in filings)
        if age <= RECENT_DAYS and named:
            return out("in_liquidation" if state == "liquidation" else "in_insolvency", STOP, None, by, since)
        return out("open_case", CAUTION if age <= QUIET_DAYS else NOTE, "quiet", by, since)
    if state == "admitted" and age <= RECENT_DAYS:  # and no manager ever named: an old one says too little
        return out("open_case", CAUTION, "admitted", by, since)
    if state == "projects":
        return out("open_case", CAUTION, "projects", by, since) if age <= RECENT_DAYS else None
    if state == "stay":
        return out("open_case", CAUTION, "stayed", by, since) if age <= NOTE_DAYS else None
    if state == "plan" and age <= NOTE_DAYS:
        return out("plan_approved", CAUTION if age <= PLAN_DAYS else NOTE, None, by, since)
    if state == "ended":
        later = [f for f in bare if f.day > by.day + timedelta(days=START_GAP_DAYS)]
        if later and (today - later[-1].day).days <= BARE_DAYS:
            return out("unclear", NOTE, None, later[-1])
        return out("ended", NOTE, None, by) if age <= NOTE_DAYS else None
    if state == "petition" and age <= NOTE_DAYS and not (bare and bare[-1].day > by.day):
        return out("petition", NOTE, None, by)
    if bare and (today - bare[-1].day).days <= BARE_DAYS:
        return out("unclear", NOTE, None, bare[-1])
    return None


def level_of(doc: dict | None, symbol: str) -> str | None:
    """stop: in insolvency or liquidation; caution: an open case or a fresh rescue plan; note: worth a line; None: nothing."""
    found = ((doc or {}).get("companies") or {}).get(symbol)
    return found["level"] if found else None


def build(ann: pd.DataFrame, today: date | None = None, letters: dict[str, str] | None = None) -> dict:
    today = today or date.today()
    companies = {}
    for symbol, rows in (ann.groupby("symbol") if len(ann) else ()):
        found = decide(read(rows, letters), today, letters is not None)
        if found:
            companies[symbol] = found
    return {"generated_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
            "source": "NSE corporate announcements", "companies": companies}


def load(lake) -> pd.DataFrame:
    if "announcements" not in set(lake.datasets()):
        return pd.DataFrame()
    return lake.query("select symbol, company, category, summary, attachment, broadcast_at from announcements where symbol is not null "
                      "and (regexp_matches(lower(category), '^corporate insolvency resolution process$|^cirp - |^liquidation$') "
                      f"or regexp_matches(lower(summary), '{WORDS}'))")


def load_letters(lake) -> dict[str, str] | None:
    """Attachment link → the letter's text, or None before any were collected."""
    if insolvency_letters.DATASET not in set(lake.datasets()):
        return None
    rows = lake.query(f"select attachment, text from {insolvency_letters.DATASET} where text <> ''")
    return dict(zip(rows["attachment"], rows["text"]))


def write(lake, output: Path = OUTPUT, today: date | None = None) -> dict:
    doc = build(load(lake), today, load_letters(lake))
    output.parent.mkdir(parents=True, exist_ok=True)
    write_atomic(output, json.dumps(doc, separators=(",", ":"), ensure_ascii=False))
    return doc
