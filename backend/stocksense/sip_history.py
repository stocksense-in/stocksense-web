"""
What monthly SIPs into NIFTY 50 actually returned, from our own index history (Phase 5, teaching).
The goals page plans with one long-run rate; this shows the spread of real outcomes behind it.

    python -m stocksense sip-history        # → backend/data/sip_history.json (weekly)

For every start month and each holding period (3, 5, 7 and 10 years) the same amount goes in on the
first trading day of each month, 12 × years instalments, buying fractional units at that day's close.
The units are valued on the first trading day of the month after the last instalment, exactly the
holding period after the first one. The return is the XIRR of those cash flows: the yearly rate that
makes them net to zero, counting the actual days between them.

The lake has the NIFTY 50 price index, not its total-return index, so the returns leave out
dividends; the file records the index's average dividend yield over the same years for context.

    {"as_of": "2026-12-11", "index": "NIFTY 50", "includes_dividends": false, "dividend_yield": 0.0131,
     "amount": 10000, "fd_rate": 0.07, "first_month": "2012-03", "valued_to": "2026-12-01",
     "periods": [{"years": 3, "months": 36, "invested": 360000, "count": 142,
                  "median_xirr": 0.12, "p10_xirr": 0.01, "p90_xirr": 0.24, "median_value": ...,
                  "worst": {"start": "2013-06", "xirr": -0.02, "value": ...}, "best": {...},
                  "beat_fd": 0.66, "lost": 0.08, "fd_value": ...,
                  "windows": [{"start": "2012-03", "xirr": 0.13, "value": ...}, ...]}, ...]}
"""

from __future__ import annotations

import json
from datetime import date
from pathlib import Path

import numpy as np
import pandas as pd

from .config import DATA_DIR
from .lake import Lake

OUTPUT = DATA_DIR / "sip_history.json"
INDEX, INDEX_LABEL = "NIFTY_50", "NIFTY 50"
PERIODS = (3, 5, 7, 10)  # holding periods, years
AMOUNT = 10_000          # ₹ a month in the file; the page scales it to the reader's amount
FD_RATE = 0.07           # a fixed-deposit-like return to compare with
YEAR_DAYS = 365.0        # XIRR's day count, as in spreadsheets


def xirr(days: list[date], amounts: list[float], tol: float = 1e-10) -> float:
    """
    The yearly rate r at which sum(amount / (1 + r) ** (days since the first / 365)) is zero.
    Money paid in is negative, money taken out positive. Solved by bisection: the flows must have
    both signs, and with every payment before the final value the root is unique.
    """
    if len(days) != len(amounts) or len(days) < 2:
        raise ValueError("xirr needs at least two dated cash flows")
    cash = np.asarray(amounts, dtype=float)
    if not (cash > 0).any() or not (cash < 0).any():
        raise ValueError("xirr needs money both paid in and taken out")
    t = np.array([(d - days[0]).days for d in days], dtype=float) / YEAR_DAYS

    def npv(rate: float) -> float:
        return float(np.sum(cash / (1.0 + rate) ** t))

    lo, hi = -0.9999, 1.0
    f_lo = npv(lo)
    while (npv(hi) > 0) == (f_lo > 0) and hi < 1e6:  # widen until the sign changes
        hi *= 2
    if (npv(hi) > 0) == (f_lo > 0):
        raise ValueError("xirr found no rate between -99.99% and the upper bound")
    for _ in range(300):
        mid = (lo + hi) / 2
        f_mid = npv(mid)
        if (f_mid > 0) == (f_lo > 0):
            lo, f_lo = mid, f_mid
        else:
            hi = mid
        if hi - lo < tol:
            break
    return (lo + hi) / 2


