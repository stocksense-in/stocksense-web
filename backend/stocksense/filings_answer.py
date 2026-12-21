"""
Filings Q&A, the reading half (M3.5): a language model on this PC reads the pages the search found and
answers with the page the answer is on, or says the document doesn't say.

    python -m stocksense ask ZAGGLE "who audits the accounts?" --answer

  1. rewrite — the model puts the question in the words a filing would print ("yearly shareholders'
     meeting" → "Annual General Meeting of the Company will be held on…")
  2. search  — the question and each rewording are searched (filings_qa's BM25) and the rankings merged
  3. read    — the model gets the best pages and gives a quote, its page and a short answer
  4. check   — every figure in the answer has to be printed on the cited page, and the quote has to be
     there too. If they are on another page the model was given, that page is cited instead; if on none,
     the answer is dropped. The reader is told nothing rather than something the page doesn't say.

It describes what the filing says and never recommends anything.
"""

from __future__ import annotations

import re
from dataclasses import dataclass

from . import filings_qa
from .filings_qa import PageHit, Source, terms
from .llm import Llm

PAGES = 10            # pages the model reads
PAGE_CHARS = 7_000    # a longer page (3% of them) is cut to its most relevant stretches
CHUNK = 500
RRF = 10              # how fast a page's rank stops counting when rankings are merged
QUOTE_WORDS = 0.8     # share of the quote's words the cited page must hold (tables get reordered)

KINDS = {"prospectus": "an Indian company's IPO prospectus (red herring prospectus)",
         "report": "an Indian company's annual report",
         "call": "the transcript of an Indian company's earnings call"}

REWRITE_SYSTEM = """You help search {kind}. A beginner asks a question in plain words. Write three short \
phrases that the page holding the answer would print, in the formal words such a document uses. Say what the \
document would call the thing asked about, including the heading of the section or table it would be in and any \
abbreviation. Never guess the answer: no names, dates or amounts."""

REWRITE_SCHEMA = {"type": "object", "properties": {
    "phrases": {"type": "array", "items": {"type": "string"}, "minItems": 3, "maxItems": 3}}, "required": ["phrases"]}

READ_SYSTEM = """You answer a beginner's question about a company from pages of {kind}. Use only these pages.

- First find the passage that answers the question and copy it exactly as `quote` (one or two sentences, or the \
table row with its label), and give the `page` number shown above it.
- Then write `answer`: one plain sentence that answers the question directly. Copy names, dates and figures exactly \
as printed, with their unit (crore, lakh, million). Don't convert or calculate.
- If several names or items answer the question, give all of them.
- If the figure is given for several years, give the latest and say which date or year it is for.
- If the pages don't answer the question, set `found` to false and leave the rest empty. Never answer from memory, \
and never give a figure for something else as if it were the one asked for.
- Describe what the document says. No advice, no opinion on the company or its shares."""


@dataclass(frozen=True)
class Answer:
    found: bool
    text: str = ""
    page: int | None = None
    quote: str = ""
    document: str = ""       # which filing, when several were searched
    link: str = ""
    why_not: str = ""        # when not found: "not in the document", or what failed the check
    model: str = ""
    pages_read: tuple[int, ...] = ()
    seconds: float = 0.0


_NUMBER = re.compile(r"\d[\d,]*(?:\.\d+)?")
_WORDS_AS_NUMBERS = {"0": r"\b(?:nil|no|none|not|zero|n\.?a)\b|[-–—]", "1": r"\b(?:one|a|an|first)\b", "2": r"\btwo\b", "3": r"\bthree\b",
                     "4": r"\bfour\b", "5": r"\bfive\b", "6": r"\bsix\b", "7": r"\bseven\b", "8": r"\beight\b",
                     "9": r"\bnine\b", "10": r"\bten\b"}


def numbers(text: str) -> list[str]:
    """Each figure written one way: "1,714.270" and "1714.27" are the same."""
    out = []
    for n in _NUMBER.findall(text):
        n = n.replace(",", "")
        if "." in n:
            n = n.rstrip("0").rstrip(".")
        out.append(n.lstrip("0") or "0")
    return out


def missing_figures(answer: str, page: str) -> list[str]:
    """Figures in the answer that the page doesn't print. PDFs break numbers up ("1,7 14.27"), so one of
    four digits or more may also be found with the page's spaces taken out."""
    have = set(numbers(page))
    squeezed = re.sub(r"[\s,]", "", page)
    out = []
    for n in numbers(answer):
        if n in have:
            continue
        if len(n.replace(".", "")) >= 4 and re.search(rf"(?<![\d.]){re.escape(n)}", squeezed):
            continue
        if n in _WORDS_AS_NUMBERS and re.search(_WORDS_AS_NUMBERS[n], page, re.I):
            continue
        out.append(n)
    return out


