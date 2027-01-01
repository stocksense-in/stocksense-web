"""
Market questions answered from a list of stocks: screening, movers, sector
moves, breadth, search, peers and score breakdowns.

Pure functions over market.Stock — no I/O — so they are easy to test and the
API routes stay thin.
"""

from __future__ import annotations

from dataclasses import dataclass

from . import benchmarks as bm
from . import blend
from . import earnings
from . import filed
from . import financials as fin
from . import holders as own
from . import one_offs
from .market import Stock
from . import scoring
from .scoring import COLUMN_FOR_METRIC, WEIGHTS, explain, metric_score, verdict_for
from .valuation import sector_note
from .sectors import SECTOR_LABELS

# Market-cap bands in ₹ crore, roughly matching SEBI's large/mid/small split.
CAP_BANDS: dict[str, tuple[float, float]] = {
    "large": (100_000, float("inf")),
    "mid": (30_000, 100_000),
    "small": (0, 30_000),
}

# Movers are limited to companies worth at least this much, so illiquid
# micro-caps with 20% circuit moves don't crowd out meaningful names.
MOVER_MIN_CAP = 10_000

SORT_FIELDS = {"score", "market_cap", "change_pct", "pe", "roe", "de", "name"}
ASCENDING_BY_DEFAULT = {"pe", "de", "name"}


# ── Screening ────────────────────────────────────────────────────────────────


@dataclass(frozen=True)
class ScreenFilters:
    sector: str | None = None
    cap: str | None = None  # "large" | "mid" | "small"
    min_cap: float | None = None  # ₹ crore
    min_score: float | None = None
    max_pe: float | None = None
    min_roe: float | None = None
    max_de: float | None = None
    sort: str = "score"
    descending: bool | None = None  # None = the natural direction for `sort`


def screen(stocks: list[Stock], f: ScreenFilters) -> list[Stock]:
    """Stocks passing every filter, sorted. Stocks without a price are excluded."""

    def keep(s: Stock) -> bool:
        if s.price is None:
            return False
        if f.sector and s.sector != f.sector:
            return False
        if f.cap:
            lo, hi = CAP_BANDS[f.cap]
            if s.market_cap is None or not lo <= s.market_cap < hi:
                return False
        if f.min_cap is not None and (s.market_cap is None or s.market_cap < f.min_cap):
            return False
        if f.min_score is not None and (s.score is None or s.score < f.min_score):
            return False
        # Without a one-off gain in them: a filter for good figures isn't passed by selling land
        pe, roe = one_offs.careful(s, "pe"), one_offs.careful(s, "roe")
        if f.max_pe is not None and (pe is None or pe <= 0 or pe > f.max_pe):
            return False
        if f.min_roe is not None and (roe is None or roe < f.min_roe):
            return False
        if f.max_de is not None and (s.de is None or s.de > f.max_de):
            return False
        return True

    rows = [s for s in stocks if keep(s)]
    descending = f.descending if f.descending is not None else f.sort not in ASCENDING_BY_DEFAULT

    if f.sort == "name":
        return sorted(rows, key=lambda s: s.name.lower(), reverse=descending)
    # Missing values always sort last, whichever the direction.
    by = [(one_offs.careful(s, f.sort) if f.sort in one_offs.OF_PROFIT else getattr(s, f.sort), s) for s in rows]
    return [s for _, s in sorted((x for x in by if x[0] is not None), key=lambda x: x[0], reverse=descending)] + [s for v, s in by if v is None]


# ── Market overview ──────────────────────────────────────────────────────────


def movers(stocks: list[Stock], count: int = 5) -> dict[str, list[Stock]]:
    liquid = [s for s in stocks if s.change_pct is not None and (s.market_cap or 0) >= MOVER_MIN_CAP]
    ranked = sorted(liquid, key=lambda s: s.change_pct, reverse=True)
    return {
        "gainers": [s for s in ranked[:count] if s.change_pct > 0],
        "losers": [s for s in reversed(ranked[-count:]) if s.change_pct < 0],
    }


