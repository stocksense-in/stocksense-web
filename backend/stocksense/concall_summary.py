"""
A written summary of a company's latest earnings call, every sentence backed by quotes (M3.6).

    python -m stocksense concall-summaries --largest 50     # needs the local model server (llm.py)

The model reads the whole transcript with the company's own sentences numbered (an analyst's have no
number, so they can't be cited), and drafts up to seven sentences, of which three to five are kept:
results, guidance, what changed and the risks raised. For each it names the numbered sentences it rests
on. The quotes and pages shown to readers are those source sentences themselves, so they can't be
misquoted. A sentence is dropped unless

  • the lines it cites were said by the company's people, not by an analyst
  • every figure in it is in those lines, with the same unit (crore isn't million, bps isn't %)
  • a large figure has its unit, and a profit or revenue isn't 10 or 100 times off the one filed for the quarter
    (transcripts have such slips: "PAT of Rs 19.5 billion" for 195)
  • it gives no advice and no praise
  • it says what it is about: when a reader couldn't tell ("we are at INR 9 lakh": per store), the model
    writes it again with the subject from the lines before
  • a second look by the model, at the sentence, its quotes and the lines before them, agrees

If fewer than three are left the model gets one more try, told what was wrong; after that the call has
no summary, and neither has one whose PDF lost its small words. The rules-only quotes in `concalls.py` are there either way.

Summaries are kept in the lake (raw/llm_runs/concall_summaries/<file>.json, one per transcript), and
`concalls-export` adds each to its company while that is still the latest call.
"""

from __future__ import annotations

import json
import re
from dataclasses import dataclass, replace
from datetime import date
from pathlib import Path

from . import concalls as cc
from .llm import Llm, LlmError
from .log import get_logger

log = get_logger(__name__)

NOTE = "Written by a computer from the call's transcript. Beside each sentence is what was said, with its page."
FOLDER = "llm_runs/concall_summaries"
VERSION = 4            # of the prompt and checks: a higher one rewrites every summary
MIN_SENTENCES, MAX_SENTENCES = 3, 5
DRAFTS = 7             # asked for, so that a few can fail the checks
MAX_WORDS = 45
CONTEXT = 40_960       # tokens; the longest transcript is about 30,000 with its numbering
KINDS = ("results", "guidance", "change", "risk")
BEFORE = 12            # lines before a quote that tell what it is about
GARBLED = 0.3          # share of long lines without small words from which a transcript can't be used

SYSTEM = """You summarise an Indian company's earnings call for a beginner investor. Lines spoken by \
the company's own people have a number in brackets; lines by analysts and the host start with a dash and can't be cited.

Write 5 to 7 sentences, the most important first, each about one thing:
- results: what the company reported for the period (revenue, profit, margin, loans, volumes…). Always include one or two of these.
- guidance: what management expects or targets, with the period it is for. Leave it out if they gave none.
- change: something that is different from before: a plan, a target, a business started or closed, a new way of reporting.
- risk: a problem or uncertainty in the business that management itself talked about, not the legal notice about \
forward-looking statements.

Rules:
- `lines`: the numbers of the 1 to 3 lines that say it. Every figure and every fact in the sentence must be in them, so \
cite the line that has the figure, and leave out what the lines don't say.
- `text`: one plain sentence of at most 35 words. Everything in it must be said in those lines. Copy every figure \
exactly as it is there, with its unit and period. Never convert, add up or calculate, and never carry a figure over from another line.
- A reader sees only your sentence, so name what it is about ("the net interest margin", not "the trajectory"), and \
leave out anything that says nothing by itself, such as "guidance is unchanged" without the guidance.
- One subject a sentence: don't join unrelated facts with "and", and don't say the same thing in two sentences.
- Say what the company said: "Revenue grew 12%", "Management expects…", "Management said…".
- Explain a hard term in a few words if there is room.
- No advice, no praise and no opinion: not "strong", "impressive" or "attractive", and nothing about whether to buy or sell."""

