"""
What was read by hand for /spot-the-trouble (spot_trouble.py): insolvency filings the code misreads, and how each round ended.
"""

from __future__ import annotations

# ── insolvency cases, read filing by filing ─────────────────────────────────
#
# insolvency.py reads one filing at a time and is careful about companies in insolvency today. Here one stray filing would
# count a sound company as one that ended in trouble, so after the first run every company with three or fewer such filings,
# and every one whose case was soon stayed or set aside, was read by hand, whatever signs it showed and whether or not it
# could become a round. None: no case of its own that counts. A date: the first filing of the case that does.
_THEIRS = "the filing is about another company's case, which this one lent to, worked for or was buying"
_UNDONE = "opened, then stayed, set aside, withdrawn or settled within 180 days (the time the law first gives a case), with none running after"

CASES: dict[str, tuple[str | None, str]] = {
    **{s: (None, _THEIRS) for s in ("ADANIPOWER", "BBOX", "IFGLEXPOR", "JINDALSAW", "JKPAPER", "JSWENERGY", "JSWSTEEL", "NBCC", "POONAWALLA",
                                    "SANDHAR", "SESHAPAPER", "THOMASCOOK", "VEDL")},
    **{s: (None, _UNDONE) for s in ("ASHAPURMIN", "BGRENERGY", "BLKASHYAP", "DCW", "HITECHGEAR", "INOXWIND", "MCLEODRUSS", "NAGAFERT", "ORISSAMINE",
                                    "RAMANEWS", "SADBHAV", "SUPREMEENG", "SUPREMEINF", "TITAGARH", "VIPULLTD", "WABAG")},
    "3IINFOTECH": (None, "a court admitted a winding-up petition in August 2016, held its order back and appointed no liquidator"),
    "PCJEWELLER": (None, "a bank's petition of 2023 was withdrawn in April 2024 without being admitted"),
    "EASUNREYRL": ("2022-10-06", "the case of November 2017 was set aside in December 2017; liquidation came in 2022"),
    "NAGAROIL": ("2019-04-24", "the filing of April 2018 is about its associate"),
}

# Removed by the exchange (compulsory delisting) without ever trading in its non-compliance series: the notice's date.
REMOVED: dict[str, str] = {"DRDATSONS": "2018-06-18", "GTOFFSHORE": "2018-06-18", "HANUNG": "2019-09-24"}
