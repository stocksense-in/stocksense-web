"""Exceptional items: read with their sign, told in words, never taken out of a profit. Figures are from the raw filings."""

from datetime import date
from types import SimpleNamespace

import pandas as pd
import pytest

from stocksense import earnings, exceptional, filed, financials
from stocksense.sources import nse_integrated, nse_results

ENDS = [date(2024, 12, 31), date(2025, 3, 31), date(2025, 6, 30), date(2025, 9, 30), date(2025, 12, 31), date(2026, 3, 31)]


def crompton(items=(0.0, 0.0, 0.0, -20.36, -20.04, -716.04), before=(150.0, 230.0, 165.0, 120.0, 140.0, 232.44)) -> pd.DataFrame:
    """The last two quarters are Crompton's; the profit is the one before tax less a quarter of its gain."""
    rows = [{"symbol": "CROMPTON", "period_end": end, "consolidated": True, "kind": "company", "bank": False, "source": "nse_integrated",
             "revenue": 2000.0, "net_revenue": 2000.0, "other_income": 10.0, "total_income": 2010.0, "total_expenses": 2010.0 - b, "depreciation": 40.0,
             "profit_before_tax": b + i, "exceptional_items": i, "tax": 40.0, "net_profit": b + i - 40, "eps": (b + i - 40) / 64, "paid_up_capital": 128.0,
             "face_value": 2.0, "corrections": "", "doubtful": "", "suspect": False} for end, i, b in zip(ENDS, items, before)]
    return pd.DataFrame(rows)


@pytest.mark.parametrize("before,item,after,want", [
    (232.44, -716.04, -483.6, -716.04),   # Crompton, March 2026
    (100.0, 40.0, 60.0, -40.0),           # a cost typed without its minus
    (100.0, 40.0, 140.0, 40.0),
    (100.0, 0.0, 100.0, 0.0),
    (100.0, 40.0, 95.0, None),            # the three lines don't add up
    (None, 40.0, 95.0, None),
    (100.0, None, 100.0, None),
])
def test_the_sum_shows_which_way_it_went(before, item, after, want):
    assert exceptional.signed(before, item, after) == want


def test_told_when_a_tenth_of_the_profit_before_it():
    q = crompton()
    assert exceptional.of(q.iloc[[5]]) == {"exceptional": -716.04, "before_exceptional": 232.44}
    assert exceptional.of(q.iloc[[0]]) == {}
    assert exceptional.of(crompton(items=(0, 0, 0, 0, 0, -20.0)).iloc[[5]]) == {}
    assert exceptional.of(q.assign(exceptional_items=[None] * 6)) == {}


def test_the_bars_keep_the_filed_profit_and_a_note_says_what_is_in_it():
    entry = financials.build(crompton())["companies"]["CROMPTON"]
    last = entry["quarters"][-1]
    assert last["net_profit"] == pytest.approx(-523.6) and last["exceptional"] == -716.04
    assert "exceptional" not in entry["quarters"][0]
    assert entry["notes"]["quarters"][0] == ("The quarter to March 2026 includes ₹716 crore of costs the company files as exceptional. "
                                             "Before them and tax it made ₹232 crore, and with them it lost ₹484 crore.")
    assert "don’t say what it was" in entry["notes"]["quarters"][-1]
    assert entry["notes"]["years"][0].startswith("The year to March 2026 includes ₹756 crore of costs")


def test_nothing_exceptional_nothing_said():
    assert financials.build(crompton(items=(0.0,) * 6))["companies"]["CROMPTON"]["notes"]["quarters"] == []


def test_figures_worked_out_from_that_profit_say_so():
    got = financials.build_earnings(crompton())["CROMPTON"]
    assert got["one_off"] == [-756.44, 657.44]
    stock = SimpleNamespace(one_off=got["one_off"], pe=None, pe_from="loss", pe_to="2026-03-31", sources={"margin": ["filings", "2026-03-31"]}, margin=-5.0)
    assert "₹756 crore of costs the company files as exceptional" in earnings.note(stock)
    assert "₹756 crore of costs the company files as exceptional" in filed.note("margin", stock)


def xbrl(before, item, after) -> str:
    facts = "".join(f'<in-capmkt:{n} contextRef="{c}" decimals="-5">{v}</in-capmkt:{n}>' for c, k in (("OneD", 1), ("FourD", 3)) for n, v in
                    (("ProfitBeforeExceptionalItemsAndTax", before * k), ("ExceptionalItemsBeforeTax", item * k), ("ProfitBeforeTax", after * k)))
    return f"""<?xml version="1.0"?><xbrli:xbrl xmlns:xbrli="http://www.xbrl.org/2003/instance" xmlns:in-capmkt="http://example/in-capmkt">
      <xbrli:context id="OneD"><xbrli:period><xbrli:startDate>2026-01-01</xbrli:startDate><xbrli:endDate>2026-03-31</xbrli:endDate></xbrli:period></xbrli:context>
      <xbrli:context id="FourD"><xbrli:period><xbrli:startDate>2025-04-01</xbrli:startDate><xbrli:endDate>2026-03-31</xbrli:endDate></xbrli:period></xbrli:context>
      {facts}</xbrli:xbrl>"""


def test_read_from_the_quarter_of_an_xbrl_filing():
    assert nse_integrated.exceptional_items(xbrl(2324400000, -7160400000, -4836000000), date(2026, 3, 31)) == pytest.approx(-716.04)


def test_the_older_feed_names_the_line_before_it_in_two_ways():
    base = {"symbol": "ABC", "fromDate": "01-Oct-2015", "toDate": "31-Dec-2015", "consolidated": "Non-Consolidated", "audited": "Un-Audited", "bank": "N",
            "indAs": "-", "format": "Old", "params": "x", "seqNumber": "1", "filingDate": "01-Feb-2016 10:00:00", "broadCastDate": "01-Feb-2016 10:00:00"}
    new = nse_results.normalise(base, {"resultsData2": {"re_pro_bef_int_n_excep": "1000", "re_excepn_items_new": "-400", "re_pro_loss_bef_tax": "600"}})
    old = nse_results.normalise(base, {"resultsData2": {"re_pro_bef_int_n_excep": "1300", "re_pro_aft_int_bef_excep": "1000", "re_excepn_items_new": "-400",
                                                         "re_pro_loss_bef_tax": "600"}})
    assert new["exceptional_items"] == old["exceptional_items"] == pytest.approx(-4.0)
