import pytest
from fastapi.testclient import TestClient

from conftest import ROWS
from pdf_fixture import SAMPLE_DRHP, make_pdf
from stocksense.api import create_app
from stocksense.sources.news import Headline


@pytest.fixture
def client(market):
    headlines = lambda: [Headline("Brent crude jumps on Hormuz fears", "https://x", "Test", None)]  # noqa: E731
    history = lambda symbol, range_: [(1, 100.0), (2, 101.5)]  # noqa: E731
    return TestClient(create_app(market=market, headlines=headlines, history=history))


def test_health_reports_source_and_counts(client):
    body = client.get("/health").json()
    assert body["data_source"] == "fixture"
    assert body["stocks"] == len(ROWS)
    assert body["stale"] == 1


def test_long_answers_are_compressed_for_browsers_that_ask(client):
    path = "/stocks?page_size=100"
    packed = client.get(path, headers={"Accept-Encoding": "gzip"})
    plain = client.get(path, headers={"Accept-Encoding": "identity"})
    assert packed.headers["content-encoding"] == "gzip"
    assert "content-encoding" not in plain.headers
    assert packed.json() == plain.json()
    assert "content-encoding" not in client.get("/market/indices", headers={"Accept-Encoding": "gzip"}).headers


def test_overview(client):
    body = client.get("/market/overview").json()
    assert body["indices"][0]["symbol"] == "NIFTY50"
    assert body["breadth"]["advancers"] == 5
    assert body["movers"]["gainers"][0]["symbol"] == "TCS"


def test_screener_paginates_and_validates(client):
    page = client.get("/stocks", params={"page_size": 2, "page": 2}).json()
    assert page["total"] == 7 and len(page["results"]) == 2  # GONE (stale) and NOPRICE excluded
    assert client.get("/stocks", params={"cap": "giant"}).status_code == 422
    asc = client.get("/stocks", params={"sort": "score", "order": "asc", "sector": "it"}).json()["results"]
    assert asc[0]["symbol"] == "TINYCO"


def test_stale_stocks_are_hidden_from_rankings_but_still_open(client):
    overview = client.get("/market/overview").json()
    assert "GONE" not in [s["symbol"] for s in overview["movers"]["losers"]]
    detail = client.get("/stocks/GONE").json()
    assert detail["stock"]["stale"] is True


def test_stock_detail_and_404(client):
    body = client.get("/stocks/tcs").json()
    assert body["stock"]["symbol"] == "TCS" and body["stock"]["sector_label"] == "IT Services"
    assert body["score"]["verdict"] == "Strong" and body["score"]["coverage"] == 6
    assert body["peers"][0]["symbol"] == "TCS"
    assert client.get("/stocks/NOPE").status_code == 404


def test_search_and_history(client):
    assert client.get("/stocks/search", params={"q": "infy"}).json()[0]["symbol"] == "INFY"
    hist = client.get("/stocks/NIFTY50/history", params={"range": "1d"}).json()
    assert hist["points"] == [{"t": 1, "close": 100.0}, {"t": 2, "close": 101.5}]
    assert client.get("/stocks/INFY/history", params={"range": "10y"}).status_code == 422


def test_news_and_geopolitics(client):
    events = client.get("/news", params={"topic": "oil"}).json()
    assert events[0]["topics"] == ["Conflict", "Oil"]
    geo_body = client.get("/geopolitics").json()
    assert geo_body["exposure"][0]["sensitivity"] == 100


def test_prospectus_scan(client):
    ok = client.post("/prospectus/scan", files={"file": ("d.pdf", make_pdf(SAMPLE_DRHP), "application/pdf")})
    assert ok.status_code == 200 and ok.json()["findings"][0]["severity"] == "high"
    bad = client.post("/prospectus/scan", files={"file": ("d.pdf", b"nope", "application/pdf")})
    assert bad.status_code == 422 and "isn't a PDF" in bad.json()["detail"]
    assert len(client.get("/prospectus/rules").json()) == 12


