"""
Mutual funds from AMFI's NAV history (jobs/ingest_mf.py): returns, risk and how each fund did
against its category, written to backend/data/mf.json, which the API serves.

    python -m stocksense mf-export

Only the direct plan's growth option of open-ended funds counts (the plan an investor buying
directly gets, with dividends kept in the NAV), and only funds with a SEBI category; ETFs are left
out (they trade on the exchange at a price, not at NAV), as are side pockets and unclaimed-money plans.
A fund is current when it has a NAV within ALIVE_DAYS of the latest.

Per fund:
    return_1y/3y/5y     point to point, annualised (CAGR), %: the latest NAV against the NAV on the
                        same date 1/3/5 years earlier (the last NAV on or before it), as factsheets do
    rolling_3y_beat_pct share of the weekly rolling 3-year periods (over the history held, ~10 years)
                        in which the fund's 3-year CAGR beat the median of its category, kin or index, %; with
                        rolling_3y_periods, how many periods that is. The median is over every fund
                        in the category at that time, closed and merged ones included, so it isn't
                        flattered by survivors (mf_peers.py says how those are found)
    volatility          annualised standard deviation of weekly returns over the last 3 years, %
    max_drawdown        the largest fall from a peak over the history held, from weekly NAVs, %
                        (negative), with the peak and trough dates
    one_off             the largest jump of a bond or mixed fund far beyond its kind in the last 5 years, and its returns
                        without such weeks (one_offs()); null for most funds
    kin                 in a category that mixes too much, the narrower kind it is compared within (mf_kinds.py), else null
    moved               what the fund was called at the house that had it before, and since when it is here; its record
                        runs through (mf_peers.moved())
    similar_drawdown    the middle worst fall of the similar funds (its category or kin, or for a tracker the funds of the
                        same index) that were open for all of this fund's history, over the same weeks, %
    age_years           since AMFI's launch date for the scheme (else since its first NAV held)
    expense_ratio       the direct plan's total expense ratio, % a year, as last published, with its
                        date (expense_ratio_date); null when not known, never estimated. It comes from
                        the lake dataset EXPENSES_DATASET (one row per scheme code and date, column
                        expense_ratio), which any source may fill. None does yet: AMFI publishes these
                        figures, but its terms need the owner's decision first (PLAN.md M5.4)
    regular             the regular plan of the same fund: its code, latest NAV and how much less it earned a
                        year (mf_regular.py says how it is matched); null when none was matched for certain

Per category: fund count, the median of those figures over current funds, and fall_through_2020: the median
worst fall of the funds already open before the crash of 2020 (the plain median also has younger, untried ones). A `mixed`
category has neither: its funds are compared by kin, whose medians are in `kins`.

Per kind of fund (`averages`): the average fund of a category, or of the funds that track one index, as a weekly
index with closed and merged funds included, from mid-2018 (mf_peers.py).

The file holds one calendar of week-ends shared by every fund and, per fund, its weekly NAVs from
its first week (`w0` is the index of that week in `weeks`):

    {"as_of": "2026-12-11", "weeks": ["2016-12-09", ...], "categories": [...],
     "funds": [{"code": 122639, "name": ..., "return_3y": 18.2, ..., "w0": 0, "w": [24.1, ...]}]}
"""

from __future__ import annotations

import json
import math
import re
from datetime import date, datetime, timezone
from pathlib import Path

import numpy as np
import pandas as pd

from . import mf_kinds, mf_peers, mf_regular
from .config import DATA_DIR
from .lake import Lake, write_atomic
from .log import get_logger

log = get_logger("mf")

OUTPUT = DATA_DIR / "mf.json"
EXPENSES_DATASET = "mf_expense_ratios"
ALIVE_DAYS = 10
ANCHOR_SLACK_DAYS = 7      # the start NAV may be this many days before the exact date (holidays)
ROLL_WEEKS = 156           # 3 years of weeks
VOL_WEEKS = 156
MIN_VOL_WEEKS = 52
MIN_PEERS = 5              # a category median needs this many funds with a rolling return that week
MIN_ROLLING_PERIODS = 26
GAP_WEEKS = 2              # a missing week or two is carried forward; longer gaps stay gaps
EXCLUDED_GROUPS = ("ETF",)
METRICS = ("return_1y", "return_3y", "return_5y", "rolling_3y_beat_pct", "volatility", "max_drawdown")
GROUP_ORDER = ("Equity", "Hybrid", "Debt", "Index Fund", "Solution Oriented", "Fund of Funds", "Life Cycle")

