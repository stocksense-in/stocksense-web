"""
Results in the lake that aren't what they say they are: figures that belong to another company, or that hold more than
one quarter. Each is recognised from the filings themselves, never by comparing with another source, and readers leave
it out (`readable`). A year missing a quarter isn't added up, so no yearly figure is ever built on one.

    another company's   NSE's feed for June 2022 answers some requests with somebody else's results. Shree Cement's
                        says sales of ₹11,058 crore (it sells about ₹4,000 crore a quarter) and an EPS of ₹3.01, where
                        its profit and its 3.6 crore shares make ₹224. Dhampur Sugar's and Dixon's are the same figures
                        to the rupee. They all lack the paid-up capital and face value which those companies give in
                        every other filing; that is the rule.
    the year so far     Three months were asked for and six, nine or twelve were filed: Maruti's September 2017 says
                        ₹40,802 crore, April to September. Sales, costs and depreciation are all what the earlier
                        quarters of the year make plus one more ordinary quarter, and fall back in the next filing.
                        The same quarter a year away is ordinary too, so it isn't the season (Dhanuka sells most
                        of its crop protection in July to September). The newest quarter can't be judged, because
                        nothing follows it yet.
    a profit too big    a profit over ten times everything the company took in and spent, when its EPS and its profit
                        before tax less tax agree on another, is a slip in one line (Kaynes, March 2023: ₹58 lakh
                        crore, where both make about ₹60 crore). Only the profit is left blank.

The rules were fixed before looking at which companies they touch (docs/decisions.md 49). The lake keeps every filing.
"""

from __future__ import annotations

import numpy as np
import pandas as pd

from . import filing_units

OTHER_COMPANY, YEAR_SO_FAR, OUT_OF_LINE = "other_company", "year_so_far", "out_of_line"

OLD_FEED = "nse_results"
NEAR_DAYS = 750            # the company's other filings this close say what it usually files
USUAL = 0.8                # at least this share of them give a capital and a face value

LINES = ("revenue", "total_expenses", "depreciation")
SHARE = (0.5, 1.5)         # what is left after the year's earlier quarters, in ordinary quarters
STEADY = (0.7, 1.35)       # the same for depreciation, which hardly moves
FALLS_BACK = 0.75          # the next quarter, and the same quarter a year before and after, are under this much of it
IMPOSSIBLE = 10
AGREE = 1 / 3              # EPS can be on fewer shares than the quarter ended with (Kaynes had just listed)


def _in_order(df: pd.DataFrame) -> pd.DataFrame:
    return df.assign(_end=pd.to_datetime(df["period_end"])).sort_values(["symbol", "consolidated", "_end"], kind="stable")


def _near(own: pd.Index, ends: pd.Series, i) -> pd.Index:
    """The company's other filings within NEAR_DAYS of this one."""
    return own[((ends[own] - ends[i]).abs().dt.days <= NEAR_DAYS) & (own != i)]


def other_company(df: pd.DataFrame) -> pd.Series:
    """True for results NSE served under this company's name that aren't its own."""
    out = pd.Series(False, index=df.index)
    if not {"paid_up_capital", "face_value", "eps", "net_profit"} <= set(df.columns) or not len(df):
        return out
    bare = df["paid_up_capital"].isna() & df["face_value"].isna()
    says = df["eps"].notna()  # one without any figures is only empty
    if "doubtful" in df:      # filing_units.usable has blanked an EPS that doesn't fit, as somebody else's wouldn't
        says |= df["doubtful"].fillna("").str.contains("eps")
    ask = bare & says & (df["source"] == OLD_FEED if "source" in df else True) & (df["kind"] == "company" if "kind" in df else True)
    if not ask.any():
        return out
    ends = pd.to_datetime(df["period_end"])
    for symbol, rows in df[ask].groupby("symbol"):
        own = df.index[df["symbol"] == symbol]
        for i in rows.index:
            near = _near(own, ends, i)
            out[i] = len(near) > 0 and bool((~bare[near]).mean() >= USUAL)  # some companies never give them
    return out