def test_coverage_note_names_missing_metrics():
    from stocksense.api.app import _coverage_note

    assert _coverage_note(60, []) is None
    assert _coverage_note(60, ["Promoter holding"]) == ("This score uses 5 of 6 metrics — promoter holding isn't "
                                                         "available, so the others carry its weight. Treat it as a "
                                                         "rougher guide.")
    assert "missing: P/E ratio, debt to equity" in _coverage_note(50, ["P/E ratio", "Debt to equity"])
    assert _coverage_note(None, ["P/E ratio"]).startswith("Not enough data")


def test_losses_that_used_up_the_owners_money_are_said_and_not_called_missing():
    from stocksense.api.app import _coverage_note

    note = _coverage_note(None, ["Return on equity", "Debt to equity"], used_up="2026-09-30")
    assert note.startswith("Losses have used up the money its owners put in, by its balance sheet for September 2026")
    assert "no score for that reason" in note and "available" not in note and "Not enough data" not in note
    assert "read it with that in mind" in _coverage_note(40, ["Debt to equity"], used_up="2026-09-30")


def test_a_bank_has_no_debt_ratio_and_that_is_not_a_gap():
    from stocksense.api.app import NO_DEBT_RATIO_NOTE, NOT_APPLICABLE_NOTE, _coverage_note

    assert _coverage_note(66, [], ["Debt to equity"]) == NO_DEBT_RATIO_NOTE
    assert _coverage_note(66, [], ["Debt to equity", "Promoter holding"]) == f"{NO_DEBT_RATIO_NOTE} {NOT_APPLICABLE_NOTE}"
    assert "rougher guide" not in NO_DEBT_RATIO_NOTE


def test_stock_detail_of_a_bank_and_of_a_company_without_equity(market):
    from dataclasses import replace

    from fastapi.testclient import TestClient

    from stocksense.api.app import create_app

    bank, bare = replace(market.stock("HDFCBANK"), de=None), replace(market.stock("TCS"), de=None, roe=None, score=None, sources={"de": ["no_equity", "2026-09-30"], "roe": ["no_equity", "2026-09-30"]})
    held = {"HDFCBANK": bank, "TCS": bare}
    market.stock = lambda symbol: held.get(symbol)
    client = TestClient(create_app(market=market))
    score = client.get("/stocks/HDFCBANK").json()["score"]
    assert "Debt to equity" in score["not_applicable"] and "Debt to equity" not in score["missing"]
    body = client.get("/stocks/TCS").json()
    assert body["stock"]["used_up"] == "2026-09-30" and "used up" in body["score"]["coverage_note"]


def test_company_news_filters_to_the_company(market):
    from datetime import datetime, timezone
    asked = []

    def company_headlines(query):
        asked.append(query)
        when = datetime(2026, 11, 20, tzinfo=timezone.utc)
        return [Headline("TCS wins a $1 bn deal - Mint", "https://a", "Google News", when),
                Headline("Markets close higher - Mint", "https://b", "Google News", when)]

    c = TestClient(create_app(market=market, headlines=lambda: [], company_headlines=company_headlines))
    rows = c.get("/stocks/TCS/news").json()
    assert asked == ["TCS"]  # fixture name "TCS Limited" → everyday name "TCS"
    assert rows == [{"title": "TCS wins a $1 bn deal", "link": "https://a", "source": "Mint", "published": "2026-11-20T00:00:00+00:00"}]
    assert c.get("/stocks/TCS/news").json() == rows and asked == ["TCS"]  # cached
    assert c.get("/stocks/NOPE/news").status_code == 404


def test_company_news_survives_a_feed_failure(market):
    def broken(query):
        raise RuntimeError("feed down")

    c = TestClient(create_app(market=market, headlines=lambda: [], company_headlines=broken))
    assert c.get("/stocks/TCS/news").json() == []


