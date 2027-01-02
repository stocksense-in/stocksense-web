"""
Exchange-traded funds (ETFs) on NSE: funds whose units are bought and sold like a share. NSE's daily price files say
what a unit traded at and how much was traded; AMFI's NAVs say what a unit holds. Written to backend/data/etfs.json,
which the API serves at /etfs.

    python -m stocksense etf-export     -> backend/data/etfs.json   (daily, after the NAVs)

Each ETF on NSE is matched to its AMFI scheme by ISIN. Symbols that shared an ISIN are the same units: SBI's gold ETF
traded as SETFGOLD until October 2026 and as SBIGOLD since, which NSE's list of changed symbols doesn't say.

    gap         market price over NAV, %: only a close and a NAV of the same date are compared. AMFI publishes in the
                evening, so the newest gap is often a day older than the newest price. Over the last year it is checked
                on every day we hold NAVs for: one a week, every day for the newest weeks
    traded      rupees traded on a typical day (the median of the last 60 sessions, days without a trade counting as
                zero), and on how many of them less than QUIET was traded
    returns     from the NAV, so they are what the fund earned; `price_1y` is what the market price did over the same dates
    stretches   the worst and best 52 weeks, and the worst fall, from weekly NAVs since December 2016 at most
    alike       the same year for every ETF that follows the same index, where there are at least ALIKE

Units are split now and then (₹4,000 gold units became ₹40 ones). The price history is already adjusted (eod.py); the
NAVs are put on the same footing here. Price and NAV can change over on different days, so gaps within SPLIT_DAYS of a
split are left out. NSE's feed has no payouts of ETFs, so none are in the returns: an ETF that pays out all it earns
(`pays_out`) has a NAV that stands still, and gets no returns. What an ETF charges isn't known (AMFI's permission is
pending), and how far it lags its index can't be measured: we hold index levels without dividends only.

A NAV later than the newest price isn't used, so with delayed prices (delayed.py) the NAVs are as old as the prices.
"""

from __future__ import annotations

import json
import re
from pathlib import Path

import numpy as np
import pandas as pd

from .config import DATA_DIR
from .files import write_atomic
from .log import get_logger
from .mf import max_drawdown, point_return, weekly

log = get_logger(__name__)

OUTPUT = DATA_DIR / "etfs.json"
SERIES = ("EQ", "BE", "BZ")      # closed-ended fund units trade in series MF and SF: they aren't ETFs
ACTIVE_DAYS = 30                 # not traded for longer: closed, or as good as
CLOSED_YEARS = 3                 # how long a closed ETF is still named
NAV_DAYS = 10                    # an older NAV says nothing about today
SPLIT_DAYS = 7
SPLIT_NEAR = 30                  # a NAV may change over this many days after the price at most
SESSIONS = 60
QUIET = 100_000                  # rupees
WIDE = 2.0                       # a gap of 2% or more is counted as wide
ALIKE = 3
FLAT = 0.005                     # an overnight fund whose NAV moved less than this in a year pays out what it earns
YEAR_WEEKS = 52
BY_HAND = {"INF179KC1KT4": 154504}  # HDFC Nifty Metal ETF: AMFI's files give no ISIN for it. The price stood within 1% of this scheme's NAV

KINDS = ("shares", "gold", "silver", "bonds", "cash", "foreign", "mixed")
GROUPS = ("broad", "smaller", "theme", "rule")  # of the ones that hold Indian shares


# ── what it follows, from its name ──────────────────────────────────────────

