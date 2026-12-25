"""
What happened to past IPOs: on the first day, and after 6 months, 1 year and 3 years, against NIFTY 500
over the same dates. For the IPO page, so "40% listing gain, sure" can be held against the record.

    python -m stocksense ipo-record         # → backend/data/ipo_record.json (daily)

The list is NSE's own list of past issues (`ipo_issues`), which keeps companies that later stopped trading;
prices are the exchange's daily files (`eod_adjusted`), which keep them too. Four things have to be put right, or
the figures come out wrong:

  • When a company moves from the SME board to the main board, NSE overwrites its listing date and issue price with
    the day of the move and that day's price. So the first day is the first day it traded after the issue closed,
    and the price is the top of the price band unless the listing date agrees and the price is inside the band.
  • A few rows carry the symbol of a later partly paid or rights line ("OLAPP"). The share itself is then the only
    new symbol on that board that began trading in the days after the issue closed and starts with the same letters.
  • Follow-on offers and withdrawn issues are in the list. They are not new listings, and are left out.
  • NSE's feed of splits and bonuses leaves out the SME board, so about a hundred of them look like crashes of 50% to
    95%. A share there can't close more than 20% below its last close, so a bigger drop is one, and is undone by the
    nearest usual ratio. That can be out by some per cent, never by half.

Two people are followed. `allotted` paid the issue price; the index is taken from the day the issue closed.
`bought` paid the first day's close, as most people who get no shares would; the index is taken from that day.
A share that stopped trading keeps its last price, and is counted in `stopped`: that flatters it, as nobody
can sell at that price now. Returns are prices only, adjusted for splits and bonuses; dividends are left out on both
sides. Only issues on NSE are here: SME issues on BSE's board are not.
"""

from __future__ import annotations

import json
import re
from collections import defaultdict
from datetime import date
from pathlib import Path

import numpy as np
import pandas as pd

from .config import DATA_DIR
from .lake import Lake, write_atomic

OUTPUT = DATA_DIR / "ipo_record.json"
SINCE = pd.Timestamp("2016-01-01")   # NSE's list has nearly no main board issues before this
INDEX, INDEX_NAME = "NIFTY_500", "NIFTY 500"
SERIES = ("EQ", "BE", "BZ", "SM", "ST", "SZ")
HORIZONS = {"6m": pd.DateOffset(months=6), "1y": pd.DateOffset(years=1), "3y": pd.DateOffset(years=3)}
MAX_WAIT = 45        # days from an issue's close to its first trade; later than that, it was listed somewhere else first
STOPPED_DAYS = 30    # no trade for this long before a date, and none since: it had stopped trading
EDGES = (-0.5, -0.2, 0.0, 0.2, 0.4, 1.0)   # the bands of the chart; a return of exactly 0 counts as not below the price
RECENT_DAYS = 370    # single issues are listed for this long, for the page's table
FEWEST = 10          # fewer issues than this say nothing about a year
_NOT_NEW = re.compile(r"\bFPO\b|follow.?on|withdraw|postponed|rights", re.I)
_OTHER_LINE = re.compile(r"(?:PP\d?|-RE\d?)$")
SME_SERIES = ("SM", "ST", "SZ")
LIMIT = 0.79         # an SME share can't close below 80% of its last close (and a paisa of rounding)
RATIOS = np.array([1.2, 1.25, 4 / 3, 1.5, 5 / 3, 1.75, 2, 2.5, 3, 4, 5, 6, 7.5, 8, 10, 11, 12, 15, 16, 20, 25, 30, 40, 50, 100])


# ── finding each issue's share ───────────────────────────────────────────────


def first_trades(issues: pd.DataFrame, spans: pd.DataFrame) -> tuple[pd.DataFrame, dict[str, int]]:
    """Each new listing with the symbol and day it first traded under, and why the others are left out.
    `spans` has a row per (traded_symbol, symbol, isin) with the first and last day it traded, and its first series."""
    left: dict[str, int] = defaultdict(int)
    start = spans.sort_values("first").drop_duplicates("traded_symbol").set_index("traded_symbol")
    first, on_sme = start["first"], start["series"].isin(SME_SERIES)
    known = set(issues["symbol"])
    rows, seen = [], set()
    for r in issues.sort_values("opens").itertuples():
        if _NOT_NEW.search(r.company):
            left["not a new listing"] += 1
            continue
        if pd.isna(r.closes):
            left["no dates"] += 1
            continue
        until = r.closes + pd.Timedelta(days=MAX_WAIT)
        symbol, day = r.symbol, first.get(r.symbol)
        if day is not None and day <= r.closes and not _OTHER_LINE.search(symbol):
            left["not a new listing"] += 1   # traded before the issue closed
            continue
        if day is None or day > until:
            new = first[(first > r.closes) & (first <= until)]
            same = r.symbol[:max(2, min(3, len(r.symbol) - 1))]
            near = [s for s in new.index if s.startswith(same) and on_sme[s] == (r.board == "sme")
                    and not _OTHER_LINE.search(s) and s not in known]
            if len(near) != 1:
                left["not traded yet" if until > start["last"].max() else "never traded on NSE, or traded elsewhere first"] += 1
                continue
            symbol, day = near[0], first[near[0]]
        if symbol in seen:
            continue
        seen.add(symbol)
        agrees = pd.notna(r.listing) and abs((day - r.listing).days) <= 5
        in_band = pd.notna(r.issue_price) and pd.notna(r.price_low) and 0.99 * r.price_low <= r.issue_price <= 1.01 * r.price_high
        price = r.issue_price if agrees and (in_band or pd.isna(r.price_high)) else r.price_high
        if not price or pd.isna(price):
            left["no price"] += 1
            continue
        rows.append({"symbol": symbol, "listed_as": r.symbol, "name": r.company, "board": r.board, "closes": r.closes,
                     "listed": day, "price": float(price)})
    return pd.DataFrame(rows), dict(left)


