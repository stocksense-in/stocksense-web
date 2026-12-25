from datetime import date

import pytest
from fastapi.testclient import TestClient

from stocksense import ipo
from stocksense.api import create_app
from stocksense.sources.nse_ipo import NseUnavailable

TODAY = date(2026, 10, 14)

CATEGORY = {
    "updateTime": "14-Oct-2026 17:00:00",
    "dataList": [
        {"srNo": "Sr.No.", "category": "Category", "noOfTotalMeant": "No. of times"},
        {"srNo": "1", "category": "Qualified Institutional Buyers(QIBs)", "noOfTotalMeant": "1.04"},
        {"srNo": "1(a)", "category": "Foreign Institutional Investors(FIIs)", "noOfTotalMeant": ""},
        {"srNo": "2", "category": "Non Institutional Investors", "noOfTotalMeant": "11.38"},
        {"srNo": "3", "category": "Retail Individual Investors(RIIs)", "noOfTotalMeant": "3.78"},
        {"srNo": None, "category": "Total", "noOfTotalMeant": "4.62"},
    ],
}


def test_parsers():
    assert ipo.parse_band("Rs.275 to Rs.289") == (275, 289)
    assert ipo.parse_band("Rs.1000") == (1000, 1000)
    assert ipo.parse_band("-") is None
    assert ipo.parse_date("05-OCT-2026") == date(2026, 10, 5)
    assert ipo.parse_number("1.8420492E7") == 18420492
    assert ipo.parse_number("    75") == 75 and ipo.parse_number("") is None


def test_subscription_reads_main_rows_only():
    sub = ipo.parse_subscription(CATEGORY)
    assert (sub.qib, sub.nii, sub.retail, sub.total) == (1.04, 11.38, 3.78, 4.62)


def test_build_issue_status_and_size():
    raw = {"symbol": "ZETWERK", "companyName": "Zetwerk", "issueStartDate": "15-Oct-2026", "issueEndDate": "19-Oct-2026",
           "issuePrice": "Rs.143 to Rs.151", "issueSize": "342495665", "series": "EQ"}
    issue = ipo.build_issue(raw, today=TODAY)
    assert issue.status == "upcoming" and issue.board == "mainboard"
    assert issue.size_crore == 5171.7
    assert issue.demand.level == "early"
    assert ipo.build_issue(raw, today=date(2026, 10, 16)).status == "open"
    assert ipo.build_issue(raw, today=date(2026, 10, 20)).status == "closed"


@pytest.mark.parametrize("qib,total,status,level", [
    (25, 40, "open", "strong"),
    (3, 2.5, "closed", "moderate"),
    (None, 4.6, "open", "moderate"),
    (0.2, 0.4, "open", "early"),
    (0.5, 1.5, "open", "weak"),
    (0.5, 1.5, "closed", "weak"),
])
def test_demand_levels(qib, total, status, level):
    assert ipo.assess_demand(ipo.Subscription(qib=qib, total=total), status).level == level


def test_recent_listings_returns_and_filters():
    past = [
        {"symbol": "ORIENTCABL", "company": "Orient Cables", "listingDate": "05-OCT-2026", "issuePrice": "272", "priceRange": "Rs.258 to Rs.272", "securityType": "EQ"},
        {"symbol": "OLDCO", "company": "Old Co", "listingDate": "01-JAN-2026", "issuePrice": "100", "securityType": "EQ"},
        {"symbol": "BOND1", "company": "Some Bond", "listingDate": "05-OCT-2026", "issuePrice": "-", "securityType": "DEBT"},
        {"symbol": "NOPX", "company": "No Price", "listingDate": "06-OCT-2026", "issuePrice": "-", "priceRange": "Rs.50 to Rs.55", "securityType": "SME"},
        {"symbol": "11MGEL29", "company": "Mangalam NCD", "listingDate": "05-OCT-2026", "issuePrice": "100000", "securityType": "EQ"},
        {"symbol": "13DCCL29A", "company": "Dar Credit NCD", "listingDate": "05-OCT-2026", "issuePrice": "10000", "securityType": "SME"},
    ]
    rows = ipo.recent_listings(past, {"ORIENTCABL": 414.1}, days=30, today=TODAY)
    assert [r["symbol"] for r in rows] == ["NOPX", "ORIENTCABL"]
    # Old prices on purpose: a price from before the listing is some other share's
    assert [ipo.recent_listings(past, {"ORIENTCABL": 414.1}, days=30, today=TODAY, priced_to=d)[1]["price"] for d in ("2026-10-02", "2026-10-05")] == [None, 414.1]
    assert rows[1]["return_pct"] == 52.24
    assert rows[0]["issue_price"] == 55 and rows[0]["return_pct"] is None and rows[0]["board"] == "sme"


class FakeNse:
    NseUnavailable = NseUnavailable

    def __init__(self, fail=False):
        self.fail = fail

    def _check(self):
        if self.fail:
            raise NseUnavailable("down")

    def current_issues(self):
        self._check()
        return [{"symbol": "HDFIRE", "noOfTime": "4.62"}]

    def upcoming_issues(self):
        self._check()
        return [
            {"symbol": "HDFIRE", "companyName": "HD Fire", "issueStartDate": "01-Jan-2020", "issueEndDate": "31-Dec-2099",
             "issuePrice": "Rs.258 to Rs.271", "issueSize": "18420492", "series": "EQ"},
            {"symbol": "LATER", "companyName": "Later Ltd", "issueStartDate": "01-Jan-2099", "issueEndDate": "05-Jan-2099",
             "issuePrice": "Rs.10 to Rs.12", "issueSize": "1000000", "series": "EQ"},
        ]

    def category_subscription(self, symbol):
        return CATEGORY

    def past_issues(self):
        self._check()
        return []


