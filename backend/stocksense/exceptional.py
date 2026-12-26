"""
Exceptional items: the costs and gains a company itself files as outside its ordinary business, such as a write-down of
a factory or a plant sold. They are inside the profit, so one can turn a good year into a loss (Crompton's ₹716 crore in
March 2026). The site says so in words and never takes them out of a figure.

The filings name them well. A results statement has three lines in a row, and they must add up here before anything is said:

    profit before exceptional items and tax  +  exceptional items  =  profit before tax

A few companies type a cost without its minus sign; the sum shows which way it went. When it doesn't add up, or the filing
is a bank's or an insurer's (another statement, without these lines), nothing is said. What the item was isn't in the
figures filed, so the text doesn't guess.

`exceptional_items` is a column of clean/financial_results once the lake is rebuilt. Until then `attach` reads it from
the raw integrated filings (March 2025 on).
"""

from __future__ import annotations

import json
from datetime import date

import numpy as np
import pandas as pd

COLUMN = "exceptional_items"
MATERIAL = 0.10    # worth saying from this share of the profit before it
ADDS_UP = 0.02     # how closely the three lines must agree
SMALLEST = 0.02    # ₹ crore: rounding in filings made in lakh
MENTIONED = 3      # periods named in one note


def signed(before: float | None, item: float | None, after: float | None) -> float | None:
    """The exceptional item with a minus for a cost, 0 when there was none, None when the lines don't add up."""
    if item is None or item != item:
        return None
    if item == 0:
        return 0.0
    if before is None or after is None or before != before or after != after:
        return None
    moved = after - before
    if abs(abs(moved) - abs(item)) > max(ADDS_UP * abs(item), SMALLEST):
        return None
    return abs(item) if moved > 0 else -abs(item)


def material(item: float | None, before: float | None) -> bool:
    return item is not None and before is not None and item == item and before == before and item != 0 and abs(item) >= MATERIAL * abs(before)


def attach(df: pd.DataFrame, lake) -> pd.DataFrame:
    """`df` with the exceptional_items column, read from the raw filings where the lake hasn't got it yet."""
    from .sources import nse_integrated

    df = df.copy()
    if COLUMN in df and df[COLUMN].notna().any():
        return df
    df[COLUMN] = float("nan")
    rows = df[(df["source"] == "nse_integrated") & (df["kind"] != "bank") & df["profit_before_tax"].notna()]
    found = {}
    for r in rows.itertuples():
        end = pd.Timestamp(r.period_end).date()
        path = lake.raw / "nse_integrated" / end.isoformat() / f"{r.symbol}_{r.seq}.json"
        try:
            xml = json.loads(path.read_text(encoding="utf-8"))["xml"]
        except (OSError, ValueError, KeyError):
            continue
        item = nse_integrated.exceptional_items(xml, end)
        if item is not None:
            found[r.Index] = item / 10.0 ** _power(getattr(r, "corrections", ""))
    df.loc[list(found), COLUMN] = list(found.values())
    return df


def _power(corrections) -> int:
    """The power of ten filing_units took off this filing's profit before tax, so the item gets the same."""
    for part in str(corrections or "").split(";"):
        if part.startswith("profit_before_tax:"):
            return int(part.split(":")[1])
    return 0


def of(rows: pd.DataFrame) -> dict:
    """{"exceptional": item, "before_exceptional": profit before it and tax} over these quarters if it matters, else {}."""
    return of_values(*values(rows)) if COLUMN in rows else {}


def values(rows: pd.DataFrame) -> tuple[np.ndarray, np.ndarray]:
    """(exceptional items, profit before tax), the two columns `of_values` works from."""
    return tuple(pd.to_numeric(rows[c]).to_numpy(dtype=float) for c in (COLUMN, "profit_before_tax"))


def of_values(items: np.ndarray, profits: np.ndarray) -> dict:
    """`of`, from the two columns alone: the table is slow to cut into quarters, and there are 27,000 of them."""
    if not len(items):
        return {}
    item, after = items.sum(), profits.sum()  # NaN if one is missing: half a year's items say nothing about the year
    if pd.isna(item) or pd.isna(after) or not material(item, after - item):
        return {}
    return {"exceptional": round(float(item), 2), "before_exceptional": round(float(after - item), 2)}


# ── in words ────────────────────────────────────────────────────────────────

def _rupees(crore: float) -> str:
    size = abs(crore)
    return f"₹{size:,.0f} crore" if size >= 10 else f"₹{size:,.1f} crore" if size >= 1 else f"₹{size * 100:,.0f} lakh"


def _made(crore: float) -> str:
    return f"it {'made' if crore >= 0 else 'lost'} {_rupees(crore)}"


def sentence(item: float, before: float, when: str) -> str:
    """One period: what the item was and what the profit before tax was without it and with it."""
    what = f"{_rupees(item)} of {'costs' if item < 0 else 'gains'}"
    return f"{when} includes {what} the company files as exceptional. Before them and tax {_made(before)}, and with them {_made(before + item)}."


def notes(periods: list[dict], name) -> list[str]:
    """For the periods shown (oldest first): a sentence for each of the newest that hold a material item, and what the word means."""
    held = [p for p in periods if p.get("exceptional")]
    if not held:
        return []
    out = [sentence(p["exceptional"], p["before_exceptional"], name(p)) for p in reversed(held[-MENTIONED:])]
    if len(held) > MENTIONED:
        out.append(f"So do {len(held) - MENTIONED} earlier ones shown here.")
    out.append("Exceptional is the company’s own word for something outside its ordinary business, such as a write-down, a closure or a sale. "
               "The figures filed don’t say what it was, and the profit here keeps it in. If a company has them year after year, they aren’t exceptional.")
    return out


def profit_note(one_off: list | None) -> str | None:
    """For a figure worked out from the last four quarters' profit: what is inside it."""
    if not one_off:
        return None
    item, before = one_off
    what = "costs" if item < 0 else "gains"
    return (f"The profit or loss includes {_rupees(item)} of {what} the company files as exceptional, meaning outside its ordinary business. "
            f"Before them and tax {_made(before)}.")


def quarter_name(p: dict) -> str:
    return f"The quarter to {date.fromisoformat(p['period_end']):%B %Y}"


def year_name(p: dict) -> str:
    return f"The year to March {p['fiscal_year']}"