CHECK_SYSTEM = """You check one sentence of a summary of a company's earnings call against its source. You get the \
quotes it rests on, spoken by the company's management, and the lines just before them, which tell you what "we", "it" \
or "this" means. An analyst's line there tells you what was asked, not what the company says.

Set `supported` to true when a fair reader would agree the quotes say it. Rewording, leaving details out, explaining a \
term and opening with "Management said", "expects" or "The company reported" are all fine.
Set it to false only when something in the sentence is wrong or made up: a figure given for another thing or period, up \
instead of down, a hope or plan told as a fact already done, a cause nobody gave, or a fact that is in neither the \
quotes nor the lines before. Then say what in `problem`, in at most 20 words; otherwise leave `problem` empty."""
CHECK_SCHEMA = {"type": "object", "properties": {"problem": {"type": "string", "maxLength": 200}, "supported": {"type": "boolean"}},
                "required": ["problem", "supported"]}

CLEAR = "nothing"
CLEAR_SYSTEM = """You check whether one sentence of a summary of a company's earnings call can be understood by a \
beginner who sees only that sentence and the company's name. You get the quotes it rests on and the lines just before them.

`about`: first, in at most 15 words, which business, product or unit the lines before are about, and whether the figures in \
the quotes are for that or for the whole company. A speaker going through oil, retail and telecom in turn gives each one's figures \
without repeating its name. If the quotes themselves say "we" or "the company", don't tie them to one brand mentioned nearby.

`missing`: what the reader would have to guess, or get wrong:
- "what is measured": a figure, range or trend without what it measures ("stay around 20%": 20% of what?)
- "which part": a figure that is only for one business, product, region or per store or unit, told as if for the whole company
- "level or growth": a growth rate told as a level, or the other way round ("a profit of 8%" when profit grew 8%)
- "nothing": none of these. Most sentences are fine; a figure for the whole company needs no more.

`sentence`: when something is missing, the same sentence with it put in, using only what the quotes and the lines before \
say, at most 35 words, no new figures. If those lines don't tell either, leave it empty. When nothing is missing, leave it empty."""
CLEAR_SCHEMA = {"type": "object", "required": ["about", "missing", "sentence"], "properties": {
    "about": {"type": "string", "maxLength": 160},
    "missing": {"type": "string", "enum": [CLEAR, "what is measured", "which part", "level or growth"]},
    "sentence": {"type": "string", "maxLength": 400}}}

ADVICE = re.compile(r"\b(buy|sell|invest in|good investment|attractive|undervalued|overvalued|recommend(?:s|ed)? (?:buying|selling)|"
                    r"multibagger|impressive|excellent|stellar|robust|strong(?:ly|er|est)?|healthy|outstanding|remarkable)\b", re.I)
BOILERPLATE = re.compile(r"forward[\s-]*looking statements?|actual results (?:may|could|to) differ|safe harbou?r", re.I)
# A figure with what it measures. "Q2", "FY27" and "H1" are periods, handled on their own.
PERIOD = re.compile(r"\b(?:[QH]\s?[1-4](?:\s?FY)?|FY)\s?['’]?\s?\d{0,4}(?:\s?[-–]\s?\d{2,4})?\b", re.I)
FIGURE = re.compile(r"(\d[\d,]*(?:\.\d+)?)\s*(%|per\s?cent\b|percentage points?|basis points?|bps\b|lakh crores?|crores?\b|cr\b|lakhs?\b|lacs?\b|"
                    r"millions?\b|mn\b|billions?\b|bn\b|trillions?\b|tonnes?\b|mtpa\b|mw\b|gw\b|x\b)?", re.I)
UNIT = [(r"%|per\s?cent", "%"), (r"percentage point|basis|bps", "points"), (r"lakh crore", "lakh crore"), (r"crore|cr$", "crore"),
        (r"lakh|lac", "lakh"), (r"million|mn", "million"), (r"billion|bn", "billion"), (r"trillion", "trillion"),
        (r"tonne", "tonnes"), (r"mtpa", "mtpa"), (r"mw", "mw"), (r"gw", "gw"), (r"x", "x")]

