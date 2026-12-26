"""
What a fund is fairly compared with: the average fund of its kind, closed and merged ones included
(mf.py puts the results in data/mf.json).

Closed funds. AMFI leaves the plan and option blank for schemes that have closed or merged, so asking for "direct
plan, growth option" silently keeps only the survivors. Which of a closed fund's plans was the direct growth one
shows in the NAVs: they all hold the same things, a growth option never pays anything out, and the direct plan pays
no commission, so over the same dates it is the one that grew most. Tried on the 1,621 open funds whose plans are
known (25 December 2026), direct_growth() picks a plan within 0.02 points a year of the right one for 1,618.

The average. Money spread evenly over every fund of a kind and evened out again each week; when a fund closes, its
money is spread over the rest. It starts in COMPLETE_FROM: funds that closed before SEBI's categories took effect
have none on file, so an earlier average would again be of survivors only.

The fall of similar funds. A fund that opened in 2022 never went through the crash of 2020, so the middle of every
fund's worst fall makes a kind look calmer than it is. similar_falls() compares each fund only with those that were
open for all of its history, over the same weeks.
"""

from __future__ import annotations

import numpy as np
import pandas as pd

from .mf_regular import fund_key

COMPLETE_FROM = pd.Timestamp("2018-07-01")
BEFORE_CRASH = pd.Timestamp("2020-02-01")
MIN_SHARED_DAYS = 180   # the plans' common history has to be this long to tell them apart
MIN_FUNDS = 5           # an average of fewer says more about one of them
MIN_WEEKS = 52
MAX_WEEK = 0.6          # a weekly move beyond this is a fault in the data, not a return
# Kinds that hold funds of too many sorts for an average to mean anything; inside them, trackers of one index compare.
MIXED = ("Index Fund (Equity)", "Index Fund (Debt)", "Index Fund (Hybrid)", "FoF Domestic", "FoF Overseas")


def direct_growth(family: pd.DataFrame, weeks: pd.DataFrame) -> int | None:
    """The code of the direct plan's growth option among one closed fund's plans (mf_schemes rows), by its NAVs; None
    when they can't tell. A plan with a reinvestment ISIN pays dividends, so it is never the one."""
    pays_out = family["isin_reinvest"].map(lambda v: isinstance(v, str))
    codes = [int(c) for c in family.loc[~pays_out, "code"] if c in weeks.columns]
    navs = weeks[codes].dropna(how="all")
    if len(codes) < 2 or navs.empty:
        return None
    start = max(navs[c].first_valid_index() for c in codes)
    end = min(navs[c].last_valid_index() for c in codes)
    if (end - start).days < MIN_SHARED_DAYS:
        return None
    shared = navs.loc[start:end].ffill()
    grown = shared.iloc[-1] / shared.iloc[0]
    # Two options of the direct plan grow alike when neither paid anything out: the one with the longer record tells more
    return min(grown.index[grown == grown.max()], key=lambda c: (navs[c].first_valid_index(), -navs[c].last_valid_index().toordinal(), c))


def closed_funds(unlabelled: pd.DataFrame, weeks: pd.DataFrame, known: pd.DataFrame) -> pd.DataFrame:
    """One row (code, amc, fund, category, group) per closed fund, from the schemes AMFI no longer gives a plan for.
    Old share classes of a fund that is in `known` under the same name are left out: it is counted already."""
    have = {(r.amc, fund_key(r.fund)) for r in known.itertuples()}
    out = []
    for (amc, fund, category), family in unlabelled.groupby(["amc", "fund", "category"]):
        code = None if (amc, fund_key(fund)) in have else direct_growth(family, weeks)
        if code is not None:
            out.append({"code": code, "amc": amc, "fund": fund, "category": category, "group": family["group"].iloc[0]})
    return pd.DataFrame(out, columns=["code", "amc", "fund", "category", "group"])


def average(weeks: pd.DataFrame, codes: list[int]) -> pd.Series:
    """The average of these funds as an index by week: 100 to start, in the first week from COMPLETE_FROM after which
    MIN_FUNDS of them have a return. Empty when that leaves under MIN_WEEKS."""
    sub = weeks.loc[weeks.index >= COMPLETE_FROM, [c for c in codes if c in weeks.columns]]
    moves = sub / sub.shift() - 1   # a fund counts in the weeks it has both NAVs
    moves = moves.where(moves.abs() <= MAX_WEEK)
    enough = (moves.notna().sum(axis=1) >= MIN_FUNDS).to_numpy()
    if not enough.any() or len(sub) - enough.argmax() < MIN_WEEKS:
        return pd.Series(dtype=float)
    first = int(enough.argmax())
    index = 100 * (1 + moves.iloc[first:].mean(axis=1).fillna(0.0)).cumprod()
    return pd.concat([pd.Series([100.0], index=[sub.index[first - 1]]), index])


def _falls(navs: np.ndarray) -> np.ndarray:
    """Each column's largest fall from a peak, as a negative fraction; gaps are skipped."""
    filled = pd.DataFrame(navs).ffill().to_numpy()
    return np.nanmin(filled / np.fmax.accumulate(filled, axis=0) - 1, axis=0)


def similar_falls(weeks: pd.DataFrame, codes: list[int]) -> dict[int, float]:
    """Per fund: the middle worst fall of the funds among `codes` (all open now) with NAVs for all of its history, over
    those same weeks, itself included. Funds with fewer than MIN_FUNDS to compare get none."""
    navs = weeks[codes].to_numpy(dtype=float)
    first = (~np.isnan(navs)).argmax(axis=0)
    out = {}
    for start in np.unique(first):
        peers = first <= start
        if peers.sum() >= MIN_FUNDS and len(navs) - start > 1:
            middle = float(np.median(_falls(navs[start:, peers])))
            out.update({codes[i]: middle for i in np.nonzero(first == start)[0]})
    return out
