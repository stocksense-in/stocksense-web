"""STOCKSENSE_NO_YAHOO: with it on, nothing Yahoo Finance or Screener.in said gets out of the API (own_data.py)."""

import json
import sys
from datetime import date, timedelta

import pytest
from fastapi.testclient import TestClient

from stocksense import config, delayed, own_data, published
from stocksense.api.app import create_app
from stocksense.market import DelayedMarket, MarketData

api = sys.modules["stocksense.api.app"]  # the package's `app` is the application itself
TO = (date.today() - timedelta(days=60)).isoformat()
DAYS = [(date.today() - timedelta(days=n)).isoformat() for n in (400, 30, 2, 1)]
# Every figure Yahoo gives here is a number, or a word, that can't come from anywhere else
MARK = 7717.17
TEXT = "Yahooish"


def row(symbol, **over):
    figures = ("market_cap", "price", "price_change_pct", "week52_high", "week52_low", "pe_ratio", "pb_ratio", "roe", "debt_equity", "net_margin",
               "dividend_yield", "promoter_holding", "revenue_cagr_3yr")
    return {"symbol": symbol, "name": f"{symbol} {TEXT}", "sector": "it", "industry": TEXT, **dict.fromkeys(figures, MARK), "composite_score": 77,
            "score_coverage": 6, "last_updated": f"{DAYS[-1]}T18:00:00", "a_column_added_later": MARK, **over}


FILED = {"companies": {"ACME": {"to": TO, "profit": 100.0, "shares": [10.0], "sound": True, "revenue": 1000.0, "equity": 500.0, "growth": {"pct": 12.0, "to": TO}},
                       "ODD": {"to": TO, "profit": -5.0, "shares": [10.0], "sound": False, "revenue": 50.0, "equity": 20.0}},
         "counts": {"ACME": {"to": TO, "n": 10.0, "by": "pattern"}, "ODD": {"to": TO, "n": 10.0, "by": "eps", "open": True}},
         "sheets": {"ACME": {"to": TO, "debt": 100.0, "lease": 50.0, "equity": 600.0, "owners": 500.0}, "ODD": {"to": TO, "debt": 9.0, "lease": 0.0, "equity": 20.0, "owners": 20.0, "doubts": ["leases"]}},
         "listed": {"ACME": ["Acme Limited", "pharma"], "ODD": ["Odd Limited", None]}}
CHARTS = {"days": DAYS, "weeks": DAYS, "symbols": {s: {"d": [90.0, 250.0, 160.0, 200.0], "w": [90.0, 250.0, 160.0, 200.0]} for s in ("ACME", "ODD", "NIFTY50", "SENSEX")}}
STUDY = {"generated_at": DAYS[-1], "data_from": "2012-02-21", "data_through": DAYS[-1], "benchmark": "NIFTY 50", "horizons_days": [1], "method": "m", "notable_share": {"1": 0.1},
         "sector_sources": {"Banking": "NSE index NIFTY_BANK", "Gold": "gold in rupees (Yahoo GC=F × INR=X)"},
         "events": [{"code": c, "label": c, "rule": "r", "occurrences": 9, "first": "2012-06-28", "last": "2026-09-09", "recent": [],
                     "sectors": [{"sector": s, "horizon_days": 1, "n": 9, "mean_excess_pct": 1.0, "median_excess_pct": 1.0, "hit_rate": 0.5, "ci_low_pct": 0.0,
                                  "ci_high_pct": 2.0, "baseline_pct": 0.0, "notable": True} for s in ("Banking", "Gold")]} for c in ("crude_spike", "rbi_cut", "brand_new")]}


def market(make=MarketData, **over):
    symbols = ("ACME", "ODD", "BARE")  # BARE: only Yahoo knows anything about it
    prices = [{"symbol": s, "price": MARK, "change_pct": 7.7, "updated_at": f"{date.today()}T09:00:00"} for s in (*symbols, "SENSEX", "NIFTY50")]
    return make(rows=[row(s) for s in symbols], price_rows=prices, filed=FILED, promoters={"companies": {"ACME": [55.0, TO]}},
                      dividends={"companies": {"ACME": {"ttm_per_share": 4.0}}}, **{"charts": CHARTS, "no_yahoo": True, **over})