NOTES = {
    "return_1y": "What the fund returned over the last year, after its expenses (direct plan, growth option).",
    "return_3y": "Average yearly return over the last 3 years (CAGR): the steady rate that turns the NAV of 3 years "
                 "ago into today's.",
    "return_5y": "Average yearly return over the last 5 years (CAGR).",
    "rolling_3y_beat_pct": "How often the fund's 3-year return beat the middle fund of its category, checked every "
                           "week over the history we hold. Above 50% means it beat the typical fund more often than "
                           "not; past consistency, not a promise.",
    "volatility": "How much the NAV swings, as the yearly standard deviation of weekly returns over 3 years. Equity "
                  "funds sit around 12-20%, short-term debt funds under 1-2%.",
    "max_drawdown": "The worst fall from a peak to a low in the history we hold: what an investor who bought at the "
                    "top would have seen at the bottom.",
    "expense_ratio": "What the fund charges each year, as a share of your money (total expense ratio, direct plan). It is "
                     "already taken out of the NAV, so the returns shown are after it. Empty when we don't have it.",
    "age_years": "Years since the scheme launched. Longer records show how a fund did through more market cycles.",
    "min_investment": "AMFI's minimum lump-sum investment for the scheme, in rupees (SIPs often start lower).",
}


# ── loading ──────────────────────────────────────────────────────────────────

def without_mislabelled(schemes: pd.DataFrame) -> pd.DataFrame:
    """Leaves out dividend plans that AMFI's list calls growth. They stand beside the real growth plan of the same fund
    with a dividend-reinvestment ISIN, or none, and what they paid out looks like a loss: Sundaram Small Cap Fund's
    fell 63% on paper. A plan with no such double is kept, since nothing better is known."""
    real = schemes["isin_growth"].notna() & schemes["isin_reinvest"].isna()
    doubled = real.groupby([schemes["amc"], schemes["fund"], schemes["category"]]).transform("any")
    return schemes[real | ~doubled].reset_index(drop=True)


def load(lake: Lake) -> tuple[pd.DataFrame, pd.DataFrame]:
    """(schemes, navs) for direct-plan growth options of open-ended categorised funds, current or not."""
    excluded = ", ".join(f"'{g}'" for g in EXCLUDED_GROUPS)
    schemes = lake.query(f"""
        select * from mf_schemes
        where plan = 'direct' and option = 'growth' and structure = 'open' and category is not null
          and not special and "group" not in ({excluded})""")
    schemes = without_mislabelled(schemes)
    navs = _navs(lake, schemes)
    closed, closed_navs = load_closed(lake, schemes)
    moves = mf_peers.moved(closed, closed_navs, schemes, navs)
    log.info("funds another house took over, with their earlier record: %d", len(moves))
    # Their earlier values go under today's code, and the old code is no longer a fund of its own that closed
    schemes = schemes.merge(moves.drop(columns="old"), on="code", how="left")
    closed, renumber = closed[~closed["code"].isin(moves["old"])], dict(zip(moves["old"], moves["code"]))
    closed_navs = closed_navs.assign(code=closed_navs["code"].map(lambda c: renumber.get(c, c)))
    return pd.concat([schemes, closed], ignore_index=True), pd.concat([navs, closed_navs], ignore_index=True)


def _navs(lake: Lake, schemes: pd.DataFrame) -> pd.DataFrame:
    return lake.query("select date, code, nav from mf_nav where code in (select code from schemes)",
                      frames={"schemes": schemes[["code"]]})


def load_closed(lake: Lake, known: pd.DataFrame) -> tuple[pd.DataFrame, pd.DataFrame]:
    """(schemes, navs) of the direct growth plans of closed and merged funds, found by their NAVs (mf_peers.py). They
    are never listed: they only count in what the open funds are compared with."""
    excluded = ", ".join(f"'{g}'" for g in EXCLUDED_GROUPS)
    rows = lake.query(f"""
        select * from mf_schemes
        where plan is null and option is null and structure = 'open' and category is not null
          and not special and "group" not in ({excluded})""")
    navs = _navs(lake, rows)
    if navs.empty:
        return known.iloc[:0], navs
    weeks, _ = weekly(_daily(navs))
    last = weeks.apply(pd.Series.last_valid_index)
    ended = set(last.index[(weeks.index.max() - pd.to_datetime(last)).dt.days > ALIVE_DAYS])
    found = mf_peers.closed_funds(rows[rows["code"].isin(ended)], weeks, known)
    log.info("closed funds found by their NAVs: %d", len(found))
    return rows[rows["code"].isin(found["code"])], navs[navs["code"].isin(found["code"])]


