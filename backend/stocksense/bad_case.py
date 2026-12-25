"""
How badly can a plan go? The "if things go badly" figure of the goals and money pages, from what really happened.

    python -m stocksense bad-case                 # under a minute; prints the tables of the report

What came of it: ml/reports/bad-case-2026-12.md. The points it prints are kept in frontend/lib/badCase.ts.
The rule below was fixed, and committed, before its effect on any goal was looked at.

Months     the first trading day of each month, from October 2007 (the first whole month there is) to today.
Shares     NIFTY 50: NSE's closes from 21 February 2012 under all its names, Yahoo's before that. Dividends are put back
           in at NSE's own yield, which is known from the same day; before it they are left out.
Gold       the oldest gold ETF, as it traded, from January 2010, so its cost is counted; before that the dollar price
           times the rupee rate.
Bonds      the average corporate bond fund and the average banking and PSU fund, half each, direct plans, closed funds
           included, from July 2018 (mf_peers.average). Before that there is no such average: the RBI's repo rate stands
           in, which is less than these funds usually earn and moves far less from month to month.
Mixes      the planner's own (lib/goals.ts), put back to their parts every month, measured as one thing.

The rule
  1. For each mix and each number of years, a monthly SIP is begun in every month that leaves room for it, and its yearly
     return worked out. The bad case is the return that one in ten of them came in under.
  2. It is kept as points under the planning rate of that mix.
  3. No precision is claimed: a longer stretch never gets more points than a shorter one and more shares never fewer
     (the larger figure wins both times), and points are rounded up to the next half.
  4. It is never nearer to the planning rate than FLOOR, the flat figure used before: records this short can't show that
     something is safer than we said.
  5. Past the longest time the records hold twice over without overlap, the points a year stay as they are there. They
     probably shrink with time, but nothing we have could show it.
In a plan that moves out of shares, the points are looked up by how long that stretch holds shares, not by the whole time:
two years in shares and three in bonds is a two-year risk. In months with nothing in shares they are those of bonds.

A sum put in at once swings about as much per year as a SIP of the same length (it is in for longer, but isn't spread),
so one table serves both; the report shows how often each ended below it.
"""

from __future__ import annotations

from dataclasses import dataclass

import numpy as np
import pandas as pd

from . import mf
from .lake import Lake

RATES = {"equity": 0.11, "debt": 0.07, "gold": 0.08}  # as RATES in frontend/lib/goals.ts
INFLATION = 0.06
FLOOR = 2.0        # points a year
STEP = 0.5
ONE_IN = 10        # the bad case is what 1 in this many did worse than
NSE_FROM = pd.Timestamp("2012-02-21")
BOND_KINDS = ("Corporate Bond", "Banking and PSU")
# Part in shares → part in gold, as mix() has it; the rest is in bonds.
MIXES = {0.0: 0.0, 0.2: 0.10, 0.4: 0.10, 0.55: 0.10, 0.7: 0.05, 0.85: 0.05, 1.0: 0.0}


# ── what a rupee did, month by month ──

def first_of_month(daily: pd.Series) -> pd.Series:
    """The value on each month's first trading day, by month. The first month is dropped: it may have begun earlier."""
    s = daily.dropna().sort_index()
    return s.groupby(s.index.to_period("M")).first().iloc[1:]


def with_dividends(price: pd.Series, yields: pd.Series) -> pd.Series:
    """A price index with a yearly dividend yield (in percent) paid out month by month and put back in. Unknown is none."""
    paid = 1 + yields.reindex(price.index).fillna(0.0).shift().fillna(0.0) / 100 / 12
    return price * paid.cumprod()


def unsplit(daily: pd.Series) -> pd.Series:
    """An ETF's closes with a hundred-for-one split put right (a fall of over 90% in a day is one, not a loss)."""
    move = daily / daily.shift()
    for day in move.index[move < 0.1]:
        daily = daily.where(daily.index >= day, daily / round(1 / move[day] / 10) / 10)
    return daily


def joined(old: pd.Series, new: pd.Series) -> pd.Series:
    """`new`, with `old` before it, scaled to meet it at new's first month."""
    at = new.index[0]
    return pd.concat([old[old.index < at] * (new.iloc[0] / old[at]), new])


def from_rate(rate: pd.Series, months: pd.PeriodIndex) -> pd.Series:
    """₹1 earning a yearly rate (in percent), known from the days it was set."""
    at = rate.sort_index().reindex(rate.index.union(months.to_timestamp())).ffill()[months.to_timestamp()].to_numpy()
    return pd.Series(np.concatenate([[1.0], np.cumprod((1 + at[:-1] / 100) ** (1 / 12))]), index=months)


