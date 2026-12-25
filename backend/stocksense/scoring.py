"""
The StockSense score: six fundamentals, each mapped to 0–100, then weighted.

This is the fixed part: the published score blends it 30/70 with each company's
standing among its sector peers (stocksense/blend.py). It also gives the word beside
each number (strong / fair / weak) and the range the pages show, so the two can't
disagree. The lines between the words (docs/cutoffs-2026-12.md, decision 74):

    metric             weight   weak           strong         where the lines come from
    ROE                 20%     below 7%       15% or more    a bank deposit, and about twice one
    Revenue CAGR (3y)   15%     below 5%       15% or more    prices, and sales that double in five years
    Debt / Equity       15%     above 1        0.5 or less    how companies' profits cover their interest
    Promoter holding    10%     below 25%      50% or more    what a stake that size can decide
    Net margin          20%     by kind of business           ten years of filings, never under 2%
    P/E                 20%     by kind of business           ten years of filings, never over 50

Four numbers mean the same in every business and have one pair of lines (debt has other
lines for lenders and power companies). The other two don't, so each kind of business has
its own, from its own past. All are constants: a word changes when the company does, not when its
peers do. `CUTOFFS = "curves"` brings back the fixed curves used until 26 December 2026.

Missing metrics are skipped and the remaining weights are re-normalised, so a
stock is not punished for a figure nobody has. A composite is only
produced when at least MIN_METRICS metrics are known AND at least one
balance-sheet metric (ROE or D/E) is among them — both are missing when a
company's equity is negative, and scoring on profit metrics alone would then
rate a distressed company highly.

A P/E below 4 almost always comes from a one-off gain (asset sale, write-back),
so it scores a neutral 50 instead of the maximum.
"""

from __future__ import annotations

from dataclasses import dataclass

from .sectors import SECTOR_LABELS

WEIGHTS: dict[str, float] = {
    "pe": 0.20,
    "roe": 0.20,
    "de": 0.15,
    "margin": 0.20,
    "promoter": 0.10,
    "cagr": 0.15,
}

MIN_METRICS = 4
BALANCE_SHEET = {"roe", "de"}
SUSPICIOUS_PE = 4
STRONG_SCORE = 70
FAIR_SCORE = 40
NEAR = 0.1  # of a line, and of the way to the other one: close enough to say so

BANK_SECTORS = {"bank", "nbfc"}
NEWAGE_SECTORS = {"newage"}

# "lines": the lines below. "curves": the fixed curves used until 26 December 2026, words and ranges included.
CUTOFFS = "lines"

# Where weak ends and where strong begins, for the numbers that mean the same in every business.
SAME_LINES: dict[str, tuple[float, float]] = {"roe": (7, 15), "cagr": (5, 15), "promoter": (25, 50), "de": (1.0, 0.5)}
# Lenders lend borrowed money (the RBI's limit for the smaller ones is 7 times their own), and power is built on loans.
DEBT_LINES: dict[str, tuple[float, float]] = {"nbfc": (6, 3), "utilities": (2, 1)}
# For the two that depend on the business: what a quarter and three quarters of the companies had, ten years pooled
# (`python -m stocksense cutoffs` works them out again). "general" is all companies, and stands in for kinds with too few.
HISTORY = (2017, 2026)
MARGIN_LINES: dict[str, tuple[float, float]] = {
    "general": (2, 13), "auto": (2, 8), "bank": (6, 25), "consumer": (2, 9), "electronics": (2, 6), "energy": (2, 16),
    "finance": (6, 55), "fmcg": (2, 10), "industrial": (2, 10), "it": (4, 15), "materials": (2, 10), "nbfc": (17, 50),
    "pharma": (4, 16), "realestate": (2, 21), "telecom": (2, 13), "utilities": (3, 18),
}
PE_LINES: dict[str, tuple[float, float]] = {
    "general": (43, 13), "auto": (43, 18), "bank": (28, 10), "consumer": (50, 13), "electronics": (50, 20), "energy": (28, 8),
    "finance": (39, 11), "fmcg": (50, 13), "industrial": (44, 14), "it": (38, 14), "materials": (36, 11), "nbfc": (29, 8),
    "pharma": (48, 19), "realestate": (50, 14), "telecom": (42, 11), "utilities": (36, 9),
}


def lines(metric: str, sector: str) -> tuple[float, float] | None:
    """(where weak ends, where strong begins) for a metric in a sector. None when it isn't judged there."""
    if metric == "pe":
        return None if sector in NEWAGE_SECTORS else PE_LINES.get(sector, PE_LINES["general"])
    if metric == "margin":
        return MARGIN_LINES.get(sector, MARGIN_LINES["general"])
    if metric == "de":
        return None if sector == "bank" else DEBT_LINES.get(sector, SAME_LINES["de"])
    return SAME_LINES[metric]