_INDEX = re.compile(r"(nifty|bse|crisil|msci|ftse|nasdaq|nyse|s&p|hang seng|bharat ?bond|bharat 22|cpse)\b.*|nifty\s?\d.*", re.I)
_END = re.compile(r"\s*(-?\s*exchange traded fund|\betf\b|\bbees\b|\bjunior\b|\blong term gilt\b|-\s*(growth|idcw)\b).*$", re.I)
_UPPER = {"PSU", "IT", "FMCG", "MNC", "EV", "PSE", "SDL", "ESG", "IPO", "MSCI", "BSE", "CRISIL", "FTSE", "NYSE", "CPSE", "AAA", "FAR", "IBX", "CRISIL-IBX", "FANG+", "BHARAT"}
_AS = {"g-sec": "G-Sec", "yr": "yr", "year": "yr", "and": "&", "s&p": "S&P", "reits": "REITs", "1d": "1D", "q50": "Q50", "largemidcap": "LargeMidcap", "midsmallcap": "MidSmallcap",
       "midsmall": "MidSmall", "largemid": "LargeMid"}
_SAME = ((r"Top 10 Bank$", "Top 10 Banks"), (r"Capital Market$", "Capital Markets"), (r"1D Rate Liquid$", "1D Rate"))  # fund houses name one index in two ways
_RULE = re.compile(r"momentum|quality|value|alpha|low volatility|equal weight|dividend|growth|shariah|esg|sector leaders", re.I)
_THEME = re.compile(r"bank|dividend opportunit", re.I)
_SMALLER = re.compile(r"midcap|smallcap|midsmall", re.I)
_BROAD = re.compile(r"^(Nifty (50|100|200|500|Next 50|Next 100|Total Market|LargeMidcap 250|500 Multicap 50:25:25)|"
                    r"BSE (Sensex|Sensex Next (30|50)|100|200|500|Total Market)|MSCI India|FTSE India( Equity)?)$")


def _word(w: str) -> str:
    low = w.lower()
    if low in _AS:
        return _AS[low]
    if w.upper() in _UPPER:
        return w.upper()
    return w.capitalize() if w.isupper() or w.islower() else w


def index_of(name: str) -> str | None:
    """The index in an ETF's name, written one way: "HDFC NIFTY100 QUALITY 30 ETF" → "Nifty 100 Quality 30"."""
    found = _INDEX.search(name)
    if not found:
        return None
    text = re.sub(r"\b(nifty|midsmallcap)(?=\d)", r"\1 ", found.group(0), flags=re.I)
    if re.match(r"bharat ?bond", text, re.I):
        due = re.search(r"(april|march) (20\d\d)", text, re.I)
        return f"BHARAT Bond {due.group(1).capitalize()} {due.group(2)}" if due else "BHARAT Bond"
    text = _END.sub("", text)
    text = re.sub(r"(\w)- ", r"\1 ", text)
    text = " ".join(_word(w) for w in text.split()).strip(" -")
    for pattern, name in _SAME:
        text = re.sub(pattern, name, text)
    return text or None


def kind_of(name: str, category: str | None) -> tuple[str, str | None, str | None]:
    """(kind, group, what it follows). AMFI's own categories can't be used alone: they file most gold and silver ETFs under "Other ETF"."""
    metal = re.search(r"\b(gold|silver)\b", name, re.I)
    if metal:
        return metal.group(1).lower(), None, metal.group(1).capitalize()
    index = index_of(name)
    if category == "Hybrid ETF" or (re.search(r"g-?sec|gilt|bond", name, re.I) and _RULE.search(name)):
        return "mixed", None, index
    if re.search(r"1d rate|liquid|overnight", name, re.I):
        return "cash", None, index
    if re.search(r"g-?sec|gilt|\bbond\b|\bsdl\b", name, re.I):
        return "bonds", None, index
    if category == "ETFs investing overseas" or re.search(r"nasdaq|nyse|s&p 500|hang seng", name, re.I):
        return "foreign", None, index
    if not index or _BROAD.match(index):
        return "shares", "broad" if index else "theme", index
    if _RULE.search(index) and not _THEME.search(index):
        return "shares", "rule", index
    return "shares", "smaller" if _SMALLER.search(index) and not _THEME.search(index) else "theme", index


def tidy(name: str) -> str:
    """AMFI's name without the plan: every ETF has one."""
    return re.sub(r"\s+", " ", re.sub(r"\s*-\s*growth( option)?\s*$", "", name, flags=re.I)).strip()