def load(lake: Lake) -> pd.DataFrame:
    """equity, debt and gold by month, as values of a rupee put in."""
    def daily(sql: str, value: str = "close") -> pd.Series:
        rows = lake.query(sql)
        return pd.Series(rows[value].to_numpy(dtype=float), index=pd.to_datetime(rows["date"]))

    def macro(name: str) -> pd.Series:
        return daily(f"select date, close from macro_prices where series = '{name}' order by date")

    nse = lake.query("select date, close, div_yield from index_prices where index = 'NIFTY_50' order by date")
    days = pd.to_datetime(nse["date"])
    nifty, yields = pd.Series(nse["close"].to_numpy(), index=days), pd.Series(nse["div_yield"].to_numpy(), index=days)
    yahoo = macro("NIFTY50_YF")
    price = first_of_month(pd.concat([yahoo[yahoo.index < NSE_FROM], nifty]))
    equity = with_dividends(price, yields.groupby(yields.index.to_period("M")).first())

    etf = first_of_month(unsplit(daily("select date, close from eod_prices where symbol = 'GOLDBEES' and series = 'EQ' order by date")))
    dollars, rupees = macro("GOLD"), macro("USDINR")
    both = pd.concat([dollars, rupees], axis=1, join="inner")
    gold = joined(first_of_month(both.iloc[:, 0] * both.iloc[:, 1]), etf)

    schemes, navs = mf.load(lake)
    schemes = schemes[schemes["category"].isin(BOND_KINDS)]
    weeks, _ = mf.weekly(mf._daily(navs[navs["code"].isin(schemes["code"])]))
    parts = [mf.mf_peers.average(weeks, [int(c) for c in schemes.loc[schemes["category"] == kind, "code"]]) for kind in BOND_KINDS]
    funds = sum(p / p.iloc[0] for p in parts) / len(parts)
    funds.index = pd.to_datetime(funds.index)
    # A week's value stands for the first days of the next: the month's first trading day falls within a week after it.
    starts = pd.period_range(funds.index[0] + pd.offsets.MonthBegin(1), price.index[-1], freq="M")
    funds = pd.Series([funds[funds.index <= m.to_timestamp() + pd.Timedelta(days=2)].iloc[-1] for m in starts], index=starts)
    repo = daily("select period as date, value from india_macro where series = 'repo_rate' order by period", "value")
    debt = joined(from_rate(repo, price.index), funds)
    return pd.DataFrame({"equity": equity, "debt": debt, "gold": gold}).reindex(price.index).ffill()


# ── stretches ──

def plan_rate(equity: float, gold: float) -> float:
    return equity * RATES["equity"] + gold * RATES["gold"] + (1 - equity - gold) * RATES["debt"]


def moves(months: pd.DataFrame) -> np.ndarray:
    """What each month multiplied shares, bonds and gold by: one row a month, one less than there are months."""
    v = months[["equity", "debt", "gold"]].to_numpy()
    return v[1:] / v[:-1]


def grown(m: np.ndarray, start: int, mixes: np.ndarray) -> np.ndarray:
    """₹1 put in at row `start`, in the mix (shares, bonds, gold) that `mixes` has for each month; its value month by month."""
    return np.concatenate([[1.0], np.cumprod((m[start:start + len(mixes)] * mixes).sum(axis=1))])


def ends(g: np.ndarray, lump: float = 0.0, sip: float = 1.0) -> float:
    """What a sum now and an amount at the start of each month are worth at the end of a path."""
    return float(lump * g[-1] + sip * (g[-1] / g[:-1]).sum())


def yearly(value: float, months: int) -> float:
    """The yearly return at which ₹1 at the start of each month becomes `value`, by bisection."""
    lo, hi = -0.99, 5.0
    for _ in range(100):
        mid = (lo + hi) / 2
        r = (1 + mid) ** (1 / 12)
        total = months if abs(r - 1) < 1e-12 else r * (r ** months - 1) / (r - 1)
        lo, hi = (mid, hi) if total < value else (lo, mid)
    return (lo + hi) / 2


def steady(equity: float, gold: float, months: int) -> np.ndarray:
    return np.tile([equity, 1 - equity - gold, gold], (months, 1))