def breadth(stocks: list[Stock]) -> dict[str, int]:
    changes = [s.change_pct for s in stocks if s.change_pct is not None]
    return {
        "advancers": sum(1 for c in changes if c > 0),
        "decliners": sum(1 for c in changes if c < 0),
        "unchanged": sum(1 for c in changes if c == 0),
    }


def sector_moves(stocks: list[Stock], min_members: int = 3) -> list[dict]:
    """Market-cap-weighted day change per sector, strongest first."""
    groups: dict[str, dict] = {}
    for s in stocks:
        if s.change_pct is None or not s.market_cap or s.sector == "general":
            continue
        g = groups.setdefault(s.sector, {"weighted": 0.0, "cap": 0.0, "up": 0, "down": 0})
        g["weighted"] += s.change_pct * s.market_cap
        g["cap"] += s.market_cap
        g["up"] += s.change_pct > 0
        g["down"] += s.change_pct < 0
    result = [
        {
            "sector": code,
            "label": SECTOR_LABELS.get(code, code),
            "change_pct": round(g["weighted"] / g["cap"], 2),
            "advancers": g["up"],
            "decliners": g["down"],
        }
        for code, g in groups.items()
        if g["up"] + g["down"] >= min_members
    ]
    return sorted(result, key=lambda r: r["change_pct"], reverse=True)


def top_scored(stocks: list[Stock], count: int = 10, min_market_cap: float = 30_000) -> list[Stock]:
    eligible = [s for s in stocks if s.score is not None and (s.market_cap or 0) >= min_market_cap]
    return sorted(eligible, key=lambda s: s.score, reverse=True)[:count]


# ── Single stock ─────────────────────────────────────────────────────────────


def search(stocks: list[Stock], query: str, limit: int = 8) -> list[Stock]:
    """Symbol or name match; exact symbol first, then prefixes, then substrings; ties by market cap."""
    q = query.strip().upper()
    if not q:
        return []

    def rank(s: Stock) -> int | None:
        name = s.name.upper()
        if s.symbol == q:
            return 0
        if s.symbol.startswith(q):
            return 1
        if name.startswith(q):
            return 2
        if q in s.symbol or q in name:
            return 3
        return None

    ranked = [(r, s) for s in stocks if (r := rank(s)) is not None]
    ranked.sort(key=lambda pair: (pair[0], -(pair[1].market_cap or 0)))
    return [s for _, s in ranked[:limit]]


def peers(stocks: list[Stock], stock: Stock, count: int = 6) -> list[Stock]:
    """The largest companies in the same sector, always including `stock` itself."""
    if stock.sector == "general":
        return []
    same = sorted(
        (s for s in stocks if s.sector == stock.sector and s.price is not None and s.market_cap),
        key=lambda s: s.market_cap,
        reverse=True,
    )[:count]
    if all(s.symbol != stock.symbol for s in same):
        same = same[: count - 1] + [stock]
    return same


def _margin_as_filed(stock: Stock, financials: dict | None) -> bool:
    """The shown margin is the one its own five-year range ends with; beside another figure the range would contradict it."""
    now = ((financials or {}).get("margin_history") or {}).get("now")
    return now is not None and stock.margin is not None and (stock.sources is None or abs(now - stock.margin) <= 1)


