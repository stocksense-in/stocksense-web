from datetime import date

import pandas as pd
import pytest
from fastapi.testclient import TestClient

from stocksense import old_symbols
from stocksense.api.app import create_app
from stocksense.market import MarketData

DAY = date(2026, 12, 24)
TRADED = pd.DataFrame([
    ("OLDCARS", "INE0CARS", "2011-01-03", "2025-10-23"), ("CARSPV", "INE0CARS", "2025-10-24", "2026-12-24"), ("CARSCV", "INE0TRUX", "2025-11-12", "2026-12-24"),
    ("FOODIE", "INE0FOOD", "2021-07-01", "2025-04-08"), ("FOREVER", "INE0FOOD", "2025-04-09", "2026-12-24"),
    ("SMALLTEC", "INE0TECH", "2011-01-03", "2026-05-14"), ("BIGTEC", "INE0BIGT", "2011-01-03", "2026-12-24"), ("HOLDER", "INE0HOLD", "2011-01-03", "2026-12-24"),
    ("LOSTGAS", "INE0GASX", "2011-01-03", "2026-05-11"), ("GONE", "INE0GONE", "2011-01-03", "2024-01-10"), ("STILLON", "INE0STIL", "2011-01-03", "2026-12-24"),
    ("SPARE", "INE0SPAR", "2025-12-01", "2026-12-24"),
], columns=["symbol", "isin", "first_day", "last_day"])
RENAMED = pd.DataFrame([("OLDCARS", "2025-10-24", "CARSPV"), ("FOODIE", "2025-04-09", "FOREVER"), ("CARSPV", "2099-01-01", "CARSPV"), ("LONGAGO", "2015-01-01", "GONE")],
                       columns=["traded_symbol", "until", "current_symbol"])
DEMERGERS = pd.DataFrame([("CARSPV", "2025-10-14"), ("STILLON", "2025-11-01")], columns=["symbol", "ex_date"])
STOPPED = pd.DataFrame([("SMALLTEC", "Small Tech. Limited", "2026-05-12"), ("LOSTGAS", "Lost Gas Limited", "2026-05-08"), ("STILLON", "Still On Limited", "2026-01-05")],
                       columns=["symbol", "company", "date"])
FILINGS = pd.DataFrame([
    ("2025-11-10", "CARSPV", "Old Cars Passenger Limited", "Old Cars Passenger Limited has informed the Exchange about listing of equity shares of Old Cars Limited (formerly TML Trucks Limited) pursuant to the Composite Scheme of Arrangement"),
    ("2025-11-11", "CARSPV", "Old Cars Passenger Limited", "Old Cars Passenger Limited has informed the Exchange about an order for buses, with Spare Parts Limited"),
    ("2026-05-05", "BIGTEC", "Big Tech Limited", "Big Tech Limited has informed the Exchange about the Scheme of Amalgamation of Small Tech Limited and Big Tech Limited"),
    ("2026-05-06", "HOLDER", "Holder Limited", "Holder Limited has informed the Exchange about its shares of Small Tech Limited after the merger"),
    ("2026-05-06", "HOLDER", "Holder Limited", "Holder Limited has informed the Exchange regarding a merger in which holders of gas companies get shares"),
], columns=["date", "symbol", "company", "summary"])
NAMES = {"CARSPV": "Old Cars Passenger Limited", "CARSCV": "Old Cars Limited", "FOREVER": "Forever Limited", "BIGTEC": "Big Tech Limited", "HOLDER": "Holder Limited", "SPARE": "Spare Parts Limited"}


def _doc(filings=FILINGS):
    return old_symbols.build(TRADED, RENAMED, DEMERGERS, STOPPED, filings, NAMES, DAY)


def test_a_renamed_company_leads_to_its_new_symbol():
    e = _doc()["symbols"]["FOODIE"]
    assert (e["what"], e["now"], e["now_name"], e["new"], e["last"], e["on"]) == ("renamed", "FOREVER", "Forever Limited", [], "2025-04-08", "2025-04-09")
    assert "LONGAGO" not in _doc()["symbols"], "what it became has stopped trading too"


def test_a_split_names_the_company_the_filing_says_was_listed():
    e = _doc()["symbols"]["OLDCARS"]
    assert (e["what"], e["now"], e["split_on"]) == ("split", "CARSPV", "2025-10-14")
    assert e["new"] == [{"symbol": "CARSCV", "name": "Old Cars Limited", "first": "2025-11-12"}], "Spare Parts is new too, but only a customer"
    without = _doc(FILINGS[FILINGS["symbol"] != "CARSPV"])["symbols"]["OLDCARS"]
    assert (without["what"], without["new"]) == ("split", []), "no filing, no guess"