@pytest.fixture
def client(monkeypatch):
    def refused(*_):
        raise AssertionError("asked Yahoo")

    monkeypatch.setattr(api.chart, "history", refused)
    monkeypatch.setattr(api, "load_charts", lambda *_: CHARTS)
    return TestClient(create_app(market=market(), analogues=lambda: STUDY, headlines=lambda: [], company_headlines=lambda *_: [], history=refused, valuation=lambda: None))


def test_the_figures_are_the_exchanges_and_the_companys():
    s = market().stock("ACME")
    assert (s.name, s.sector, s.industry) == ("Acme Limited", "pharma", None)
    assert (s.price, s.change_pct, s.week52_high, s.week52_low) == (200.0, 25.0, 250.0, 160.0)  # the close of 400 days ago is outside the year
    assert (s.market_cap, s.pe, s.pb, s.dividend_yield) == (2000.0, 20.0, 4.0, 2.0)
    assert (s.margin, s.roe, s.de, s.cagr, s.promoter) == (10.0, 20.0, 0.25, 12.0, 55.0)
    assert s.score is not None and s.pe_from == "filings"


def test_what_filings_cannot_give_is_blank():
    bare, odd = market().stock("BARE"), market().stock("ODD")
    kept = {"symbol", "name", "sector", "stale", "sources"}
    assert {k for k, v in bare.to_dict().items() if v is not None} <= kept and bare.name == "BARE" and bare.score is None
    assert (odd.market_cap, odd.de, odd.pe_from) == (None, None, "unclear")  # an open count; a doubtful sheet; a loss nothing backs up


def test_with_the_switch_off_yahoo_still_fills_the_gaps():
    s = market(no_yahoo=False).stock("BARE")
    assert (s.pe, s.de, s.industry) == (MARK, MARK, TEXT)


def test_a_column_added_to_the_table_later_does_not_slip_through():
    rows = own_data.rows([row("ACME")], FILED, CHARTS, None)
    assert set(rows[0]) <= {*own_data.COLUMNS, "symbol", "no_yahoo"} and "a_column_added_later" not in rows[0]


def routes(client):
    """Every GET route of the API, with a company or an event filled in."""
    spec = client.get("/openapi.json").json()
    for path, ways in spec["paths"].items():
        if "get" not in ways:
            continue
        for symbol in ("ACME", "ODD", "BARE", "SENSEX") if "{symbol}" in path else ("",):
            yield path.replace("{symbol}", symbol).replace("{code}", "rbi_cut" if "analogues" in path else "120503").replace("{theme_id}", "defence")


# Asked over the network, or nothing to do with a company's figures
ELSEWHERE = ("/ipos", "/ipos/listings")


def test_no_route_gives_anything_away(client):
    seen = 0
    for path in routes(client):
        if path in ELSEWHERE:
            continue
        for query in ("", "?range=1d", "?range=1y") if path.endswith("/history") else ("",):
            answer = client.get(path + query)
            assert answer.status_code in (200, 404, 422, 503), (path, answer.status_code)
            seen += answer.status_code == 200
            text = answer.text.lower()
            for theirs in ("yahoo finance", "yahoo gc", TEXT.lower(), "screener.in", "7717.1"):
                assert theirs not in text, f"{path}{query} gives away {theirs}"
    assert seen > 25


