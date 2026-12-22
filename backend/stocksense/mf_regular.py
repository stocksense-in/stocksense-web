"""
The regular plan of each direct-plan fund, and what it has cost its holders (mf.py puts both in data/mf.json).

A fund's direct and regular plans hold the same shares and bonds. The regular one also pays a commission to
whoever sold it, out of the fund, so its NAV grows more slowly. The difference between the two returns over the
same dates is that extra cost, measured from AMFI's NAVs. No expense ratio is used or needed.

A twin is the regular plan's growth option of the same fund. It has to pass each of these, or the fund gets none:
    name      same fund house, same fund name, same category; open to investors and priced lately
    option    AMFI labels some dividend options, bonus options and unclaimed-money plans "growth", so the full name in
              its scheme master is read too. Older share classes (institutional, retail, provident fund,
              discontinued, plan B; with or without a lock-in) only match the same class
    one only  it is the only plan that passes, and the twin of one direct plan
    NAVs      the two move together: whatever the market does, only the steady cost separates them. Different
              holdings fail this (DRIFT_MAX)
    gap       the direct plan did at least as well over every period, by no more than GAP_MAX a year

Per twin: code, isin, nav, nav_date, and gap_1y, gap_3y, gap_5y: the direct plan's yearly return less the regular
plan's, in percentage points, over the dates both have; null when the fund is too young.
"""

from __future__ import annotations

import re
from collections import Counter

import numpy as np
import pandas as pd

from .sources.amfi import is_special

GAPS = (1, 3, 5)
ANCHOR_SLACK_DAYS = 7
CHECK_YEARS = 5
MIN_SHARED = 8         # NAVs on the same dates, before two plans can be told to move together
DRIFT_MAX = 0.10       # % a step (a day or a week), standard deviation: true pairs stay under 0.08, wrong ones start at 0.19
GAP_MIN, GAP_MAX = -0.01, 3.0  # points a year; a hair under zero is rounding in the NAVs, more isn't the same fund

_NOT_GROWTH = re.compile(r"idcw|dividend(?! yield)|income distribution|\bbonus\b", re.I)
_CLASSES = (
    ("super", r"\bsuper\b"), ("institutional", r"\binst(itutional|n|l)?\b"), ("retail", r"\bretail\b"),
    ("provident", r"\bpf\b|provident"), ("discontinued", r"discontinued"), ("plan", r"\bplan [b-d]\b"),
    ("no lock", r"\bno lock"), ("lock", r"(?<!no )\block[ -]?in"),
)


def fund_key(name: str | None) -> str:
    return re.sub(r"[^a-z0-9]+", " ", (name or "").lower()).strip()


def share_class(*texts) -> frozenset[str]:
    """The older or special share classes a plan's option and full name speak of; empty for the ordinary plan."""
    text = " ".join(t for t in texts if isinstance(t, str))
    return frozenset(label for label, pattern in _CLASSES if re.search(pattern, text, re.I))


def is_growth(row, full_name: str | None) -> bool:
    """Really the growth option, by its full name; without one, a reinvestment ISIN says it isn't."""
    if not full_name:
        return not isinstance(row.isin_reinvest, str)
    return not _NOT_GROWTH.search(full_name) and not is_special(full_name)


def together(direct: pd.Series, regular: pd.Series) -> pd.DataFrame:
    """Both plans' NAVs on the dates that have both."""
    return pd.concat({"direct": direct, "regular": regular}, axis=1).dropna()


def drift(both: pd.DataFrame) -> float | None:
    """How unsteadily the two plans part, %: the spread of each step's difference in return around the steady
    cost for the days it took, over the last CHECK_YEARS. None with too few shared dates to say."""
    if len(both):
        both = both[both.index > both.index[-1] - pd.DateOffset(years=CHECK_YEARS)]
    if len(both) < MIN_SHARED:
        return None
    apart = np.log(both["direct"] / both["regular"])
    steps = apart.diff().iloc[1:].to_numpy()
    days = both.index.to_series().diff().dt.days.iloc[1:].to_numpy()
    return float(np.std(steps - days * steps.sum() / days.sum(), ddof=1) * 100)


def gaps(both: pd.DataFrame) -> dict[int, float | None]:
    """years -> the direct plan's yearly return less the regular plan's, in points; None when it is too young."""
    out: dict[int, float | None] = {}
    for years in GAPS:
        start = both.index[-1] - pd.DateOffset(years=years)
        i = both.index.searchsorted(start, side="right") - 1
        if i < 0 or (start - both.index[i]).days > ANCHOR_SLACK_DAYS:
            out[years] = None
            continue
        grown = (both.iloc[-1] / both.iloc[i]) ** (1 / years)
        out[years] = float((grown["direct"] - grown["regular"]) * 100)
    return out


def _by_plan(rows: pd.DataFrame, names: dict[int, str]) -> dict[tuple, list[int]]:
    """Growth plans by what has to be the same in both twins."""
    out: dict[tuple, list[int]] = {}
    for r in rows.itertuples():
        full = names.get(int(r.code))
        if is_growth(r, full):
            key = (r.amc, fund_key(r.fund if isinstance(r.fund, str) else r.name), r.category, share_class(r.option_raw, full))
            out.setdefault(key, []).append(int(r.code))
    return out


def match(direct: pd.DataFrame, regular: pd.DataFrame, daily: pd.DataFrame,
          names: dict[int, str] | None = None) -> tuple[dict[int, dict], Counter]:
    """(direct code -> its twin, how many funds ended each way). `direct` and `regular` are mf_schemes rows of
    current growth plans, `daily` the NAVs of both by date and code, `names` AMFI's full plan names by code."""
    plans, others = _by_plan(direct, names or {}), _by_plan(regular, names or {})
    isins = {int(c): i if isinstance(i, str) else None for c, i in zip(regular["code"], regular["isin_growth"])}
    twins: dict[int, dict] = {}
    ended: Counter = Counter({"not a growth plan": len(direct) - sum(map(len, plans.values()))})
    for key, codes in plans.items():
        found = others.get(key, [])
        if len(codes) > 1:
            ended["more than one"] += len(codes)
            continue
        code, passed, why = codes[0], [], "no regular plan"
        for twin in found:
            both = together(daily[code], daily[twin])
            apart = drift(both)
            if apart is None:
                why = "too new to check"
            elif apart > DRIFT_MAX:
                why = "moves differently"
            else:
                gap = gaps(both)
                if all(g is None or GAP_MIN <= g <= GAP_MAX for g in gap.values()):
                    passed.append((twin, gap))
                else:
                    why = "odd gap"
        if len(passed) != 1:
            ended["more than one" if passed else why] += 1
            continue
        ended["matched"] += 1
        twin, gap = passed[0]
        nav = daily[twin].dropna()
        twins[code] = {"code": twin, "isin": isins[twin], "nav": float(nav.iloc[-1]), "nav_date": nav.index[-1].date().isoformat(),
                       **{f"gap_{y}y": None if g is None else max(0.0, round(g, 2)) for y, g in gap.items()}}
    return twins, ended
