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

# Companies the draw reached whose ending couldn't be sourced: {symbol: why}. None had to be.
PASSED_OVER: dict[str, str] = {}

# ── how each round ended ────────────────────────────────────────────────────
#
# `does` is all the reader is told before the reveal. Every event is a fact from a filing or a notice, dated by it, with no
# view of anyone's conduct and nobody's name. `after` says what the case can and can't teach, whichever way it went.
_NSE = "https://nsearchives.nseindia.com/corporate/"
_PRICES = "NSE’s daily price files"
_ACTIONS = "NSE’s list of corporate actions"


def _e(day: str, text: str, source: str, file: str | None = None) -> dict:
    return {"date": day, "text": text, "source": source, "url": (file if file.startswith("http") else _NSE + file) if file else None}


ENDINGS: dict[str, dict] = {
    "RNAVAL": {
        "name": "Reliance Naval and Engineering", "then": "Pipavav Defence and Offshore Engineering", "does": "Builds large equipment, for the government and for private customers",
        "events": [
            _e("2015-04-01", "The company told the exchange that its lenders had agreed to restructure its debt. A reader on the day could have known this too.", "Company filing on NSE", "pipavav_04012015104701_2.zip"),
            _e("2020-01-17", "The company told the exchange that the tribunal had admitted a bank’s claim of ₹1,159 crore: its insolvency case had begun.", "Company filing on NSE", "RNAVAL_17012020215158_Letter_to_SE_NCLT_247.pdf"),
            _e("2022-12-29", "It filed the tribunal’s order approving a rescue plan by a new owner.", "Company filing on NSE", "RNAVAL_29122022111623_Orderregardingapprovalofresolutionplansw.pdf"),
            _e("2023-07-11", "NSE said trading would stop on 14 July 2023, because the tribunal’s order reduced the share capital.", "NSE notice to members"),
        ],
        "after": "Five of the six signs showed, and it still took more than four years to reach the tribunal. Figures can show strain. They don’t show when it ends.",
    },
    "GMRAIRPORT": {
        "name": "GMR Airports", "then": "GMR Infrastructure", "does": "Builds and runs large public works",
        "events": [
            _e("2016-05-13", "It announced that lenders to one of its power companies would turn part of their loans into shares.", "Company filing on NSE", "GIPressReleaseGILannouncesSDRofGMRRajahmundryEnergyLtd3052016_13052016191455_222.zip"),
            _e("2020-02-20", "It announced a partnership with Groupe ADP, a French airport company, for its airports business.", "Company filing on NSE", "GMRINFRA_20022020221247_GMRPressReleasestrategicpaternership20022020.pdf"),
            _e("2020-07-07", "It announced that the deal with Groupe ADP was complete.", "Company filing on NSE", "GMRINFRA_07072020214708_GILPressRelease.pdf"),
        ],
        "after": "It showed four of the six signs and came through: lenders to a power company took shares for loans, and a new partner put money into its airports. Neither was in the table you read, so nobody could have counted on them.",
    },
    "NCC": {
        "name": "NCC", "then": None, "does": "Builds roads, buildings and waterworks for others",
        "events": [
            _e("2014-09-18", "Its shares went ex-rights: owners could buy 7 new shares for every 6 they held, at ₹20 each. That brought in new money from its own shareholders.", _ACTIONS),
        ],
        "after": "Interest was taking nearly all it earned and most of its promoters’ shares were pledged. New money from shareholders came a year later. Someone who stayed away read the figures correctly, and missed a large gain.",
    },
    "WELCORP": {
        "name": "Welspun Corp", "then": None, "does": "Makes steel pipes",
        "events": [
            _e("2019-05-27", "It issued shares to complete the merger of Welspun Pipes into it.", "Company filing on NSE", "WELCORP_27052019192643_ALLOTMENTOFSHARES_559.pdf"),
        ],
        "after": "No sign showed, and the company had no official trouble. Its shares were still worth less after five years than at the start. A sound company and a good investment aren’t the same thing.",
    },
    "SUNILHITEC": {
        "name": "Sunil Hitech Engineers", "then": None, "does": "A construction contractor",
        "events": [
            _e("2018-09-14", "The company told the exchange that the tribunal had admitted a petition against it: its insolvency case had begun.", "Company filing on NSE", "SUNILHITEC_14092018195930_Intimation_857.pdf"),
            _e("2019-06-29", "It told the exchange that liquidation had begun: the company was to be wound up and its assets sold.", "Company filing on NSE", "SUNILHITEC_29062019184028_IntimationofLiquidation_401.pdf"),
            _e("2019-07-16", "Last day of trading.", "NSE notice to members, 9 July 2019"),
            _e("2021-02-24", "NSE removed the share from its list.", "NSE delisting notice", "SUNILHITEC_03022021210107_delisting_eng.pdf"),
        ],
        "after": "None of the six signs showed. Interest was covered 1.7 times, which is thin but above the line. You couldn’t have seen this coming from these figures, and nobody should tell you that you missed it.",
    },
    "VGUARD": {
        "name": "V-Guard Industries", "then": None, "does": "Makes electrical goods for homes",
        "events": [
            _e("2016-08-30", "Each ₹10 share was split into ten ₹1 shares.", _ACTIONS),
            _e("2017-03-15", "Owners got 2 free shares for every 5 they held.", _ACTIONS),
        ],
        "after": "The figures were calm and the shares did very well. Most calm companies didn’t do this well: the group’s middle result, below, is the fairer guide.",
    },
    "GUJNRECOKE": {
        "name": "Gujarat NRE Coke", "then": None, "does": "Makes a fuel that steel plants need",
        "events": [
            _e("2017-04-10", "The company told the exchange that the tribunal had admitted its own application, and that its insolvency case began on 7 April 2017.", "Company filing on NSE", "SE10042017_10042017141006_028.zip"),
            _e("2018-01-11", "The tribunal ordered its liquidation.", "Orders listed by the Insolvency and Bankruptcy Board of India", "https://ibbi.gov.in/claims/order-process/L51909WB1986PLC040098"),
            _e("2018-02-09", "Last day of trading.", _PRICES),
            _e("2021-09-27", "NSE gave notice that it would remove the share from its list.", "NSE delisting notice", "GUJNRECOKE_27092021193237_Final_Public_Notice_English.pdf"),
        ],
        "after": "Five of the six signs showed, after a year that lost ₹561 crore. Here the figures did warn, almost three years ahead.",
    },
    "LEEL": {
        "name": "LEEL Electricals", "then": "Lloyd Electric & Engineering", "does": "Makes cooling equipment and its parts",
        "events": [
            _e("2017-06-08", "Its shares went ex-dividend for a special dividend of ₹20 a share, about a tenth of what a share cost on the day you read about.", _ACTIONS),
            _e("2019-08-16", "NSE said it would suspend trading from 19 August 2019 because the company hadn’t complied with the listing rules. After that it traded about once a week.", "NSE notice to members"),
            _e("2020-03-05", "The company told the exchange that its insolvency case had begun. The tribunal’s order was dated 4 March 2020.", "Company filing on NSE", "LEEL_05032020180844_IntimationforCIRP.pdf"),
            _e("2020-03-09", "Last day of trading.", _PRICES),
            _e("2022-07-21", "It filed the tribunal’s liquidation order, dated 6 December 2021.", "Company filing on NSE", "LEEL_21072022174657_NCLTOrderforLiquidation06122021_leelElectrical.pdf"),
        ],
        "after": "Sales and profit were rising, interest was covered twice and no shares were pledged. Nothing in the figures of that day pointed to this. Reading them again each year matters more than one good look.",
    },
    "GTOFFSHORE": {
        "name": "GOL Offshore", "then": None, "does": "Hires out vessels and equipment to oil companies",
        "events": [
            _e("2016-04-06", "Its board approved in principle that lenders turn debt into as much as 74% of its shares.", "Company filing on NSE", "DisclosureunderRegulation30ofLODR_06042016173718_586.zip"),
            _e("2017-05-08", "The company told the exchange that the Bombay High Court had admitted petitions by two banks to wind it up.", "Company filing on NSE", "update08052017_08052017173056_145.zip"),
            _e("2017-07-18", "Last day of trading. The court had appointed a provisional liquidator.", "NSE notice to members, 11 July 2017"),
            _e("2018-07-02", "NSE removed the share from its list.", "NSE delisting notice", "13th_Final_Public_Notice_15062018_English_18062018180050.zip"),
        ],
        "after": "No sign crossed our lines, though 48% of the promoters’ shares were pledged and interest took a large share of what it earned. A year later it reported a loss. Lines are ours; a figure just inside one deserves a second look.",
    },
    "ORBITCORP": {
        "name": "Orbit Corporation", "then": None, "does": "Builds and sells homes",
        "events": [
            _e("2017-05-29", "NSE moved the share to its series for companies that haven’t met the listing rules.", _PRICES),
            _e("2018-02-05", "Last day of trading.", _PRICES),
            _e("2018-07-26", "NSE gave notice that it would remove the share from its list on 8 August 2018.", "NSE delisting notice", "14th_Final_Public_Notice_27072018_English_26072018183517.zip"),
        ],
        "after": "Sales had fallen two years running, and the interest was more than half of sales. The figures did warn, but the share price rose by more than half in the first year before it fell. A warning isn’t a date.",
    },
    "GNFC": {
        "name": "Gujarat Narmada Valley Fertilizers & Chemicals", "then": None, "does": "Makes fertilisers and other products for farms and factories",
        "events": [],
        "after": "No sign showed, yet the very next year it reported a loss, and then recovered. An ordinary company has bad years too, and one of them isn’t the end.",
    },
    "BALRAMCHIN": {
        "name": "Balrampur Chini Mills", "then": None, "does": "Makes sugar",
        "events": [
            _e("2017-01-12", "It went ex-date for a buyback: the company was buying back some of its own shares.", _ACTIONS),
        ],
        "after": "In three years its profit went from ₹7 crore to ₹162 crore and back to ₹7 crore. A business whose years differ this much shows signs in every bad one. Look at several years, and at others in the same trade, before you read one bad year as the start of the end.",
    },
    "JETAIRWAYS": {
        "name": "Jet Airways (India)", "then": None, "does": "A transport company",
        "events": [
            _e("2019-04-17", "It announced that it had stopped its operations for the time being.", "Company filing on NSE", "JETAIRWAYS_17042019185701_BSENSE170419_121.pdf"),
            _e("2019-06-24", "It told the exchange that its insolvency case had begun. The tribunal’s order was dated 20 June 2019.", "Company filing on NSE", "listcontract1_24062019104738_JETAIRWAY_121.zip"),
            _e("2024-11-07", "The Supreme Court ordered its liquidation, after an approved rescue plan wasn’t carried out. It was also the last day of trading.", "Company filing on NSE", "JETAIRWAYS_07112024231908_SCOrder.pdf"),
        ],
        "after": "It had lost money three years running. The next year it reported a profit, and by January 2018 the shares had tripled. Someone who acted on these figures would have looked wrong for years.",
    },
}
