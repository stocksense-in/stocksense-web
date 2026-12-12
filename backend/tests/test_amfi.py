from datetime import date

import pytest

from stocksense.sources import amfi

# Cut from NAVAll.txt (11 Dec 2026): section and AMC lines between rows, "-" for a missing ISIN.
NAVALL = """Scheme Code;ISIN Div Payout/ ISIN Growth;ISIN Div Reinvestment;Scheme Name;Plan;Option;Net Asset Value;Date

Open Ended Schemes(Equity Scheme - Flexi Cap Fund)

PPFAS Mutual Fund

122639;INF879O01027;-;Parag Parikh Flexi Cap Fund;Direct Plan;Growth;96.5525;10-Dec-2026
153964;INF879O01308;-;Parag Parikh Flexi Cap Fund;Direct Plan;IDCW;24.1100;10-Dec-2026

Open Ended Schemes(Equity Schemes - Large Cap Fund)

SBI Mutual Fund

119598;INF200K01QX4;-;SBI Large Cap Fund;Direct Plan;Growth;110.7600;11-Dec-2026
119599;INF200K01QY2;INF200K01QZ9;SBI Large Cap Fund;Regular Plan;IDCW Option;61.2300;11-Dec-2026
100999;INF200K01ZZ9;-;SBI Old Fund;Direct Plan;Growth;N.A.;11-Dec-2026

Close Ended Schemes(Income)

Kotak Mahindra Mutual Fund

140001;INF174K01AA1;-;Kotak FMP Series 300 - Direct Plan - Growth;;;12.3400;11-Dec-2026
"""

# Cut from the NAV history report for 9 Dec 2016: other column order, spaces inside the brackets,
# and no Plan/Option for old rows (the name carries them).
HISTORY = """Scheme Code;Scheme Name;Plan;Option;ISIN Div Payout/ISIN Growth;ISIN Div Reinvestment;Net Asset Value;Date\r
\r
Open Ended Schemes ( Hybrid Schemes - Balanced Advantage Fund/ Dynamic Asset Allocation )\r
\r
\r
ICICI Prudential Mutual Fund\r
120377;ICICI Prudential Balanced Advantage Fund - Direct Plan - Growth;;;INF109K01Z48;;31.0700;09-Dec-2016\r
120378;ICICI Prudential Balanced Advantage Fund - Direct Plan - Dividend;;;INF109K01Z55;INF109K01Z63;15.1100;09-Dec-2016\r
"""


def test_parses_navall_rows_with_their_section_and_amc():
    rows = amfi.parse_nav(NAVALL)
    assert [r["code"] for r in rows] == [122639, 153964, 119598, 119599, 140001]  # the N.A. row is left out
    ppfas = rows[0]
    assert ppfas == {"code": 122639, "name": "Parag Parikh Flexi Cap Fund", "amc": "PPFAS Mutual Fund", "structure": "open",
                     "category_raw": "Equity Scheme - Flexi Cap Fund", "plan_raw": "Direct Plan", "option_raw": "Growth",
                     "isin_growth": "INF879O01027", "isin_reinvest": None, "nav": 96.5525, "date": date(2026, 12, 10)}
    assert rows[3]["isin_reinvest"] == "INF200K01QZ9" and rows[3]["amc"] == "SBI Mutual Fund"
    assert rows[4]["structure"] == "close" and rows[4]["category_raw"] == "Income" and rows[4]["plan_raw"] is None


def test_parses_the_history_report_by_its_own_header():
    rows = amfi.parse_nav(HISTORY)
    assert [(r["code"], r["nav"], r["date"]) for r in rows] == [(120377, 31.07, date(2016, 12, 9)),
                                                                 (120378, 15.11, date(2016, 12, 9))]
    assert rows[0]["category_raw"] == "Hybrid Schemes - Balanced Advantage Fund/ Dynamic Asset Allocation"
    assert rows[1]["isin_growth"] == "INF109K01Z55" and rows[1]["isin_reinvest"] == "INF109K01Z63"
    assert amfi.parse_nav("<html>Service unavailable</html>") == []


