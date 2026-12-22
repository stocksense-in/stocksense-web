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
  5. look again — the model sees only the question, the answer and the passage around the quote, and says
     whether that passage really answers it (an old meeting's date, a subsidiary's cases or the cost
     auditor's name don't). If not, it reads the next pages once, and then says it isn't there.

It describes what the filing says and never recommends anything.
"""

from __future__ import annotations

import re
from dataclasses import dataclass, replace

from . import filings_qa
from .filings_qa import PageHit, Source, terms
from .llm import Llm

PAGES = 10            # pages the model reads
PAGE_CHARS = 7_000    # a longer page (3% of them) is cut to its most relevant stretches
CHUNK = 500
FRONT = {"prospectus": 3}   # the cover pages name the banks and the registrar: always in the second reading
FRONT_CHARS = 14_000  # and are read (almost) whole: they are dense
SECOND_PAGES = 4      # with the covers; ten where a document has none to add
PASSAGE = 700         # characters each side of the quote for the second look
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
- If several names or items answer the question, give all of them, each with its full registered name \
(prefer a page that prints the full names to one that shortens them).
- If the figure is given for several dates or years, give only the latest one and say which it is for. The table's \
column headings say which that is: a part-year such as "June 30, 2023" is later than "March 31, 2023".
- The question is about the company itself: not a subsidiary, a promoter, a director or the group. "The auditor" is \
the statutory auditor, not the internal, cost or secretarial one. "The meeting" is the coming one, not last year's.
- If the pages don't answer the question, set `found` to false and leave the rest empty; don't write an answer that \
says the document doesn't say. Never answer from memory, and never give a figure for something else as if it were \
the one asked for.
- Describe what the document says. No advice, no opinion on the company or its shares."""


LOOK_SYSTEM = """You check where an answer came from. You get a question about a company, the answer and the passage \
of {kind} it was taken from. Choose what the passage gives:
- "what was asked": the passage gives the thing the question asks for. Choose this unless something is plainly \
wrong: a list, a table row, a definition or a heading with a name under it is enough; "Nil" means none; a dividend \
still to be approved is what was recommended; words such as "the Company", "the Offer" or "the Bank" mean the \
company asked about.
- "another entity": it is about a subsidiary, a promoter, a director or another firm, not the company itself.
- "another role": it names a different kind of firm, such as a cost, internal or secretarial auditor instead of the \
statutory auditor, or a bank instead of the registrar.
- "a past event": the question asks about the coming meeting and the passage gives an earlier one.
- "another amount": the figure measures something else than the question asks for.
- "not given": the passage doesn't give it at all."""

ASKED = "what was asked"
LOOK_SCHEMA = {"type": "object", "properties": {"gives": {"type": "string", "enum": [
    ASKED, "another entity", "another role", "a past event", "another amount", "not given"]}}, "required": ["gives"]}

# "The document does not name the registrar": the model said found, but this is a no
NOT_SAID = re.compile(r"\b(?:do(?:es)?|did|is|are|was|were)(?: not|n['’]t) (?:\w+ly )?(?:provided?|stated?|named?|specif(?:y|ied)|"
                      r"mention(?:ed)?|contain(?:ed)?|give|given|disclosed?|include|identif(?:y|ied)|available)\b", re.I)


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
    positions: tuple[int, ...] = ()   # the same pages by their place in the source, from 0
    phrases: tuple[str, ...] = ()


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


FIRM = re.compile(r"((?:[A-Z&][\w.&'’-]*\s+)+)(?:Limited|Ltd|LLP|LLC|Inc)\b")


def missing_names(answer: str, page: str, question: str = "") -> list[str]:
    """Words of a firm's name in the answer that neither the page nor the question has: the page says
    "Kotak" and the model filled in the rest, from memory or from another page."""
    have = _letters(page + " " + question)
    return [w for m in FIRM.finditer(answer) for w in m.group(1).split() if _letters(w) and _letters(w) not in have]


def supported(answer: str, quote: str, page: str, question: str = "") -> str:
    """Empty when the page backs the answer, else what's wrong."""
    if missing := missing_figures(answer, page):
        return f"figure not on the page: {', '.join(missing)}"
    if missing := missing_names(answer, page, question):
        return f"name not on the page: {', '.join(missing)}"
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