# A figure of a thousand or more with nothing to say what it counts: "revenue increased to 12,824 up to Q2".
NO_UNIT = re.compile(r"(?<![\d,.₹$€£])(?<!rs)(?<!rs\.)(?<!inr)(?<!usd)(?<!gbp)(?<!rs\s)(?<!rs\.\s)(?<!inr\s)(?<!usd\s)(?<!gbp\s)(?<![₹$€£]\s)"
                     r"(\d{1,3}(?:,\d{2,3})+(?:\.\d+)?)(?=\s*(?:[.,;)]\s|[.;)]?$|(?:up|down|from|to|for|and|or|in|with|while|as|by|at|plus|compared|against)\b))", re.I)
SMALL_WORDS = frozenset("the a an of to and in is are was were we it this that for on with as by at from our have has be "
                        "been will which i you so but not there".split())
PROFIT = re.compile(r"\b(?:net profit|profit after tax|PAT)\b", re.I)
REVENUE = re.compile(r"\b(?:revenues?|total income)\b", re.I)
IN_CRORE = {"crore": 1, "lakh crore": 100_000, "million": 0.1, "billion": 100, "trillion": 100_000}


@dataclass(frozen=True)
class Draft:
    kind: str
    text: str
    lines: tuple[int, ...]


def _unit(unit: str) -> str:
    return next((name for rx, name in UNIT if unit and re.match(rx, unit.lower())), "")


def figures(text: str) -> list[tuple[str, str]]:
    """(number, unit) for each figure, periods left out: "₹1,250 crore, up 4.0% in Q2 FY27" → 1250 crore, 4 %."""
    out = []
    for m in FIGURE.finditer(PERIOD.sub(" ", text)):
        n = m.group(1).replace(",", "")
        if "." in n:
            n = n.rstrip("0").rstrip(".")
        out.append((n.lstrip("0") or "0", _unit(m.group(2) or "")))
    return out


def figure_problem(text: str, source: str) -> str:
    """The first figure in the text the source doesn't have with the same unit, or ""."""
    have: dict[str, set[str]] = {}
    for n, unit in figures(source):
        have.setdefault(n, set()).add(unit)
    for n, unit in figures(text):
        if n not in have:
            return f"{n} {unit}".strip() + " isn't in the lines cited"
        units = have[n] - {""}
        if unit and units and unit not in units:
            return f"{n} is in {' or '.join(sorted(units))} in the lines cited, not {unit}"
        if unit and not units and unit not in ("%", "x"):
            return f"the lines cited don't say {n} is in {unit}"
    return ""


def garbled(sents: list[cc.Line]) -> bool:
    """Whether the PDF's text lost its small words ("infusion first tranche investment around 9,500"): what is
    left can't be read safely, let alone quoted."""
    words = [w for w in (re.findall(r"[a-z']+", s.text.lower()) for s in sents) if len(w) >= 10]
    return bool(words) and sum(sum(x in SMALL_WORDS for x in w) < 0.2 * len(w) for w in words) > GARBLED * len(words)


def slip(text: str, filed: dict[str, list[float]]) -> str:
    """The profit or revenue that is 10 or 100 times the one filed for the quarter (₹ crore), or a tenth or a
    hundredth of it, or "": the speaker or the transcript has the wrong unit."""
    for name, rx in (("net profit", PROFIT), ("revenue", REVENUE)):
        known = [v for v in filed.get(name, []) if v and v > 0]
        if not known or not rx.search(text) or "$" in text or re.search(r"\bUSD\b", text):
            continue
        for n, unit in figures(text):
            value = float(n) * IN_CRORE.get(unit, 0)
            if not value or any(abs(value / v - 1) < 0.05 for vs in filed.values() for v in vs if v):
                continue
            if any(abs(value * k / v - 1) < 0.01 for v in known for k in (0.01, 0.1, 10, 100)):
                return f"{n} {unit} isn't the {name} the company filed for the quarter"
    return ""


