"""
Which funds a fund is fairly compared with (mf.py and mf_peers.py use the answer everywhere).

SEBI's categories work for most funds: two mid cap funds do the same job. Some categories are only a drawer. "FoF Domestic"
holds silver, bonds and shares; "Sectoral/Thematic" holds banks and hospitals. The middle fund of such a drawer is no measure
of anything in it, so their funds are compared inside a narrower kind, read from the name, or not at all. Each narrower kind
was checked on three years of weekly returns (January 2027): its middle fund moves with the kind's average at 0.9 or more.
US funds of funds (0.67 at the low end: technology beside value), "income plus arbitrage" (0.60), retirement and children's
plans (swings of 4% to 15% a year) failed that, so they get no comparison.
"""

from __future__ import annotations

import re

MIXED = ("Index Fund (Equity)", "Index Fund (Debt)", "Index Fund (Hybrid)", "FoF Domestic", "FoF Overseas",
         "Sectoral/Thematic", "Retirement", "Children's")

ABROAD = re.compile(r"\b(us|u\. ?s\.|nasdaq|nyse|s&p|global|international|asian?|china|japan|taiwan|emerging)\b", re.I)
_SECTORS = [  # (what its funds hold, pattern on the name without the fund house), first match wins
    ("Pharma and healthcare", r"pharma|health"),
    ("Banking and finance", r"\bbank|financ|\bbfsi\b"),
    ("Technology", r"technology|digital|\bteck\b"),
    ("Infrastructure", r"infra|t\.i\.g\.e\.r"),
    ("Consumption", r"consum|\bfmcg\b"),
    ("Manufacturing", r"manufactur"),
    ("Energy and commodities", r"energy|natural resources|commodit"),
    ("Government-owned companies", r"\bpsu\b"),
    ("Business cycle", r"business cycle"),
    ("Transport", r"transport|logistic|automotive"),
    ("MNC", r"\bmnc\b"),
    ("ESG", r"\besg\b"),
    ("Innovation", r"innovat"),
    ("Quant", r"\bquant\b|quantamental"),
]
_HOUSE = re.compile(r"^(bank of india|quant)\s+", re.I)  # fund houses whose own name is one of the words above
_YEAR = re.compile(r"\b(20[2-6]\d)\b")


def ends_in(name: str, category: str) -> int | None:
    """The year in which a fund of bonds that are all repaid together ends, from its name."""
    bonds = category in ("Index Fund (Debt)", "Index Fund (Hybrid)") or re.search(r"bharat bond", name, re.I)
    year = _YEAR.search(name) if bonds else None
    return int(year[1]) if year else None


def narrower(name: str, category: str) -> str | None:
    """The kind inside a mixed category that a fund is compared within; None when nothing in it compares fairly."""
    year = ends_in(name, category)
    if year:
        return f"Bond index funds ending in {year}"
    if category == "Sectoral/Thematic" and not ABROAD.search(name):
        rest = _HOUSE.sub("", name)
        return next((label for label, pattern in _SECTORS if re.search(pattern, rest, re.I)), None)
    if category == "FoF Domestic" and re.search(r"multi[ -]*asset", name, re.I):
        return "Multi-asset funds of funds"
    return None