def load_regular(lake: Lake) -> tuple[pd.DataFrame, pd.DataFrame, dict[int, str]]:
    """(schemes, navs, AMFI's full plan names) for the regular plans' growth options that load() has the direct plans of."""
    from .jobs.ingest_mf import full_names

    excluded = ", ".join(f"'{g}'" for g in EXCLUDED_GROUPS)
    schemes = lake.query(f"""
        select * from mf_schemes
        where plan = 'regular' and option = 'growth' and structure = 'open' and category is not null
          and not special and "group" not in ({excluded})""")
    return schemes, _navs(lake, schemes), full_names(lake)


def load_expenses(lake: Lake) -> pd.DataFrame:
    """Published expense ratios (code, date, expense_ratio); empty until a source fills the dataset."""
    if EXPENSES_DATASET not in lake.datasets():
        return pd.DataFrame(columns=["code", "date", "expense_ratio"])
    return lake.query(f"select code, date, expense_ratio from {EXPENSES_DATASET}")


# ── per-fund figures ─────────────────────────────────────────────────────────

REBASE_TOLERANCE = 0.03  # a step this close to x10, x100, x0.1 ... is a face-value change, not a return


def unrebase(daily: pd.DataFrame) -> pd.DataFrame:
    """Undo face-value changes: when a fund's NAV steps by a power of ten between two NAVs (UTI Liquid
    Fund went from 4,589 to 459 in June 2026), scale its earlier NAVs to the new basis. Real falls
    and recoveries (a credit fund writing off a bond) are left alone."""
    out = daily.copy()
    for code in out.columns:
        s = out[code].dropna()
        if len(s) < 2:
            continue
        logs = np.log10((s / s.shift()).iloc[1:].to_numpy())
        power = np.round(logs)
        steps = np.nonzero((power != 0) & (np.abs(logs - power) < np.log10(1 + REBASE_TOLERANCE)))[0]
        for i in steps:
            out.loc[out.index < s.index[i + 1], code] *= 10.0 ** power[i]
    return out


_TRACKS = [  # (label, pattern on the name), first match wins
    ("NIFTY Next 50", r"next\s*50"),
    ("NIFTY 50", r"nifty\s*50\b(?!\s*(equal|value|arbitrage|shariah|dividend))"),
    ("BSE Sensex", r"\bsensex\b(?!\s*next)"),
    ("NIFTY 100", r"nifty\s*100\b(?!\s*(equal|low|quality|alpha|esg))"),
    ("NIFTY Midcap 150", r"midcap\s*150\b(?!\s*(momentum|quality|alpha|value))"),
    ("NIFTY Smallcap 250", r"smallcap\s*250\b(?!\s*(momentum|quality|alpha|value))"),
    ("NIFTY 500", r"nifty\s*500\b(?!\s*(momentum|quality|value|alpha|equal|multicap|low|shariah|flexicap|multifactor))"),
]
# factor versions of an index, and ELSS index funds (a 3-year lock-in): not plain trackers
_FACTOR = re.compile(r"momentum|quality|value|alpha|low.?vol|equal.?weight|multifactor|dividend|shariah|esg|elss|tax saver", re.I)


def tracks(name: str, category: str) -> str | None:
    """What a passive fund follows, for picking one by index: NIFTY 50, NIFTY Next 50, BSE Sensex,
    NIFTY 100, NIFTY Midcap 150, NIFTY Smallcap 250, NIFTY 500 (plain, not factor versions) for
    equity index funds; Gold or Silver for funds of funds holding those ETFs."""
    if category == "Index Fund (Equity)":
        if _FACTOR.search(name):
            return None
        return next((label for label, pattern in _TRACKS if re.search(pattern, name, re.I)), None)
    if category == "FoF Domestic" and not re.search(r"multi|equity", name, re.I):
        gold, silver = re.search(r"\bgold\b", name, re.I), re.search(r"\bsilver\b", name, re.I)
        return None if bool(gold) == bool(silver) else "Gold" if gold else "Silver"
    return None


