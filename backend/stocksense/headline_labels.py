"""
Labels for news headlines by a local language model (M3.2): what a headline is about, where, which Indian
sectors it bears on and which way. The labels train and test the geopolitics models (M3.3).

Headlines come from GDELT's archive: the event records keep each article's address, and most Indian
papers put the headline in it (…/rbi-hikes-repo-rate-by-50-bps/article65…). That gives headlines back to
2013 without fetching a page. An address without readable words gives none.

`ml/label_trial.py` measures how far two models agree before any large run.
"""

from __future__ import annotations

import re
from dataclasses import dataclass
from urllib.parse import unquote, urlsplit

from .geo import SECTOR_CODES
from .llm import Llm

VERSION = 1  # of the schema and prompt, kept with every label
MIN_WORDS = 5

TOPICS = {
    "conflict": "war, military action, border clashes, terror attacks, ceasefires",
    "trade": "tariffs, sanctions, export or import curbs, trade deals, visas for workers",
    "oil": "crude oil and fuel supply or prices",
    "rates": "central banks, interest rates, inflation",
    "currency": "the rupee, the dollar, foreign money flowing in or out",
    "commodities": "metals, gold, coal and other raw materials",
    "weather": "monsoon, floods, drought, crops",
    "policy": "India's budget, taxes, regulation, subsidies, elections",
    "health": "epidemics and public health",
    "company": "one company's or industry's own business news",
    "other": "anything else: crime, courts, sport, films, local news",
}
REGIONS = ("India", "Pakistan", "China", "rest of South Asia", "Middle East", "United States", "Europe and Russia", "rest of the world")
DIRECTIONS = ("positive", "negative", "unclear")
SECTORS = tuple(SECTOR_CODES)

SYSTEM = f"""You label Indian news headlines for research on how news moves sectors of the Indian stock market. The \
headline was rebuilt from a web address, so it is in lower case and may be cut short.

- `topic`: the one that fits best:
{chr(10).join(f"  {name}: {what}" for name, what in TOPICS.items())}
- `region`: where the thing happens, or whose decision it is.
- `sectors`: up to 3 Indian sectors whose earnings the event itself would plausibly change, most affected first, each \
with a `direction`: positive, negative or unclear for that sector's companies. Give none when the link is remote. Most \
crime, court, sport and local news affects no sector.
Judge only what the headline says. Don't use what you know happened afterwards."""

SCHEMA = {"type": "object", "required": ["topic", "region", "sectors"], "properties": {
    "topic": {"type": "string", "enum": list(TOPICS)},
    "region": {"type": "string", "enum": list(REGIONS)},
    "sectors": {"type": "array", "maxItems": 3, "items": {
        "type": "object", "required": ["sector", "direction"], "properties": {
            "sector": {"type": "string", "enum": list(SECTORS)},
            "direction": {"type": "string", "enum": list(DIRECTIONS)}}}}}}


@dataclass(frozen=True)
class Label:
    topic: str
    region: str
    sectors: dict[str, str]  # sector → direction
    model: str
    version: int = VERSION


_ID = re.compile(r"^(?:article|story|news|art|cms|id)?[\d_]*\d{4,}[a-z]?$|^[0-9a-f]{12,}$")
_EXTENSION = re.compile(r"\.(?:html?|cms|ece|aspx?|php|jsp|amp)\d*$")


def headline_from_url(url: str) -> str | None:
    """The headline in an article's address, or None: the part of the path with the most words, without
    ids, dates and extensions."""
    best: list[str] = []
    for part in unquote(urlsplit(url).path).lower().split("/"):
        words = [w for w in re.split(r"[-_\s+]+", _EXTENSION.sub("", part)) if w and not _ID.match(w)]
        if len(words) > len(best):
            best = words
    words = [w for w in best if re.search(r"[a-z]", w)]
    return " ".join(best) if len(words) >= MIN_WORDS and all(len(w) < 30 for w in best) else None


def label(llm: Llm, headline: str) -> Label:
    reply = llm.ask(SYSTEM, headline, SCHEMA, max_tokens=200)
    sectors: dict[str, str] = {}
    for s in reply.data["sectors"]:
        sectors.setdefault(s["sector"], s["direction"])
    return Label(reply.data["topic"], reply.data["region"], sectors, reply.model)
