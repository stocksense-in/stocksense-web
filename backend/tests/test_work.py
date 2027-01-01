"""The list behind "Find by work": each company's own words, whole and with their source, and nothing when there is none."""
from fastapi.testclient import TestClient

from conftest import PRICES, ROWS
from stocksense import work
from stocksense.api import create_app, schemas
from stocksense.market import MarketData

ENTRY = {
    "about": {"quote": "We make pumps.", "source": "Prospectus, page 9"},
    "sales": {"by": "business", "rows": [["Pumps", 82.0], ["Others", 12.0], ["Others (valves)", 6.0], ["Unallocated", 0.0]], "source": "Results"},
    "listed": {"rows": [["Submersible pumps", 70.0]], "source": "Annual report"},
    "customers": {"quote": "Farmers and builders.", "source": "Annual report"},
}
THEMES = {"themes": [{"companies": [{"symbol": "INFY", "evidence": [
    {"kind": "order", "quote": "Order for 20 pumps", "source": "Filing", "date": "2026-10-01", "link": "a.pdf"},
    {"kind": "call", "quote": "We like pumps", "source": "Call", "date": "2026-10-01"}]}]}] * 2}


def test_every_line_keeps_its_kind_share_and_source():
    told = work.told_by(THEMES)
    assert [x["quote"] for x in told["INFY"]] == ["Order for 20 pumps"]  # once, though two themes hold it, and not what was said on a call
    got = work.says("PUMPS", ENTRY, told=told["INFY"])
    assert [x[:4] for x in got[:5]] == [("part", "Pumps", 82.0, "Results"), ("part", "Others (valves)", 6.0, "Results"), ("listed", "Submersible pumps", 70.0, "Annual report"),
                                        ("about", "We make pumps.", None, "Prospectus, page 9"), ("buyers", "Farmers and builders.", None, "Annual report")]
    assert got[5][0] == "told" and got[5][3] == "Filing, 01 Oct 2026" and got[5][4].startswith("https://")


def test_sales_by_place_say_nothing_about_the_work():
    places = {"sales": {"by": "region", "rows": [["India", 90.0], ["Europe", 10.0]], "source": "Results"}}
    assert work.says("X", places) == [] and work.says("X", None) == []
    # A row that names a place is one even where another row of the same split doesn't.
    wipro = {"sales": {"by": "business", "rows": [["Americas 1", 33.0], ["Segment - B (ROW)", 30.0], ["Other than India", 26.0], ["APMEA", 10.3], ["IT products", 0.7]], "source": "Results"}}
    got = work.says("WIPRO", wipro, industry="Information Technology Services")
    assert [x[:3] for x in got] == [("part", "IT products", 0.7), ("kind", "software and IT services", None)] and "places" in got[1][3]
    assert all(work._PLACE.fullmatch(n) for n in ("Europe", "UK & Europe operations", "North America operations", "India")) and not any(work._PLACE.fullmatch(n) for n in ("Pumps", "Airport operations", "Indian made liquor", "Other products"))


def test_the_kind_we_hold_is_used_only_where_the_filings_say_nothing_and_says_why():
    split = {"sales": {"by": "business", "rows": [["Retail", 60.0], ["IT infrastructure", 40.0]], "source": "Results"}}
    assert [x[0] for x in work.says("TCS", split, industry="Information Technology Services")] == ["buyers", "part"]  # a row of its own work is enough
    got = work.says("TCS", {"sales": {**split["sales"], "rows": [["Retail", 100.0]]}}, industry="Information Technology Services")
    assert got[1] == ("kind", "software and IT services", None, work.WHY["customers"], None)
    assert [x[0] for x in work.says("X", ENTRY, industry="Steel")].count("kind") == 0
    # NSE's label goes first, and a kind that is too wide to be true of all in it is no kind.
    assert work.kind_of("X", "Tyres", "Auto Parts") == ["tyres", "car and bike parts (auto parts)"]
    assert work.kind_of("X", None, "Luxury Goods") == work.kind_of("X", None, None) == work.kind_of("PAYTM", None, "Software - Infrastructure") == []


def test_words_from_the_latest_results_are_its_own_and_have_no_share():
    more = {"named": {"rows": ["Steel", "Iron Ore"], "source": "Results, 27 Oct 2026", "link": "a.pdf"}, "label": "Steel And Steel Products"}
    got = work.says("X", None, more)
    assert [x[:3] for x in got] == [("named", "Steel", None), ("named", "Iron Ore", None), ("kind", "steel", None)] and got[0][4].startswith("https://")


def client(**data):
    return TestClient(create_app(market=MarketData(rows=ROWS, price_rows=PRICES), headlines=lambda: [], **data))


def test_api_gives_every_company_even_one_with_no_words():
    r = client(business=lambda: {"companies": {"INFY": ENTRY}}, themes=lambda: THEMES, trading=lambda: {"companies": {"INFY": {"typical": 1234.6}}},
               insolvency=lambda: None, extra_watch=lambda: None).get("/stocks/work")
    got = r.json()
    by = {c["symbol"]: c for c in got["companies"]}
    assert r.status_code == 200 and "s-maxage" in r.headers["cache-control"]
    assert list(by) == sorted(by) and by["INFY"]["typical"] == 1235 and len(by["INFY"]["says"]) == 6
    assert got["sources"][by["INFY"]["says"][0][3]] == "Results"
    assert not by["TCS"].get("says") and "score" not in r.text and got.get("watch_as_of") is None


def test_a_share_on_a_watch_list_comes_whole_as_on_its_own_page():
    # The words made from it need every field, the empty ones too; only what a company has nothing for is left out.
    watch = schemas.Watch(as_of="2026-12-31", level="caution", notices_read=True, delivery_only=True)
    shown = schemas.WorkCompany(symbol="A", name="A", cap=None, typical=0, says=[], watch=watch).model_dump()
    assert shown == {"symbol": "A", "name": "A", "typical": 0, "watch": watch.model_dump()}


def test_api_says_so_when_it_has_no_filings():
    assert client(business=lambda: None).get("/stocks/work").status_code == 503


def test_a_known_company_with_too_wide_a_word_gets_ours_beside_its_own():
    got = work.says("MUTHOOTFIN", {"only": {"name": "Financing", "source": "Results"}})
    assert [x[:2] for x in got] == [("only", "Financing"), ("kind", "gold loans")] and got[1][3] == work.WHY["wide"]
    assert [x[:2] for x in work.says("IDEAFORGE", None)] == [("kind", "drones")]