# ── one history for each ETF ────────────────────────────────────────────────

def joined(rows: pd.DataFrame, as_of: pd.Timestamp) -> tuple[pd.DataFrame, dict[str, list[str]], list[dict]]:
    """
    (rows, earlier symbols, closed). `rows`: date, symbol, traded_symbol, isin, close (adjusted), close_traded, adj_factor, turnover; one a
    day for each symbol. Comes back with the rows of a symbol that stopped moved to the one that carries on its ISIN.
    """
    rows = rows.sort_values(["symbol", "date"]).reset_index(drop=True)
    span = rows.groupby("symbol").agg(first=("date", "min"), last=("date", "max"), isin=("isin", "last"), factor=("adj_factor", "first"))
    alive = set(span.index[(as_of - span["last"]).dt.days <= ACTIVE_DAYS])
    holder = {i: s for s, i in rows[rows["symbol"].isin(alive)].drop_duplicates(["symbol", "isin"])[["symbol", "isin"]].sort_values(["isin", "symbol"]).itertuples(index=False)}
    onto = {s: holder[i] for s, i in span["isin"].items() if s not in alive and i in holder}
    closed = [{"symbol": s, "isin": span.at[s, "isin"], "last_day": last.date().isoformat()} for s, last in span["last"].items()
              if s not in alive and s not in onto and last >= as_of - pd.DateOffset(years=CLOSED_YEARS)]
    target = rows["symbol"].map(onto)
    moved = target.notna()
    later = target.map(lambda s: span.at[s, "factor"] if isinstance(s, str) else 1.0).astype(float)  # splits since the new symbol began
    rows.loc[moved, "close"] = rows["close"] / later
    rows.loc[moved, "adj_factor"] = rows["adj_factor"] * later
    rows["symbol"] = target.where(moved, rows["symbol"])
    rows["_own"] = ~moved
    rows = rows[rows["symbol"].isin(alive)].sort_values(["symbol", "date", "_own"]).drop_duplicates(["symbol", "date"], keep="last")
    was: dict[str, list[str]] = {}
    for symbol, g in rows.groupby("symbol"):
        earlier = [t for t in g["traded_symbol"].drop_duplicates() if t not in alive]
        was[symbol] = [*reversed(earlier)]
    for old, new in sorted(onto.items()):
        if old not in was[new]:
            was[new].append(old)
    return rows.drop(columns="_own").reset_index(drop=True), {s: w for s, w in was.items() if w}, closed


def splits_of(own: pd.DataFrame) -> list[tuple[pd.Timestamp, float]]:
    """(first day at the new price, units one unit became), from where the price's adjustment changes."""
    factor = own["adj_factor"].to_numpy()
    at = np.flatnonzero(np.abs(np.diff(factor)) > 1e-9)
    return [(own["date"].iloc[i + 1], float(factor[i] / factor[i + 1])) for i in at]


def split_navs(nav: pd.Series, splits: list[tuple[pd.Timestamp, float]], close: pd.Series) -> pd.Series:
    """
    NAVs in today's units. `close`: market prices by day, already in today's units, so beside them a NAV in the units of before
    a split stands out by how many one became. The size of the NAV's own step wouldn't do: silver lost a quarter of its value
    in the week Groww's silver units were split. The NAV needn't change over on the price's day.
    """
    out = nav.astype(float).copy()
    for day, units in reversed(splits):
        until = out[out.index <= day + pd.Timedelta(days=SPLIT_NEAR)]
        beside = np.log(until / close.reindex(until.index, method="ffill"))
        old = beside.index[(beside - np.log(units)).abs() < beside.abs()]
        if len(old):
            out[out.index <= old[-1]] /= units
    return out


# ── the figures ─────────────────────────────────────────────────────────────

def _r(x, nd: int = 2) -> float | None:
    return None if x is None or not np.isfinite(x) else round(float(x), nd) + 0.0