def passage(quote: str, page: str) -> str:
    """The page around the quote, with the page's first lines (its heading)."""
    words = re.findall(r"\w+", quote)
    m = re.search(r"\W+".join(map(re.escape, words[:12])), page, re.I) if words else None
    if m:
        at = m.start()
    else:  # the quote skips something, or the PDF broke its words up: the stretch with most of its words
        want, size = set(terms(quote)), len(quote) + 200
        at = max(range(0, len(page), 100), key=lambda i: len(want & set(terms(page[i:i + size]))), default=0)
    a, b = max(0, at - PASSAGE), at + len(quote) + PASSAGE
    return (page[:200] + " … " if a > 200 else page[:a]) + page[a:b]


def look_again(llm: Llm, question: str, said: str, quote: str, page: str, kind: str) -> str:
    """"" when the passage alone answers the question, by the model's second look; else what it gives instead."""
    reply = llm.ask(LOOK_SYSTEM.format(kind=KINDS[kind]),
                    f"Passage:\n{passage(quote, page)}\n\nQuestion: {question}\nAnswer: {said}", LOOK_SCHEMA, max_tokens=50)
    return "" if reply.data["gives"] == ASKED else reply.data["gives"]


def read(llm: Llm, source: Source, question: str, kind: str, pages: list[int], phrases: list[str] = ()) -> Answer:
    """The model's answer from these pages, checked against them."""
    if not pages:
        return Answer(False, why_not="no page mentions it")
    wanted = set(terms(filings_qa.expand(question))) | set(terms(" ".join(phrases)))
    # numbered by position: two documents can both have a page 12
    shown = {i + 1: source.index.pages[i] for i in pages}
    front = FRONT.get(kind, 0)
    text = "\n\n".join(f"=== Page {n} ===\n{condense(p, wanted, FRONT_CHARS if n <= front and len(pages) < PAGES else None)}"
                       for n, p in shown.items())
    schema = {"type": "object", "properties": {
        "found": {"type": "boolean"}, "quote": {"type": "string", "maxLength": 500},
        "page": {"type": "integer", "enum": [0, *shown]}, "answer": {"type": "string", "maxLength": 500}},
        "required": ["found", "quote", "page", "answer"]}
    ask = f"{text}\n\n=== Question ===\n{question}"
    base = {"pages_read": tuple(source.hit(PageHit(n, 0, "")).page for n in shown), "positions": tuple(pages),
            "phrases": tuple(phrases)}
    seconds, note = 0.0, ""
    for attempt in range(2):
        reply = llm.ask(READ_SYSTEM.format(kind=KINDS[kind]), ask + note, schema)
        said, seconds = reply.data, seconds + reply.seconds
        base |= {"model": reply.model, "seconds": seconds}
        answer, quote = str(said["answer"]).strip(), str(said["quote"]).strip()
        if not said["found"] or not answer or NOT_SAID.search(answer):
            return Answer(False, why_not="not in the document", **base)
        # the page the model named first, then the others it read
        order = [n for n in (said["page"], *shown) if n in shown]
        problems = {n: supported(answer, quote, shown[n], question) for n in order}
        good = next((n for n in order if not problems[n]), None)
        if good is not None:
            break
        note = (f"\n\nAn earlier try failed the check ({problems[order[0]]}). Quote one passage exactly, name its page, and put "
                "only names, figures and dates printed on that page in the answer.")
    else:
        return Answer(False, answer, quote=quote, why_not=problems[order[0]], **base)
    if why := look_again(llm, question, answer, quote, shown[good], kind):
        return Answer(False, answer, quote=quote, why_not=f"the passage gives {why}" if why != "not given" else "the passage doesn't give it", **base)
    where = source.hit(PageHit(good, 0, ""))
    return Answer(True, answer, where.page, quote, where.document, where.link, **base)


def answer(llm: Llm, source: Source, question: str, kind: str = "prospectus", k: int | None = None,
           hide: frozenset[int] | set[int] = frozenset()) -> Answer:
    """Rewrite, search, read and check; if that finds nothing, the covers and the next pages are read once.
    `hide` leaves pages out (from 0), to test that a missing answer is called missing."""
    k = k or PAGES
    phrases = rewrite(llm, question, kind)
    ranked = [i for i in retrieve(source, question, phrases, 50) if i not in hide]
    first = read(llm, source, question, kind, ranked[:k], phrases)
    if first.found:
        return first
    front = [i for i in range(min(FRONT.get(kind, 0), len(source.index.pages))) if i not in hide]
    more = front + [i for i in ranked[k:] if i not in front][:SECOND_PAGES if front else k]
    if not more:
        return first
    second = read(llm, source, question, kind, more, phrases)
    both = {"pages_read": first.pages_read + second.pages_read, "positions": first.positions + second.positions,
            "seconds": first.seconds + second.seconds}
    return replace(second if second.found else first, **both)