def periods(text: str) -> set[str]:
    return {re.sub(r"[^a-z0-9]", "", m.group(0).lower()).replace("fy20", "fy") for m in PERIOD.finditer(text)
            if re.search(r"\d", m.group(0))}


def problem(d: Draft, sents: list[cc.Line], team: set[str] | None, everything: str,
            filed: dict[str, list[float]] | None = None) -> str:
    """Why a sentence can't be used, or "" when it passes the checks that need no model."""
    if d.kind not in KINDS:
        return f"unknown kind {d.kind}"
    if not d.lines or any(not 1 <= n <= len(sents) for n in d.lines):
        return "it cites no line, or one that doesn't exist"
    cited = [sents[n - 1] for n in d.lines]
    if team is not None and any(s.speaker is not None and s.speaker not in team for s in cited):
        return "it cites a line the company's people didn't say"
    if all(s.text.endswith("?") for s in cited):
        return "it cites only a question"
    if len(d.text.split()) > MAX_WORDS:
        return "it is too long"
    if m := ADVICE.search(d.text):
        return f'it gives an opinion ("{m.group(0)}")'
    source = " ".join(s.text for s in cited)
    if BOILERPLATE.search(source):
        return "it rests on the legal notice, not on what was said about the business"
    if wrong := figure_problem(d.text, source):
        return wrong
    if m := NO_UNIT.search(PERIOD.sub(" ", d.text)):
        return f"it doesn't say what {m.group(1)} counts or its unit"
    if wrong := slip(d.text, filed or {}):
        return wrong
    said = periods(everything)
    if unknown := [p for p in periods(d.text) if not any(p in q or q in p for q in said)]:
        return f"the call doesn't mention {', '.join(unknown)}"
    return ""


def citable(line: cc.Line, team: set[str] | None) -> bool:
    return (team is None or line.speaker is None or line.speaker in team) and not line.text.endswith("?")


def transcript_text(sents: list[cc.Line], team: set[str] | None = None) -> str:
    """The call with a number on every line that may be cited; page and speaker only where they change."""
    out, page, speaker = [], None, None
    for i, s in enumerate(sents, 1):
        head = ""
        if s.page != page or s.speaker != speaker:
            head = f"\n(page {s.page}, {s.speaker or 'speaker not named'})\n"
            page, speaker = s.page, s.speaker
        out.append(f"{head}[{i}] {s.text}" if citable(s, team) else f"{head}- {s.text}")
    return "\n".join(out)


def _schema(n: int) -> dict:
    item = {"type": "object", "properties": {
        "kind": {"type": "string", "enum": list(KINDS)},
        "lines": {"type": "array", "items": {"type": "integer"}, "minItems": 1, "maxItems": 3},
        "text": {"type": "string"}}, "required": ["kind", "lines", "text"]}
    return {"type": "object", "required": ["sentences"], "properties": {
        "sentences": {"type": "array", "items": item, "minItems": 5, "maxItems": n}}}


def _drafts(data: dict) -> list[Draft]:
    return [Draft(str(s.get("kind")), re.sub(r"\s+", " ", str(s.get("text", ""))).strip(),
                  tuple(sorted({int(n) for n in s.get("lines", []) if isinstance(n, int)}))) for s in data["sentences"]]


def _beside_source(d: Draft, sents: list[cc.Line], team: set[str] | None) -> str:
    """The sentence with its quotes and the lines before them, an analyst's marked as such."""
    before = sorted({k for n in d.lines for k in range(n - BEFORE, n) if k >= 1} - set(d.lines))
    who = {k: "" if citable(sents[k - 1], team) else "(analyst or host) " for k in before}
    return "\n".join(["Lines just before:", *(f"- {who[k]}{sents[k - 1].text}" for k in before),
                      "\nQuotes:", *(f"- {sents[n - 1].text}" for n in d.lines), f"\nSentence: {d.text}"])