def first_days(closes: pd.DataFrame) -> pd.DataFrame:
    """
    month ("2012-03"), date and close of each month's first trading day. The series' first month is
    dropped: we can't tell whether its first trading day is in the data (NIFTY 50 starts 21 Feb 2012).
    """
    df = closes.dropna(subset=["close"]).copy()
    df["date"] = pd.to_datetime(df["date"])
    df = df.sort_values("date")
    df["month"] = df["date"].dt.to_period("M")
    first = df.groupby("month", sort=True).first().reset_index().iloc[1:]
    return pd.DataFrame({"month": first["month"].astype(str), "date": first["date"].dt.date,
                         "close": first["close"].astype(float)}).reset_index(drop=True)


def simulate(months: pd.DataFrame, start: int, n: int, amount: float = AMOUNT) -> dict:
    """One SIP: `amount` on each of the n first-trading-days from row `start`, valued at row start + n."""
    buys = months.iloc[start:start + n]
    end = months.iloc[start + n]
    units = float((amount / buys["close"]).sum())
    value = units * float(end["close"])
    rate = xirr(list(buys["date"]) + [end["date"]], [-amount] * n + [value])
    return {"start": months.iloc[start]["month"], "xirr": round(rate, 4), "value": round(value)}


def fd_value(n: int, amount: float = AMOUNT, rate: float = FD_RATE) -> float:
    """The same n monthly payments, each compounding at `rate` a year until a month after the last."""
    return sum(amount * (1 + rate) ** ((n - k) / 12) for k in range(n))


def summarise(windows: list[dict], years: int, amount: float = AMOUNT) -> dict:
    n = 12 * years
    invested = amount * n
    rates = np.array([w["xirr"] for w in windows])
    values = np.array([w["value"] for w in windows])
    worst = min(windows, key=lambda w: w["xirr"])
    best = max(windows, key=lambda w: w["xirr"])
    return {
        "years": years, "months": n, "invested": round(invested), "count": len(windows),
        "median_xirr": round(float(np.median(rates)), 4),
        "p10_xirr": round(float(np.percentile(rates, 10)), 4),
        "p90_xirr": round(float(np.percentile(rates, 90)), 4),
        "median_value": round(float(np.median(values))),
        "p10_value": round(float(np.percentile(values, 10))),
        "p90_value": round(float(np.percentile(values, 90))),
        "worst": worst, "best": best,
        "beat_fd": round(float((rates > FD_RATE).mean()), 4),
        "lost": round(float((values < invested).mean()), 4),
        "fd_value": round(fd_value(n, amount)),
        "windows": windows,
    }


def build(closes: pd.DataFrame, periods: tuple[int, ...] = PERIODS, amount: float = AMOUNT) -> dict:
    """The SIP-history document from the index's daily date, close (and div_yield) rows."""
    months = first_days(closes)
    out = {"as_of": None, "index": INDEX_LABEL, "includes_dividends": False, "dividend_yield": None,
           "amount": amount, "fd_rate": FD_RATE, "first_month": None, "valued_to": None, "periods": []}
    if months.empty:
        return out
    out["as_of"] = pd.to_datetime(closes["date"]).max().date().isoformat()
    out["first_month"] = months.iloc[0]["month"]
    out["valued_to"] = months.iloc[-1]["date"].isoformat()
    if "div_yield" in closes and closes["div_yield"].notna().any():
        out["dividend_yield"] = round(float(closes["div_yield"].mean()) / 100, 4)
    for years in periods:
        n = 12 * years
        windows = [simulate(months, s, n, amount) for s in range(len(months) - n)]
        if windows:
            out["periods"].append(summarise(windows, years, amount))
    return out


def closes(lake: Lake, index: str = INDEX) -> pd.DataFrame:
    return lake.query("select date, close, div_yield from index_prices where index = ? order by date", [index])


def write(lake: Lake, output: Path | None = None) -> dict:
    output = output or OUTPUT
    doc = build(closes(lake))
    output.parent.mkdir(parents=True, exist_ok=True)
    tmp = output.with_suffix(".tmp")
    tmp.write_text(json.dumps(doc, separators=(",", ":")), encoding="utf-8")
    tmp.replace(output)
    return doc