def _years_before(day: pd.Timestamp, years: int) -> pd.Timestamp:
    return day - pd.DateOffset(years=years)


def point_return(series: pd.Series, years: int, end: pd.Timestamp | None = None) -> float | None:
    """Annualised return from the last NAV on or before (end - years) to the NAV at `end` (default:
    the last), as a fraction; None without a NAV within ANCHOR_SLACK_DAYS of the start date."""
    s = series.dropna()
    if s.empty:
        return None
    end = s.index[-1] if end is None else end
    start = _years_before(end, years)
    i = s.index.searchsorted(start, side="right") - 1
    if i < 0 or (start - s.index[i]).days > ANCHOR_SLACK_DAYS:
        return None
    ratio = s.loc[end] / s.iloc[i]
    return float(ratio ** (1 / years) - 1)


def weekly(daily: pd.DataFrame) -> tuple[pd.DataFrame, pd.DatetimeIndex]:
    """Each week's last NAV per fund (weeks end Friday), carried forward over a short gap only,
    and the week labels: the last day with data in each week."""
    week = daily.index.to_period("W-FRI")
    wide = daily.groupby(week).last()
    labels = pd.DatetimeIndex(daily.index.to_series().groupby(week).max().values)
    wide.index = labels
    filled = wide.ffill(limit=GAP_WEEKS)
    last = wide.apply(pd.Series.last_valid_index)
    for code, end in last.items():  # don't carry a closed fund forward past its last NAV
        if end is not None:
            filled.loc[filled.index > end, code] = np.nan
    return filled, labels


def rolling_beat(weeks: pd.DataFrame, categories: pd.Series) -> pd.DataFrame:
    """Per fund: the share of weekly rolling 3-year periods its CAGR beat its category median,
    and how many periods were compared (columns beat_pct, periods)."""
    out = []
    for _, codes in categories.groupby(categories):
        sub = weeks[[c for c in codes.index if c in weeks.columns]]
        if sub.empty:
            continue
        roll = (sub / sub.shift(ROLL_WEEKS)) ** (1 / 3) - 1
        peers = roll.notna().sum(axis=1)
        median = roll.median(axis=1).where(peers >= MIN_PEERS)
        valid = roll.notna() & median.notna().to_numpy()[:, None]
        beat = roll.gt(median, axis=0) & valid
        periods = valid.sum()
        share = (beat.sum() / periods.replace(0, np.nan)).where(periods >= MIN_ROLLING_PERIODS)
        out.append(pd.DataFrame({"beat_pct": share * 100, "periods": periods}))
    return pd.concat(out) if out else pd.DataFrame(columns=["beat_pct", "periods"])


def volatility(series: pd.Series) -> float | None:
    r = np.log(series.dropna()).diff().dropna().tail(VOL_WEEKS)
    if len(r) < MIN_VOL_WEEKS:
        return None
    return float(r.std(ddof=1) * math.sqrt(52))


def max_drawdown(series: pd.Series) -> tuple[float, str, str] | None:
    """(fall as a negative fraction, peak date, trough date) over the series."""
    s = series.dropna()
    if len(s) < 2:
        return None
    dd = s / s.cummax() - 1
    trough = dd.idxmin()
    if dd.loc[trough] >= 0:
        return 0.0, s.index[0].date().isoformat(), s.index[0].date().isoformat()
    peak = s.loc[:trough].idxmax()
    return float(dd.loc[trough]), peak.date().isoformat(), trough.date().isoformat()


ONE_OFF_YEARS = 5
ONE_OFF = {"Debt": 0.015, "Hybrid": 0.10}  # a week's gain this far beyond the middle fund of its kind isn't interest