def gaps_of(own: pd.DataFrame, nav: pd.Series, splits: list[tuple[pd.Timestamp, float]]) -> pd.Series:
    """Market price over NAV on the days with both, %, in the units of each day."""
    close = own.set_index("date")["close_traded"]
    both = pd.concat([close, nav.rename("nav")], axis=1, join="inner").dropna()
    gap = (both["close_traded"] / both["nav"] - 1) * 100
    for day, _ in splits:
        gap = gap[np.abs((gap.index - day).days) > SPLIT_DAYS]
    return gap


def gap_figures(gap: pd.Series, own: pd.DataFrame, nav: pd.Series) -> dict | None:
    """The newest gap and how far it went in the year before it."""
    if gap.empty or (own["date"].iloc[-1] - gap.index[-1]).days > NAV_DAYS:
        return None
    last = gap.index[-1]
    year = gap[gap.index > last - pd.DateOffset(years=1)]
    price = own.loc[own["date"] == last, "close_traded"].iloc[0]
    return {"pct": _r(gap.iloc[-1]), "date": last.date().isoformat(), "price": _r(price), "nav": _r(nav.loc[last], 4),
            "year": {"days": len(year), "from": year.index[0].date().isoformat(), "typical": _r(year.abs().median()), "middle": _r(year.median()), "wide": int((year.abs() >= WIDE).sum()),
                     "low": _r(year.min()), "low_date": year.idxmin().date().isoformat(), "high": _r(year.max()), "high_date": year.idxmax().date().isoformat()}}


def traded_figures(own: pd.DataFrame, sessions: pd.DatetimeIndex) -> dict:
    """`sessions`: NSE's trading days. An ETF younger than SESSIONS is judged on the days it has had."""
    days = sessions[sessions >= own["date"].iloc[0]][-SESSIONS:]
    value = own.set_index("date")["turnover"].reindex(days).fillna(0.0)
    return {"typical": int(round(float(value.median()))), "sessions": len(days), "none": int((value <= 0).sum()), "quiet": int((value < QUIET).sum()),
            "last_day": own["date"].iloc[-1].date().isoformat()}


def stretches(weeks: pd.Series) -> tuple[dict | None, dict | None]:
    """(the worst fall, with the day it was made good; the worst and best 52 weeks)."""
    s = weeks.dropna()
    fall, year = None, None
    found = max_drawdown(s)
    if found and found[0] < 0:
        pct, peak, trough = found
        after = s[(s.index > trough) & (s >= s[pd.Timestamp(peak)])]
        fall = {"pct": _r(pct * 100), "peak": peak, "trough": trough, "recovered": after.index[0].date().isoformat() if len(after) else None}
    moves = (weeks / weeks.shift(YEAR_WEEKS) - 1).dropna() * 100
    if len(moves) >= YEAR_WEEKS:  # two years of NAVs: with less, the worst and the best are nearly the same weeks
        day = lambda end: weeks.index[weeks.index.get_loc(end) - YEAR_WEEKS].date().isoformat()  # noqa: E731
        year = {"weeks": len(moves), "lost": int((moves < 0).sum()),
                **{k: {"pct": _r(moves[end]), "from": day(end), "to": end.date().isoformat()} for k, end in (("worst", moves.idxmin()), ("best", moves.idxmax()))}}
    return fall, year


def _start(days: pd.DatetimeIndex, years: int) -> pd.Timestamp | None:
    """The newest NAV day at least `years` before the last one."""
    before = days[days <= days[-1] - pd.DateOffset(years=years)]
    return before[-1] if len(before) and (days[-1] - pd.DateOffset(years=years) - before[-1]).days <= 7 else None


