"""Which filings put a company in a theme, and which only look as if they do. Most cases are real NSE summaries."""
import gzip
import json
from datetime import date

import pandas as pd
import pytest
from fastapi.testclient import TestClient

from conftest import PRICES, ROWS
from stocksense import themes as th
from stocksense.api import create_app
from stocksense.lake import Lake
from stocksense.market import MarketData

TODAY = date(2026, 12, 22)


def kind(theme: str, text: str, industry: str, *names: str) -> str | None:
    found = th.judge(th.BY_ID[theme], th.words(text), industry, th.name_mask(*names))
    return found[0] if found else None


@pytest.mark.parametrize(("theme", "text", "industry", "expected"), [
    ("defence", "ACE Limited has informed the Exchange regarding a press release dated February 20, 2025, titled \"ACE Ltd Secures Rs. 420 Crore Contract from Ministry of Defence\".",
     "Farm & Heavy Construction Machinery", "order"),
    ("railways", "receipt of order worth Rs. 3.65 Crores (incl. taxes) from West Central Railway", "Railroads", "order"),
    ("power-grid", "Capacity addition of Medium Power Transformers", "Electrical Equipment & Parts", "making"),
    ("solar-wind", "Commissioning of 400 MW Solar Photovoltaic Cell facility at Maheeshwaram, Telangana", "Solar", "making"),
    ("ev-batteries", "Bagging of order for 2,400 Electric Buses", "Farm & Heavy Construction Machinery", "order"),
    ("data-centres", "Receipt of Significant Order for Supply of dry-type Shunt Reactors for a hyperscale data centre project in Finland", "Electrical Equipment & Parts", "order"),
    ("water", "Water Infrastructure contract: wins Rs.2,917 Cr order for water supply in JV", "Engineering & Construction", "order"),
    ("contract-pharma", "Inaugurates Large-Scale Biologics Contract Manufacturing Facility", "Drug Manufacturers - General", "making"),  # not a contract won
    ("cables", "Production Commencement of Low Tension Power Cables", "Aluminum", "making"),
])
def test_work_won_or_done_counts(theme, text, industry, expected):
    assert kind(theme, text, industry) == expected


@pytest.mark.parametrize(("theme", "text", "industry"), [
    ("defence", "press release titled \"TCS Expands Partnership with SPARSH, India's Pension System for Defence Personnel, wins contract\"", "Information Technology Services"),
    ("defence", "Mamaearth strengthens offline presence through supply to canteens under Ministry of Defence nationwide", "Household & Personal Products"),
    ("defence", "Execution of Contract with HAL Offshore Limited for Charter Hire of Vessel", "Marine Shipping"),
    ("defence", "GST demand order passed on supplies to Ministry of Defence", "Aerospace & Defense"),
    ("railways", "Bags an Order of 2.58 MW Solar Rooftop Project from South Eastern Railway", "Electrical Equipment & Parts"),
    ("railways", "Exclusive advertising rights contract for key metro stations", "Advertising Agencies"),
    ("solar-wind", "Commissioned a captive solar power plant of 5 MW", "Electrical Equipment & Parts"),
    ("solar-wind", "Commissions 4.8 MW Solar Power Plant to Cut Energy Costs", "Metal Fabrication"),
    ("solar-wind", "The company has received Purchase orders worth Rs. 15,38,34,500 from INOX Solar Limited", "Electrical Equipment & Parts"),
    ("ev-batteries", "Signs MoU to set up a lithium-ion battery plant", "Auto Parts"),
    ("ev-batteries", "EV/EBITDA multiple and production update", "Auto Parts"),
    ("ev-batteries", "Letter of Award for Energy Storage Capacity from Pumped Hydro Storage Plant", "Utilities - Renewable"),
    ("data-centres", "Launches AI Platform to Optimize Power Generation Amid Surging Demand from Data Centers", "Specialty Industrial Machinery"),
    ("water", "L-1 bidder for Gauge conversion of track including water supply arrangement", "Engineering & Construction"),
    ("cables", "receives fresh order for construction and supply of Cable Stayed Bridge", "Electrical Equipment & Parts"),
])
def test_the_word_alone_does_not(theme, text, industry):
    assert kind(theme, text, industry) is None