def sips(m: np.ndarray, equity: float, gold: float, years: int) -> np.ndarray:
    """The yearly return of a SIP begun in every month that leaves room for `years` of it, in one mix throughout."""
    n = 12 * years
    return np.array([yearly(ends(grown(m, s, steady(equity, gold, n))), n) for s in range(len(m) - n + 1)])


def longest(m: np.ndarray) -> int:
    """The most whole years the records hold twice without overlap."""
    return len(m) // 24


def raw_points(m: np.ndarray) -> pd.DataFrame:
    """Points under the planning rate that one SIP in ten did worse than: years down, part in shares across."""
    return pd.DataFrame({e: [100 * (plan_rate(e, g) - np.percentile(sips(m, e, g, y), 100 / ONE_IN)) for y in range(1, longest(m) + 1)]
                         for e, g in MIXES.items()}, index=range(1, longest(m) + 1))


def points(raw: pd.DataFrame) -> pd.DataFrame:
    """Rules 3 and 4."""
    kept = raw.iloc[::-1].cummax().iloc[::-1].cummax(axis=1).clip(lower=FLOOR)
    return np.ceil(kept / STEP - 1e-9) * STEP


# ── the planner's own plans, to see how often the past went below the rule ──

def mix(years: float, risk: int) -> tuple[float, float, float]:
    """mix() of frontend/lib/goals.ts: shares, bonds and gold with that many years left. Risk 0 to 2."""
    e = 0.0 if years < 3 else (0.2, 0.35, 0.5)[risk] if years < 5 else (0.4, 0.55, 0.7)[risk] if years < 8 else (0.55, 0.7, 0.85)[risk]
    g = 0.0 if years < 3 else 0.05 if e >= 0.7 else 0.1
    return e, 1 - e - g, g


def glide(months: int, risk: int) -> np.ndarray:
    return np.array([mix((months - k) / 12, risk) for k in range(months)])


def points_for(table: pd.DataFrame, years: float, equity: float) -> float:
    """The table between its lines; past its ends it stays as it is there."""
    at = [np.interp(equity, table.columns.to_numpy(dtype=float), row) for row in table.to_numpy()]
    return float(np.interp(years, table.index.to_numpy(dtype=float), at))


def ruled(table: pd.DataFrame | None, mixes: np.ndarray) -> np.ndarray:
    """₹1 along these mixes at the planning rates, or in the bad case when there is a table."""
    held = (mixes[:, 0] > 0).sum() / 12
    g = [1.0]
    for e, d, au in mixes:
        off = 0.0 if table is None else points_for(table, held if e > 0 else len(mixes) / 12, e) / 100
        g.append(g[-1] * (1 + plan_rate(e, au) - off) ** (1 / 12))
    return np.array(g)


@dataclass
class Check:
    risk: int
    years: int
    lump: bool
    count: int
    below: float     # the share of past stretches that ended under the bad case
    flat: float      # and under the flat 2 points used before
    plan: float      # and under the planning rate
    worst: float     # the worst of them, as a part of the bad case


def checks(m: np.ndarray, table: pd.DataFrame, years: tuple[int, ...] = (4, 5, 6, 7, 8, 9)) -> list[Check]:
    flat = pd.DataFrame(FLOOR, index=table.index, columns=table.columns)
    out = []
    for risk in range(3):
        for y in years:
            mixes = glide(12 * y, risk)
            for lump in (False, True):
                put = {"lump": 1.0, "sip": 0.0} if lump else {}
                past = np.array([ends(grown(m, s, mixes), **put) for s in range(len(m) - 12 * y + 1)])
                bad, was, normal = (ends(ruled(t, mixes), **put) for t in (table, flat, None))
                out.append(Check(risk, y, lump, len(past), float((past < bad).mean()), float((past < was).mean()), float((past < normal).mean()), float(past.min() / bad)))
    return out


# ── spending a sum ──
# Each month's money is a goal of its own, as far away as that month: it is kept in the planner's mix for those years.

def spending(table: pd.DataFrame | None, months: int, risk: int | None) -> tuple[float, np.ndarray]:
    """What ₹1 pays in its first month, rising with prices for `months` months, and the part of the money meant for each
    month at the start. `risk` None keeps it all in bonds."""
    cost = []
    for k in range(months):
        if k == 0:
            cost.append(1.0)
            continue
        mixes = steady(0.0, 0.0, k) if risk is None else glide(k, risk)
        cost.append((1 + INFLATION) ** (k / 12) / ruled(table, mixes)[-1])
    c = np.array(cost)
    return 1 / c.sum(), c / c.sum()


