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
    a profit too big    Kaynes's profit for March 2023 is filed as ₹58 lakh crore; its EPS makes about ₹40 crore. No
                        company in India has made ₹1 lakh crore in a quarter, so a profit beyond that is left blank.
                        A lower line would hide real ones: Reliance Communications lost ₹2,000 crore a quarter in a
                        business it had closed, on almost no sales and with an EPS that leaves it out.

One quarter is out of line and real: April to June 2020, when the lockdown shut cinemas, hotels, showrooms and car plants. Maruti
sold cars for ₹4,107 crore instead of about ₹18,700 crore. The lake's rule for figures out of line (jobs/ingest_results.py) can't
tell that from a slip, so `lockdown` asks the filing itself, and lets it stand only when three things hold that a slip breaks:

    depreciation        is what it is in the quarters around it. The plants were shut, not sold; an amount in the wrong unit, or
                        another company's, takes the depreciation with it
    EPS                 times the company's own number of shares, from the filings beside it, makes the profit
    the lines           add up: sales and other income less costs are the profit before tax

The rules were fixed before looking at which companies they touch (docs/decisions.md 49 and 67). The lake keeps every filing.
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
IMPOSSIBLE = 100_000       # ₹ crore

LOCKDOWN = pd.Timestamp("2020-06-30")
SAME_SHARES = 0.1          # an EPS of a few paise is rounded, and shares are issued between quarters
ADDS_UP = 0.02             # of the costs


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
    before = d["_end"].dt.month.map({9: 1, 12: 2, 3: 3})  # quarters of the year already over
    # By date, not by row: with a quarter missing, four rows back isn't a year (Sejal Glass, December 2025)
    keys = [d["symbol"], d["consolidated"], d["_end"].dt.year * 12 + d["_end"].dt.month]
    whole = before.notna()

    def at(values: pd.Series, k: int) -> pd.Series:
        """The value k quarters later (earlier when negative), where that filing exists."""
        held = values.groupby(keys).last()
        return pd.Series(held.reindex(pd.MultiIndex.from_arrays([keys[0], keys[1], keys[2] + 3 * k])).to_numpy(), index=d.index)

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


def lockdown(df: pd.DataFrame) -> pd.Series:
    """True for April to June 2020 where the filing itself shows that its low sales are real."""
    out = pd.Series(False, index=df.index)
    if not {"depreciation", "eps", "net_profit", "paid_up_capital", "face_value", "revenue", "total_expenses", "profit_before_tax"} <= set(df.columns):
        return out
    d = _in_order(df)
    for i in d.index[(d["_end"] == LOCKDOWN) & (pd.to_numeric(d["revenue"], errors="coerce") > 0)]:
        row = d.loc[i]
        near = d[(d["symbol"] == row["symbol"]) & (d["consolidated"] == row["consolidated"])]
        apart = (near["_end"].dt.year - 2020) * 12 + near["_end"].dt.month - 6
        beside = near[apart.isin((-6, -3, 3, 6))]
        worn, face = beside["depreciation"].median(), pd.to_numeric(beside["face_value"], errors="coerce")
        shares = (beside["paid_up_capital"] / face.where(face > 0))[apart.abs() <= 3].median()
        costs, other = row["total_expenses"], row["other_income"] if pd.notna(row.get("other_income")) else 0.0
        numbers = [worn, shares, row["depreciation"], row["eps"], row["net_profit"], costs, row["profit_before_tax"]]
        if any(pd.isna(v) for v in numbers) or not (worn > 0 and shares > 0 and costs > 0 and row["eps"]):
            continue
        made = abs(row["net_profit"] / (row["eps"] * shares))  # some file a loss per share without its minus sign
        gap, odd = row["revenue"] + other - costs - row["profit_before_tax"], row.get("exceptional_items")
        adds_up = min(abs(gap), abs(gap + odd) if pd.notna(odd) else abs(gap)) <= ADDS_UP * costs
        out[i] = STEADY[0] <= row["depreciation"] / worn <= STEADY[1] and abs(made - 1) <= SAME_SHARES and adds_up
    return out


def impossible_profit(df: pd.DataFrame) -> pd.Series:
    """True where the profit is more than any company here has made in a quarter, many times over."""
    return pd.to_numeric(df["net_profit"], errors="coerce").abs() > IMPOSSIBLE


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
