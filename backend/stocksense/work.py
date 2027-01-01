"""
What companies do, in the words of their own filings, in a form small enough for a browser to search ("pumps", "chai").

The API serves it whole at /stocks/work, the same for everybody, so what someone looks for never leaves their browser. Nothing is
worked out here: each line is one row or sentence of business.json, or a filing behind a theme, with its share of sales when the
filing gives one. The everyday words, the matching and the order are in frontend/lib/work.ts. Method and misses: docs/find-by-work.md.
"""

from __future__ import annotations

import re
from datetime import date

from .events import full_link

# Rows that name nothing. "Others" is most of them.
_NOTHING = re.compile(r"^(?:all )?others\b(?!.*\()|^(?:unallocated|revenue from discontinued operations|add:)", re.I)
TOLD = ("order", "making")  # kinds of theme evidence that are a company's own filing. A share is in `listed`, and a call is talk


def says(entry: dict | None, told: list[dict] = ()) -> list[tuple[str, str, float | None, str, str | None]]:
    """[(kind, words, % of sales, source, link)] for one company."""
    entry, out = entry or {}, []
    sales = entry.get("sales")
    if sales and sales["by"] != "region":
        out += [("listed" if sales["by"] == "product" else "part", name, share, sales["source"], None) for name, share in sales["rows"]]
    if "only" in entry:
        out.append(("only", entry["only"]["name"], None, entry["only"]["source"], None))
    if "listed" in entry:
        out += [("listed", name, share, entry["listed"]["source"], None) for name, share in entry["listed"]["rows"]]
    out += [(kind, entry[key]["quote"], None, entry[key]["source"], None) for kind, key in (("about", "about"), ("buyers", "customers")) if key in entry]
    out = [x for x in out if not _NOTHING.match(x[1])]
    return out + [("told", e["quote"], None, f"{e['source']}, {date.fromisoformat(e['date']):%d %b %Y}", full_link(e.get("link"))) for e in told]


def told_by(themes: dict | None) -> dict[str, list[dict]]:
    """symbol → the filings that put it in a theme, each once."""
    out: dict[str, dict[str, dict]] = {}
    for theme in (themes or {}).get("themes", []):
        for c in theme["companies"]:
            for e in c["evidence"]:
                if e["kind"] in TOLD:
                    out.setdefault(c["symbol"], {}).setdefault(e["quote"], e)
    return {symbol: list(found.values()) for symbol, found in out.items()}