def test_a_companys_own_name_is_not_a_subject():
    names = "Texmaco Rail & Engineering Limited"
    assert kind("railways", "Texmaco Rail & Engineering Limited wins an order for steel bridges", "Railroads", names) is None
    assert kind("railways", "Texmaco Rail & Engineering Limited wins an order for 200 wagons", "Railroads", names) == "order"


def test_words_drops_the_exchanges_wrapping():
    assert th.words("KEC International Limited has informed the Exchange regarding a press release dated November 18, 2026, titled \"KEC wins Orders of &#8377;2,872 crore\".") == "KEC wins Orders of ₹2,872 crore"
    assert th.words(None) == ""


BRSR = """business activities (accounting for 90% of the turnover)
17. Products/Services sold by the entity (accounting for 90% of the entity's Turnover):
S. No. Product/Service NIC Code % of total Turnover contributed
1. Dozers/ Dump Trucks/ Excavators 28243 41%
2. Metro Cars/ Maintenance equipment 30202 24%
3. Motors, Drives, Railway Signalling, Compressors 27103 35%
III. Operations
18. Number of locations where plants are situated: 12 45%
"""


def test_share_of_sales_from_the_annual_report():
    rows = th.product_table(BRSR)
    assert [p for _, p in rows] == [41, 24, 35]
    # The third line lumps signalling with more of other things, so its 35% isn't claimed for railways
    assert th.share_in_report(th.BY_ID["railways"], rows) == (24, "Metro Cars/ Maintenance equipment: 24% of turnover", False)
    assert th.share_in_report(th.BY_ID["water"], rows) is None
    assert th.product_table(BRSR.replace("41%", "91%")) == []  # doesn't add up: misread, so not used
    assert th.product_table("Our products and services") == []


def test_a_line_that_lumps_other_things_gives_the_most_and_not_the_least():
    def share(theme, *rows):
        return th.share_in_report(th.BY_ID[theme], list(rows))

    lump = "Manufacture of electric motors, generators, transformers and electricity distribution and control apparatus"
    assert share("power-grid", (lump, 89.1))[::2] == (89.1, True)
    # A line of its own is used when there is one, and only that: now it is the least
    assert share("power-grid", (lump, 60.0), ("Manufacture and sale of transformers", 30.0))[::2] == (30.0, False)
    # Words that name no other business don't make it a lump, nor does what is sold in the same breath
    assert share("cables", ("Wires and Cables", 70.0))[::2] == (70.0, False)
    assert share("hotels", ("Amusement parks and Resort", 70.3))[::2] == (70.3, True)
    assert share("investing-firms", ("Broking and related services", 80.0)) is None  # its customers invest; it doesn't run an exchange or a fund


LINK = "INTEGRATED_FILING_INDAS_1_14112026192642_iXBRL_WEB.html"


def business_doc(**companies):
    return {"companies": {s: {k: {"source": "Results for Sep 2026", "link": LINK, **v} for k, v in bits.items()} for s, bits in companies.items()}}


def test_what_a_company_files_about_its_own_sales_counts():
    stocks = {"CDMO": {"name": "A", "industry": "Diagnostics & Research"}, "MIXED": {"name": "B", "industry": "Specialty Chemicals"}, "LENDER": {"name": "C", "industry": "Credit Services"},
              "SHOP": {"name": "D", "industry": "Department Stores"}, "HOTEL": {"name": "E", "industry": "Lodging"}}
    doc = business_doc(CDMO={"only": {"name": "Contract Research and Manufacturing Services"}},
                       MIXED={"sales": {"by": "business", "rows": [["Speciality Chemicals", 40.0], ["Sugar", 60.0]]}},
                       LENDER={"only": {"name": "NBFC-Renewable Energy"}, "about": {"quote": "We lend to hotels and hospitals."}},
                       SHOP={"sales": {"by": "region", "rows": [["Hotels", 90.0]]}}, HOTEL={"about": {"quote": "The Group is engaged only in the business of hoteliering."}},
                       DELISTED={"only": {"name": "Defence"}})
    found = {k: v.evidence[0] for k, v in th.from_business(doc, stocks).items()}
    assert {k: (e.kind, e.share) for k, e in found.items()} == {("contract-pharma", "CDMO"): ("only", 100.0), ("speciality-chemicals", "MIXED"): ("sales", 40.0),
                                                              ("sugar-ethanol", "MIXED"): ("sales", 60.0), ("hotels", "HOTEL"): ("does", None)}
    assert found["hotels", "HOTEL"].day == date(2026, 11, 14)  # the day is in the address when the file has none