def one_offs(w: pd.Series, middle: pd.Series, group: str, returns: dict[int, float | None]) -> dict | None:
    """Weeks of the last 5 years in which a fund jumped far beyond all others of its kind. In a bond fund that is money coming
    back from a borrower who had failed to pay, or a fund house making a loss good: it happens once, and the people who were
    there for the loss paid for it. Bank of India Credit Risk Fund shows 28% a year over 5 years; one week in April 2022 made
    122% of it. Gives the largest (`date`, `pct`), how many there were, and the yearly returns with those weeks growing as the
    middle fund did. None for a fund without one, and for share funds, which jump for reasons of their own."""
    if group not in ONE_OFF:
        return None
    own = w / w.shift() - 1
    beyond = (1 + own) / (1 + middle.reindex(w.index)) - 1
    since = w.index[-1] - pd.DateOffset(years=ONE_OFF_YEARS)
    jumps = beyond[(beyond > ONE_OFF[group]) & (beyond.index > since)]
    if jumps.empty:
        return None
    top = jumps.idxmax()
    out = {"date": top.date().isoformat(), "pct": _pct(float(own[top]), 1), "count": len(jumps)}
    for years, whole in returns.items():
        inside = jumps[jumps.index > w.index[-1] - pd.DateOffset(years=years)]
        out[f"return_{years}y"] = None if whole is None or inside.empty else _pct((1 + whole) / float((1 + inside).prod()) ** (1 / years) - 1)
    return out


def _pct(x: float | None, nd: int = 2) -> float | None:
    return None if x is None or (isinstance(x, float) and math.isnan(x)) else round(x * 100, nd)


FIRST_FUND = date(1964, 1, 1)  # India's first mutual fund; AMFI gives a few funds a placeholder such as 1 January 1900
MAX_MINIMUM = 100_000          # AMFI's list has ₹1 lakh to ₹20 crore for a handful of funds: the least for institutions, or out of date


def _launched(value) -> date | None:
    day = _date(value)
    return day if day and day >= FIRST_FUND else None


def _minimum(value) -> float | None:
    """The smallest one-time purchase, when AMFI's list has one that can be a person's: 0 and a lakh or more can't."""
    return float(value) if value is not None and not pd.isna(value) and 0 < value < MAX_MINIMUM else None


def _nav(x: float) -> float:
    return round(float(x), 2 if x >= 100 else 4)


def _date(value) -> date | None:
    if value is None or pd.isna(value):
        return None
    try:
        return pd.Timestamp(value).date()
    except (ValueError, TypeError):
        return None


def latest_expenses(expenses: pd.DataFrame | None) -> dict[int, tuple[float, str]]:
    """scheme code -> (expense ratio %, its date): the latest one published with a figure."""
    if expenses is None or expenses.empty:
        return {}
    known = expenses.dropna(subset=["expense_ratio"]).assign(date=lambda d: pd.to_datetime(d["date"]))
    last = known.sort_values("date").drop_duplicates("code", keep="last")
    return {int(r.code): (round(float(r.expense_ratio), 2), r.date.date().isoformat()) for r in last.itertuples()}


def _median(values: list) -> float | None:
    vals = [v for v in values if v is not None]
    return round(float(np.median(vals)), 2) if vals else None


# ── the document ─────────────────────────────────────────────────────────────

def _daily(navs: pd.DataFrame) -> pd.DataFrame:
    """NAVs by date and code, with face-value changes undone."""
    navs = navs.assign(date=pd.to_datetime(navs["date"]))
    return unrebase(navs.pivot_table(index="date", columns="code", values="nav", aggfunc="last").sort_index())


def regular_twins(schemes: pd.DataFrame, daily: pd.DataFrame,
                  regular: tuple[pd.DataFrame, pd.DataFrame, dict[int, str]]) -> dict[int, dict]:
    """The regular plan of each current direct plan in `daily`, by the direct plan's code."""
    others, navs, names = regular
    if navs.empty:
        return {}
    other = _daily(navs)
    as_of = daily.index.max()

    def current(rows: pd.DataFrame, by: pd.DataFrame) -> pd.DataFrame:
        last = by.apply(pd.Series.last_valid_index)
        alive = set(last.index[(as_of - pd.to_datetime(last)).dt.days <= ALIVE_DAYS])
        return rows[rows["code"].isin(alive)].drop_duplicates("code")

    twins, ended = mf_regular.match(current(schemes, daily), current(others, other), pd.concat([daily, other], axis=1), names)
    log.info("regular plans: %s", ", ".join(f"{k} {n}" for k, n in ended.most_common()))
    return {code: {**t, "nav": _nav(t["nav"])} for code, t in twins.items()}


