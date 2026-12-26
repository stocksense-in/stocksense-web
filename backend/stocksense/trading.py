"""
What a tip leaves out about a share: how much of it is traded, how far it has already moved beside the
market, its worst fall, and how often shares traded about as much rose by a given amount in a given time.
Written to backend/data/trading.json, which the API serves at /stocks/{symbol}/trading.

    python -m stocksense trading-export     -> backend/data/trading.json   (daily)

All of it comes from the bhavcopy prices with splits, bonuses, rights and demergers adjusted (eod_adjusted).

**Traded value** is in rupees. A typical day is the median of the last 60 sessions, counting days without a trade
as zero, so one block deal doesn't make a quiet share look busy.

**How often did shares rise that much?** From every month-end since 2011, every main-board share that was trading,
grouped by how much it was traded in the 60 sessions before (its rank that day). Market value isn't in the
lake for past dates, and using today's would pick the winners; traded value is known for every day. Companies that
were later delisted, merged or suspended are in, at their last price. Two counts per rise: closed that high at the
end of the period, and closed that high on any day in it.

Left out, because they would invent rises: shares under ₹1, where one 5 paise step is 5% or more; and days when the
adjusted price jumps by over 60% or falls by over 60%, which NSE's price bands don't allow (an unrecorded
consolidation, or a return after years of suspension). A share is followed only up to such a day.
"""

from __future__ import annotations

import json
from datetime import date
from pathlib import Path

import numpy as np
import pandas as pd

from .config import DATA_DIR
from .eod import breaks_by_share
from .lake import Lake, write_atomic

OUTPUT = DATA_DIR / "trading.json"
MAIN = ("EQ", "BE", "BZ")
SME = ("SM", "ST", "SZ")          # only to know when a share first traded: companies move from there to the main board
TYPICAL_SESSIONS = 60
RECENT_SESSIONS = 5
ACTIVE_DAYS = 30                  # traded in the last month, as in charts.py
FALL_YEARS = 5
MARKET = "NIFTY_500"
MOVES = {"1m": pd.DateOffset(months=1), "3m": pd.DateOffset(months=3), "1y": pd.DateOffset(years=1)}
STALE_DAYS = 10                   # a price older than this isn't the price "a month ago"

STUDY_SINCE = date(2011, 1, 1)
MIN_HISTORY = 20                  # sessions since its first trade before a share is counted
MIN_PRICE = 1.0
JUMP_UP, JUMP_DOWN = 1.6, 0.4
HORIZONS = {"1w": pd.DateOffset(days=7), "1m": pd.DateOffset(months=1), "3m": pd.DateOffset(months=3), "6m": pd.DateOffset(months=6),
            "1y": pd.DateOffset(years=1), "2y": pd.DateOffset(years=2), "3y": pd.DateOffset(years=3)}
GAINS = (*range(5, 101, 5), 125, 150, 175, 200, 250, 300, 400, 500, 900)   # % rises counted
GROUPS = ((1, 100), (101, 250), (251, 500), (501, 1000), (1001, None))     # rank by traded value


def group_of(rank: int) -> int:
    return next(i for i, (_, last) in enumerate(GROUPS) if last is None or rank <= last)


def breaks(close: pd.DataFrame) -> np.ndarray:
    """Days on which a price moved further than the exchange lets it: the history before can't be compared."""
    before = close.ffill().shift(1).to_numpy()
    with np.errstate(invalid="ignore", divide="ignore"):
        ratio = close.to_numpy() / before
        return ((ratio > JUMP_UP) | (ratio < JUMP_DOWN)) & (before >= MIN_PRICE)


def all_breaks(close: pd.DataFrame, known: dict[str, list[pd.Timestamp]] | None) -> np.ndarray:
    """`breaks`, and the smaller moves nothing on record explains (`known`, from eod.py's price_breaks)."""
    cut = breaks(close)
    for symbol, days in (known or {}).items():
        if symbol in close.columns:
            cut[np.searchsorted(close.index, [d for d in days if close.index[0] < d <= close.index[-1]]), close.columns.get_loc(symbol)] = True
    return cut


def split_at_breaks(close: pd.DataFrame, traded: pd.DataFrame, known: dict[str, list[pd.Timestamp]] | None = None) -> tuple[pd.DataFrame, pd.DataFrame]:
    """The same history with each share cut into separate columns at its breaks."""
    cut, prices, sums = all_breaks(close, known), close.to_numpy(), traded.to_numpy()
    names, parts = [], []
    for j, symbol in enumerate(close.columns):
        edges = [0, *np.flatnonzero(cut[:, j]), len(close)]
        for k, (a, b) in enumerate(zip(edges[:-1], edges[1:])):
            names.append((symbol, k))
            parts.append((j, a, b))
    c, t = np.full((len(close), len(parts)), np.nan), np.zeros((len(close), len(parts)))
    for n, (j, a, b) in enumerate(parts):
        c[a:b, n], t[a:b, n] = prices[a:b, j], sums[a:b, j]
    columns = pd.MultiIndex.from_tuples(names)
    return pd.DataFrame(c, index=close.index, columns=columns), pd.DataFrame(t, index=close.index, columns=columns)