def supported(llm: Llm, d: Draft, sents: list[cc.Line], team: set[str] | None = None) -> str:
    """"" when the quotes say the sentence, by the model's second look; else what's wrong."""
    said = llm.ask(CHECK_SYSTEM, _beside_source(d, sents, team), CHECK_SCHEMA, max_tokens=200).data
    return "" if said["supported"] else (said["problem"] or "the lines cited don't say it")


def clear(llm: Llm, d: Draft, sents: list[cc.Line], team: set[str] | None, company: str) -> tuple[Draft, str]:
    """The sentence, with its subject put in when a reader would have to guess it; or what's missing."""
    ask = f"Company: {company}\n{_beside_source(d, sents, team)}"
    said = llm.ask(CLEAR_SYSTEM, ask, CLEAR_SCHEMA, max_tokens=350).data
    if said["missing"] == CLEAR:
        return d, ""
    text = re.sub(r"\s+", " ", said["sentence"]).strip()
    if not text or text == d.text:
        return d, f"a reader can't tell: {said['missing']}"
    return replace(d, text=text), ""


def _best(good: list[Draft]) -> list[Draft]:
    """At most five, in reading order: the first of each kind, then the others as the model ranked them."""
    first = [next(d for d in good if d.kind == k) for k in KINDS if any(d.kind == k for d in good)]
    kept = (first + [d for d in good if d not in first])[:MAX_SENTENCES]
    return sorted(kept, key=lambda d: (KINDS.index(d.kind), good.index(d)))


def check(llm: Llm, d: Draft, sents: list[cc.Line], team: set[str] | None, everything: str, company: str,
          filed: dict[str, list[float]] | None) -> tuple[Draft, str]:
    """The sentence as it may be shown, and why it can't be ("" when it can)."""
    if why := problem(d, sents, team, everything, filed):
        return d, why
    d, why = clear(llm, d, sents, team, company)
    return d, why or problem(d, sents, team, everything, filed) or supported(llm, d, sents, team)


def summarise(llm: Llm, pages: list[str], company: str = "", filed: dict[str, list[float]] | None = None) -> dict:
    """The summary of one call: its sentences, and what was dropped and why. `sentences` is empty when
    fewer than three passed. `filed`: the quarter's net profit and revenue in ₹ crore, to catch a wrong unit."""
    sents = cc.sentences(pages)
    if len(sents) < 20:
        return {"sentences": [], "dropped": [], "why": "too little text in the transcript"}
    if garbled(sents):
        return {"sentences": [], "dropped": [], "why": "the PDF's text has words missing"}
    team = cc.management(sents)
    everything = " ".join(s.text for s in sents)
    people = f"The company's own people: {', '.join(sorted(team))}.\n" if team else ""
    prompt = f"Company: {company}\n{people}\nTranscript:\n{transcript_text(sents, team)}"
    good: list[Draft] = []
    dropped: list[dict] = []
    ask = prompt + "\n\nWrite the summary."
    for _ in range(2):
        failed = []
        for d in _drafts(llm.ask(SYSTEM, ask, _schema(DRAFTS), max_tokens=1600).data):
            if any(d.text == g.text or set(d.lines) & set(g.lines) for g in good):  # the same thing twice
                continue
            d, why = check(llm, d, sents, team, everything, company, filed)
            if why:
                failed.append({"kind": d.kind, "text": d.text, "lines": list(d.lines), "why": why})
            else:
                good.append(d)
        dropped += failed
        if len(good) >= MIN_SENTENCES and any(g.kind == "results" for g in good):
            break
        told = "\n".join(f'- "{f["text"]}": {f["why"]}' for f in failed)
        ask = (prompt + "\n\nWrite the summary. An earlier try had sentences that failed the check; write others, or "
               f"write them so that every part is in the lines cited:\n{told}")
    good = _best(good)
    if len(good) < MIN_SENTENCES:
        return {"sentences": [], "dropped": dropped, "why": f"only {len(good)} sentences passed the checks"}
    return {"sentences": [{"kind": d.kind, "text": d.text,
                           "quotes": [{"page": sents[n - 1].page, "text": sents[n - 1].text} for n in d.lines]} for d in good],
            "dropped": dropped, "why": ""}