def _clamp(value: float, lo: float = 0.0, hi: float = 100.0) -> float:
    return max(lo, min(hi, value))


def _between(value: float, points: list[tuple[float, float]]) -> float:
    """Straight lines through (value, points out of 100), in order of value; flat outside them."""
    if value <= points[0][0]:
        return points[0][1]
    for (x0, y0), (x1, y1) in zip(points, points[1:]):
        if value <= x1:
            return y0 + (y1 - y0) * (value - x0) / (x1 - x0)
    return points[-1][1]


def metric_score(metric: str, value: float, sector: str) -> float:
    """
    Map one raw metric value to 0–100: FAIR_SCORE where weak ends, STRONG_SCORE where strong begins, straight lines
    between. More is better: 0 points at zero, 100 as far beyond "strong" as that is from "weak". Less is better:
    100 at zero, 0 at twice the line for weak.
    """
    if CUTOFFS == "curves":
        return _curve(metric, value, sector)
    if metric not in WEIGHTS:
        raise ValueError(f"Unknown metric: {metric}")
    found = lines(metric, sector)
    if metric == "pe":
        if found is None:
            return 40.0
        if value <= 0:  # loss-making: P/E is meaningless, treat as poor
            return 0.0
        if value < SUSPICIOUS_PE:  # usually inflated by one-off profits
            return 50.0
    if found is None:  # a bank's debt
        return 50.0
    weak, strong = found
    if weak < strong:
        return _between(value, [(0, 0), (weak, FAIR_SCORE), (strong, STRONG_SCORE), (2 * strong - weak, 100)])
    return _between(value, [(0, 100), (strong, STRONG_SCORE), (weak, FAIR_SCORE), (2 * weak, 0)])


def _curve(metric: str, value: float, sector: str) -> float:
    """The fixed curves used until 26 December 2026."""
    if metric == "pe":
        if sector in NEWAGE_SECTORS:
            return 40.0
        if value <= 0:  # loss-making: P/E is meaningless, treat as poor
            return 0.0
        if value < SUSPICIOUS_PE:  # usually inflated by one-off profits
            return 50.0
        band = 30 if sector in BANK_SECTORS else 42
        return _clamp(100 - (value - 8) / band * 100)
    if metric == "roe":
        return _clamp(value / 50 * 100)
    if metric == "de":
        if sector in BANK_SECTORS:
            return _clamp(100 - (value - 3) / 12 * 100)
        return _clamp(100 - value / 3.5 * 100)
    if metric == "margin":
        return _clamp(value / 38 * 100)
    if metric == "promoter":
        return _clamp(value / 80 * 100)
    if metric == "cagr":
        return _clamp(value / 55 * 100)
    raise ValueError(f"Unknown metric: {metric}")


@dataclass(frozen=True)
class ScoreResult:
    composite: int | None
    parts: dict[str, float]
    coverage: int  # how many of the six metrics were available


def score_stock(metrics: dict[str, float | None], sector: str) -> ScoreResult:
    """
    metrics uses the short keys from WEIGHTS: pe, roe, de, margin, promoter, cagr.
    None means "not available".
    """
    parts = {
        key: round(metric_score(key, value, sector), 1)
        for key, value in metrics.items()
        if key in WEIGHTS and value is not None
    }
    if len(parts) < MIN_METRICS or not BALANCE_SHEET & parts.keys():
        return ScoreResult(composite=None, parts=parts, coverage=len(parts))

    total_weight = sum(WEIGHTS[key] for key in parts)
    composite = sum(parts[key] * WEIGHTS[key] for key in parts) / total_weight
    return ScoreResult(composite=round(composite), parts=parts, coverage=len(parts))


# ── teaching layer: what each metric means and what range is healthy ─────────
#
# The word and the range beside a number both come from `lines`, so an explanation can't disagree with itself.