def study(close: pd.DataFrame, traded: pd.DataFrame, since: date = STUDY_SINCE, known: dict[str, list[pd.Timestamp]] | None = None) -> dict:
    """
    How often shares rose by each of GAINS over each of HORIZONS, by traded-value group.
    `close` and `traded` (₹ a day) are date × symbol; no trade is NaN and 0.
    """
    close, traded = split_at_breaks(close, traded, known)
    days, n = close.index, len(close)
    C, T = close.to_numpy(), traded.to_numpy()
    F = close.ffill().to_numpy()
    seen = ~np.isnan(C)
    first = np.where(seen.any(0), seen.argmax(0), n)
    last = np.maximum.accumulate(np.where(seen, np.arange(n)[:, None], -1), axis=0)
    ends = pd.Series(np.arange(n), index=days).groupby(days.to_period("M")).max().to_numpy()
    starts = [i for i in ends if i >= TYPICAL_SESSIONS and days[i].date() >= since]
    rises = np.array(GAINS) / 100
    tally = {(g, h): {"cases": 0, "closed": np.zeros(len(GAINS)), "touched": np.zeros(len(GAINS)), "lower": 0, "halved": 0, "stopped": 0}
             for g in range(len(GROUPS)) for h in HORIZONS}
    for i in starts:
        usable = np.flatnonzero((first <= i - MIN_HISTORY) & (last[i] > i - RECENT_SESSIONS) & (F[i] >= MIN_PRICE))
        typical = np.median(T[i - TYPICAL_SESSIONS + 1:i + 1][:, usable], axis=0)
        order = usable[np.argsort(-typical, kind="stable")]
        for h, length in HORIZONS.items():
            end = days[i] + length
            if end > days[-1]:
                continue
            e = days.searchsorted(end, side="right") - 1
            start = F[i, order]
            top = np.fmax.reduce(np.vstack([C[i + 1:e + 1][:, order], start[None]]), axis=0) / start - 1
            close_at_end = F[e, order] / start - 1
            stopped = last[e, order] < e - MIN_HISTORY
            for g, (lo, hi) in enumerate(GROUPS):
                part, t = slice(lo - 1, hi), tally[g, h]
                a, b = close_at_end[part], top[part]
                t["cases"] += len(a)
                t["closed"] += (a[:, None] >= rises - 1e-9).sum(0)
                t["touched"] += (b[:, None] >= rises - 1e-9).sum(0)
                t["lower"] += int((a < 0).sum())
                t["halved"] += int((a <= -0.5).sum())
                t["stopped"] += int(stopped[part].sum())
    def pct(v, cases):
        return round(float(v) / cases * 100, 2)
    return {"since": days[starts[0]].date().isoformat() if starts else None, "gains": list(GAINS), "groups": [
        {"from": lo, "to": hi, "periods": {
            h: {"cases": t["cases"], "closed": [pct(v, t["cases"]) for v in t["closed"]], "touched": [pct(v, t["cases"]) for v in t["touched"]],
                "lower": pct(t["lower"], t["cases"]), "halved": pct(t["halved"], t["cases"]), "stopped": pct(t["stopped"], t["cases"])}
            for h in HORIZONS if (t := tally[g, h])["cases"]}}
        for g, (lo, hi) in enumerate(GROUPS)]}


def _on(prices: pd.Series, day: pd.Timestamp) -> float | None:
    """The last price on or before `day`, unless it is too old to stand for it."""
    at = prices.index.searchsorted(day, side="right") - 1
    return None if at < 0 or (day - prices.index[at]).days > STALE_DAYS else float(prices.iat[at])


def moves(prices: pd.Series, market: pd.Series) -> dict:
    """The share's and the market's move, in %, over each of MOVES to the share's last day."""
    now, out = prices.index[-1], {}
    m_now = _on(market, now)
    for name, length in MOVES.items():
        then, m_then = _on(prices, now - length), _on(market, now - length)
        out[name] = None if then is None else {
            "pct": round((prices.iloc[-1] / then - 1) * 100, 1),
            "market_pct": round((m_now / m_then - 1) * 100, 1) if m_now and m_then else None}
    return out


def worst_fall(prices: pd.Series) -> dict | None:
    """The deepest fall from a high to a later low, by closing prices, and when it was back at that high."""
    value, days = prices.to_numpy(dtype=float), prices.index
    if not len(value):
        return None
    depth = value / np.maximum.accumulate(value) - 1
    low = int(depth.argmin())
    if depth[low] >= 0:
        return None
    top = int(value[:low + 1].argmax())
    back = low + np.flatnonzero(value[low:] >= value[top])
    return {"pct": round(float(depth[low]) * 100, 1), "high_date": days[top].date().isoformat(), "low_date": days[low].date().isoformat(),
            "back_date": days[back[0]].date().isoformat() if len(back) else None}