def numbered(spans: pd.DataFrame) -> tuple[np.ndarray, np.ndarray]:
    """The ISIN and the symbol of each row as numbers, which `lines_of` can compare quickly."""
    return tuple(pd.factorize(spans[c], use_na_sentinel=False)[0] for c in ("isin", "symbol"))


def lines_of(symbol: str, day: pd.Timestamp, spans: pd.DataFrame, codes: tuple | None = None) -> pd.DataFrame:
    """Every (symbol, isin) the same share has traded under since: a new name keeps the ISIN, a split keeps the symbol.
    `codes`: numbered(spans), from a caller that asks for many."""
    codes = codes or numbered(spans)
    later = (spans["last"] >= day).to_numpy()
    mine = later & (spans["traded_symbol"] == symbol).to_numpy()
    while True:
        more = np.zeros(len(spans), dtype=bool)
        for code in codes:
            more |= np.isin(code, code[mine])
        more &= later
        if more.sum() == mine.sum():
            return spans[more]
        mine = more


def joined(prices: pd.DataFrame) -> pd.Series:
    """One adjusted price series from rows that may change symbol on the way. Each symbol's prices are adjusted for its
    own later splits only, so the part before a change is put on the scale of the part after it. Splits and bonuses on
    the SME board aren't adjusted for at all in the lake, and are found by the drop."""
    p = prices.sort_values(["date", "turnover"]).drop_duplicates("date", keep="last").set_index("date")
    close = p["close"].astype(float).copy()
    changes = np.flatnonzero((p["symbol"] != p["symbol"].shift()).to_numpy())[1:]
    for at in reversed(changes):
        old, new = p.iloc[at - 1], p.iloc[at]
        scale = (old["close_traded"] / close.iloc[at - 1]) * (close.iloc[at] / new["close_traded"])
        close.iloc[:at] *= scale
    sme = p["series"].isin(SME_SERIES).to_numpy()
    value = close.to_numpy().copy()
    for at in np.flatnonzero(value[1:] < LIMIT * value[:-1]) + 1:
        if sme[at] and sme[at - 1]:
            value[:at] /= split_ratio(value[at] / value[at - 1])
    return pd.Series(value, index=close.index)


def split_ratio(drop: float) -> float:
    """How many shares one became, from the close after over the close before: the usual ratio that leaves the smallest move."""
    return float(RATIOS[np.abs(np.log(RATIOS * drop)).argmin()])


# ── what each one returned ───────────────────────────────────────────────────


def outcome(issue, close: pd.Series, traded_first: float, index: pd.Series, until: pd.Timestamp) -> dict:
    """The first day, then each horizon that has passed: what both buyers made, and the index over the same dates."""
    day_one = traded_first / issue.price - 1
    out = {"day_one": day_one, "gone": bool(close.index[-1] < until - pd.Timedelta(days=STOPPED_DAYS)), "last_close": float(close.iloc[-1]), "last_day": close.index[-1]}
    for name, offset in HORIZONS.items():
        end = issue.listed + offset
        if end > until:
            continue
        since = float(close[:end].iloc[-1] / close.iloc[0] - 1)
        out[name] = {"bought": since, "allotted": (1 + since) * (1 + day_one) - 1,
                     "bought_index": float(index[:end].iloc[-1] / index[:issue.listed].iloc[-1] - 1),
                     "allotted_index": float(index[:end].iloc[-1] / index[:issue.closes].iloc[-1] - 1),
                     "stopped": bool(close.index[-1] < end - pd.Timedelta(days=STOPPED_DAYS))}
    return out


def spread(values: list[float]) -> dict:
    v = np.array(values, dtype=float)
    q = {f"p{p}": round(float(np.percentile(v, p)), 3) for p in (10, 25, 50, 75, 90)}
    bands = np.bincount(np.searchsorted(EDGES, v, side="right"), minlength=len(EDGES) + 1)
    return {"n": len(v), **q, "mean": round(float(v.mean()), 3), "below": int((v < 0).sum()), "bands": [int(b) for b in bands]}


def against(values: list[float], index: list[float]) -> dict:
    return {**spread(values), "index_p50": round(float(np.median(index)), 3),
            "behind": int(sum(v < i for v, i in zip(values, index)))}