@pytest.mark.parametrize("label, name, expected", [
    ("Equity Scheme - Large Cap Fund", "", ("Equity", "Large Cap")),
    ("Equity Schemes - Large Cap Fund", "", ("Equity", "Large Cap")),
    ("Equity Scheme - Sectoral/ Thematic", "", ("Equity", "Sectoral/Thematic")),
    ("Equity Schemes - Sectoral Fund", "", ("Equity", "Sectoral/Thematic")),
    ("Equity Schemes - Thematic Fund", "", ("Equity", "Sectoral/Thematic")),
    ("Equity Scheme - ELSS", "", ("Equity", "ELSS (Tax Saver)")),
    ("Equity Schemes - ELSS- Tax Saver Fund", "", ("Equity", "ELSS (Tax Saver)")),
    ("Debt Scheme - Low Duration Fund", "", ("Debt", "Ultra Short to Short Term")),
    ("Income/Debt Oriented Schemes - Ultra Short to Short Term Fund", "", ("Debt", "Ultra Short to Short Term")),
    ("Debt Scheme - Dynamic Bond", "", ("Debt", "Dynamic Term")),
    ("Debt Scheme - Banking and PSU Fund", "", ("Debt", "Banking and PSU")),
    ("Income/Debt Oriented Schemes - Banking and PSU Debt Fund", "", ("Debt", "Banking and PSU")),
    ("Debt Scheme - Gilt Fund with 10 year constant duration", "", ("Debt", "10-year Constant Maturity Gilt")),
    ("Hybrid Scheme - Dynamic Asset Allocation or Balanced Advantage", "", ("Hybrid", "Balanced Advantage")),
    ("Hybrid Schemes - Balanced Advantage Fund/ Dynamic Asset Allocation", "", ("Hybrid", "Balanced Advantage")),
    ("Hybrid Schemes - Equity Savings Fund", "", ("Hybrid", "Equity Savings")),
    ("Solution Oriented Scheme - Children’s Fund", "", ("Solution Oriented", "Children's")),
    ("Children’s Fund - Childrens' Fund", "", ("Solution Oriented", "Children's")),
    ("Solution Oriented Schemes ** - Retirement Fund", "", ("Solution Oriented", "Retirement")),
    ("Other Scheme - Index Funds", "UTI Nifty 50 Index Fund", ("Index Fund", "Index Fund (Equity)")),
    ("Other Scheme - Index Funds", "Axis CRISIL IBX SDL May 2027 Index Fund", ("Index Fund", "Index Fund (Debt)")),
    ("Other Scheme - Index Funds", "HDFC Nifty LargeMidcap250 Plus 8-13 yr G-sec 70:30 Index Fund",
     ("Index Fund", "Index Fund (Hybrid)")),
    ("Index Funds - Equity Funds", "", ("Index Fund", "Index Fund (Equity)")),
    ("Other Scheme - FoF Overseas", "", ("Fund of Funds", "FoF Overseas")),
    ("Overseas Fund of Funds - Fund of Funds investing overseas", "", ("Fund of Funds", "FoF Overseas")),
    ("Fund of Funds Scheme (Domestic) - Fund of Funds Scheme (Domestic)", "", ("Fund of Funds", "FoF Domestic")),
    ("Other Scheme - Other  ETFs", "", ("ETF", "Other ETF")),
    ("Exchange Traded Funds (ETFs) - Gold ETF", "", ("ETF", "Gold ETF")),
    ("Life Cycle Funds - Life Cycle Fund with Maturity of 15 Years", "", ("Life Cycle", "Life Cycle (15 years)")),
    ("Income", "", None),  # pre-2018 labels: old plans never recategorised
    ("Growth", "", None),
    ("Equity Scheme - Something New", "", None),
])
def test_both_spellings_map_to_one_sebi_category(label, name, expected):
    assert amfi.category_of(label, name) == expected


@pytest.mark.parametrize("plan_raw, option_raw, name, plan, option", [
    ("Direct Plan", "Growth Option", "Axis Children's Fund", "direct", "growth"),
    ("Regular Plan", "IDCW Payout", "Any Fund", "regular", "idcw"),
    ("Direct Plan", "Cumulative", "ICICI Prudential Healthcare Fund", "direct", "growth"),
    ("Direct Plan", "IDWC Option", "Canara Robeco Manufacturing Fund", "direct", "idcw"),  # AMFI's typo
    ("Direct Plan", "Bonus Option", "Any Fund", "direct", "bonus"),
    (None, None, "ICICI Prudential Balanced Advantage Fund - Direct Plan - Growth", "direct", "growth"),
    (None, None, "Templeton India Dividend Yield Fund - Direct - Growth", "direct", "growth"),
    (None, None, "Templeton India Dividend Yield Fund - Direct - Dividend", "direct", "idcw"),
    (None, None, "HDFC Equity Fund", None, None),  # before 2013: one plan, no label
    ("Direct Plan", "Unclaimed Redemption Plan", "Quant Liquid Fund", "direct", None),
])
def test_plan_and_option(plan_raw, option_raw, name, plan, option):
    assert amfi.plan_of(plan_raw, name) == plan
    assert amfi.option_of(option_raw, name) == option


def test_side_pockets_and_unclaimed_money_are_not_funds():
    assert amfi.is_special("Franklin India Credit Risk Fund - Segregated Portfolio 1")
    assert amfi.is_special("Quant Liquid Fund", "Unclaimed Redemption Investor Education Plan")
    assert not amfi.is_special("Franklin India Short-Term Income Plan (no. of segregated portfolios- 3)")
    assert not amfi.is_special("Parag Parikh Flexi Cap Fund", "Growth")


def test_scheme_master_csv():
    text = ('AMC,Code,Scheme Name,Scheme Type,Scheme Category,Scheme NAV Name,Scheme Minimum Amount,Launch Date, Closure Date,'
            'ISIN Div Payout/ ISIN GrowthISIN Div Reinvestment\n'
            'PPFAS Asset Management Pvt. Ltd.,122639,Parag Parikh Flexi Cap Fund,Open Ended,Equity Scheme - Flexi Cap Fund,'
            'Parag Parikh Flexi Cap Fund - Direct Plan - Growth,1000,13-May-2013,21-May-2013,INF879O01027\n'
            'SBI Funds Management Limited,119598,SBI Large Cap Fund,Open Ended,Equity Scheme - Large Cap Fund,'
            '"SBI Large Cap Fund - Direct Plan - Growth","Rs. 5,000/- and in multiples of Re. 1/- thereafter",'
            '23-Dec-2005,,INF200K01QX4\n')
    assert amfi.parse_scheme_data(text) == [
        {"code": 122639, "amc_company": "PPFAS Asset Management Pvt. Ltd.", "min_investment": 1000.0,
         "launched": date(2013, 5, 13)},
        {"code": 119598, "amc_company": "SBI Funds Management Limited", "min_investment": 5000.0,
         "launched": date(2005, 12, 23)},
    ]


def test_history_url_names_one_day():
    assert amfi.history_url(date(2026, 12, 4)).endswith("frmdt=04-Dec-2026&todt=04-Dec-2026")