def company(rows: pd.DataFrame, sessions: pd.DatetimeIndex, market: pd.Series, first_day: pd.Timestamp) -> dict:
    """One share's figures. `rows` is its days (index), with close, high, low, traded and series, since its last break."""
    window = sessions[sessions.searchsorted(first_day):][-TYPICAL_SESSIONS:]
    at = rows.index.get_indexer(window)
    traded = np.nan_to_num(np.where(at >= 0, rows["traded"].to_numpy(dtype=float)[at], 0.0))
    here = at[traded > 0]
    prices = rows["close"]
    return {
        "last_day": rows.index[-1].date().isoformat(), "series": rows["series"].iloc[-1],
        "typical": round(float(np.median(traded))), "recent": round(float(np.median(traded[-RECENT_SESSIONS:]))),
        "sessions": len(window), "days_traded": len(here), "one_price_days": int((rows["high"].to_numpy()[here] <= rows["low"].to_numpy()[here]).sum()),
        "moves": moves(prices, market),
        "fall": worst_fall(prices[prices.index > prices.index[-1] - pd.DateOffset(years=FALL_YEARS)]),
    }


def daily(lake: Lake, series: tuple[str, ...] = MAIN) -> pd.DataFrame:
    """A row a day for each share in these series: funds' units and rights entitlements out, the busiest series when it traded in two."""
    wanted = ", ".join(f"'{s}'" for s in series)
    rows = lake.query(f"""
        select date, symbol, close, close_traded, high, low, series, sum(turnover) over (partition by symbol, date) as traded
        from eod_adjusted where series in ({wanted}) and close > 0 and (isin is null or isin not like 'INF%') and symbol not like '%-RE%'
        qualify row_number() over (partition by symbol, date order by turnover desc nulls last) = 1
        order by symbol, date""")
    rows["date"] = pd.to_datetime(rows["date"])
    return rows


def build(rows: pd.DataFrame, market: pd.Series, first_days: dict[str, pd.Timestamp], since: date = STUDY_SINCE,
          known: dict[str, list[pd.Timestamp]] | None = None) -> dict:
    """The document from daily rows, NIFTY 500 closes and the day each share first traded on any NSE board."""
    day, days = pd.factorize(rows["date"], sort=True)
    share, symbols = pd.factorize(rows["symbol"], sort=True)
    close, traded = np.full((len(days), len(symbols)), np.nan), np.zeros((len(days), len(symbols)))
    close[day, share], traded[day, share] = rows["close"], rows["traded"].fillna(0.0)
    close, traded = (pd.DataFrame(v, index=pd.DatetimeIndex(days), columns=symbols) for v in (close, traded))
    sessions, as_of = close.index, close.index[-1]
    cut = pd.DataFrame(all_breaks(close, known), index=sessions, columns=close.columns)
    companies = {}
    for symbol, own in rows.set_index("date").groupby("symbol", sort=True):
        if (as_of - own.index[-1]).days > ACTIVE_DAYS:
            continue
        broken = cut.index[cut[symbol]]
        first = first_days.get(symbol, own.index[0])
        entry = company(own[own.index >= broken[-1]] if len(broken) else own, sessions, market, first)
        # the price files begin on the lake's first day, which says nothing about when the company was listed
        entry["first_day"] = first.date().isoformat() if first > sessions[0] else None
        companies[symbol] = entry
    for rank, symbol in enumerate(sorted(companies, key=lambda s: -companies[s]["typical"]), start=1):
        companies[symbol]["group"] = group_of(rank)
    return {"source": "NSE end-of-day prices, adjusted for splits, bonuses, rights and demergers", "as_of": as_of.date().isoformat(),
            "study": study(close, traded, since, known), "companies": companies}


def write(lake: Lake, output: Path = OUTPUT) -> dict:
    boards = ", ".join(f"'{s}'" for s in MAIN + SME)
    first = lake.query(f"select symbol, min(date) as d from eod_adjusted where series in ({boards}) group by symbol")
    index = lake.query("select date, close from index_prices where index = ? order by date", [MARKET])
    market = pd.Series(index["close"].to_numpy(), index=pd.to_datetime(index["date"]))
    doc = build(daily(lake), market, dict(zip(first["symbol"], pd.to_datetime(first["d"]))), known=breaks_by_share(lake))
    output.parent.mkdir(parents=True, exist_ok=True)
    write_atomic(output, json.dumps(doc, separators=(",", ":")))
    return doc


def has(doc: dict | None, symbol: str) -> bool:
    return symbol.upper() in ((doc or {}).get("companies") or {})


def for_company(doc: dict | None, symbol: str) -> dict | None:
    """One company's figures with its group's study, as the API answers."""
    entry = ((doc or {}).get("companies") or {}).get(symbol.upper())
    if entry is None:
        return None
    study_doc = doc["study"]
    group = study_doc["groups"][entry["group"]]
    figures = {k: v for k, v in entry.items() if k != "group"}
    return {"symbol": symbol.upper(), "source": doc["source"], "as_of": doc["as_of"], **figures,
            # a share is counted in the study only once it has traded for MIN_HISTORY sessions
            "alike": {"since": study_doc["since"], "gains": study_doc["gains"], **group} if entry["sessions"] >= MIN_HISTORY else None}