def test_with_delayed_prices_on_too_every_figure_is_filed_and_of_the_old_day(monkeypatch):
    """Decision 47's switch says which day, this one which source."""
    day = delayed.last_day().isoformat()
    old = {"as_of": day, "prices_to": day, "indices": {"NIFTY50": {"day": day, "price": 200.0, "change_pct": 1.0}},
           "stocks": {s: {"day": day, "price": 150.0, "change_pct": 2.0, "high": 160.0, "low": 90.0, "dividends": 3.0} for s in ("ACME", "BARE")},
           "profits": {"ACME": {"to": TO, "profit": 100.0, "shares": [10.0], "sound": True}}}
    files = {delayed.PRICES: old, "geo_analogues.json": {**STUDY, "prices_to": day}}
    monkeypatch.setattr(api, "load_delayed", files.get)
    late = market(charts=None, make=lambda **kw: DelayedMarket(**kw, prices=lambda: old))
    client = TestClient(create_app(market=late, headlines=lambda: [], company_headlines=lambda *_: [], delayed=True))
    acme, bare = late.stock("ACME"), late.stock("BARE")
    assert (acme.name, acme.price, acme.market_cap, acme.pe, acme.pe_from, acme.dividend_yield, acme.de) == ("Acme Limited", 150.0, 1500.0, 15.0, "filings", 2.0, 0.25)
    assert bare.price == 150.0 and (bare.market_cap, bare.pe, bare.pe_from, bare.roe, bare.score) == (None,) * 5
    test_no_route_gives_anything_away(client)
    test_the_event_study_keeps_what_rests_on_other_sources(client)
    old = None  # no prices that are old enough: none at all, and still nothing of Yahoo's
    late.refresh()
    assert late.stock("ACME").price is None and late.stock("ACME").roe is not None and late.indices() == []


def test_the_charts_only_yahoo_has_are_gone(client):
    assert client.get("/stocks/ACME/history?range=1d").json()["points"] == []
    assert client.get("/stocks/SENSEX/history?range=1y").json()["points"] == []
    assert len(client.get("/stocks/ACME/history?range=1mo").json()["points"]) > 1
    assert [i["symbol"] for i in client.get("/market/indices").json()] == ["NIFTY50"]


def test_the_event_study_keeps_what_rests_on_other_sources(client):
    assert [e["code"] for e in client.get("/geopolitics/analogues").json()["events"]] == ["rbi_cut"]
    assert {c["sector"] for c in client.get("/geopolitics/analogues/rbi_cut").json()["sectors"]} == {"Banking"}
    assert client.get("/geopolitics/analogues/crude_spike").status_code == 404


def test_the_published_study_file_is_known_event_by_event():
    """A new kind of event has to be put in OWN_EVENTS, or left out knowingly."""
    theirs = {"crude_spike", "crude_crash", "rupee_fall", "rupee_rally", "global_risk_off", "vix_jump", "us_yield_jump", "gold_spike"}
    doc = json.loads(api.ANALOGUES_PATH.read_text(encoding="utf-8"))
    assert {e["code"] for e in doc["events"]} <= own_data.OWN_EVENTS | theirs


def test_the_public_bundle_is_cleaned_too(tmp_path, monkeypatch):
    import io
    import zipfile
    from dataclasses import replace

    (tmp_path / "geo_analogues.json").write_text(json.dumps(STUDY), encoding="utf-8")
    monkeypatch.setattr(published, "get_settings", lambda: replace(config.get_settings(), no_yahoo=True))
    data, _ = published.pack(tmp_path)
    assert "yahoo" not in zipfile.ZipFile(io.BytesIO(data)).read("geo_analogues.json").decode().lower()
    (tmp_path / delayed.FOLDER).mkdir()
    (tmp_path / delayed.FOLDER / "geo_analogues.json").write_text(json.dumps({**STUDY, "prices_to": delayed.last_day().isoformat()}), encoding="utf-8")
    data, _ = published.pack(tmp_path, delayed_prices=True)
    assert "yahoo" not in zipfile.ZipFile(io.BytesIO(data)).read("delayed/geo_analogues.json").decode().lower()


@pytest.mark.parametrize("value, on", [("", False), ("off", False), ("0", False), ("on", True), ("ture", True)])
def test_a_typo_does_not_leave_it_off(monkeypatch, value, on):
    monkeypatch.setenv("STOCKSENSE_NO_YAHOO", value)
    assert config._strict_switch("STOCKSENSE_NO_YAHOO") is on


def test_sectors_come_from_the_exchange_or_the_kind_of_filing():
    assert own_data.sector("Finance", "bank") == "bank" and own_data.sector("Pharmaceuticals", "company") == "pharma"
    assert own_data.sector(None, "company") is None and own_data.sector("A new label", None) is None