def _fall_through_2020(members: list[dict]) -> float | None:
    """The middle worst fall of the funds that were open before the crash of 2020; None for fewer than MIN_PEERS."""
    falls = [f["max_drawdown"] for f in members if f["history_from"] <= mf_peers.BEFORE_CRASH.date().isoformat()]
    return _median(falls) if len(falls) >= MIN_PEERS else None


def _peer_groups(info: pd.DataFrame, codes) -> dict[tuple[str, str], list[int]]:
    """("category", name), ("tracks", index) or ("kind", name) -> the funds that compare fairly: trackers of one index with
    each other, the rest by category, and in the categories that mix too much by a narrower kind (mf_kinds.py) or not at all."""
    out: dict[tuple[str, str], list[int]] = {}
    for code in codes:
        row = info.loc[code]
        name = row["fund"] or row["name"]
        index, mixed = tracks(name, row["category"]), row["category"] in mf_kinds.MIXED
        narrow = mf_kinds.narrower(name, row["category"]) if mixed and not index else None
        if index or narrow or not mixed:
            key = ("tracks", index) if index else ("kind", narrow) if narrow else ("category", row["category"])
            out.setdefault(key, []).append(int(code))
    return out


def averages(weeks: pd.DataFrame, info: pd.DataFrame, current: set[int]) -> list[dict]:
    """The average fund of each kind as a weekly index, with how many of its funds are open and how many closed."""
    last = weeks.apply(pd.Series.last_valid_index)
    out = []
    for (by, name), codes in sorted(_peer_groups(info, [c for c in weeks.columns if c in info.index]).items()):
        index = mf_peers.average(weeks, codes, weeks.index[0]) if by == "tracks" else mf_peers.average(weeks, codes)
        if index.empty:
            continue
        closed = sum(1 for c in codes if c not in current and last[c] is not None and last[c] > index.index[0])
        out.append({"by": by, "name": name, "funds": sum(c in current for c in codes), "closed": closed,
                    "w0": int(weeks.index.get_loc(index.index[0])), "w": [round(float(v), 2) for v in index]})
    return out