GUIDE: dict[str, dict] = {
    "pe": {"label": "P/E ratio", "unit": "x", "higher_is_better": False,
           "measures": "how many rupees investors pay for each rupee of yearly profit — lower means cheaper",
           "watch_for": "A low P/E can mean the market expects profits to fall, and a high one can be fair for a "
                        "company growing fast — read it with growth. One-off gains or losses distort it for a year."},
    "roe": {"label": "Return on equity", "unit": "%", "higher_is_better": True,
            "measures": "profit earned each year on every ₹100 of shareholders' money",
            "watch_for": "Borrowing raises ROE without the business getting better, so read it with debt to equity. "
                         "A company that has shrunk its equity (losses, big buybacks) can show a flattering ROE."},
    "de": {"label": "Debt to equity", "unit": "x", "higher_is_better": False,
           "measures": "how much the company has borrowed for every rupee shareholders own",
           "watch_for": "Not meaningful for banks and lenders — borrowing is their raw material. Definitions differ: "
                        "some sources count lease liabilities as debt, which is why figures for the same company "
                        "can disagree."},
    "margin": {"label": "Net profit margin", "unit": "%", "higher_is_better": True,
               "measures": "profit kept from every ₹100 of sales after all costs and tax",
               "watch_for": "Only compare within a sector: retailers and refiners live on thin margins, software and "
                            "consumer brands on fat ones. For banks it is measured on net interest income, not loans."},
    "promoter": {"label": "Promoter holding", "unit": "%", "higher_is_better": True,
                 "measures": "share of the company owned by its founders/promoters — their own money at stake",
                 "watch_for": "The trend and pledges matter more than the level. Promoters who pledge a large part "
                              "of their stake, or keep selling, are a warning sign. Many sound companies (most private "
                              "banks, ITC, L&T) have no promoter at all — that is not a weakness."},
    "cagr": {"label": "Revenue growth (3-yr CAGR)", "unit": "%", "higher_is_better": True,
             "measures": "how fast sales have grown each year over the last three years",
             "watch_for": "Mergers and acquisitions inflate it — HDFC Bank's 2023 merger with HDFC Ltd lifted its "
                          "three-year growth without the business growing that fast on its own."},
}


def _value_at(metric: str, sector: str, score: float) -> float | None:
    """The metric value that scores `score` on its old curve (None if the metric isn't judged for this sector)."""
    s = score / 100
    if metric == "pe":
        if sector in NEWAGE_SECTORS:
            return None
        return 8 + (1 - s) * (30 if sector in BANK_SECTORS else 42)
    if metric == "de":
        return 3 + (1 - s) * 12 if sector in BANK_SECTORS else (1 - s) * 3.5
    full = {"roe": 50, "margin": 38, "promoter": 80, "cagr": 55}[metric]
    return s * full


def _fmt(metric: str, value: float) -> str:
    if metric == "de":
        return f"{value:.1f}"
    return f"{value:.0f}%" if GUIDE[metric]["unit"] == "%" else f"{value:.0f}"


def verdict_for(score: float) -> str:
    return "strong" if score >= STRONG_SCORE else "fair" if score >= FAIR_SCORE else "weak"


def word_for(metric: str, value: float, sector: str) -> str:
    """strong / fair / weak, for the figure as the pages show it: 14.96% reads 15.0%, so it is judged as 15.0%."""
    found = None if CUTOFFS == "curves" else lines(metric, sector)
    if found is None:
        return verdict_for(metric_score(metric, value, sector))
    weak, strong = found
    shown = round(value, 2 if metric == "de" else 1)
    if weak < strong:
        return "strong" if shown >= strong else "fair" if shown >= weak else "weak"
    return "strong" if shown <= strong else "fair" if shown <= weak else "weak"


def near_line(metric: str, value: float, sector: str) -> str | None:
    """Says so when a small change in the figure would change its word: within a tenth of the line, and of the way to the other one."""
    found = None if CUTOFFS == "curves" else lines(metric, sector)
    if found is None:
        return None
    line = min((abs(value - x), x) for x in found)[1]
    words = "weak and fair" if line == found[0] else "fair and strong"
    if abs(value - line) > NEAR * min(line, abs(found[1] - found[0])):
        return None
    return f"It is right beside the line between {words} ({_fmt(metric, line)}), so a small change can change the word."


