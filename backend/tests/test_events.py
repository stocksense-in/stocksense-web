from datetime import date

import pandas as pd
from fastapi.testclient import TestClient

from stocksense import events as ev
from stocksense.lake import Lake
from stocksense.api import create_app

TODAY = date(2026, 11, 27)
URL = "https://nsearchives.nseindia.com/corporate/"


def ann(symbol, category, summary, at, link=None):
    return {"symbol": symbol, "category": category, "summary": summary, "broadcast_at": pd.Timestamp(at),
            "attachment": link}


ANNOUNCEMENTS = pd.DataFrame([
    ann("TCS", "Outcome of Board Meeting", "Tata Consultancy Services Limited has informed the Exchange regarding "
        "'Outcome of Board Meeting held on October 9, 2026'.", "2026-10-09 16:00", URL + "TCS_09102026.pdf"),
    ann("TCS", "Outcome of Board Meeting", "Tata Consultancy Services Limited has informed the Exchange regarding "
        "'Outcome of Board Meeting held on October 9, 2026'.", "2026-10-09 16:04"),  # posted twice
    ann("TCS", "Copy of Newspaper Publication", "Newspaper copy", "2026-10-10 10:00"),  # routine: dropped
    ann("TCS", "Trading Window", "Trading window closure", "2026-09-25 10:00"),  # routine: dropped
    ann("TCS", "Bagging/Receiving of orders/contracts", "TCS has informed the Exchange about 'Order win from a UK "
        "insurer'.", "2026-08-01 09:00", "https://nsearchives.nseindia.in/corporate/TCS_order.pdf"),
    ann("TCS", "Press Release", "A press release dated July 1, 2026, titled \"Media Release on the subject TCS opens "
        "a new centre in Pune\"", "2026-07-01 12:00"),
    ann("TCS", "Credit Rating", "Credit rating reaffirmed", "2025-06-01 12:00"),  # older than a year: dropped
    ann("ABC", "Resignation of Statutory Auditor", "ABC Limited has informed the Exchange regarding 'Resignation of "
        "Statutory Auditor'.", "2026-11-20 18:00"),
    ann("ABC", "Suspension of Trading", "Members of the Exchange are hereby informed that the trading in the partly "
        "paid-up equity shares of ABC shall be suspended", "2026-11-01 18:00"),  # routine suspension: dropped
    ann("ABC", "Disclosure under SEBI Takeover Regulations", "Disclosure under Regulation 30 of the SEBI (Listing "
        "Obligations and Disclosure Requirements) Regulations, 2015 - stake sale", "2026-11-02 18:00"),  # not kept
])

INSIDERS = pd.DataFrame([
    {"symbol": "ABC", "person": "A Promoter", "person_category": "Promoters", "mode": "Market Sale",
     "value": 5e8, "pct_after": 40.5, "date": date(2026, 4, 1)},
    {"symbol": "ABC", "person": "A Director", "person_category": "Director", "mode": "Market Purchase",
     "value": 1e7, "pct_after": 0.2, "date": date(2026, 5, 2)},
    {"symbol": "ABC", "person": "Staff", "person_category": "Employees/Designated Employees", "mode": "Market Sale",
     "value": 9e9, "pct_after": 0.0, "date": date(2026, 5, 1)},  # not an insider for this purpose
    {"symbol": "ABC", "person": "A Promoter", "person_category": "Promoters", "mode": "Market Sale",
     "value": 7e9, "pct_after": 45.0, "date": date(2024, 1, 1)},  # more than two years before the feed ends
])


def test_titles_lose_nse_wrappers():
    assert ev.title_of("Infosys Limited has submitted to the Exchange, the financial results for the period ended "
                       "Jun 30, 2026", "Financial Results") == "The financial results for the period ended Jun 30, 2026"
    assert ev.title_of("Disclosure under Regulation 30 of the SEBI (Listing Obligations and Disclosure Requirements) "
                       "Regulations, 2015- Update regarding Senior Management Personnel", "x") == (
        "Update regarding Senior Management Personnel")
    assert ev.title_of("", "Credit Rating") == "Credit Rating"
    assert ev.group_of("Defaults on Payment of Interest/Principal") == "warning"
    assert ev.group_of("Clarification - Financial Results") == "exchange"
    assert ev.group_of("Investor Presentation") is None


