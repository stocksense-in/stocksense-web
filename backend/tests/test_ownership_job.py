"""Revenue growth has to be in rupees, whatever currency Yahoo gives a company's accounts in."""

import json
from datetime import date
from types import SimpleNamespace

import pandas as pd
import pytest

from stocksense.jobs import ownership
from stocksense.sources import yahoo
from stocksense.symbols import Symbol

INFY = Symbol("INFY", "Infosys Limited", "EQ", "INE009A01021")
TODAY = date(2026, 12, 22)


@pytest.fixture
def accounts(monkeypatch):
    """Yahoo's annual revenue (newest first) and the currency it says it is in."""
    def serve(revenue, currency):
        frame = pd.DataFrame([revenue], index=["Total Revenue"])
        info = {"financialCurrency": currency} if currency else {}
        monkeypatch.setattr(yahoo.yf, "Ticker", lambda t: SimpleNamespace(financials=frame, info=info))
    monkeypatch.setattr(yahoo._limiter, "wait", lambda: None)
    monkeypatch.setattr(ownership.screener, "sales_cagr_3yr", lambda s: None)
    monkeypatch.setattr(ownership.screener, "promoter_holding", lambda s: None)
    return serve


@pytest.fixture
def filed(tmp_path, monkeypatch):
    path = tmp_path / "financials.json"
    path.write_text(json.dumps({"companies": {"INFY": {"metrics": {"as_of": "2026-09-30", "revenue_cagr_3yr": 7.43}}}}))
    monkeypatch.setattr(ownership, "filed_growth", lambda s, real=ownership.filed_growth: real(s, TODAY, path))
    return path


def test_rupee_accounts_are_used_as_they_are(accounts, filed):
    accounts([133.1, 121.0, 110.0, 100.0], "INR")
    found = ownership._ownership(INFY, {})
    assert found["revenue_cagr_3yr"] == 10.0 and not found["foreign"]


def test_dollar_accounts_give_way_to_the_filings(accounts, filed):
    accounts([20.1, 19.3, 18.6, 18.2], "USD")
    assert ownership._ownership(INFY, {})["revenue_cagr_3yr"] == 7.43


def test_dollar_growth_already_stored_is_removed_when_nothing_replaces_it(accounts, monkeypatch):
    accounts([20.1, 19.3, 18.6, 18.2], "USD")
    monkeypatch.setattr(ownership, "filed_growth", lambda s: None)
    row = ownership._merged({"symbol": "INFY", "revenue_cagr_3yr": 3.4, "promoter_holding": 14.0},
                            ownership._ownership(INFY, {"promoter_holding": 14.0}))
    assert row == {"symbol": "INFY", "revenue_cagr_3yr": None, "promoter_holding": 14.0}


def test_dollar_accounts_are_noticed_when_the_statement_is_missing(accounts, filed):
    accounts([], "USD")
    assert ownership._ownership(INFY, {"revenue_cagr_3yr": 3.4})["revenue_cagr_3yr"] == 7.43


def test_unknown_currency_is_not_vouched_for(accounts):
    accounts([133.1, 100.0], None)
    assert yahoo.revenue_growth(INFY) == (None, None)
    assert ownership._merged({"revenue_cagr_3yr": 9.0}, {"revenue_cagr_3yr": None, "foreign": False}) == {"revenue_cagr_3yr": 9.0}


def test_old_or_absent_filings_are_not_used(filed):
    assert ownership.filed_growth("INFY") == 7.43
    assert ownership.filed_growth("TCS") is None
    filed.write_text(json.dumps({"companies": {"INFY": {"metrics": {"as_of": "2025-12-31", "revenue_cagr_3yr": 7.43}}}}))
    assert ownership.filed_growth("INFY") is None