def build(schemes: pd.DataFrame, navs: pd.DataFrame, expenses: pd.DataFrame | None = None,
          regular: tuple[pd.DataFrame, pd.DataFrame, dict[int, str]] | None = None) -> dict:
    if navs.empty or schemes.empty:
        return {"as_of": None, "weeks": [], "categories": [], "funds": [], "notes": NOTES}
    daily = _daily(navs)
    as_of = daily.index.max()
    twins = regular_twins(schemes, daily, regular) if regular else {}
    weeks, labels = weekly(daily)
    info = schemes.drop_duplicates("code").set_index("code")
    groups = _peer_groups(info, [c for c in weeks.columns if c in info.index])
    group_of = {code: key for key, codes in groups.items() for code in codes}
    beat = rolling_beat(weeks, pd.Series(group_of))
    costs = latest_expenses(expenses)

    alive = [int(c) for c in weeks.columns if c in info.index and (as_of - daily[c].last_valid_index()).days <= ALIVE_DAYS]
    similar_fall: dict[int, float] = {}
    moves = weeks / weeks.shift() - 1
    middles = {key: moves[codes].median(axis=1) for key, codes in groups.items()}
    open_now = {key: [c for c in codes if c in set(alive)] for key, codes in groups.items()}
    for codes in open_now.values():
        if codes:
            similar_fall.update(mf_peers.similar_falls(weeks, codes))

    funds = []
    for code, s in daily.items():
        s = s.dropna()
        if s.empty or code not in info.index or (as_of - s.index[-1]).days > ALIVE_DAYS:
            continue
        row = info.loc[code]
        w = weeks[code]
        first_week = int(np.argmax(w.notna().to_numpy())) if w.notna().any() else len(weeks)
        wk = w.iloc[first_week:]
        dd = max_drawdown(wk)
        launched = _launched(row.get("launched"))
        start = launched or s.index[0].date()
        returns = {years: point_return(s, years) for years in (1, 3, 5)}
        key = group_of.get(code)
        was = row.get("was")
        b = beat.loc[code] if code in beat.index else None
        cost, cost_date = costs.get(int(code), (None, None))
        funds.append({
            "code": int(code), "name": row["fund"] or row["name"], "amc": row["amc"], "group": row["group"],
            "category": row["category"], "tracks": tracks(row["fund"] or row["name"], row["category"]), "isin": row["isin_growth"] if isinstance(row["isin_growth"], str) else None,
            "nav": _nav(s.iloc[-1]), "nav_date": s.index[-1].date().isoformat(),
            "launched": launched.isoformat() if launched else None,
            "history_from": s.index[0].date().isoformat(),
            "age_years": round((as_of.date() - start).days / 365.25, 1),
            "moved": {"was": was, "amc": row["was_amc"], "on": _date(row["on"]).isoformat()} if isinstance(was, str) else None,
            "min_investment": _minimum(row.get("min_investment")),
            "expense_ratio": cost, "expense_ratio_date": cost_date,
            "regular": twins.get(int(code)),
            **{f"return_{years}y": _pct(r) for years, r in returns.items()},
            "one_off": one_offs(wk.dropna(), middles[key], row["group"], returns) if key and key[0] == "category" and wk.notna().any() else None,
            "kin": key[1] if key and key[0] == "kind" and len(open_now[key]) >= MIN_PEERS else None,
            "rolling_3y_beat_pct": None if b is None or pd.isna(b["beat_pct"]) else round(float(b["beat_pct"]), 1),
            "rolling_3y_periods": 0 if b is None else int(b["periods"]),
            "volatility": _pct(volatility(wk)),
            "max_drawdown": _pct(dd[0]) if dd else None,
            "similar_drawdown": _pct(similar_fall.get(int(code))),
            "drawdown_peak": dd[1] if dd else None, "drawdown_trough": dd[2] if dd else None,
            "w0": first_week, "w": [None if pd.isna(v) else _nav(v) for v in wk.tolist()],
        })

    kins: dict[str, list[dict]] = {}
    for f in funds:
        if f["kin"]:
            kins.setdefault(f["kin"], []).append(f)
    categories = []
    by_cat: dict[tuple[str, str], list[dict]] = {}
    for f in funds:
        by_cat.setdefault((f["group"], f["category"]), []).append(f)
    for (group, category), members in by_cat.items():
        mixed = category in mf_kinds.MIXED  # the middle of silver, bond and share funds says nothing about any of them
        categories.append({"group": group, "category": category, "funds": len(members), "mixed": mixed,
                           "median": {m: None if mixed else _median([f[m] for f in members]) for m in METRICS},
                           "fall_through_2020": None if mixed else _fall_through_2020(members)})
    order = {g: i for i, g in enumerate(GROUP_ORDER)}
    categories.sort(key=lambda c: (order.get(c["group"], len(order)), c["category"]))
    funds.sort(key=lambda f: (f["category"], f["name"].lower()))
    return {"as_of": as_of.date().isoformat(), "generated": datetime.now(timezone.utc).isoformat(timespec="seconds"),
            "source": "AMFI daily NAVs (portal.amfiindia.com), growth option of direct plans, each with its regular plan",
            "weeks": [d.date().isoformat() for d in labels], "notes": NOTES,
            "categories": categories,
            "kins": [{"name": name, "funds": len(fs), "median": {m: _median([f[m] for f in fs]) for m in METRICS}} for name, fs in sorted(kins.items())],
            "averages": averages(weeks, info, set(alive)), "funds": funds}


def write(lake: Lake, output: Path | None = None) -> dict:
    output = OUTPUT if output is None else output
    doc = build(*load(lake), load_expenses(lake), load_regular(lake))
    output.parent.mkdir(parents=True, exist_ok=True)
    write_atomic(output, json.dumps(doc, separators=(",", ":"), allow_nan=False))
    return doc


# ── reading the document (the API) ───────────────────────────────────────────

SORTS = {  # field -> default direction (True: largest first)
    "return_1y": True, "return_3y": True, "return_5y": True, "rolling_3y_beat_pct": True,
    "volatility": False, "max_drawdown": True, "age_years": True, "name": False,
    "expense_ratio": False,
}


def summary(fund: dict) -> dict:
    """A fund without its weekly NAVs."""
    return {k: v for k, v in fund.items() if k not in ("w", "w0")}


# Words of a plan's full name that the list leaves out: every fund here is the direct plan, growth option.
_NOISE = {"direct", "regular", "plan", "growth", "option", "scheme", "mutual", "the", "an", "a", "of", "and", "idcw", "dividend"}
MIN_JOINED = 5  # letters a word needs before it may match across spaces ("smallcap" finds "Small Cap")