def test_alerts_filter_by_watchlist_kind_and_days(market):
    doc = {"generated_at": "2026-11-27T00:00:00+00:00", "days": ["2026-11-26", "2026-11-25"], "alerts": [
        {"date": "2026-11-25", "symbol": "TCS", "kind": "price_move", "value": 6.1, "text": "TCS rose 6.1%"},
        {"date": "2026-11-26", "symbol": "TCS", "kind": "results_filed", "value": None, "text": "TCS filed results"},
        {"date": "2026-11-26", "symbol": "INFY", "kind": "price_move", "value": -5.2, "text": "Infosys fell 5.2%"},
    ]}
    c = TestClient(create_app(market=market, headlines=lambda: [], alerts=lambda: doc))
    body = c.get("/alerts", params={"symbols": "tcs"}).json()
    assert [a["kind"] for a in body["alerts"]] == ["results_filed", "price_move"]  # newest day first
    assert body["days"] == ["2026-11-26", "2026-11-25"]
    assert [a["symbol"] for a in c.get("/alerts", params={"kind": "price_move"}).json()["alerts"]] == ["INFY", "TCS"]
    assert [a["symbol"] for a in c.get("/alerts", params={"days": 1}).json()["alerts"]] == ["TCS", "INFY"]
    doc["alerts"].append({"date": "2026-11-26", "symbol": "LISTEDTODAY", "kind": "big_deal", "value": 90.0, "text": "A fund bought"})
    assert [(a["symbol"], a["known"]) for a in c.get("/alerts", params={"days": 1}).json()["alerts"]] == [("TCS", True), ("INFY", True), ("LISTEDTODAY", False)]
    empty = TestClient(create_app(market=market, headlines=lambda: [], alerts=lambda: None)).get("/alerts").json()
    assert empty == {"generated_at": None, "days": [], "alerts": []}


CALENDAR = {"generated_at": "2026-12-22T14:10:00+00:00", "source": "NSE", "start": "2026-12-15", "end": "2027-02-20", "events": [
    {"date": day, "kind": kind, "symbol": symbol, "company": symbol, "detail": "…", "amount": amount, "last_day": None,
     "confirmed": True, "source_url": None}
    for day, kind, symbol, amount in (("2026-12-28", "dividend", "GAIL", 5.0), ("2027-01-12", "results", "TCS", None),
                                      ("2027-01-13", "results", "INFY", None), ("2027-02-05", "rbi_policy", None, None))]}


def _calendar(market, doc=CALENDAR, **params):
    c = TestClient(create_app(market=market, headlines=lambda: [], calendar=lambda: doc))
    return c.get("/calendar", params=params)


def test_calendar_filters_by_watchlist_kinds_and_dates(market):
    def symbols(**params):
        return [e["symbol"] for e in _calendar(market, **params).json()["events"]]

    assert symbols() == ["GAIL", "TCS", "INFY", None]  # soonest first
    assert symbols(symbols="tcs, gail") == ["GAIL", "TCS"]
    assert symbols(kinds="results,rbi_policy") == ["TCS", "INFY", None]
    assert symbols(**{"from": "2027-01-12", "to": "2027-01-13"}) == ["TCS", "INFY"]


def test_calendar_says_which_companies_have_a_page(market):
    events = _calendar(market).json()["events"]
    assert [(e["symbol"], e["known"]) for e in events] == [("GAIL", False), ("TCS", True), ("INFY", True), (None, False)]


def test_calendar_says_when_the_limit_cut_it_short(market):
    body = _calendar(market, limit=1).json()
    assert len(body["events"]) == 1 and body["total"] == 4 and body["start"] == "2026-12-15"


def test_calendar_is_empty_until_the_export_runs(market):
    assert _calendar(market, doc=None).json() == {"generated_at": None, "start": None, "end": None, "sessions": [], "total": 0, "events": []}


def test_calendar_rejects_a_bad_date(market):
    assert _calendar(market, **{"from": "tomorrow"}).status_code == 422


def test_screen_by_symbols_for_a_watchlist(client):
    body = client.get("/stocks", params={"symbols": "tcs, infy,NOPE"}).json()
    assert sorted(r["symbol"] for r in body["results"]) == ["INFY", "TCS"]
    too_many = ",".join(f"S{i}" for i in range(101))
    assert client.get("/stocks", params={"symbols": too_many}).status_code == 422