def compare_alike(wide: pd.DataFrame, follows: dict[str, str | None], skip: set[str]) -> dict[str, dict]:
    """Symbol → its year beside the others on the same index: the same first and last day for all of them, or they don't count."""
    full = wide.index[wide.notna().sum(axis=1) >= 0.5 * wide.iloc[-1].notna().sum()]
    if wide.empty or len(full) < 2:
        return {}
    out: dict[str, dict] = {}
    groups: dict[str, list[str]] = {}
    for s in sorted(wide.columns):
        if follows.get(s) and s not in skip:
            groups.setdefault(follows[s], []).append(s)
    for members in groups.values():
        for years in (1, 3):
            start = _start(full, years)
            if start is None:
                continue
            moved = ((wide.loc[full[-1], members] / wide.loc[start, members]) ** (1 / years) - 1).dropna() * 100
            if len(moved) < ALIKE:
                continue
            for s, own in moved.items():
                out.setdefault(s, {})[f"y{years}"] = {"own": _r(own), "count": len(moved), "low": _r(moved.min()), "middle": _r(moved.median()), "high": _r(moved.max()),
                                                     "from": start.date().isoformat(), "to": full[-1].date().isoformat()}
    return out


def build(rows: pd.DataFrame, schemes: pd.DataFrame, navs: pd.DataFrame, sessions: pd.DatetimeIndex) -> dict:
    """
    `rows`: see joined(), for units of funds only. `schemes`: isin, code, name, amc, category, launched; an ISIN once. `navs`: date, code, nav.
    `sessions`: NSE's trading days, the newest last.
    """
    as_of = sessions[-1]
    rows, was, closed = joined(rows.assign(date=pd.to_datetime(rows["date"])), as_of)
    by_isin = schemes.drop_duplicates("isin").set_index("isin")
    navs = navs.assign(date=pd.to_datetime(navs["date"]))
    by_code = {int(c): g.sort_values("date").drop_duplicates("date", keep="last").set_index("date")["nav"] for c, g in navs[navs["date"] <= as_of].groupby("code")}

    etfs, adjusted, gaps, unmatched = [], {}, {}, []
    for symbol, own in rows.groupby("symbol", sort=True):
        own = own.reset_index(drop=True)
        isin = own["isin"].iloc[-1]
        if isin not in by_isin.index:
            unmatched.append(symbol)
            continue
        scheme, nav = by_isin.loc[isin], by_code.get(int(by_isin.at[isin, "code"]), pd.Series(dtype=float))
        splits = splits_of(own)
        kind, group, follows = kind_of(scheme["name"], scheme["category"])
        gap = gaps_of(own, nav, splits)
        entry = {"symbol": symbol, "was": was.get(symbol, []), "isin": isin, "code": int(scheme["code"]), "name": tidy(scheme["name"]), "amc": scheme["amc"],
                 "kind": kind, "group": group, "follows": follows, "pays_out": False,
                 "launched": pd.Timestamp(scheme["launched"]).date().isoformat() if pd.notna(scheme["launched"]) else None,
                 "listed": own["date"].iloc[0].date().isoformat() if own["date"].iloc[0] > sessions[0] else None,
                 "price": _r(own["close_traded"].iloc[-1]), "price_date": own["date"].iloc[-1].date().isoformat(),
                 "split": splits[-1][0].date().isoformat() if splits else None,
                 "gap": gap_figures(gap, own, nav), "traded": traded_figures(own, sessions)}
        alive = len(nav) and (as_of - nav.index[-1]).days <= NAV_DAYS
        entry |= {"nav": _r(nav.iloc[-1], 4) if alive else None, "nav_date": nav.index[-1].date().isoformat() if alive else None}
        if alive:
            adjusted[symbol] = split_navs(nav, splits, own.set_index("date")["close"])
            if kind == "cash":
                year = point_return(adjusted[symbol], 1)
                level = adjusted[symbol]
                entry["pays_out"] = len(level) > 20 and bool(abs(year if year is not None else level.iloc[-1] / level.iloc[0] - 1) < FLAT)
        gaps[symbol] = gap
        etfs.append(entry)
    if unmatched:
        log.warning("ETFs on NSE without an AMFI scheme: %s", ", ".join(unmatched))

    wide = pd.DataFrame(adjusted).sort_index()
    weeks = weekly(wide)[0] if len(wide) else wide
    alike = compare_alike(wide, {e["symbol"]: e["follows"] for e in etfs}, {e["symbol"] for e in etfs if e["pays_out"]}) if len(wide) else {}
    days = sorted({d for s in gaps.values() for d in s.index if d > as_of - pd.DateOffset(years=1)})
    closes = {s: g.set_index("date")["close"] for s, g in rows.groupby("symbol")}
    for e in etfs:
        s = e["symbol"]
        e |= {"returns": None, "price_1y": None, "fall": None, "year": None, "alike": alike.get(s), "w0": 0, "w": []}
        e["gaps"] = [_r(v) for v in gaps[s].reindex(days)]
        if s not in adjusted or e["pays_out"]:
            continue
        nav, w = adjusted[s], weeks[s]
        first, last = nav.index[0], nav.index[-1]
        e["returns"] = {**{f"y{n}": _r((r := point_return(nav, n)) and r * 100) for n in (1, 3, 5)},
                        "since": {"pct": _r((nav.iloc[-1] / nav.iloc[0] - 1) * 100), "from": first.date().isoformat()}}
        if e["returns"]["y1"] is not None:
            on = closes[s][closes[s].index <= last]
            moved = point_return(on, 1) if len(on) and on.index[-1] == last else None
            e["price_1y"] = _r(moved * 100) if moved is not None else None
        e["fall"], e["year"] = stretches(w)
        known = np.flatnonzero(w.notna().to_numpy())
        if len(known):
            e["w0"], e["w"] = int(known[0]), [_r(v, 2 if v >= 100 else 3) for v in w.iloc[known[0]:]]
    for c in closed:
        c["name"] = tidy(by_isin.at[c["isin"], "name"]) if c["isin"] in by_isin.index else None
        del c["isin"]
    return {"source": "NSE end-of-day prices, adjusted for unit splits, and AMFI's NAVs", "as_of": as_of.date().isoformat(),
            "nav_to": max((e["nav_date"] for e in etfs if e["nav_date"]), default=None),
            "days": [d.date().isoformat() for d in days], "weeks": [d.date().isoformat() for d in weeks.index] if len(wide) else [], "etfs": etfs,
            "closed": sorted(closed, key=lambda c: (c["last_day"], c["symbol"]), reverse=True)}