def spending_mix(months: int, risk: int) -> np.ndarray:
    """Shares, bonds and gold at the start of a spending plan, at the planning rates."""
    _, part = spending(None, months, risk)
    return sum(p * np.array(mix(k / 12, risk)) for k, p in enumerate(part))


def lasted(m: np.ndarray, pay: float, months: int, risk: int | None) -> np.ndarray:
    """For a start in every month that leaves room: the months ₹1 kept paying `pay`, rising with prices, at real returns."""
    targets = [np.array([0.0, 1.0, 0.0]) if risk is None else spending_mix(months - k, risk) for k in range(months)]
    out = []
    for s in range(len(m) - months + 1):
        left, k = 1.0, 0
        while k < months and left >= pay * (1 + INFLATION) ** (k / 12) * (1 - 1e-9):
            left = (left - pay * (1 + INFLATION) ** (k / 12)) * float((m[s + k] * targets[k]).sum())
            k += 1
        out.append(k)
    return np.array(out)


# ── the report's tables ──

def _table(head: list[str], rows: list[list]) -> str:
    return "\n".join(["| " + " | ".join(head) + " |", "|" + "---|" * len(head), *("| " + " | ".join(str(c) for c in r) + " |" for r in rows)]) + "\n"


def run(lake: Lake) -> str:
    months = load(lake)
    m = moves(months)
    raw = raw_points(m)
    table = points(raw)
    pc = lambda v: f"{100 * v:.1f}%"  # noqa: E731
    out = [f"Months: {months.index[0]} to {months.index[-1]}, {len(m)} of them; the longest held twice is {longest(m)} years.\n"]

    rows = []
    for name, (e, g) in {"Shares": (1.0, 0.0), "Bonds": (0.0, 0.0), "Gold": (0.0, 1.0), "Shares 85, bonds 10, gold 5": (0.85, 0.05),
                         "Shares 55, bonds 35, gold 10": (0.55, 0.10), "Shares 20, bonds 70, gold 10": (0.2, 0.10)}.items():
        for y in (1, 3, 5, 7, 9, 10, 15):
            r = sips(m, e, g, y)
            rows.append([name, y, len(r), pc(np.median(r)), pc(np.percentile(r, 10)), pc(r.min()), pc(plan_rate(e, g)), f"{100 * (r < plan_rate(e, g) - 0.02).mean():.0f}%"])
    out += ["## SIPs, by mix\n", _table(["Mix", "Years", "Starts", "Middle", "1 in 10 under", "Worst", "We plan with", "Under that less 2 points"], rows)]

    head = ["Years", *(f"{100 * e:.0f}% shares" for e in table.columns)]
    out += ["## Points under the planning rate, as measured\n", _table(head, [[y, *(f"{v:.1f}" for v in raw.loc[y])] for y in raw.index])]
    out += ["## The same after the rule (what the site uses)\n", _table(head, [[y, *(f"{v:.1f}" for v in table.loc[y])] for y in table.index])]

    risks = ("careful", "balanced", "bold")
    rows = [[risks[c.risk], c.years, "at once" if c.lump else "monthly", c.count, pc(c.below), pc(c.flat), pc(c.plan), pc(c.worst)] for c in checks(m, table)]
    out += ["## The planner's own plans over the past\n", _table(["Risk", "Years", "Paid", "Starts", "Ended under the bad case", "Under the old one", "Under the plan", "Worst, as a part of the bad case"], rows)]

    rows = []
    for risk in (None, 0, 1, 2):
        for y in (15, 20, 25, 30):
            n = 12 * y
            normal, bad = spending(None, n, risk)[0], spending(table, n, risk)[0]
            row = ["all bonds" if risk is None else risks[risk], y, f"{normal * 1e7:,.0f}", f"{bad * 1e7:,.0f}", "0%" if risk is None else f"{100 * spending_mix(n, risk)[0]:.0f}%"]
            if y == 15:
                for pay in (normal, bad):
                    k = lasted(m, pay, n, risk)
                    row.append(f"{(k >= n).sum()} of {len(k)}, shortest {k.min() / 12:.1f} years")
            rows.append([*row, *[""] * (7 - len(row))])
    out += ["## Spending ₹1 crore, a month, in the money of the first month\n",
            _table(["Kept in", "Years", "Normal", "Bad", "In shares at the start", "Normal amount lasted", "Bad amount lasted"], rows)]
    return "\n".join(out)