@pytest.mark.parametrize("said", [
    "Old Cars Passenger Limited has informed the Exchange about General Updates - Update on Scheme of Arrangement - Old Cars Limited has received Final Listing and Trading Approval from BSE and NSE.",
    "Old Cars Passenger Limited has informed the Exchange about the scheme of arrangement and change of name of TML Trucks Limited to Old Cars Limited",
])
def test_the_other_ways_a_filing_names_it(said):
    e = _doc(pd.DataFrame([("2025-11-10", "CARSPV", "Old Cars Passenger Limited", said)], columns=FILINGS.columns))["symbols"]["OLDCARS"]
    assert [n["symbol"] for n in e["new"]] == ["CARSCV"]


def test_a_merger_names_the_other_company_only_when_its_own_filing_does():
    s = _doc()["symbols"]
    assert (s["SMALLTEC"]["what"], s["SMALLTEC"]["now"], s["SMALLTEC"]["last"]) == ("merged", "BIGTEC", "2026-05-14"), "not the shareholder that mentions it"
    assert (s["LOSTGAS"]["what"], s["LOSTGAS"]["now"]) == ("merged", None)
    assert "STILLON" not in s, "it still trades"
    two = pd.concat([FILINGS, pd.DataFrame([("2026-05-07", "SPARE", "Spare Parts Limited", "Spare Parts Limited has informed the Exchange about the amalgamation of Small Tech Limited with the Company")], columns=FILINGS.columns)])
    assert _doc(two)["symbols"]["SMALLTEC"]["now"] is None, "two companies say so: which one isn't known"


def _said(*rows, known_as=None):
    return old_symbols.build(TRADED, RENAMED, DEMERGERS, STOPPED, pd.DataFrame(rows, columns=FILINGS.columns), NAMES, DAY, known_as)["symbols"]["LOSTGAS"]


@pytest.mark.parametrize("said", [
    "Lost Gas Limited has informed the Exchange about the Scheme of Amalgamation of Lost Gas Limited with and into Big Tech Limited",
    "Lost Gas Limited has informed the Exchange regarding the merger of the Company with M/s. Big Tech Limited and their shareholders",
    "Lost Gas Limited has informed the Exchange about the Amalgamation of Lost Gas Limited with Gas Holdings Limited (Transferee Company)",  # its name then
])
def test_the_company_that_disappears_names_the_other_one(said):
    once = pd.DataFrame([("BIGTEC", "Gas Holdings Limited")], columns=["symbol", "company"])
    assert _said(("2026-05-01", "LOSTGAS", "Lost Gas Limited", said), known_as=once)["now"] == "BIGTEC"


@pytest.mark.parametrize("said", [
    "Lost Gas Limited has informed the Exchange about a contract with Big Tech Limited",
    "Lost Gas Limited has informed the Exchange about the merger of its subsidiary with Big Tech Limited",
    "Lost Gas Limited has informed the Exchange about the amalgamation of Lost Gas Limited with Unknown Limited",
])
def test_a_name_said_about_something_else_is_not_the_other_company(said):
    assert _said(("2026-05-01", "LOSTGAS", "Lost Gas Limited", said))["now"] is None


def test_initials_lead_to_the_company_that_gave_out_shares_for_a_merger_that_month():
    record = ("2026-04-29", "LOSTGAS", "Lost Gas Limited", "Lost Gas Limited has informed the Exchange that Record date for the shareholders who shall be allotted Equity Shares of BTL is 12-May-2026 for the merger")
    gave = ("2026-05-16", "BIGTEC", "Big Tech Limited", "Big Tech Limited has informed the Exchange regarding allotment of 622714719 securities pursuant to Scheme of Arrangement/Amalgamation")
    assert _said(record, gave)["now"] == "BIGTEC"
    assert _said(record)["now"] is None and _said(gave)["now"] is None


def test_shares_stopped_for_a_rescue_plan_did_not_merge():
    e = _said(("2026-05-02", "LOSTGAS", "Lost Gas Limited", "Lost Gas Limited has informed the Exchange that Record date for the purpose of allotment of Shares pursuant to approved resolution plan. is 05-Jun-2026."))
    assert (e["what"], e["now"]) == ("plan", None)