def test_a_split_of_sales_is_shown_before_a_remark():
    shown = th.show([ev("share", share=42), ev("sales", share=82.3), ev("order", quote="wins ₹12 crore order")])
    assert [(e.kind, e.share) for e in shown][0] == ("sales", 82.3)


def test_what_a_call_says():
    def call(text, industry="Drug Manufacturers - General"):
        return th.from_call("X", industry, ["Moderator: Good day.", text], TODAY, "l")

    e = call("Thank you. The CRDMO business contributed 81.5% of the revenues. Next slide.")["contract-pharma"]
    assert (e.kind, e.share, e.source) == ("share", 81.5, "Earnings call, page 2")
    assert call("About 21% of our revenue came from aerospace and defence.", "Specialty Industrial Machinery")["defence"].share == 21
    assert call("Our CDMO business grew 20% this quarter.")["contract-pharma"].kind == "says"
    assert call("We expect the CDMO business will be 50% of our revenue by FY30.") == {}
    assert call("Will your CDMO business be 50% of our revenue?") == {}


def ev(kind="order", day=date(2026, 5, 1), share=None, vague=False, quote="q"):
    return th.Evidence(kind, day, quote, "l", "Filing with NSE", share, vague)


def test_how_much_evidence_is_enough():
    rail = th.BY_ID["railways"]
    assert th.belongs(rail, [ev()], "Railroads")                                  # the industry is the theme
    assert th.belongs(rail, [ev()], "Engineering & Construction")                 # a neighbour, with an order
    assert not th.belongs(rail, [ev(vague=True)], "Engineering & Construction")   # only the customer is a railway
    assert not th.belongs(rail, [ev()], "Conglomerates")                          # anyone else needs two
    assert th.belongs(rail, [ev(), ev(day=date(2026, 6, 1))], "Conglomerates")
    assert th.belongs(rail, [ev("share", share=24)], "Conglomerates")
    assert not th.belongs(rail, [ev("share", share=1.5)], "Conglomerates")
    assert not th.belongs(rail, [ev(), ev(day=date(2026, 6, 1))], "Banks - Regional")
    assert not th.belongs(rail, [], "Railroads")


def test_show_puts_the_stated_share_first_and_keeps_two():
    shown = th.show([ev("says"), ev("order", quote="wins ₹12 crore order"), ev("making"), ev("share", share=24)])
    assert [e.kind for e in shown] == ["share", "order"]


def test_typical_pe_leaves_out_losses_and_small_groups():
    assert th.typical_pe([10, 20, 30, 40, 50, None, -5]) == {"median": 30, "counted": 5, "without": 2}
    assert th.typical_pe([10, 20, None])["median"] is None


STOCKS = {"JWAGON": {"name": "Jupiter Wagons Limited", "industry": "Railroads"}, "BANKCO": {"name": "Bank Co Limited", "industry": "Banks - Regional"},
          "PARENT": {"name": "Parent Telecom Limited", "industry": "Telecom Services"}, "CHILD": {"name": "Child Telecom Limited", "industry": "Telecom Services"}}