def score_breakdown(stock: Stock, benchmarks: bm.Benchmarks | None = None, valuation: dict | None = None,
                    holders: dict | None = None, financials: dict | None = None) -> list[dict]:
    """
    How each metric contributed: its 0–100 sub-score (70% versus sector peers + 30%
    the fixed lines, as in blend.py — both parts shown), its effective weight after
    re-normalising for missing metrics, and the points it earned (points sum to the
    score) — plus what the metric means, the healthy range for the stock's sector and
    a strong / fair / weak verdict that goes by that range, so a beginner can read it (scoring.explain).
    With `benchmarks` (benchmarks.build over all stocks) each metric is also placed among
    sector peers; with `valuation` (valuation_context.json) P/E gets the sector's
    valuation today versus its own history; with `holders` (this company's entry in
    holders.json) promoter holding gets its one-year trend and a pledge warning; with
    `financials` (its entry in financials.json) net margin gets its place in the
    company's own five-year range.
    """
    values = {
        "pe": stock.pe,
        "roe": stock.roe,
        "de": stock.de,
        "margin": stock.margin,
        "promoter": stock.promoter,
        "cagr": stock.cagr,
    }
    known = {k: v for k, v in values.items() if v is not None}
    no_profit = blend.scored_as_loss(stock)
    if no_profit:  # it has no P/E, and scores 0 for it: shown as a part without a value
        known = {"pe": 0.0, **known}
    blended = blend.metric_parts(stock, benchmarks) if benchmarks else {}
    held = {k: j for k in known if (j := one_offs.judged(stock, k))}  # figures that hold a one-off gain
    counted = {k for k in known if blended.get(k, {"counted": k not in held or held[k].word is not None})["counted"]}
    total_weight = sum(WEIGHTS[k] for k in counted) or 1
    parts = []
    for key, filed_value in known.items():
        one_off = held.get(key)
        value = one_off.value if one_off and one_off.word else filed_value  # what it is judged by
        absolute = round(metric_score(key, value, stock.sector), 1)  # same rounding as scoring.score_stock
        # The published score blends peers and the fixed part (blend.py); without benchmarks
        # (offline / tests) the fixed part alone is shown.
        mix = blended.get(key, {"peer": None, "absolute": absolute, "score": absolute})
        sub = mix["score"]
        weight = WEIGHTS[key] / total_weight if key in counted else 0.0
        reading = explain(key, value, stock.sector)
        if scoring.CUTOFFS == "curves" and reading["verdict"] in ("strong", "fair", "weak"):
            reading["verdict"] = verdict_for(sub)
        peers = bm.peer_context(key, value, stock.sector, benchmarks) if benchmarks else None
        if one_off:
            reading |= {"verdict": one_off.word or "unclear", "note": one_offs.note(stock, key) or reading["note"]}
            if one_off.word is None:
                reading["note"] += " The score leaves it out." if key not in counted else " The score takes it as filed, because leaving it out would raise it."
            if peers and one_off.word and value != filed_value and peers["standing"]:
                peers["text"] = f"Without that gain: {peers['text'][0].lower()}{peers['text'][1:]}"
            elif peers and one_off.word is None:  # its place among them would be the gain's
                peers |= {"better_than_pct": None, "standing": None, "text": f"Typical for {peers['group']}: {peers['typical_range']}."}
        parts.append(
            {
                "metric": key,
                "column": COLUMN_FOR_METRIC[key],
                "value": None if key == "pe" and no_profit else filed_value,
                "score": round(sub, 1),
                "peer_score": mix["peer"],
                "absolute_score": absolute,
                "weight": round(weight, 4),
                "points": round(sub * weight, 1),
                "counted": key in counted,
                "one_off": one_offs.note(stock, key),
                "without_one_off": one_offs.value_range(one_off) if one_off else None,
                **reading,
                "peers": peers,
                "stage_note": None if one_off and key == "pe" else bm.stage_note(key, stock),
                "market_note": sector_note(stock.sector, valuation) if key == "pe" else None,
                "history_note": (own.trend_note(holders) if key == "promoter" else
                                 fin.margin_note(financials) if key == "margin" and _margin_as_filed(stock, financials) else None),
                "source_note": earnings.note(stock) if key == "pe" else filed.note(key, stock),
                "guardrail": bm.guardrails(key, stock) or (own.pledge_warning(holders) if key == "promoter" else None),
            }
        )
    return parts