def test_a_symbol_changed_yesterday_is_an_old_one_at_once():
    traded = pd.DataFrame([("OLD", "INE0AAAA", "2011-01-03", "2026-12-22"), ("NEW", "INE0AAAA", "2026-12-23", "2026-12-24")], columns=TRADED.columns)
    renamed = pd.DataFrame([("OLD", "2026-12-23", "NEW")], columns=RENAMED.columns)
    doc = old_symbols.build(traded, renamed, DEMERGERS, STOPPED, FILINGS, {"NEW": "New Limited"}, DAY)
    assert (doc["symbols"]["OLD"]["what"], doc["symbols"]["OLD"]["now"]) == ("renamed", "NEW")


def test_names_are_compared_without_dots_and_endings():
    assert old_symbols.plain("J. B. Chemicals & Pharmaceuticals Limited") == old_symbols.plain("JB Chemicals and Pharmaceuticals Ltd.")
    assert old_symbols.plain(None) == ""


def _row(symbol, name, cap=None, price=10.0, industry=None):
    return {"symbol": symbol, "name": name, "sector": "it", "industry": industry, "market_cap": cap, "price": price}


@pytest.fixture()
def client():
    rows = [_row("OLDCARS", "Old Cars Ltd", price=None), _row("CARSPV", "Old Cars Passenger Limited", 50), _row("CARSCV", "Old Cars Limited", 90), _row("FOODIE", "Foodie Ltd", price=None),
            _row("FOREVER", "Forever Limited", 70), _row("BIGTEC", "Big Tech Limited", 80), _row("LOSTGAS", "Lost Gas Limited", price=None), _row("GONE", "Gone Limited", price=None)]
    with TestClient(create_app(market=MarketData(rows=rows), old_symbols=_doc, share_names=lambda: {"was": {"FOODIE": "FOREVER", "OLDCARS": "CARSPV"}, "sme": []},
                               mutual_funds=lambda: None, isins=lambda: {})) as c:
        yield c


def _found(client, q):
    return [(r["symbol"], r["was"] and (r["was"]["symbol"], r["was"]["what"])) for r in client.get("/stocks/search", params={"q": q}).json()]


def test_search_leads_to_what_it_became(client):
    assert _found(client, "oldcars") == [("CARSPV", ("OLDCARS", "split")), ("CARSCV", ("OLDCARS", "split"))]
    assert _found(client, "foodie") == [("FOREVER", ("FOODIE", "renamed"))]
    assert _found(client, "SMALLTEC") == [("BIGTEC", ("SMALLTEC", "merged"))], "even one that has no page any more"
    assert _found(client, "small tech") == [("BIGTEC", ("SMALLTEC", "merged"))]
    assert _found(client, "lostgas") == [("LOSTGAS", None)], "its own page says what we know"
    assert _found(client, "bigtec") == [("BIGTEC", None)]


def test_the_company_page_says_what_became_of_it(client):
    became = client.get("/stocks/OLDCARS").json()["became"]
    assert became["what"] == "split" and [(i["symbol"], i["page"]) for i in became["into"]] == [("CARSPV", True), ("CARSCV", True)]
    assert client.get("/stocks/LOSTGAS").json()["became"]["into"] == []
    assert client.get("/stocks/CARSPV").json()["became"] is None and client.get("/stocks/GONE").json()["became"] is None


def test_the_lists_the_browser_searches_carry_them(client):
    names = client.get("/stocks/names").json()
    assert {o["symbol"]: [i["symbol"] for i in o["into"]] for o in names["old"]} == {"OLDCARS": ["CARSPV", "CARSCV"], "SMALLTEC": ["BIGTEC"]}
    assert "OLDCARS" not in [s for s, _ in names["names"]]
    directory = client.get("/directory").json()
    assert "FOODIE" not in [c["symbol"] for c in directory["companies"]] and "GONE" in [c["symbol"] for c in directory["companies"]]
    assert {"OLDCARS", "FOODIE", "SMALLTEC", "LOSTGAS"} <= {o["symbol"] for o in directory["old"]}


def test_without_the_file_everything_still_answers():
    with TestClient(create_app(market=MarketData(rows=[_row("FOODIE", "Foodie Ltd")]), old_symbols=lambda: None, share_names=lambda: None, mutual_funds=lambda: None, isins=lambda: {})) as c:
        assert _found(c, "foodie") == [("FOODIE", None)]
        assert c.get("/directory").json()["old"] == [] and c.get("/stocks/names").json()["old"] == []
        assert c.get("/stocks/FOODIE").json()["became"] is None


def test_a_school_is_not_fmcg_even_from_an_old_row():
    rows = [_row("SCHOOL", "School Limited", industry="Education & Training Services"), _row("TEACO", "Tea Limited", industry="Packaged Foods")]
    assert {s.symbol: s.sector for s in MarketData(rows=rows).stocks()} == {"SCHOOL": "consumer", "TEACO": "it"}