def test_no_promoter_group_is_not_applicable_not_missing():
    from stocksense.api.app import NOT_APPLICABLE_NOTE, _coverage_note, _no_promoter_group
    assert _no_promoter_group({"quarters": [{"promoter_pct": 45.0}, {"promoter_pct": 0.0}]})
    assert not _no_promoter_group({"quarters": [{"promoter_pct": 0.0}, {"promoter_pct": 12.0}]})
    assert not _no_promoter_group(None) and not _no_promoter_group({"quarters": []})
    assert _coverage_note(66, [], ["Promoter holding"]) == NOT_APPLICABLE_NOTE
    both = _coverage_note(60, ["Debt to equity"], ["Promoter holding"])
    assert both.startswith("This score uses 4 of 5 metrics — debt to equity isn't available") and both.endswith(NOT_APPLICABLE_NOTE)


def test_stock_detail_marks_promoter_not_applicable(market):
    holders = {"source": "test", "companies": {"TCS": {"quarters": [{"quarter_end": "2026-09-30", "promoter_pct": 0.0}],
                                                       "pledge": None}}}
    c = TestClient(create_app(market=market, headlines=lambda: [], holders=lambda: holders))
    score = c.get("/stocks/TCS").json()["score"]
    (promoter,) = [p for p in score["breakdown"] if p["metric"] == "promoter"]
    # The fixture still carries a promoter figure (as Yahoo does), so it is scored, with the caveat shown.
    assert promoter["note"].startswith("Its filings show no promoter group")
    assert score["not_applicable"] == [] and "Promoter holding" not in score["missing"]


def test_after_the_switch_promoter_is_not_applicable(market):
    from stocksense.api.app import NOT_APPLICABLE_NOTE
    from stocksense.market import MarketData
    from tests.conftest import ROWS
    rows = [dict(r, promoter_holding=None) if r["symbol"] == "TCS" else r for r in ROWS]
    holders = {"source": "test", "companies": {"TCS": {"quarters": [{"quarter_end": "2026-09-30", "promoter_pct": 0.0}],
                                                       "pledge": None}}}
    c = TestClient(create_app(market=MarketData(rows=rows), headlines=lambda: [], holders=lambda: holders))
    score = c.get("/stocks/TCS").json()["score"]
    assert score["not_applicable"] == ["Promoter holding"] and score["missing"] == []
    assert score["coverage_note"] == NOT_APPLICABLE_NOTE


def test_a_price_carries_its_own_date_not_the_fundamentals_date():
    from conftest import PRICES, ROWS
    from stocksense.market import MarketData

    newer = {"symbol": "INFY", "price": 1098.9, "change_pct": 0.3, "updated_at": "2026-10-15T10:00:00"}
    m = MarketData(rows=ROWS, price_rows=[*PRICES, newer])
    assert (m.stock("INFY").price, m.stock("INFY").price_at) == (1098.9, "2026-10-15T10:00:00")
    assert m.stock("INFY").updated_at == "2026-10-14T00:00:00"
    assert m.stock("SBIN").price_at == "2026-10-14T00:00:00"  # no quote: the price came with the fundamentals
    assert m.stock("NOPRICE").price_at is None


def test_addresses_list_every_page_and_say_which_have_too_little(market):
    c = TestClient(create_app(
        market=market, headlines=lambda: [], financials=lambda: {"companies": {"TCS": {}, "GONE": {}}},
        mutual_funds=lambda: {"funds": [{"code": 7, "name": "Old Fund", "return_3y": -1.0}, {"code": 5, "name": "New Fund", "return_3y": None}]},
        themes=lambda: {"themes": [{"id": "railways"}]}))
    body = c.get("/addresses").json()
    assert len(body["companies"]) == len(ROWS)
    assert [x["symbol"] for x in body["companies"] if x["enough"]] == ["TCS"]  # GONE has results but no longer trades
    assert body["funds"] == [{"code": 5, "name": "New Fund", "enough": False}, {"code": 7, "name": "Old Fund", "enough": True}]
    assert body["themes"] == ["railways"]


def test_addresses_without_the_data_files(market):
    c = TestClient(create_app(market=market, headlines=lambda: [], financials=lambda: None, mutual_funds=lambda: None, themes=lambda: None))
    body = c.get("/addresses").json()
    assert body["funds"] == body["themes"] == [] and not any(x["enough"] for x in body["companies"])