def path_for(lake, file: str) -> Path:
    """Where the summary of a transcript is kept ("2026-10-20/ACME_1.pages.json.gz" → …/2026-10-20/ACME_1.json)."""
    return lake.raw / FOLDER / (file.removesuffix(".pages.json.gz") + ".json")


def saved(lake, file: str) -> dict | None:
    """The summary of a transcript, if one was written by these checks (not an older version) and passed."""
    path = path_for(lake, file)
    if not path.exists():
        return None
    doc = json.loads(path.read_text(encoding="utf-8"))
    if not doc["sentences"] or doc.get("version") != VERSION:
        return None
    return {"note": NOTE, "written": doc["written"], "model": doc["model"], "sentences": doc["sentences"]}


def latest_calls(lake, symbols: list[str] | None = None) -> list[tuple[str, str]]:
    """(symbol, transcript file) for each company's latest call."""
    from .jobs.ingest_transcripts import NEWEST_FIRST

    rows = lake.query("select symbol, file from transcripts where is_call "
                      f"qualify row_number() over (partition by symbol order by {NEWEST_FIRST}) = 1 order by symbol")
    found = dict(zip(rows["symbol"], rows["file"]))
    return [(s, found[s]) for s in (symbols or found) if s in found]


def filed_results(lake, symbol: str, file: str) -> dict[str, list[float]]:
    """Net profit and revenue (₹ crore, group and standalone) of the last quarter filed before the call's transcript."""
    if "financial_results" not in set(lake.query("select table_name from information_schema.tables")["table_name"]):
        return {}
    rows = lake.query("select net_profit, revenue, total_income from financial_results where symbol = ? and period_end = "
                      "(select max(period_end) from financial_results where symbol = ? and period_end < ?::date)",
                      [symbol, symbol, file[:10]])
    return {"net profit": [float(v) for v in rows["net_profit"].dropna()],
            "revenue": [float(v) for c in ("revenue", "total_income") for v in rows[c].dropna()]}


def largest(lake, n: int) -> list[str]:
    """The n largest companies (by market value) that have a call transcript."""
    from .jobs.ingest_results import top_symbols

    have = {s for s, _ in latest_calls(lake)}
    return [s for s in top_symbols(1000) if s in have][:n]


def run(lake, llm: Llm, symbols: list[str] | None = None, before_each=None, today: date | None = None) -> dict:
    """Write the summaries that aren't there yet. Safe to stop and start again: one file per call."""
    from .jobs import ingest_transcripts

    counts = {"written": 0, "none": 0, "kept": 0, "failed": 0}
    for symbol, file in latest_calls(lake, symbols):
        path = path_for(lake, file)
        if path.exists() and json.loads(path.read_text(encoding="utf-8")).get("version") == VERSION:
            counts["kept"] += 1
            continue
        if before_each:
            before_each()
        try:
            doc = summarise(llm, ingest_transcripts.load_pages(lake.raw / ingest_transcripts.SOURCE / file), symbol,
                            filed_results(lake, symbol, file))
        except (LlmError, OSError) as exc:
            log.warning(f"concall summary: {symbol}: {exc}")
            counts["failed"] += 1
            continue
        doc |= {"symbol": symbol, "file": file, "model": llm.name(), "version": VERSION,
                "written": (today or date.today()).isoformat()}
        path.parent.mkdir(parents=True, exist_ok=True)
        tmp = path.with_suffix(".tmp")
        tmp.write_text(json.dumps(doc, ensure_ascii=False, indent=1), encoding="utf-8")
        tmp.replace(path)
        counts["written" if doc["sentences"] else "none"] += 1
        log.info(f"concall summary: {symbol}: {len(doc['sentences'])} sentences, {len(doc['dropped'])} dropped")
    return counts