def _letters(text: str) -> str:
    return re.sub(r"[^a-z0-9]", "", text.lower())


def quoted(quote: str, page: str) -> bool:
    """The quote is on the page: word for word (spacing aside), or most of its words are."""
    q = _letters(quote)
    if not q:
        return False
    if q in _letters(page):
        return True
    words = terms(quote)
    have = set(terms(page))
    return len(words) >= 4 and sum(w in have for w in words) / len(words) >= QUOTE_WORDS


def supported(answer: str, quote: str, page: str) -> str:
    """Empty when the page backs the answer, else what's wrong."""
    if missing := missing_figures(answer, page):
        return f"figure not on the page: {', '.join(missing)}"
    return "" if quoted(quote, page) else "quote not on the page"


def condense(page: str, wanted: set[str], limit: int | None = None) -> str:
    """A page short enough to read: the stretches with the most of the wanted words, in order."""
    limit = limit or PAGE_CHARS
    if len(page) <= limit:
        return page
    chunks = [page[i:i + CHUNK] for i in range(0, len(page), CHUNK)]
    hits = [len(wanted & set(terms(c))) for c in chunks]
    # a stretch's neighbours come with it: an answer often follows its heading
    score = [2 * h + (hits[i - 1] if i else 0) + (hits[i + 1] if i + 1 < len(hits) else 0) for i, h in enumerate(hits)]
    keep = sorted(sorted(range(len(chunks)), key=lambda i: (-score[i], i))[:limit // CHUNK])
    out = ""
    for a, i in enumerate(keep):
        out += ("" if a == 0 or keep[a - 1] == i - 1 else " … ") + chunks[i]
    return out


def rewrite(llm: Llm, question: str, kind: str) -> list[str]:
    """The question in the filing's own words."""
    reply = llm.ask(REWRITE_SYSTEM.format(kind=KINDS[kind]), question, REWRITE_SCHEMA, max_tokens=200)
    return [p for p in reply.data["phrases"] if isinstance(p, str) and p.strip()]


def retrieve(source: Source, question: str, phrases: list[str], k: int | None = None) -> list[int]:
    """Positions of the best pages (from 0) for the question and its rewordings together, by reciprocal
    rank: a page high in several rankings beats one that tops a single ranking."""
    k = k or PAGES
    total: dict[int, float] = {}
    for query in [question, " ".join(phrases), *phrases] if phrases else [question]:
        for rank, h in enumerate(source.index.search(query, 50)):
            total[h.page - 1] = total.get(h.page - 1, 0.0) + 1 / (RRF + rank)
    return sorted(total, key=lambda i: (-total[i], i))[:k]


def read(llm: Llm, source: Source, question: str, kind: str, pages: list[int], phrases: list[str] = ()) -> Answer:
    """The model's answer from these pages, checked against them."""
    if not pages:
        return Answer(False, why_not="no page mentions it")
    wanted = set(terms(filings_qa.expand(question))) | set(terms(" ".join(phrases)))
    # numbered by position: two documents can both have a page 12
    shown = {i + 1: source.index.pages[i] for i in pages}
    text = "\n\n".join(f"=== Page {n} ===\n{condense(p, wanted)}" for n, p in shown.items())
    schema = {"type": "object", "properties": {
        "found": {"type": "boolean"}, "quote": {"type": "string", "maxLength": 500},
        "page": {"type": "integer", "enum": [0, *shown]}, "answer": {"type": "string", "maxLength": 500}},
        "required": ["found", "quote", "page", "answer"]}
    reply = llm.ask(READ_SYSTEM.format(kind=KINDS[kind]), f"{text}\n\n=== Question ===\n{question}", schema)
    said = reply.data
    base = {"model": reply.model, "seconds": reply.seconds,
            "pages_read": tuple(source.hit(PageHit(n, 0, "")).page for n in shown)}
    answer, quote = str(said["answer"]).strip(), str(said["quote"]).strip()
    if not said["found"] or not answer:
        return Answer(False, why_not="not in the document", **base)
    # the page the model named first, then the others it read
    order = [n for n in (said["page"], *shown) if n in shown]
    problems = {n: supported(answer, quote, shown[n]) for n in order}
    good = next((n for n in order if not problems[n]), None)
    if good is None:
        return Answer(False, answer, quote=quote, why_not=problems[order[0]], **base)
    where = source.hit(PageHit(good, 0, ""))
    return Answer(True, answer, where.page, quote, where.document, where.link, **base)


def answer(llm: Llm, source: Source, question: str, kind: str = "prospectus", k: int | None = None) -> Answer:
    """Rewrite, search, read and check."""
    phrases = rewrite(llm, question, kind)
    return read(llm, source, question, kind, retrieve(source, question, phrases, k), phrases)