def load(lake) -> tuple[pd.DataFrame, pd.DataFrame, pd.DataFrame, pd.DatetimeIndex]:
    series = ", ".join(f"'{s}'" for s in SERIES)
    rows = lake.query(f"""
        select date, symbol, traded_symbol, isin, close, close_traded, adj_factor, turnover from eod_adjusted
        where series in ({series}) and isin like 'INF%' and close > 0
        qualify row_number() over (partition by symbol, date order by turnover desc nulls last, series) = 1
        order by symbol, date""")
    found = lake.query("select code, isin_growth, isin_reinvest, coalesce(fund, name) as name, amc, category, launched from mf_schemes order by code")
    hand = found[found["code"].isin(BY_HAND.values())].assign(isin=lambda d: d["code"].map({c: i for i, c in BY_HAND.items()}))
    schemes = pd.concat([found.assign(isin=found["isin_growth"]), found.assign(isin=found["isin_reinvest"]), hand]).dropna(subset=["isin"]).drop_duplicates("isin")
    schemes = schemes[schemes["isin"].isin(set(rows["isin"]))][["isin", "code", "name", "amc", "category", "launched"]].reset_index(drop=True)
    navs = lake.query("select date, code, nav from mf_nav where code in (select code from schemes) order by code, date", frames={"schemes": schemes[["code"]]})
    return rows, schemes, navs, pd.DatetimeIndex(pd.to_datetime(lake.query("select distinct date from eod_prices order by date")["date"]))


def write(lake, output: Path = OUTPUT) -> dict:
    doc = build(*load(lake))
    output.parent.mkdir(parents=True, exist_ok=True)
    write_atomic(output, json.dumps(doc, separators=(",", ":"), ensure_ascii=False))
    return doc


