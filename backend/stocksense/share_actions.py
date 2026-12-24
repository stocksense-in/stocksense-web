"""
What a holder of a share received on each ex-date: extra shares from a split or bonus, a dividend, or
something money can't be put on (rights, a demerger). Practice portfolios use it, so that a bonus isn't
mistaken for a loss: the price falls to match, and the shares have to grow with it.

    python -m stocksense share-actions-export     -> backend/data/share_actions.json   (daily)

    {"as_of": "2026-12-22", "since": "2024-12-22", "symbols": {"CHOICEIN": [
        {"ex_date": "2026-12-18", "shares": 2.0, "dividend": null, "other": null, "subject": "Bonus 1:1"}]}}

`shares` is how many shares each one held becomes. Only ex-dates up to today are written.
"""

from __future__ import annotations

import json
import math
from datetime import date, timedelta
from pathlib import Path

import pandas as pd

from .config import DATA_DIR
from .files import write_atomic

OUTPUT = DATA_DIR / "share_actions.json"
SINCE_DAYS = 730
SERIES = ("EQ", "BE", "BZ", "SM", "ST", "SZ")          # shares; debentures and the like have ex-dates too
SHARE_KINDS = ("split", "bonus", "bonus_split", "consolidation")
OTHER_KINDS = ("rights", "restructuring")


def build(actions: pd.DataFrame, today: date) -> dict:
    """`actions`: symbol, series, ex_date, kind, multiplier, dividend, subject, as in corporate_actions."""
    since = today - timedelta(days=SINCE_DAYS)
    a = actions.assign(ex_date=pd.to_datetime(actions["ex_date"]).dt.date)
    a = a[a["series"].isin(SERIES) & (a["ex_date"] >= since) & (a["ex_date"] <= today)]
    a = a.drop_duplicates(["symbol", "ex_date", "subject"]).sort_values(["symbol", "ex_date", "subject"])
    symbols: dict[str, list[dict]] = {}
    for (symbol, ex), rows in a.groupby(["symbol", "ex_date"], sort=True):
        shares, dividend, other, subjects = 1.0, 0.0, None, []
        for r in rows.itertuples():
            known = r.multiplier is not None and not math.isnan(r.multiplier) and r.multiplier > 0
            paid = r.dividend is not None and not math.isnan(r.dividend) and r.dividend > 0
            if r.kind in SHARE_KINDS and known:
                shares *= r.multiplier
            elif r.kind in SHARE_KINDS + OTHER_KINDS:
                other = r.kind
            elif not paid:
                continue  # an annual meeting, or a dividend without its amount
            if paid:
                dividend += r.dividend
            subjects.append(r.subject)
        if subjects:
            symbols.setdefault(symbol, []).append({
                "ex_date": ex.isoformat(), "shares": round(shares, 6) if shares != 1.0 else None,
                "dividend": round(dividend, 4) or None, "other": other, "subject": "; ".join(subjects),
            })
    return {"source": "NSE corporate actions", "as_of": today.isoformat(), "since": since.isoformat(), "symbols": symbols}


def write(lake, today: date | None = None, output: Path = OUTPUT) -> dict:
    rows = lake.query("select symbol, series, ex_date, kind, multiplier, dividend, subject from corporate_actions")
    doc = build(rows, today or date.today())
    output.parent.mkdir(parents=True, exist_ok=True)
    write_atomic(output, json.dumps(doc, separators=(",", ":"), ensure_ascii=False))
    return doc
