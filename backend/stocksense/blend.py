"""
The StockSense score as published: 70% "how the company compares with its sector
peers" + 30% the fixed part in scoring.py (decided 25 Nov 2026, PLAN.md; its lines
were redrawn on 26 Dec 2026, decision 74).

A fixed scale alone can misjudge whole sectors — the first one inflated NBFCs by ~12 points
and penalised industrials (ml/reports/score-comparison-2026-11-24.md). A purely relative
score would make every sector average ~50 and hide that some industries are better
businesses, so 30% of the absolute view stays.

Per metric:
    peer part      share of sector peers this company beats (direction-aware; whole
                   market when the sector has fewer than benchmarks.MIN_PEERS values)
    absolute part  scoring.metric_score (the fixed lines, the same whatever peers do this quarter)
    sub-score      RELATIVE_WEIGHT × peer + (1 − RELATIVE_WEIGHT) × absolute

Special cases keep their meaning: a loss-making P/E scores 0 in both parts, a P/E
below 4 (usually one-off gains) stays a neutral 50, and what isn't judged (new-age companies'
P/E, a bank's debt) stays on its flat value. A figure that holds a one-off gain is taken without it, or left out
(stocksense/one_offs.py); the peers' figures stay as filed, so no other company's score moves. Weights,
re-normalisation and coverage rules are scoring.py's.

Because the peer part needs every stock, scores are computed for the whole universe
at once (`rescore_rows`, used by `python -m stocksense rescore`).
"""

from __future__ import annotations

from types import SimpleNamespace

from . import benchmarks as bm
from . import one_offs
from .scoring import (BALANCE_SHEET, COLUMN_FOR_METRIC, MIN_METRICS, NEWAGE_SECTORS, SUSPICIOUS_PE, WEIGHTS,
                      ScoreResult, metric_score)

RELATIVE_WEIGHT = 0.7


def scored_as_loss(stock) -> bool:
    """No P/E to show, because its last four quarters add up to a loss (stocksense/earnings.py). It scores 0
    for it, and isn't a gap. New-age companies aren't judged on P/E, so theirs is left out as before."""
    return getattr(stock, "pe_from", None) == "loss" and stock.sector not in NEWAGE_SECTORS


def metric_parts(stock, benches: bm.Benchmarks) -> dict[str, dict]:
    """{metric: {"peer": 0–100 or None, "absolute": 0–100, "score": blended 0–100, "counted": whether it is in the score}}
    for known metrics."""
    parts, open_ = {}, []
    for metric in WEIGHTS:
        value = getattr(stock, metric)
        if metric == "pe" and scored_as_loss(stock):
            value = 0.0
        if value is None:
            continue
        if judged := one_offs.judged(stock, metric):
            if judged.word is None:
                open_.append(metric)
            else:
                value = judged.value
        absolute = metric_score(metric, value, stock.sector)
        peer = None
        if metric == "pe" and stock.sector in NEWAGE_SECTORS:
            pass  # flat value; not ranked against peers
        elif metric == "de" and stock.sector == "bank":
            pass  # deposits are a bank's business; none of ours shows a figure today
        elif metric == "pe" and value <= 0:
            peer = 0.0  # loss-making: no P/E to compare
        elif metric == "pe" and value < SUSPICIOUS_PE:
            peer = 50.0  # one-off profits make it look cheap; stay neutral
        else:
            ctx = bm.peer_context(metric, value, stock.sector, benches)
            if ctx and ctx["better_than_pct"] is not None:
                peer = float(ctx["better_than_pct"])
        blended = absolute if peer is None else RELATIVE_WEIGHT * peer + (1 - RELATIVE_WEIGHT) * absolute
        parts[metric] = {"peer": None if peer is None else round(peer, 1), "absolute": round(absolute, 1),
                         "score": round(blended, 1), "counted": True}
    if open_:  # no word because of a one-off gain: out of the score, unless that would raise it
        rest = {k: v for k, v in parts.items() if k not in open_}
        whole, less = _composite(parts), _composite(rest)
        if whole is None or less is None or less <= whole:
            for metric in open_:
                parts[metric]["counted"] = False
    return parts


def _composite(parts: dict[str, dict]) -> float | None:
    if len(parts) < MIN_METRICS or not BALANCE_SHEET & parts.keys():
        return None
    return sum(v["score"] * WEIGHTS[k] for k, v in parts.items()) / sum(WEIGHTS[k] for k in parts)


def blended_score(stock, benches: bm.Benchmarks) -> ScoreResult:
    """The published composite for one stock, given benchmarks over the whole universe."""
    counted = {k: v for k, v in metric_parts(stock, benches).items() if v["counted"]}
    composite = _composite(counted)
    return ScoreResult(composite=None if composite is None else round(composite), parts={k: v["score"] for k, v in counted.items()}, coverage=len(counted))


def as_stock(row: dict) -> SimpleNamespace:
    """A `stocks` table row as the attribute object benchmarks and blend expect."""
    return SimpleNamespace(sector=row.get("sector") or "general", pe_from=row.get("pe_from"), one_offs=row.get("one_offs"),
                           **{metric: row.get(column) for metric, column in COLUMN_FOR_METRIC.items()})


def rescore_rows(rows: list[dict]) -> list[ScoreResult]:
    """Blended scores for every row, with peer benchmarks built from the same rows."""
    stocks = [as_stock(r) for r in rows]
    benches = bm.build(stocks)
    return [blended_score(s, benches) for s in stocks]