def _spaced(text: str) -> str:
    return " ".join(re.sub(r"[^a-z0-9]+", " ", text.lower()).split())


def matches(fund: dict, q: str) -> bool:
    """Whether a fund answers a search: by its name or company as an app or a statement writes them ("Parag Parikh Flexi
    Cap Fund - Direct Plan - Growth"), or by the ISIN or AMFI code of its direct or regular plan."""
    words = _spaced(q).split()
    if len(words) == 1 and (words[0].isdigit() and len(words[0]) >= 5 or re.fullmatch(r"inf[a-z0-9]{9}", words[0])):
        plans = (fund, fund.get("regular") or {})
        return any(words[0] in (str(p.get("code")), (p.get("isin") or "").lower()) for p in plans)
    text = _spaced(f"{fund['name']} {fund['amc']}")
    joined = text.replace(" ", "")
    words = [w for w in words if w not in _NOISE] or words
    return all(w in text or (len(w) >= MIN_JOINED and w in joined) for w in words)


def find_funds(doc: dict | None, *, category: str | None = None, group: str | None = None, q: str | None = None,
               tracks: str | None = None, sort: str = "return_3y", order: str | None = None, limit: int = 50,
               offset: int = 0) -> tuple[int, list[dict]]:
    """(matches, page) of fund summaries; funds without the sort figure come last."""
    funds = (doc or {}).get("funds", [])
    if category:
        funds = [f for f in funds if f["category"].lower() == category.lower()]
    if group:
        funds = [f for f in funds if f["group"].lower() == group.lower()]
    if tracks:
        funds = [f for f in funds if (f.get("tracks") or "").lower() == tracks.lower()]
    if q:
        funds = [f for f in funds if matches(f, q)]
    desc = SORTS[sort] if order is None else order == "desc"
    if sort == "name":
        funds = sorted(funds, key=lambda f: f["name"].lower(), reverse=desc)
    else:
        have = sorted((f for f in funds if f.get(sort) is not None), key=lambda f: f[sort], reverse=desc)
        funds = have + [f for f in funds if f.get(sort) is None]
    return len(funds), [summary(f) for f in funds[offset:offset + limit]]


def _beside(doc: dict, by: str, name: str | None, fund: dict) -> dict | None:
    """An average fund, with its values in the same weeks as the fund's NAVs (null before it starts)."""
    row = next((a for a in doc.get("averages", []) if a["by"] == by and a["name"] == name), None)
    if row is None:
        return None
    at = [fund["w0"] + i - row["w0"] for i, v in enumerate(fund["w"]) if v is not None]
    return {"by": by, "name": name, "funds": row["funds"], "closed": row["closed"],
            "values": [row["w"][i] if 0 <= i < len(row["w"]) else None for i in at]}


def fund_detail(doc: dict | None, code: int) -> dict | None:
    """A fund with its weekly NAVs as [{date, nav}], its category's medians, and in the same weeks the average fund of
    its kind and, for a share fund, the average index fund that copies the NIFTY 50."""
    doc = doc or {}
    fund = next((f for f in doc.get("funds", []) if f["code"] == code), None)
    if fund is None:
        return None
    weeks = doc.get("weeks", [])[fund["w0"]:]
    cat = next((c for c in doc.get("categories", []) if c["category"] == fund["category"]
                and c["group"] == fund["group"]), None)
    index, kin = fund.get("tracks"), next((k for k in doc.get("kins", []) if k["name"] == fund.get("kin")), None)
    similar = _beside(doc, "tracks", index, fund) if index else _beside(doc, "kind", kin["name"], fund) if kin \
        else _beside(doc, "category", fund["category"], fund)
    shares = fund["group"] == "Equity" or fund["category"] == "Index Fund (Equity)"
    return {**summary(fund), "average": similar,
            "nifty": _beside(doc, "tracks", "NIFTY 50", fund) if shares and index != "NIFTY 50" else None,
            "category_median": kin["median"] if kin else cat["median"] if cat else None,
            "category_funds": kin["funds"] if kin else cat["funds"] if cat else 0, "mixed": bool(cat and cat.get("mixed")),
            "weekly": [{"date": d, "nav": v} for d, v in zip(weeks, fund["w"]) if v is not None]}