def test_ipo_endpoint(market):
    body = TestClient(create_app(market=market, nse=FakeNse())).get("/ipos").json()
    assert [i["symbol"] for i in body["open"]] == ["HDFIRE"]
    assert body["open"][0]["subscription"]["retail"] == 3.78
    assert [i["symbol"] for i in body["upcoming"]] == ["LATER"]


def test_ipo_endpoint_reports_nse_outage(market):
    resp = TestClient(create_app(market=market, nse=FakeNse(fail=True))).get("/ipos")
    assert resp.status_code == 503 and "unavailable" in resp.json()["detail"]


def test_today_is_indian_date():
    from datetime import datetime, timezone
    from unittest import mock

    # 20:00 UTC on 14 Oct is already 01:30 on 15 Oct in India.
    with mock.patch("stocksense.ipo.datetime") as fake:
        fake.now.side_effect = lambda tz=None: datetime(2026, 10, 14, 20, 0, tzinfo=timezone.utc).astimezone(tz)
        assert ipo.today_ist() == date(2026, 10, 15)


def test_debt_symbols_are_not_mistaken_for_equity():
    assert ipo._DEBT_SYMBOL.match("11MGEL29") and ipo._DEBT_SYMBOL.match("13DCCL29A")
    for equity in ("20MICRONS", "360ONE", "63MOONS", "3MINDIA", "5PAISA", "21STCENMGM", "INFY"):
        assert not ipo._DEBT_SYMBOL.match(equity), equity


def test_recent_listings_reads_current_nse_labels():
    """NSE now says "Equity" for mainboard issues, with padded issue prices."""
    past = [
        {"symbol": "CRYSTALCP", "company": "Crystal Crop Protection", "listingDate": "26-NOV-2026", "issuePrice": "   272", "securityType": "Equity"},
        {"symbol": "SMCG04", "company": "SMC Global NCD", "listingDate": "-", "issuePrice": "-", "securityType": "DEBT"},
        {"symbol": "VPFL", "company": "Vedant Poly Fabs", "listingDate": "09-NOV-2026", "issuePrice": "94", "securityType": "SME"},
    ]
    rows = ipo.recent_listings(past, {"CRYSTALCP": 300.0}, days=60, today=date(2026, 11, 27))
    assert [(r["symbol"], r["board"]) for r in rows] == [("CRYSTALCP", "mainboard"), ("VPFL", "sme")]
    assert rows[0]["issue_price"] == 272 and rows[0]["return_pct"] == 10.29


def test_recent_listings_carry_their_prospectus_flags(market):
    from datetime import timedelta

    from stocksense.ipo import today_ist

    listed = (today_ist() - timedelta(days=5)).strftime("%d-%b-%Y")

    class Listed(FakeNse):
        def past_issues(self):
            return [{"symbol": "NEWCO", "company": "New Co Ltd", "securityType": "Equity", "listingDate": listed,
                     "issuePrice": "100", "priceRange": "Rs.95 to Rs.100"},
                    {"symbol": "OTHER", "company": "Other Ltd", "securityType": "Equity", "listingDate": listed,
                     "issuePrice": "50", "priceRange": "Rs.48 to Rs.50"}]

    scanned = {"ipos": {"NEWCO": {"url": "https://www.sebi.gov.in/filings/public-issues/x.html", "flags": [
        {"id": "losses", "title": "Has been making losses", "severity": "high", "summary": "Losses in all three years."}]}}}
    body = TestClient(create_app(market=market, nse=Listed(), ipo_prospectus=lambda: scanned)).get("/ipos/listings").json()
    rows = {r["symbol"]: r for r in body}
    assert rows["NEWCO"]["prospectus"]["flags"][0]["severity"] == "high"
    assert rows["OTHER"]["prospectus"] is None


def test_pipeline_serves_the_scanned_rhps(market):
    doc = {"generated": "2026-12-12T02:00:00+00:00", "window_days": 45, "issues": [
        {"company": "Monomark Engineering (India) Limited", "filed": "2026-11-23", "url": "https://www.sebi.gov.in/a.html",
         "price_band": "2026-11-28", "price_band_url": "https://www.sebi.gov.in/b.html", "pages": 412, "clear": 7, "low": 1,
         "flags": [{"id": "losses", "title": "Has been making losses", "severity": "high", "summary": "Losses in 2 of 3 years.",
                    "track_record": "In 436 IPOs ..."}]},
        {"company": "TCS Ltd", "filed": "2026-11-12", "url": "https://www.sebi.gov.in/c.html", "price_band": None,
         "price_band_url": None, "pages": 300, "clear": 9, "low": 0, "flags": []}]}
    body = TestClient(create_app(market=market, nse=FakeNse(), ipo_pipeline=lambda: doc)).get("/ipos/pipeline").json()
    assert body["updated_at"] == "2026-12-12T02:00:00+00:00" and body["window_days"] == 45
    assert body["issues"][0]["flags"][0]["track_record"].startswith("In 436")
    # a company we now track has listed ("TCS Limited" in the fixture); the other hasn't
    assert [i["symbol"] for i in body["issues"]] == [None, "TCS"]
    empty = TestClient(create_app(market=market, nse=FakeNse(), ipo_pipeline=lambda: None)).get("/ipos/pipeline").json()
    assert empty == {"updated_at": None, "window_days": 45, "issues": []}


def test_a_bid_time_without_a_time_is_none():
    assert ipo.parse_subscription({"updateTime": "Updated as on null", "dataList": []}).updated_at is None
    assert ipo.parse_subscription({"updateTime": "14-Oct-2026 17:00:00"}).updated_at == "14-Oct-2026 17:00:00"