def test_write_from_the_lake(tmp_path):
    lake = Lake(tmp_path / "lake").ensure()
    lake.write_parquet(pd.DataFrame([
        {"symbol": s, "company": c, "category": cat, "summary": text, "attachment": "https://nsearchives.nseindia.com/corporate/a.pdf", "date": pd.Timestamp(d), "broadcast_at": pd.Timestamp(d)}
        for s, c, cat, text, d in [
            ("OLDWAGON", "Jupiter Wagons Limited", "Press Release", "Jupiter Wagons secures order for 2,583 wagons from the Ministry of Railways", "2026-10-29"),
            ("JWAGON", "Jupiter Wagons Limited", "Copy of Newspaper Publication", "Order for wagons from Indian Railways", "2026-10-30"),
            ("BANKCO", "Bank Co Limited", "Press Release", "Bank wins contract for salary accounts of Indian Railways", "2026-10-29"),
        ]]), "announcements", date_col="date")
    lake.write_table(pd.DataFrame([{"traded_symbol": "OLDWAGON", "current_symbol": "JWAGON"}]), "symbol_map")
    calls = []
    for symbol in ("PARENT", "CHILD"):  # one call, filed by both
        path = lake.raw / "nse_transcripts" / "2026-11-12" / f"{symbol}_1.pages.json.gz"
        path.parent.mkdir(parents=True, exist_ok=True)
        with gzip.open(path, "wt", encoding="utf-8") as f:
            json.dump(["Our data center business grew 40% this year."], f)
        calls.append({"symbol": symbol, "file": f"2026-11-12/{path.name}", "filed": pd.Timestamp("2026-11-12"), "attachment": "u", "is_call": True, "words": 9000})
    lake.write_table(pd.DataFrame(calls), "transcripts")

    doc = th.write(lake, tmp_path / "themes.json", TODAY, STOCKS)
    assert json.loads((tmp_path / "themes.json").read_text(encoding="utf-8")) == doc
    members = {t["id"]: t["companies"] for t in doc["themes"]}
    assert [c["symbol"] for c in members["railways"]] == ["JWAGON"] and members["railways"][0]["filings"] == 1  # renamed; newspaper copy not read
    assert members["railways"][0]["evidence"][0]["link"] == "a.pdf"
    assert members["data-centres"] == []  # whose business is it? The transcript doesn't say


def test_refuses_the_small_snapshot(monkeypatch):
    monkeypatch.setattr(MarketData, "stocks", lambda self: [])
    with pytest.raises(RuntimeError, match="database wasn't reached"):
        th.stock_index()


def member(symbol, share=None):
    return {"symbol": symbol, "near": False, "filings": 1, "latest": "2026-05-01", "share": share,
            "evidence": [{"kind": "order", "date": "2026-05-01", "quote": "wins order", "source": "Filing with NSE", "link": "a.pdf"}]}


DOC = {"generated_at": "2026-12-22T10:00:00+00:00", "since": "2023-12-23", "source": "Filings", "left_out": [{"name": "Chips", "why": "Plans only"}],
       "themes": [{"id": "railways", "name": "Railways", "line": "l", "what": "w", "why": "y", "wrong": [{"title": "t", "text": "x"}], "counts": "c",
                   "companies": [member("INFY", 24), member("GONE"), member("NOPRICE"), member("TINYCO"), member("NOTLISTED")]}]}


@pytest.fixture
def client():
    events = {"companies": {"TINYCO": {"counts": {"warning": 2}}}}
    return TestClient(create_app(market=MarketData(rows=ROWS, price_rows=PRICES), headlines=lambda: [], themes=lambda: DOC, events=lambda: events))


def test_themes_api(client):
    body = client.get("/themes").json()
    theme = body["themes"][0]
    assert (theme["companies"], theme["stated"]) == (3, 1)  # stale and unknown symbols are left out
    assert theme["smaller"] >= 1 and theme["pe"]["median"] is None  # too few to call typical
    assert body["market_pe"]["median"] and body["left_out"][0]["name"] == "Chips"


def test_theme_detail_puts_smaller_companies_first(client):
    body = client.get("/themes/railways").json()
    symbols = [m["stock"]["symbol"] for m in body["members"]]
    assert symbols.index("TINYCO") < symbols.index("INFY") and "GONE" not in symbols
    tiny = body["members"][symbols.index("TINYCO")]
    assert tiny["red_flags"] == 2 and tiny["evidence"][0]["link"].startswith("https://nsearchives.nseindia.com/")
    assert client.get("/themes/nope").status_code == 404
    assert client.get("/stocks/INFY").json()["themes"] == [{"id": "railways", "name": "Railways"}]
    assert client.get("/stocks/TCS").json()["themes"] == []