def test_export_keeps_notable_announcements_and_insider_market_trades():
    doc = ev.build(ANNOUNCEMENTS, INSIDERS, TODAY)
    tcs = doc["companies"]["TCS"]
    assert [a["group"] for a in tcs["announcements"]] == ["results", "orders", "business"]
    assert tcs["announcements"][0]["title"] == "Outcome of Board Meeting held on October 9, 2026"
    assert tcs["announcements"][0]["link"] == "TCS_09102026.pdf"  # archive prefix dropped
    assert tcs["announcements"][1]["link"].startswith("https://nsearchives.nseindia.in/")  # mirror kept whole
    assert tcs["announcements"][2]["title"] == "TCS opens a new centre in Pune"
    assert tcs["counts"] == {"results": 1, "orders": 1, "business": 1}
    abc = doc["companies"]["ABC"]
    assert [a["group"] for a in abc["announcements"]] == ["warning"]
    assert abc["insiders"]["sold_cr"] == 50.0 and abc["insiders"]["bought_cr"] == 1.0
    assert [t["side"] for t in abc["insiders"]["trades"]] == ["buy", "sell"]
    assert doc["insiders_until"] == "2026-05-02"
    assert "selling alone says less" in ev.insider_note(abc, doc["insiders_until"])


def test_events_endpoint(market):
    doc = ev.build(ANNOUNCEMENTS, INSIDERS, TODAY)
    c = TestClient(create_app(market=market, headlines=lambda: [], events=lambda: doc))
    body = c.get("/stocks/tcs/events").json()
    assert body["symbol"] == "TCS" and body["insiders"] is None and body["insider_note"] is None
    assert body["announcements"][0]["link"] == URL + "TCS_09102026.pdf"  # full address restored
    assert c.get("/stocks/TCS").json()["available"]["events"] is True
    assert c.get("/stocks/INFY").json()["available"]["events"] is False
    assert c.get("/stocks/INFY/events").status_code == 404


def test_money_reads_in_lakh_under_a_crore():
    assert ev.money(0.25) == "₹25 lakh" and ev.money(0.031) == "₹3.1 lakh"
    assert ev.money(0) == "₹0 cr" and ev.money(1343.21) == "₹1,343.2 cr"


def test_screener_filters_on_insiders_and_red_flags(market):
    doc = {"companies": {
        "TCS": {"announcements": [], "counts": {"warning": 1}, "insiders": None},
        "INFY": {"announcements": [], "counts": {"results": 4},
                 "insiders": {"bought_cr": 5.0, "sold_cr": 1.0, "buys": 2, "sells": 1, "trades": []}},
    }}
    c = TestClient(create_app(market=market, headlines=lambda: [], events=lambda: doc))
    total = c.get("/stocks").json()["total"]
    assert [s["symbol"] for s in c.get("/stocks", params={"insiders": "buying"}).json()["results"]] == ["INFY"]
    without = c.get("/stocks", params={"red_flags": "none", "page_size": 200}).json()
    assert without["total"] == total - 1 and "TCS" not in {s["symbol"] for s in without["results"]}
    assert c.get("/stocks", params={"insiders": "selling"}).status_code == 422


DEALS = pd.DataFrame([
    {"date": date(2026, 11, 27), "kind": "bulk", "symbol": "IGIL", "client": "OLD BRIDGE MUTUAL FUND", "side": "buy",
     "quantity": 2400000.0, "price": 417.0, "value_cr": 100.08},
    {"date": date(2026, 11, 27), "kind": "block", "symbol": "IGIL", "client": "OLD BRIDGE MUTUAL FUND", "side": "buy",
     "quantity": 2400000.0, "price": 417.0, "value_cr": 100.08},  # the same trade in both files: listed once
    {"date": date(2026, 11, 27), "kind": "bulk", "symbol": "IGIL", "client": "SMALL FUND", "side": "sell",
     "quantity": 10000.0, "price": 417.0, "value_cr": 0.42},
    {"date": date(2026, 11, 28), "kind": "bulk", "symbol": "TCS", "client": "A FUND", "side": "sell",
     "quantity": 50000.0, "price": 3000.0, "value_cr": 15.0},
])


