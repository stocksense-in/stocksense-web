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
                        in which the fund's 3-year CAGR beat its category's median, %; with
                        rolling_3y_periods, how many periods that is. The median is over every fund
                        in the category at that time, closed and merged ones included, so it isn't
                        flattered by survivors
    volatility          annualised standard deviation of weekly returns over the last 3 years, %
    max_drawdown        the largest fall from a peak over the history held, from weekly NAVs, %
                        (negative), with the peak and trough dates
    age_years           since AMFI's launch date for the scheme (else since its first NAV held)
    expense_ratio       the direct plan's total expense ratio, % a year, as last published, with its
                        date (expense_ratio_date); null when not known, never estimated. It comes from
                        the lake dataset EXPENSES_DATASET (one row per scheme code and date, column
                        expense_ratio), which any source may fill. None does yet: AMFI publishes these
                        figures, but its terms need the owner's decision first (PLAN.md M5.4)
    regular             the regular plan of the same fund: its code, latest NAV and how much less it earned a
                        year (mf_regular.py says how it is matched); null when none was matched for certain

Per category: fund count and the median of those figures over current funds.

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

from . import mf_regular
from .config import DATA_DIR
from .lake import Lake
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
    navs = lake.query("select date, code, nav from mf_nav where code in (select code from schemes)",
                      frames={"schemes": schemes[["code"]]})
    return schemes, navs


def load_regular(lake: Lake) -> tuple[pd.DataFrame, pd.DataFrame, dict[int, str]]:
    """(schemes, navs, AMFI's full plan names) for the regular plans' growth options that load() has the direct plans of."""
    from .jobs.ingest_mf import full_names

    excluded = ", ".join(f"'{g}'" for g in EXCLUDED_GROUPS)
    schemes = lake.query(f"""
        select * from mf_schemes
        where plan = 'regular' and option = 'growth' and structure = 'open' and category is not null
          and not special and "group" not in ({excluded})""")
    navs = lake.query("select date, code, nav from mf_nav where code in (select code from schemes)",
                      frames={"schemes": schemes[["code"]]})
    return schemes, navs, full_names(lake)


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
    if category == "FoF Domestic":
        if re.search(r"\bgold\b", name, re.I) and not re.search(r"silver|multi|asset|equity", name, re.I):
            return "Gold"
        if re.search(r"\bsilver\b", name, re.I) and not re.search(r"gold|multi|asset|equity", name, re.I):
            return "Silver"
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


def _pct(x: float | None, nd: int = 2) -> float | None:
    return None if x is None or (isinstance(x, float) and math.isnan(x)) else round(x * 100, nd)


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


def build(schemes: pd.DataFrame, navs: pd.DataFrame, expenses: pd.DataFrame | None = None,
          regular: tuple[pd.DataFrame, pd.DataFrame, dict[int, str]] | None = None) -> dict:
    if navs.empty or schemes.empty:
        return {"as_of": None, "weeks": [], "categories": [], "funds": [], "notes": NOTES}
    daily = _daily(navs)
    as_of = daily.index.max()
    twins = regular_twins(schemes, daily, regular) if regular else {}
    weeks, labels = weekly(daily)
    info = schemes.drop_duplicates("code").set_index("code")
    beat = rolling_beat(weeks, info["category"])
    costs = latest_expenses(expenses)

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
        launched = _date(row.get("launched"))
        start = launched or s.index[0].date()
        min_inv = row.get("min_investment")
        b = beat.loc[code] if code in beat.index else None
        cost, cost_date = costs.get(int(code), (None, None))
        funds.append({
            "code": int(code), "name": row["fund"] or row["name"], "amc": row["amc"], "group": row["group"],
            "category": row["category"], "tracks": tracks(row["fund"] or row["name"], row["category"]), "isin": row["isin_growth"] if isinstance(row["isin_growth"], str) else None,
            "nav": _nav(s.iloc[-1]), "nav_date": s.index[-1].date().isoformat(),
            "launched": launched.isoformat() if launched else None,
            "history_from": s.index[0].date().isoformat(),
            "age_years": round((as_of.date() - start).days / 365.25, 1),
            "min_investment": None if min_inv is None or pd.isna(min_inv) else float(min_inv),
            "expense_ratio": cost, "expense_ratio_date": cost_date,
            "regular": twins.get(int(code)),
            "return_1y": _pct(point_return(s, 1)), "return_3y": _pct(point_return(s, 3)),
            "return_5y": _pct(point_return(s, 5)),
            "rolling_3y_beat_pct": None if b is None or pd.isna(b["beat_pct"]) else round(float(b["beat_pct"]), 1),
            "rolling_3y_periods": 0 if b is None else int(b["periods"]),
            "volatility": _pct(volatility(wk)),
            "max_drawdown": _pct(dd[0]) if dd else None,
            "drawdown_peak": dd[1] if dd else None, "drawdown_trough": dd[2] if dd else None,
            "w0": first_week, "w": [None if pd.isna(v) else _nav(v) for v in wk.tolist()],
        })

    categories = []
    by_cat: dict[tuple[str, str], list[dict]] = {}
    for f in funds:
        by_cat.setdefault((f["group"], f["category"]), []).append(f)
    for (group, category), members in by_cat.items():
        categories.append({"group": group, "category": category, "funds": len(members),
                           "median": {m: _median([f[m] for f in members]) for m in METRICS}})
    order = {g: i for i, g in enumerate(GROUP_ORDER)}
    categories.sort(key=lambda c: (order.get(c["group"], len(order)), c["category"]))
    funds.sort(key=lambda f: (f["category"], f["name"].lower()))
    return {"as_of": as_of.date().isoformat(), "generated": datetime.now(timezone.utc).isoformat(timespec="seconds"),
            "source": "AMFI daily NAVs (portal.amfiindia.com), growth option of direct plans, each with its regular plan",
            "weeks": [d.date().isoformat() for d in labels], "notes": NOTES,
            "categories": categories, "funds": funds}


def write(lake: Lake, output: Path | None = None) -> dict:
    output = OUTPUT if output is None else output
    doc = build(*load(lake), load_expenses(lake), load_regular(lake))
    output.parent.mkdir(parents=True, exist_ok=True)
    tmp = output.with_suffix(".tmp")
    tmp.write_text(json.dumps(doc, separators=(",", ":"), allow_nan=False), encoding="utf-8")
    tmp.replace(output)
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
        words = q.lower().split()
        funds = [f for f in funds if all(w in f"{f['name']} {f['amc']}".lower() for w in words)]
    desc = SORTS[sort] if order is None else order == "desc"
    if sort == "name":
        funds = sorted(funds, key=lambda f: f["name"].lower(), reverse=desc)
    else:
        have = sorted((f for f in funds if f.get(sort) is not None), key=lambda f: f[sort], reverse=desc)
        funds = have + [f for f in funds if f.get(sort) is None]
    return len(funds), [summary(f) for f in funds[offset:offset + limit]]


def fund_detail(doc: dict | None, code: int) -> dict | None:
    """A fund with its weekly NAVs as [{date, nav}] and its category's medians."""
    doc = doc or {}
    fund = next((f for f in doc.get("funds", []) if f["code"] == code), None)
    if fund is None:
        return None
    weeks = doc.get("weeks", [])[fund["w0"]:]
    cat = next((c for c in doc.get("categories", []) if c["category"] == fund["category"]
                and c["group"] == fund["group"]), None)
    return {**summary(fund), "category_median": cat["median"] if cat else None, "category_funds": cat["funds"] if cat else 0,
            "weekly": [{"date": d, "nav": v} for d, v in zip(weeks, fund["w"]) if v is not None]}