def test_themes_api_without_the_file():
    c = TestClient(create_app(market=MarketData(rows=ROWS, price_rows=PRICES), headlines=lambda: [], themes=lambda: None))
    assert c.get("/themes").json()["themes"] == [] and c.get("/themes/railways").status_code == 404


def test_the_published_file():
    """backend/data/themes.json: every company has evidence with a date and a link, and every theme its words."""
    doc = json.loads(th.OUTPUT.read_text(encoding="utf-8"))
    assert [t["id"] for t in doc["themes"]] == [t.id for t in th.THEMES] and th.OUTPUT.stat().st_size < 400_000
    for t in doc["themes"]:
        assert len(t["companies"]) >= 8 and t["what"] and t["why"] and len(t["wrong"]) == 3
        for c in t["companies"]:
            assert 1 <= len(c["evidence"]) <= 2 and all(e["date"] and e["quote"] and e["link"] for e in c["evidence"]), (t["id"], c["symbol"])
        text = " ".join([t["name"], t["line"], t["what"], t["why"], t["counts"]]).lower()
        assert not any(w in text for w in ("best ", "recommended", "top pick"))


@pytest.mark.parametrize("text,crore", [
    ("ACE Ltd Secures Rs. 420 Crore Contract from Ministry of Defence", 420),
    ("Bharat Forge Signs Rs425 Crore Contract with Ministry of Defence", 425),
    ("Railway Infrastructure Project for a total order value of Rs. 269,68,59,518/-", 269.69),
    ("Work Order worth INR 80,24,000/- (Including taxes) for 350 MVA Power Transformer Erection", 0.8),
    ("lowest price accepted: order of Rs 42.51 million from Eastern Railway", 4.25),
    ("Export Order of USD 51.98 million approx. (equivalent to INR 495.80 crore approx.)", 495.8),
    ("order worth Rs 85 lakhs from the Navy", 0.85),
    # not this order's value, or not clear that it is
    ("receives Rs. 29 Crore Order Against Rs. 185 Crore LOI from Data Centre Customer", None),
    ("Receipt of order aggregating Rs. 116.71 cr", None),
    ("wins an order taking its order book to INR 3100 Crore", None),
    ("wins Rs.2,917 Cr contract in JV", None),
    ("Lowest bidder for supply of boats, order value Rs. 1028.80 Crore", None),
    ("AESL wins Rs 8,500 crore Transmission project in Andhra Pradesh", None),
    ("Receives LOI of ₹5,300 Crore for Transmission Project, an order", None),
    ("order for 250 wagons", None),
])
def test_an_order_is_valued_only_when_the_quote_is_clear(text, crore):
    assert th.order_value({"kind": "order", "quote": text}) == crore


def test_only_work_won_has_an_order_value():
    assert th.order_value({"kind": "making", "quote": "Delivers a contract of Rs 100 crore"}) is None


def quarters(*revenue, last="2026-09-30"):
    ends = [d.date().isoformat() for d in pd.date_range(end=last, periods=len(revenue), freq="QE")]
    return {"quarters": [{"period_end": e, "revenue": r} for e, r in zip(ends, revenue)]}


def test_a_year_of_sales_needs_four_quarters_in_a_row():
    today = date(2026, 12, 25)
    assert th.year_sales(quarters(99, 100, 110, 120, 130), today) == 460
    assert th.year_sales(quarters(100, 110, None, 130), today) is None
    assert th.year_sales(quarters(100, 110, 120), today) is None
    assert th.year_sales(quarters(1, 1, 1, 1, last="2025-12-31"), today) is None  # old results
    gap = quarters(1, 1, 1, 1, 1)
    del gap["quarters"][2]
    assert th.year_sales(gap, today) is None
    assert th.year_sales(None, today) is None


def test_the_largest_recent_order_is_set_against_sales():
    today = date(2026, 12, 25)
    def e(day, quote):
        return {"kind": "order", "date": day, "quote": quote}
    got = th.sized_order([e("2026-02-01", "order of Rs 5 crore"), e("2026-01-01", "order of Rs 20 crore"), e("2024-01-01", "order of Rs 900 crore")], 1000.0, today)
    assert got == {"value_cr": 20, "date": "2026-01-01", "sales_cr": 1000.0, "of_sales": 2.0}
    assert th.sized_order([e("2026-02-01", "order of Rs 5 crore")], None, today) is None
    assert th.sized_order([e("2026-02-01", "wins order")], 1000.0, today) is None