def test_deals_join_the_company_events():
    doc = ev.build(ANNOUNCEMENTS, INSIDERS, TODAY, DEALS)
    assert doc["deals_since"] == "2026-11-27"
    igil = doc["companies"]["IGIL"]  # a company with deals only still gets an entry
    assert [(d["kind"], d["client"]) for d in igil["deals"]] == [("block", "Old Bridge Mutual Fund"), ("bulk", "Small Fund")]
    assert igil["announcements"] == [] and igil["insiders"] is None
    assert doc["companies"]["TCS"]["deals"][0]["value_cr"] == 15.0
    assert "deals" not in doc["companies"]["ABC"]
    c = TestClient(create_app(market=None, headlines=lambda: [], events=lambda: doc))
    body = c.get("/stocks/igil/events").json()
    assert body["deals"][0]["quantity"] == 2400000 and body["deals_since"] == "2026-11-27"
    assert ev.build(ANNOUNCEMENTS, INSIDERS, TODAY)["deals_since"] is None  # no deals data yet


def test_trades_follow_a_company_to_its_new_symbol(tmp_path):
    lake = Lake(tmp_path)
    trade = {"person": "A Promoter", "person_category": "Promoters", "security_type": "Equity Shares", "mode": "Market Purchase", "value": 1e7, "pct_after": 50.0}
    lake.write_parquet(pd.DataFrame([{**trade, "symbol": "OLDNAME"}]), "insider_trades", day="2026-03-02")
    lake.write_parquet(pd.DataFrame([{**trade, "symbol": "NEWNAME"}]), "insider_trades", day="2026-09-01")
    lake.write_table(pd.DataFrame([{"traded_symbol": "OLDNAME", "valid_from": date(1900, 1, 1), "until": date(2026, 6, 1),
                                    "current_symbol": "NEWNAME"}]), "symbol_map")
    doc = ev.write(lake, tmp_path / "events.json", TODAY)
    assert list(doc["companies"]) == ["NEWNAME"] and doc["companies"]["NEWNAME"]["insiders"]["buys"] == 2


def test_debentures_and_warrants_are_not_buying_the_share():
    kinds = ["Equity Shares", "Debentures", "Warrants", "Convertible preference shares", "Units (REIT)", ""]
    df = pd.DataFrame([{"symbol": "BAJFINANCE", "person": "A Promoter", "person_category": "Promoters", "security_type": k,
                        "mode": "Market Purchase", "value": 1e7, "pct_after": 50.0, "date": date(2026, 10, 1)} for k in kinds])
    trades, _ = ev.insider_trades(df)
    assert trades["BAJFINANCE"]["buys"] == 3 and trades["BAJFINANCE"]["bought_cr"] == 3.0


def test_insider_buying_is_described_with_its_catch():
    note = ev.insider_note({"insiders": {"bought_cr": 3.0, "sold_cr": 1.0, "buys": 2, "sells": 1}}, "2026-12-24")
    assert "in the year to Dec 2026" in note and "lost money about as often" in note and "not a reason to buy" in note


def test_lost_characters_are_put_back_only_where_they_can_be_one_thing():
    fixed = {"Waaree Energies to invest ?15,000 cr in green ammonia": "Waaree Energies to invest ₹15,000 cr in green ammonia",
             "dividend from ?0.40/- per equity share": "dividend from ₹0.40/- per equity share",
             "in talks to acquire UAE?s Tristar": "in talks to acquire UAE’s Tristar"}
    for raw, want in fixed.items():
        assert ev.repaired(raw) == want
    for raw in ("BHEL signs contract for ? 800 kV, 6000 MW", "for Rs.??5500 crore", "defer the financial result? 4.Kindly confirm",
                "https://niit.zoom.us/j/83288034370?pwd=Sy83", "Peak Matrix? 2024", "the whole amount?", "worth ?20 million"):
        assert ev.repaired(raw) == raw


def test_names_in_capitals_are_made_readable_and_others_left():
    want = {"SHRADHA REALTY LIMITED": "Shradha Realty Limited", "MRS. OM DEVI JAIN": "Mrs. Om Devi Jain", "B N AGARWAL HUF": "B N Agarwal HUF",
            "BARKHA FARMS LLP": "Barkha Farms LLP", "Sanjay Wadhwa": "Sanjay Wadhwa", "Vinod Goenka HUF": "Vinod Goenka HUF",
            "OceandeepEnergies Private Limited": "OceandeepEnergies Private Limited", "D'SOUZA": "D'SOUZA",
            "Zaynulabedin\ufffd\ufffdMohmadbhai\ufffd\ufffdMira": "Zaynulabedin Mohmadbhai Mira"}
    for raw, name in want.items():
        assert ev.person_name(raw) == name
