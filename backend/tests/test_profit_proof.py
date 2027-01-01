"""Profits that the EPS and the tax lines don't simply confirm, proved from the whole statement (profit_proof.py), and share counts typed as capital."""

import pandas as pd
import pytest

from stocksense import earnings, financials
from stocksense import profit_proof as pp


def facts(before, tax, whole, **more):
    return {"ProfitBeforeTax": before * 1e7, "TaxExpense": tax * 1e7, "ProfitLossForPeriod": whole * 1e7, **{k: v * 1e7 for k, v in more.items()}}


def test_a_statement_adds_up_with_the_lines_after_tax():
    sold = facts(-38.0, 2.0, 55.4, ProfitLossFromDiscontinuedOperationsAfterTax=95.4)  # Axiscades, September 2026
    assert pp.statement(sold) == {"owners": pytest.approx(55.4), "whole": pytest.approx(55.4)}
    assert pp.statement(facts(-38.0, 2.0, 55.4)) is None, "nothing explains it"
    assert pp.statement({"ProfitBeforeTax": 1e7}) is None
    group = facts(150.0, 40.0, 110.0, ProfitOrLossAttributableToOwnersOfParent=58.6, ProfitOrLossAttributableToNonControllingInterests=51.4)
    assert pp.statement(group)["owners"] == pytest.approx(58.6)
    assert pp.statement({**group, "ProfitOrLossAttributableToNonControllingInterests": 1e7}) is None


def q(owners, eps, whole=None, shares=10.0):
    return {"owners": owners, "whole": whole or owners, "eps": eps, "shares": shares}


@pytest.mark.parametrize("quarters, why", [
    ([q(50, 5.0), q(60, 6.0), q(56, 24.17), q(58, 5.8)], "owners"),              # one EPS typed for nine months
    ([q(5, 2.0), q(6, 2.4), q(7, 2.8), q(8, 3.2)], "year"),                      # each at a yearly rate
    ([q(50, 9.0, 90), q(55, 10.0, 100), q(60, 11.0, 110), q(65, 12.0, 120)], "whole"),
    ([q(50, 5.0), q(60, 6.0), q(56, 24.17), q(58, 9.9)], None),                  # two of them wrong
    ([q(50, 5.0), q(-60, -6.0), q(56, 5.6), q(-45, -4.5)], None),                # all but cancelled out
    ([q(50, 5.0), q(60, 6.0), q(56, 5.6)], None),
])
def test_three_quarters_have_to_follow_one_reading(quarters, why):
    assert pp.proved(quarters) == why


def test_a_longer_period_that_disagrees_is_a_doubt():
    four = [q(50, 5.0), q(60, 6.0), q(56, 5.6), q(58, 5.8)]
    assert pp.proved(four, [(110.5, 110.0, 110.0)]) == "owners"
    assert pp.proved(four, [(70.0, 110.0, 110.0)]) is None


def test_the_number_of_shares_typed_as_the_capital():
    # Vaishali Pharma: 13.05 crore shares of ₹2, filed as a capital of ₹13.05 crore; in December it filed ₹26.09 crore
    year = pd.DataFrame({"net_profit": [0.35, 2.1, 1.5, 0.9], "eps": [0.03, 0.16, 0.115, 0.07]})
    made = earnings.eps_range(year)
    assert made[0] <= 13.05 <= made[1]
    assert earnings.typed_count(13.05, 6.525, made) == 13.05
    assert earnings.typed_count(26.1, 13.05, made) is None, "the capital is right"
    assert earnings.typed_count(40.0, 20.0, made) is None, "neither is what the EPS says"
    assert earnings.eps_range(year.assign(eps=[0.03, 0.16, 0.5, 0.07])) is None, "no number of shares fits them all"


def test_a_filing_without_its_capital_takes_it_from_the_other_one():
    rows = pd.DataFrame([{"symbol": "ACME", "period_end": "2026-09-30", "consolidated": True, "paid_up_capital": 0.0, "face_value": 0.0},
                         {"symbol": "ACME", "period_end": "2026-09-30", "consolidated": False, "paid_up_capital": 15.5, "face_value": 2.0},
                         {"symbol": "ALONE", "period_end": "2026-09-30", "consolidated": True, "paid_up_capital": 0.0, "face_value": 0.0}])
    got = financials.with_capital(rows)
    assert got["paid_up_capital"].tolist() == [15.5, 15.5, 0.0] and got["face_value"].tolist() == [2.0, 2.0, 0.0]