def yardstick(metric: str, sector: str) -> str | None:
    """What the word beside a number compares it with, in one or two sentences. None when it isn't judged, or on the old curves."""
    found = None if CUTOFFS == "curves" else lines(metric, sector)
    if found is None:
        return None
    if metric == "roe":
        return ("The same for every kind of business. Below 7% it earns no more on its owners’ money than a bank deposit pays. "
                "15% is about twice that.")
    if metric == "cagr":
        return ("The same for every kind of business. Prices have risen about 5% a year, so sales that grow less than that aren’t really growing. "
                "At 15% a year they double in five years.")
    if metric == "promoter":
        return ("The same for every kind of business. With half the shares they decide most votes alone. Below a quarter they can’t "
                "even block the big decisions alone. It isn’t a mark for how good the business is.")
    if metric == "de":
        if sector == "nbfc":
            return "Compared with what lenders may owe: the RBI’s limit for smaller ones is 7 times their own money."
        if sector == "utilities":
            return "Power, gas and water companies build with loans and earn steadily, so they may owe twice what other companies can."
        return ("The same for every business that isn’t a lender or a utility. Above 1 it owes more than its owners have in it, and "
                "most such companies earn less than three times their interest bill.")
    table = PE_LINES if metric == "pe" else MARGIN_LINES
    kind = SECTOR_LABELS[sector] if sector in table and sector != "general" else None
    who = f"{kind} companies" if kind else "all companies"
    alone = "" if kind or sector == "general" else " There are too few of its own kind to compare with."
    since = f"over ten years, {HISTORY[0]} to {HISTORY[1]}"
    if metric == "pe":
        capped = " A P/E over 50 is always weak: ₹100 of shares then stands for less than ₹2 of yearly profit." if found[0] == 50 else ""
        return (f"Compared with {who} {since}. Strong means a lower price for its profits than about three in four of them had, "
                f"weak a higher one than about three in four.{alone}{capped}")
    floor = " Under 2% is always weak: one bad year can turn it into a loss." if found[0] == 2 else ""
    return (f"Compared with {who} {since}. Strong means it keeps more of each sale than about three in four of them did, "
            f"weak that about three in four kept more.{alone}{floor}")


def healthy_range(metric: str, sector: str) -> dict | None:
    """
    Strong / fair / weak bands for a metric in a sector, as numbers and as one line
    of text. None when the metric isn't judged for that sector (P/E for new-age, debt for banks).
    """
    if CUTOFFS == "curves":
        strong, fair = _value_at(metric, sector, STRONG_SCORE), _value_at(metric, sector, FAIR_SCORE)
    else:
        fair, strong = lines(metric, sector) or (None, None)
    if strong is None or fair is None:
        return None
    bare = lambda v: _fmt(metric, v).rstrip("%")  # noqa: E731 — "20–35%", not "20%–35%"
    if GUIDE[metric]["higher_is_better"]:
        text = (f"Strong: {_fmt(metric, strong)} or more · Fair: {bare(fair)}–{_fmt(metric, strong)}"
                f" · Weak: below {_fmt(metric, fair)}")
    else:
        text = (f"Strong: {_fmt(metric, strong)} or less · Fair: {bare(strong)}–{_fmt(metric, fair)}"
                f" · Weak: above {_fmt(metric, fair)}")
    return {"strong_from": round(strong, 2), "fair_from": round(fair, 2),
            "higher_is_better": GUIDE[metric]["higher_is_better"], "text": text}


def explain(metric: str, value: float, sector: str) -> dict:
    """
    Plain-language reading of one metric for a beginner: what it measures, how this
    company's value compares with the healthy range for its sector, and any caveat.
    """
    guide = GUIDE[metric]
    bands = healthy_range(metric, sector)
    note = None
    if metric == "pe" and sector in NEWAGE_SECTORS:
        verdict, note = "not judged", "Young platform companies often have little or no profit yet, so P/E isn't used for them."
    elif metric == "pe" and value <= 0:
        verdict, note = "weak", "The company made a loss, so P/E has no meaning here."
    elif metric == "pe" and value < SUSPICIOUS_PE:
        verdict, note = "unclear", "A P/E this low usually comes from a one-off gain (like selling an asset), not lasting profit."
    elif bands is None:
        verdict = "not judged"
    else:
        verdict = word_for(metric, value, sector)
    if metric == "de" and sector in BANK_SECTORS:
        note = "Banks and NBFCs lend borrowed money as their business, so higher debt is normal for them."
    if metric == "pe" and sector in BANK_SECTORS and note is None and CUTOFFS == "curves":
        note = "Lenders are valued on a tighter P/E band than other companies."
    if verdict in ("strong", "fair", "weak") and (near := near_line(metric, value, sector)):
        note = f"{note} {near}" if note else near
    return {
        "label": guide["label"],
        "measures": guide["measures"],
        "verdict": verdict,
        "healthy_range": bands["text"] if bands else None,
        "yardstick": yardstick(metric, sector),
        "note": note,
    }


# Column names in the `stocks` table ↔ short metric keys used above.
COLUMN_FOR_METRIC = {
    "pe": "pe_ratio",
    "roe": "roe",
    "de": "debt_equity",
    "margin": "net_margin",
    "promoter": "promoter_holding",
    "cagr": "revenue_cagr_3yr",
}


def score_row(row: dict) -> ScoreResult:
    """Score a `stocks` table row (uses the database column names)."""
    metrics = {key: row.get(column) for key, column in COLUMN_FOR_METRIC.items()}
    return score_stock(metrics, row.get("sector") or "general")