def board_record(rows: list[dict]) -> dict:
    out = {"issues": len(rows), "first": min(r["listed"] for r in rows).date().isoformat(),
           "last": max(r["listed"] for r in rows).date().isoformat(), "gone": sum(r["gone"] for r in rows),
           "day_one": spread([r["day_one"] for r in rows]), "after": {}}
    for name in HORIZONS:
        have = [r[name] for r in rows if name in r]
        if len(have) >= FEWEST:
            out["after"][name] = {"stopped": sum(h["stopped"] for h in have),
                                  **{who: against([h[who] for h in have], [h[f"{who}_index"] for h in have]) for who in ("allotted", "bought")}}
    years = defaultdict(list)
    for r in rows:
        years[r["listed"].year].append(r)
    out["years"] = [{"year": y, "n": len(rs), "p50": round(float(np.median([r["day_one"] for r in rs])), 3),
                     "below": sum(r["day_one"] < 0 for r in rs), "over40": sum(r["day_one"] >= 0.4 for r in rs)}
                    for y, rs in sorted(years.items()) if len(rs) >= FEWEST]
    return out


# ── reading the lake and writing the file ────────────────────────────────────


def rows_from(lake: Lake) -> tuple[list[dict], dict[str, int], pd.Timestamp]:
    kinds = ", ".join(f"'{s}'" for s in SERIES)
    issues = lake.query("select symbol, company, board, opens, closes, listing, price_low, price_high, issue_price from ipo_issues")
    for c in ("opens", "closes", "listing"):
        issues[c] = pd.to_datetime(issues[c])
    spans = lake.query(f"select traded_symbol, symbol, isin, min(date) as first, max(date) as last, min_by(series, date) as series from eod_adjusted "
                       f"where series in ({kinds}) group by all")
    for c in ("first", "last"):
        spans[c] = pd.to_datetime(spans[c])
    index = lake.query("select date, close from index_prices where index = ? order by date", [INDEX])
    index = index.assign(date=pd.to_datetime(index["date"])).set_index("date")["close"]
    until = spans["last"].max()
    found, left = first_trades(issues[issues["closes"].between(SINCE, until, inclusive="left")], spans)

    codes = numbered(spans)
    lines = [lines_of(r.symbol, r.listed, spans, codes).assign(ipo=r.symbol, listed=r.listed)[["ipo", "listed", "traded_symbol", "isin"]]
             for r in found.itertuples()]
    wanted = pd.concat(lines, ignore_index=True).drop_duplicates()
    prices = lake.query(f"select w.ipo, e.date, e.symbol, e.series, e.close, e.close_traded, e.turnover from eod_adjusted e join wanted w "
                        f"on e.traded_symbol = w.traded_symbol and e.isin = w.isin and e.date >= w.listed "
                        f"where e.series in ({kinds})", frames={"wanted": wanted})
    prices["date"] = pd.to_datetime(prices["date"])
    by_ipo = dict(list(prices.groupby("ipo")))
    rows = []
    for r in found.itertuples():
        mine = by_ipo[r.symbol]
        close = joined(mine)
        first = float(mine.loc[mine["date"] == close.index[0], "close_traded"].iloc[0])
        rows.append({**r._asdict(), **outcome(r, close, first, index, until), "current": mine.sort_values("date")["symbol"].iloc[-1]})
    return rows, left, until


def build(lake: Lake) -> dict:
    rows, left, until = rows_from(lake)
    recent = [r for r in rows if r["listed"] >= until - pd.Timedelta(days=RECENT_DAYS)]
    return {
        "as_of": until.date().isoformat(), "index": INDEX_NAME, "includes_dividends": False, "bands": list(EDGES),
        "left_out": left,
        "boards": {b: board_record([r for r in rows if r["board"] == b]) for b in ("mainboard", "sme") if any(r["board"] == b for r in rows)},
        # symbol: [first day it traded, first day's return %, last close, day of that close]
        "recent": {r["listed_as"]: [r["listed"].date().isoformat(), round(100 * r["day_one"], 1), round(r["last_close"], 2),
                                    r["last_day"].date().isoformat()] for r in sorted(recent, key=lambda r: r["listed"], reverse=True)},
    }


def write(lake: Lake, output: Path | None = None) -> dict:
    doc = build(lake)
    write_atomic(output or OUTPUT, json.dumps(doc, separators=(",", ":"), ensure_ascii=False).encode("utf-8"))
    return doc


def summary(doc: dict) -> str:
    parts = []
    for board, b in doc["boards"].items():
        year = b["after"].get("1y", {}).get("allotted")
        parts.append(f"{board}: {b['issues']} issues, first day median {b['day_one']['p50']:+.1%}"
                     + (f", a year on {year['p50']:+.1%} with {year['behind']} of {year['n']} behind the index" if year else ""))
    return "; ".join(parts) + f"; left out {doc['left_out']}; as of {date.fromisoformat(doc['as_of']):%d %b %Y}"
