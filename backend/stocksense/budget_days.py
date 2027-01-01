"""
What NIFTY 50 did on past Budget days, for the fold "The Union Budget" under the lesson on taxes.

    python -m stocksense budget-days     # -> frontend/lib/data/budgetDays.json

Run by hand, about a month after a Budget: add its day to BUDGETS first. A day's change is its close against the close of
the session before. Only full Budgets count; the interim ones before an election (2014, 2019, 2024) change little.

Prices shown for learning must be 30 days old (decision 47), so a younger Budget day is left out until it is.
The page says what this can't tell: it is few days, and they say nothing about the next one.
"""

from __future__ import annotations

import json
from datetime import date

import pandas as pd

from .config import REPO_DIR
from .delayed import last_day
from .files import write_atomic
from .lake import Lake

OUTPUT = REPO_DIR / "frontend" / "lib" / "data" / "budgetDays.json"
BIG = 1.0  # a move of more than this many percent, either way

# Every full Budget since our index prices begin (February 2012). The days and their sources: docs/course-sources.md
BUDGETS = (date(2012, 3, 16), date(2013, 2, 28), date(2014, 7, 10), date(2015, 2, 28), date(2016, 2, 29), date(2017, 2, 1),
           date(2018, 2, 1), date(2019, 7, 5), date(2020, 2, 1), date(2021, 2, 1), date(2022, 2, 1), date(2023, 2, 1),
           date(2024, 7, 23), date(2025, 2, 1), date(2026, 2, 1))


def _sum_up(changes: pd.Series) -> dict:
    return {"days": len(changes), "up": int((changes > 0).sum()), "typical": round(float(changes.abs().median()), 1),
            "big": int((changes.abs() > BIG).sum())}


def build(closes: pd.DataFrame, upto: date, budgets: tuple[date, ...] = BUDGETS) -> dict:
    """`closes`: date and close of each session. Nothing after `upto` is used."""
    c = closes.assign(day=pd.to_datetime(closes["date"]).dt.date).dropna(subset=["close"]).drop_duplicates("day").sort_values("day")
    c = c[c["day"] <= upto]
    change = (c.set_index("day")["close"].pct_change() * 100).dropna()
    missing = [d for d in budgets if change.index[0] <= d <= upto and d not in change.index]
    if missing:
        raise ValueError(f"no index price on {missing}: either it wasn't a Budget day or the session is missing from the lake")
    on = change[change.index.isin(budgets)]
    return {"index": "NIFTY 50", "from": change.index[0].isoformat(), "to": change.index[-1].isoformat(),
            "budget": _sum_up(on), "other": _sum_up(change[~change.index.isin(budgets)]),
            "days": [{"day": d.isoformat(), "change": round(float(v), 1)} for d, v in on.items()]}


def write(lake: Lake, output=OUTPUT) -> dict:
    doc = build(lake.query("select date, close from index_prices where index = 'NIFTY_50'"), last_day())
    write_atomic(output, json.dumps(doc, indent=1) + "\n")
    return doc