def year_so_far(df: pd.DataFrame) -> pd.Series:
    """True for a quarter filed with the figures of the fiscal year up to it (April to September, December or March)."""
    if not set(LINES) <= set(df.columns) or not len(df):
        return pd.Series(False, index=df.index)
    d = _in_order(df)
    by = [d["symbol"], d["consolidated"]]
    before = d["_end"].dt.month.map({9: 1, 12: 2, 3: 3})  # quarters of the year already over
    ends = d["_end"].groupby(by)
    whole = before.notna()

    def at(values: pd.Series, k: int) -> pd.Series:
        """The value k quarters later (earlier when negative), where that filing exists."""
        gap = (ends.shift(-k) - d["_end"]).dt.days
        return values.groupby(by).shift(-k).where((gap - 91.3 * k).abs() <= 12)

    for line in LINES:
        v = pd.to_numeric(d[line], errors="coerce").astype("float64")
        beside = pd.concat([at(v, k) for k in (-2, -1, 1, 2)], axis=1)
        usual = beside.median(axis=1).where(beside.notna().sum(axis=1) >= 2)
        earlier = sum(at(v, -k).fillna(usual).where(before >= k, 0.0) for k in (1, 2, 3))
        low, high = STEADY if line == "depreciation" else SHARE
        left = (v - earlier) / usual
        whole &= (usual > 0) & left.between(low, high) & (at(v, 1) <= FALLS_BACK * v)
        if line != "depreciation":
            whole &= pd.concat([at(v, k) for k in (-4, 4)], axis=1).max(axis=1) <= FALLS_BACK * v
    return whole.reindex(df.index).fillna(False).astype(bool)


def impossible_profit(df: pd.DataFrame) -> pd.Series:
    """True where the profit line alone can't be right: many times the company's income and costs, while profit before tax
    less tax and the EPS on its usual shares agree on something else. A real one, such as an associate's profit (Bajaj
    Holdings) or a closed business's loss (Reliance Communications), has no two figures agreeing against it."""
    need = ["net_profit", "total_income", "total_expenses", "profit_before_tax", "tax", "eps"]
    out = pd.Series(False, index=df.index)
    if not {*need, "paid_up_capital", "face_value"} <= set(df.columns):
        return out
    v = df[need].apply(pd.to_numeric, errors="coerce").astype("float64")
    size = v[["total_income", "total_expenses"]].abs().max(axis=1)
    after_tax = (v["profit_before_tax"] - v["tax"].fillna(0)).abs()
    ask = (size > 0) & v["eps"].notna() & (v["net_profit"].abs() > IMPOSSIBLE * size) & (v["net_profit"].abs() > IMPOSSIBLE * after_tax)
    ends = pd.to_datetime(df["period_end"])
    shares = (pd.to_numeric(df["paid_up_capital"]) / df["face_value"].where(df["face_value"] > 0)).astype("float64")
    for i in df.index[ask]:
        by_eps = v.at[i, "eps"] * shares[_near(df.index[df["symbol"] == df.at[i, "symbol"]], ends, i)].median()
        ours = v.at[i, "profit_before_tax"] - (v.at[i, "tax"] if v.at[i, "tax"] == v.at[i, "tax"] else 0)
        out[i] = bool(ours != 0 and abs(by_eps / ours - 1) <= AGREE)
    return out


def faults(df: pd.DataFrame) -> pd.Series:
    """Why each filing is left out: OTHER_COMPANY, YEAR_SO_FAR, OUT_OF_LINE (the lake's own `suspect`), or None."""
    why = pd.Series(None, index=df.index, dtype=object)
    if "suspect" in df:
        why[df["suspect"].fillna(False).astype(bool)] = OUT_OF_LINE
    why[other_company(df)] = OTHER_COMPANY
    sound = df[why.isna()]
    why[sound.index[year_so_far(sound).to_numpy()]] = YEAR_SO_FAR
    return why


def readable(df: pd.DataFrame) -> tuple[pd.DataFrame, pd.DataFrame]:
    """The filings readers can use, and the ones left out with `why`. Units and doubtful figures as filing_units.usable has them."""
    df = filing_units.usable(df).reset_index(drop=True)
    why = faults(df)
    out = df[why.isna()].copy()
    odd = impossible_profit(out)
    if odd.any():
        out.loc[odd, "net_profit"] = np.nan
    return out, df[why.notna()].assign(why=why[why.notna()])