STUDY = {"since": "2011-01-31", "gains": [5], "groups": [
    {"from": 1, "to": 100, "periods": {"3y": {"cases": 10, "closed": [1], "touched": [1], "lower": 32.5, "halved": 9.4, "stopped": 2.3}}},
    {"from": 1001, "to": None, "periods": {"3y": {"cases": 20, "closed": [1], "touched": [1], "lower": 39.2, "halved": 16.7, "stopped": 12.4}}}]}


def test_theme_detail_sizes_orders_and_shows_past_falls():
    doc = json.loads(json.dumps(DOC))
    next(c for c in doc["themes"][0]["companies"] if c["symbol"] == "TINYCO")["evidence"][0].update(quote="wins order of Rs 12 crore", date=date.today().isoformat())
    results = {"companies": {"TINYCO": quarters(10, 10, 10, 10, last=(pd.Timestamp.today() - pd.offsets.QuarterEnd(1)).date().isoformat())}}
    traded = {"source": "", "as_of": "2026-12-24", "study": STUDY, "companies": {"TINYCO": {
        "typical": 90000, "group": 1, "sessions": 60, "fall": {"pct": -72.0, "high_date": "2024-01-01", "low_date": "2025-03-01", "back_date": None}}}}
    c = TestClient(create_app(market=MarketData(rows=ROWS, price_rows=PRICES), headlines=lambda: [], themes=lambda: doc, events=lambda: None,
                              financials=lambda: results, trading=lambda: traded))
    body = c.get("/themes/railways").json()
    members = {m["stock"]["symbol"]: m for m in body["members"]}
    assert members["TINYCO"]["order"]["of_sales"] == 30 and members["TINYCO"]["trading"]["fall"]["pct"] == -72
    assert members["INFY"]["order"] is None and members["INFY"]["trading"] is None
    assert body["odds"]["quiet"] == {"from": 1001, "to": None, "cases": 20, "lower": 39.2, "halved": 16.7, "stopped": 12.4}


def test_theme_detail_without_trading_or_results():
    c = TestClient(create_app(market=MarketData(rows=ROWS, price_rows=PRICES), headlines=lambda: [], themes=lambda: DOC, events=lambda: None,
                              financials=lambda: None, trading=lambda: None))
    body = c.get("/themes/railways").json()
    assert body["odds"] is None and all(m["order"] is None and m["trading"] is None for m in body["members"])


@pytest.mark.parametrize(("text", "industry", "expected"), [
    ("Receipt of LOA for National Highways Authority of India (NHAI) Project", "Engineering & Construction", "order"),
    ("Highway Infrastructure Limited Receives Work Order for Rs. 24.46 Crore Toll Operations Contract from NHAI", "Infrastructure Operations", "order"),
    ("Refex bags order for Ash Transportation for the construction site of road projects of NHAI", "Engineering & Construction", None),
    ("Office Supply on Noida Expressway", "Engineering & Construction", None),
    ("Secures $13.16 Million USD Contract for Rear Axle & Off-Highway Business", "Metal Fabrication", None),
    ("change in accounting estimate relating to toll contracts with NHAI", "Engineering & Construction", None),
])
def test_roads_are_roads(text, industry, expected):
    assert kind("roads", text, industry, "Highway Infrastructure Limited") == expected


def test_carrying_goods_by_road_is_not_road_building():
    roads = th.BY_ID["roads"]
    assert th.share_in_report(roads, [("Land transport via road", 93.3), ("Other", 6.7)]) is None
    assert th.share_in_report(roads, [("Construction of roads and highways", 80.0), ("Other", 20.0)])[0] == 80
    pages = ["Off-highway contributed 12% to our total revenue in H1 FY2027, compared to 10% in H1 FY2026."]
    assert "roads" not in th.from_call("HAPPYFORGE", "Metal Fabrication", pages, TODAY, None)
