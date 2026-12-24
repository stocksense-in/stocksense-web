"""
Did shares do better after their promoters and directors had bought?

    python -m stocksense insider-record           # about a minute; prints the tables of the report

The stock page used to say that insiders buying "is one of the clearer signals of confidence". This checks it
on every share that could be traded, those that later left the exchange included. As in track_record.py, all of
the following was fixed, and committed, before the first return was computed.

Dates      30 June and 31 December, from 31 December 2016 (disclosures are in the lake from November 2015).
Known      disclosures made to the exchange in the year before the date.
Buyers     as the site counts them (events.py): promoters, their group, directors and key managers, on the
           market, in shares, with more rupees bought than sold.
Bought at  the next trading day's close, held a year, dividends put back in. Shares that could be traded, and
           what a share that stopped trading is worth, as in track_record.py.
Compared   each buyer with the average of the shares that weren't bought, in its own fifth by daily turnover:
           insiders buy more in small companies, which do better or worse as a group.
Overlap    a year's holding every half year overlaps, so intervals resample runs of dates (track_record.interval).

"Helped" means: buyers did better on average, the 95% interval is above zero, and they were ahead on at least two
dates in three. The opposite is "hurt". Anything else is "no clear difference".

Also run   the two years of disclosures the site showed then; at least ₹1 crore more bought than sold; a comparison within the
           same third by the past year's return as well, since insiders buy after falls; the middle share instead
           of the average; and shares insiders sold, the same way. None can become the headline.
"""

from __future__ import annotations

import numpy as np
import pandas as pd

from . import events
from . import track_record as T
from .lake import Lake

FIRST = pd.Timestamp("2016-12-31")
KNOWN_DAYS = 365
TWO_YEARS = 730  # what the site looked back over before this study
FIFTHS, THIRDS = 5, 3
CRORE = 1e7


def net_bought(trades: pd.DataFrame, day: pd.Timestamp, days: int = KNOWN_DAYS) -> pd.Series:
    """symbol -> rupees insiders bought less rupees they sold, for every share they traded in the window."""
    t = trades[(trades["day"] <= day) & (trades["day"] > day - pd.Timedelta(days=days))]
    return (t["value"] * t["side"].map({"buy": 1, "sell": -1})).groupby(t["symbol"]).sum()


def gaps(day: pd.DataFrame, picked: pd.Series, cells: list[str], middle: bool = False) -> tuple[float, int]:
    """How far the picked shares' returns were from those of the shares not picked in the same cell, and how many were picked."""
    usual = day[~picked].groupby(cells)["return"].agg("median" if middle else "mean").rename("usual")
    p = day[picked].merge(usual, left_on=cells, right_index=True)
    if len(p) < T.MIN_GROUP:
        return np.nan, len(p)
    return float((p["return"] - p["usual"]).agg("median" if middle else "mean")), len(p)


def shares_on(p: T.Prices, day: pd.Timestamp, broke: set[str]) -> pd.DataFrame:
    """Every share that could be traded: the year that followed, its fifth by turnover and its third by the year before."""
    could = T.tradable(p, day)
    before = p.total.loc[:day].iloc[-250:]
    out = pd.DataFrame({"symbol": could, "return": (T.path(p, could, day, 1, broke).iloc[-1] - 1).reindex(could).to_numpy(),
                        "turnover": p.turnover.loc[:day].iloc[-T.WINDOW:][could].median().to_numpy(),
                        "before": (before.iloc[-1] / before.iloc[0])[could].to_numpy()}).dropna(subset=["return"])
    out["fifth"] = pd.qcut(out["turnover"].rank(method="first"), FIFTHS, labels=False)
    out["third"] = pd.qcut(out["before"].rank(method="first"), THIRDS, labels=False)
    return out


TESTS = {  # name: (days of disclosures, which shares are picked, cells, middle share)
    "Insiders bought": (KNOWN_DAYS, lambda net: net > 0, ["fifth"], False),
    "Also: the site's two years": (TWO_YEARS, lambda net: net > 0, ["fifth"], False),
    "Also: ₹1 crore or more": (KNOWN_DAYS, lambda net: net >= CRORE, ["fifth"], False),
    "Also: same past year too": (KNOWN_DAYS, lambda net: net > 0, ["fifth", "third"], False),
    "Also: the middle share": (KNOWN_DAYS, lambda net: net > 0, ["fifth"], True),
    "Also: insiders sold": (KNOWN_DAYS, lambda net: net < 0, ["fifth"], False),
}


def measure(p: T.Prices, trades: pd.DataFrame, broke: set[str]) -> pd.DataFrame:
    """One row per date and test: the gap and the number of shares picked."""
    rows = []
    for d in [d for d in T.dates_until(p.total.index[-1], 1) if d >= FIRST]:
        day = shares_on(p, d, broke)
        for name, (days, pick, cells, middle) in TESTS.items():
            if d - pd.Timedelta(days=days) < trades["day"].min() - pd.Timedelta(days=31):
                continue
            net = day["symbol"].map(net_bought(trades, d, days))
            gap, n = gaps(day, pick(net), cells, middle)
            rows.append({"date": d, "test": name, "gap": gap, "picked": n, "shares": len(day)})
    return pd.DataFrame(rows)


def load_trades(lake: Lake) -> pd.DataFrame:
    df = lake.query("select coalesce(m.current_symbol, i.symbol) as symbol, i.person_category, i.security_type, i.mode, i.value, i.date "
                    "from insider_trades i left join symbol_map m on m.traded_symbol = i.symbol and i.date >= m.valid_from and i.date < m.until")
    df = df[df["person_category"].isin(events.INSIDERS) & df["mode"].isin(events.SIDES) & df["symbol"].notna()
            & ~df["security_type"].fillna("").str.contains(events.NOT_SHARES)]
    return df.assign(day=pd.to_datetime(df["date"]), side=df["mode"].map(events.SIDES), value=pd.to_numeric(df["value"], errors="coerce"))


def run(lake: Lake) -> str:
    found = measure(T.load_prices(lake), load_trades(lake), T.insolvent(lake))
    out = ["| What | Shares a date | Points over a year | 95% interval | Above zero | Word |", "|---|---|---|---|---|---|"]
    for name in TESTS:
        g = found[(found["test"] == name)].dropna(subset=["gap"]).set_index("date")
        out.append(f"| {name} | {g['picked'].mean():.0f} | {T._words(T.compare(g['gap'], 1))} |")
    main = found[found["test"] == "Insiders bought"]
    out += ["", "| Bought | Shares that could be traded | Insiders had bought | Points |", "|---|---|---|---|"]
    out += [f"| {r.date.date()} | {r.shares} | {r.picked} | {r.gap * 100:+.1f} |" for r in main.itertuples()]
    return "\n".join(out)