# ── for the API ─────────────────────────────────────────────────────────────

MAX_OWNED = 100                  # as many as a list of holdings has (frontend/lib/holdings.ts)
SERIES_KEYS = ("w0", "w", "gaps")
LIST_KEYS = ("symbol", "was", "name", "amc", "kind", "group", "follows", "pays_out", "price", "price_date", "split")


def summary(e: dict) -> dict:
    return {k: v for k, v in e.items() if k not in SERIES_KEYS}


def brief(e: dict) -> dict:
    """One ETF as a list shows it."""
    gap, returns = e["gap"], e["returns"] or {}
    return {**{k: e[k] for k in LIST_KEYS}, "gap": gap and {"pct": gap["pct"], "date": gap["date"], "typical": gap["year"]["typical"]},
            "traded": e["traded"]["typical"], "quiet": e["traded"]["quiet"], "sessions": e["traded"]["sessions"],
            "return_1y": returns.get("y1"), "return_3y": returns.get("y3"), "fall": e["fall"] and e["fall"]["pct"]}


def _joined(text: str) -> str:
    return re.sub(r"[^a-z0-9]", "", text.lower())


def search(doc: dict | None, q: str, limit: int | None = None) -> list[dict]:
    """The busiest first. "nifty bees", the symbol or an earlier symbol come before names that only hold the words."""
    wanted, words = _joined(q), [w for w in re.split(r"[^a-z0-9&+]+", q.lower()) if w not in ("", "etf", "etfs", "fund")]
    if not wanted:
        return []
    found = []
    for e in (doc or {}).get("etfs") or []:
        symbols = [e["symbol"].lower(), *(w.lower() for w in e["was"])]
        text = f"{' '.join(symbols)} {e['name']} {e['follows'] or ''} {e['kind']}".lower()
        place = 0 if wanted in symbols else 1 if e["symbol"].lower().startswith(wanted) else 2 if words and all(w in text for w in words) else 3 if len(wanted) >= 4 and wanted in _joined(text) else None
        if place is not None:
            found.append((place, -e["traded"]["typical"], e["symbol"], e))
    return [e for *_, e in sorted(found, key=lambda f: f[:3])][:limit]


def find(doc: dict | None, symbol: str) -> dict | None:
    """An ETF by its symbol, or by one it used to have."""
    symbol, all_ = symbol.upper(), (doc or {}).get("etfs") or []
    return next((e for e in all_ if e["symbol"] == symbol), None) or next((e for e in all_ if symbol in e["was"]), None)


def owned(doc: dict | None, symbols: str) -> tuple[list[dict], list[dict]]:
    """(the ETFs with these symbols, by today's or an earlier one, each once; those of them that stopped trading)."""
    wanted = list(dict.fromkeys(s.strip().upper() for s in symbols.split(",") if s.strip()))[:MAX_OWNED]
    found = {e["symbol"]: e for s in wanted if (e := find(doc, s))}
    return list(found.values()), [c for c in (doc or {}).get("closed") or [] if c["symbol"] in wanted]


def enough(e: dict) -> bool:
    """Whether its page has something to say to somebody who searched: a gap to its NAV, and a year on the exchange."""
    return e["gap"] is not None and e["gap"]["year"]["days"] >= YEAR_WEEKS


def detail(doc: dict, e: dict) -> dict:
    """One ETF with its weekly NAVs, its gaps over the year, and the others that follow the same thing, the busiest first."""
    weeks, days = doc["weeks"][e["w0"]:], doc["days"]
    same = sorted((o for o in doc["etfs"] if e["follows"] and o["follows"] == e["follows"] and o["symbol"] != e["symbol"]), key=lambda o: (-o["traded"]["typical"], o["symbol"]))
    return {**summary(e), "source": doc["source"], "as_of": doc["as_of"],
            "navs": [[d, v] for d, v in zip(weeks, e["w"]) if v is not None], "gaps": [[d, v] for d, v in zip(days, e["gaps"]) if v is not None],
            "same": [brief(o) for o in same]}
