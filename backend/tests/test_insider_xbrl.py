"""Insider trades from NSE's XBRL filings (May 2026 on). The samples keep the shape of real files; the people are invented."""

import json
from datetime import date, datetime

import pandas as pd
import pytest

from stocksense.jobs import ingest_filings, ingest_insider
from stocksense.jobs.ingest_results import NseUnavailable
from stocksense.lake import Lake
from stocksense.sources import nse_filings
from stocksense.sources import nse_insider_xbrl as source

TRADE = {
    "TypeOfInstrument": "Equity", "CategoryOfPerson": "Promoter and Director", "NameOfThePerson": "Asha  Verma",
    "SecuritiesHeldPriorToAcquisitionOrDisposalNumberOfSecurity": "1000",
    "SecuritiesHeldPriorToAcquisitionOrDisposalPercentageOfShareholding": "0.0733",
    "SecuritiesAcquiredOrDisposedNumberOfSecurity": "500", "SecuritiesAcquiredOrDisposedValueOfSecurity": "50000",
    "SecuritiesAcquiredOrDisposedTransactionType": "Buy",
    "SecuritiesHeldPostAcquistionOrDisposalNumberOfSecurity": "1500",
    "SecuritiesHeldPostAcquistionOrDisposalPercentageOfShareholding": "0.11",
    "DateOfAllotmentAdviceOrAcquisitionOfSharesOrSaleOfSharesSpecifyFromDate": "2026-06-01",
    "DateOfAllotmentAdviceOrAcquisitionOfSharesOrSaleOfSharesSpecifyToDate": "2026-06-02",
    "ModeOfAcquisitionOrDisposal": "Market Purchase", "DateOfIntimationToCompany": "2026-06-03",
    "ExchangeOnWhichTheTradeWasExecuted": "NSE",
}
QUANTITY, VALUE = "SecuritiesAcquiredOrDisposedNumberOfSecurity", "SecuritiesAcquiredOrDisposedValueOfSecurity"
SIDE, AFTER = "SecuritiesAcquiredOrDisposedTransactionType", "SecuritiesHeldPostAcquistionOrDisposalNumberOfSecurity"
MODE, PERSON = "ModeOfAcquisitionOrDisposal", "NameOfThePerson"


def xml(*trades: dict) -> bytes:
    contexts, facts = "", '<in-bse-co:Symbol contextRef="MainI">TYPED WRONG</in-bse-co:Symbol>'
    for n, changes in enumerate(trades, 1):
        contexts += (f'<xbrli:context id="Disclosure{n}"><xbrli:scenario><xbrldi:typedMember '
                     f'dimension="in-bse-co:ChangeInHoldingOfSecuritiesOfPromotersAxis"><in-bse-co:D>Disclosure{n}</in-bse-co:D>'
                     f'</xbrldi:typedMember></xbrli:scenario></xbrli:context>')
        facts += "".join(f'<in-bse-co:{k} contextRef="Disclosure{n}">{v}</in-bse-co:{k}>' for k, v in {**TRADE, **changes}.items())
    return ('<?xml version="1.0"?><xbrli:xbrl xmlns:xbrli="http://www.xbrl.org/2003/instance" '
            'xmlns:xbrldi="http://xbrl.org/2006/xbrldi" xmlns:in-bse-co="http://www.bseindia.com/xbrl/co/2017-09-15/in-bse-co">'
            f'{contexts}{facts}</xbrli:xbrl>').encode()


def listed(app_id="1", when="05-Jun-2026 18:00:00", symbol="ABC", kind="Original") -> dict:
    return {"appId": app_id, "symbol": symbol, "companyName": "ABC Limited", "broadcastDateTime": when,
            "regulation": "Regulation 7 (2)", "typeOfSubmission": kind, "prevAppId": None, "revisionRemark": None,
            "xmlFileName": f"https://nsearchives.nseindia.in/corporate/xbrl/{app_id}.xml"}


def test_rows_use_the_old_feeds_columns_and_words():
    f = source.filing(listed())
    a, b, c, d = source.rows(xml(
        {}, {MODE: "Pledge Release", SIDE: "Pledge Revoke", "CategoryOfPerson": "KMP"},
        {MODE: "Block Deal", SIDE: "Sell", AFTER: "500", "CategoryOfPerson": "Designated Person"},
        {"TypeOfInstrument": "Any other instrument", "TypeOfInstrumentOthers": "ADRs", MODE: "ESOS"}), f)
    assert list(a) == source.COLUMNS == list(nse_filings.insider_frame([{"date": "02-May-2026 10:00"}]).columns)
    assert (a["symbol"], a["person"], a["person_category"], a["security_type"]) == ("ABC", "Asha Verma", "Promoters", "Equity Shares")
    assert (a["transaction"], a["mode"], a["quantity"], a["value"]) == ("Buy", "Market Purchase", 500, 50000)
    assert (a["pct_before"], a["pct_after"]) == (7.33, 11.0)  # fractions in the file
    assert a["traded_to"] == datetime(2026, 6, 2) and a["disclosed_at"] == datetime(2026, 6, 5, 18)
    assert (b["mode"], b["transaction"], b["person_category"]) == ("Revokation of Pledge", "Pledge Revoke", "Key Managerial Personnel")
    assert (c["mode"], c["person_category"]) == ("Market Sale", "Employees/Designated Employees")
    assert (d["security_type"], d["mode"]) == ("ADR/GDR/FCCB", "ESOP")


def test_holdings_decide_when_side_and_mode_disagree():
    row = source.rows(xml({SIDE: "Buy", MODE: "Market Sale", AFTER: "1500"}), source.filing(listed()))[0]
    assert (row["transaction"], row["mode"]) == ("Buy", "Market Purchase")
    row = source.rows(xml({SIDE: "Buy", MODE: "Market Sale", AFTER: "500"}), source.filing(listed()))[0]
    assert (row["transaction"], row["mode"]) == ("Sell", "Market Sale")


def parsed(app_id, when, *trades, kind="Original", symbol="ABC"):
    f = source.filing(listed(app_id, when, symbol, kind))
    return f, source.rows(xml(*trades), f)


def test_a_revision_replaces_the_filing_it_corrects():
    first = parsed("1", "05-Jun-2026 18:00:00", {})
    other = parsed("2", "05-Jun-2026 19:00:00", {PERSON: "Ravi Nair"})
    revision = parsed("3", "08-Jun-2026 10:00:00", {VALUE: "51000"}, kind="Revision")
    again = parsed("4", "09-Jun-2026 10:00:00", {VALUE: "52000"}, kind="Revision")
    stranger = parsed("5", "09-Jun-2026 11:00:00", {PERSON: "Meera Shah"}, kind="Revision")
    gone, lost = source.replaced([first, other, revision, again, stranger])
    assert gone == {"1", "3"} and lost == ["5"]


def frame(*filings) -> pd.DataFrame:
    return pd.DataFrame([{**r, "app_id": f["app_id"]} for f, trades in filings for r in trades])


def test_a_trade_filed_again_is_kept_once():
    first = parsed("1", "05-Jun-2026 18:00:00", {}, {PERSON: "Ravi Nair"})
    df = source.once(frame(first, parsed("2", "05-Jun-2026 18:06:00", {}, {PERSON: "Ravi Nair", VALUE: "60000"})))
    assert sorted(zip(df["person"], df["app_id"], df["value"], strict=True)) == [("Asha Verma", "1", 50000), ("Ravi Nair", "2", 60000)]
    pledge = {MODE: "Pledge Creation", SIDE: "Pledge", AFTER: "1000"}
    lots = source.once(frame(parsed("3", "05-Jun-2026 18:00:00", pledge, pledge, {**pledge, VALUE: "9"})))
    assert len(lots) == 3  # the same figures inside one filing can be separate lots
    old = pd.DataFrame([{"symbol": "ABC", "person": "ASHA VERMA", "quantity": 500.0, "shares_after": 1500.0,
                         "traded_to": datetime(2026, 6, 2)}])
    assert list(source.once(frame(first), old)["person"]) == ["Ravi Nair"]  # already in the old feed


@pytest.mark.parametrize(("typed", "after", "value", "check"), [
    ("50000", "1500", 50000, ""), ("0.5", "1500", 50000, "lakh"), ("0.005", "1500", 50000, "crore"),
    ("101", "1500", 50500, "per share"), ("1", "1500", 50000, "estimated"), ("1", "9000", None, "dropped"),
])
def test_values_that_cannot_be_right(typed, after, value, check):
    df = frame(parsed("1", "05-Jun-2026 18:00:00", {VALUE: typed, AFTER: after}))
    row = source.check_values(df, pd.Series([100.0])).iloc[0]
    assert row["value_check"] == check and row["value_filed"] == float(typed)
    assert pd.isna(row["value"]) if value is None else row["value"] == pytest.approx(value)


def test_the_unit_that_fits_best_wins():
    df = frame(parsed("1", "05-Jun-2026 18:00:00", {VALUE: "1580", QUANTITY: "82313"}))  # 1,580 a share, or 15.8 crore in lakh
    row = source.check_values(df, pd.Series([1585.0])).iloc[0]
    assert row["value_check"] == "per share" and row["value"] == 1580 * 82313


def test_gifts_have_no_market_value_to_check():
    df = frame(parsed("1", "05-Jun-2026 18:00:00", {VALUE: "0", MODE: "Gift"}))
    assert source.check_values(df, pd.Series([100.0])).iloc[0]["value"] == 0


class FakeNse:
    """The list and files NSE would serve; None is a dead link."""

    def __init__(self, monkeypatch, lists: dict[str, list[dict]], files: dict[str, bytes | None]):
        self.lists, self.files, self.asked = lists, files, []
        monkeypatch.setattr(ingest_insider.time, "sleep", lambda seconds: None)  # the pauses are for NSE, not for tests
        monkeypatch.setattr(source, "fetch_index", self.index)
        monkeypatch.setattr(source, "fetch_xml", self.file)

    def index(self, c, segment, start, end):
        return [r for r in self.lists.get(segment, []) if start <= source.filing(r)["broadcast_at"].date() <= end]

    def file(self, c, url):
        app_id = url.split("/")[-1][:-4]
        self.asked.append(app_id)
        if self.files[app_id] is None:
            raise source.NotXbrl("404")
        return self.files[app_id]


@pytest.fixture
def lake(tmp_path, monkeypatch):
    monkeypatch.setattr(ingest_insider, "PAUSE_SECONDS", 0)
    lake = Lake(tmp_path)
    old = pd.DataFrame([{"symbol": "OLD", "person": "X", "quantity": 1.0, "shares_after": 1.0, "traded_to": datetime(2026, 4, 30)}])
    lake.write_parquet(old, "insider_trades", day="2026-05-02")
    return lake


def days(lake):
    return [str(d)[:10] for d in lake.query("select distinct date from insider_trades order by 1")["date"]]


def test_a_run_fetches_only_what_is_new_and_rebuilds_from_files(lake, monkeypatch):
    nse = FakeNse(monkeypatch, {"equities": [listed("1"), listed("2", "09-Jun-2026 12:00:00", "XYZ")], "sme": [listed("1")]},
                  {"1": xml({}), "2": None, "3": xml({VALUE: "51000"})})
    run = lambda **k: ingest_insider.run(lake, date(2026, 6, 20), **k)  # noqa: E731
    assert len(run()) == 1 and nse.asked == ["1", "2"] and days(lake) == ["2026-05-02", "2026-06-05"]
    for _ in range(ingest_insider.MISSING_TRIES + 2):  # a dead link is asked for a few more times, then left alone
        run()
    assert nse.asked.count("2") == ingest_insider.MISSING_TRIES and nse.asked.count("1") == 1

    nse.lists["equities"].append(listed("3", "10-Jun-2026 12:00:00", kind="Revision"))
    run()
    assert days(lake) == ["2026-05-02", "2026-06-10"]  # the original's day is gone, the old feed's stays

    nse.lists.clear()  # NSE answers with nothing, as the old address does
    asked = len(nse.asked)
    run()
    assert days(lake) == ["2026-05-02", "2026-06-10"]
    ingest_insider.run(lake, build_only=True)
    assert len(nse.asked) == asked and days(lake) == ["2026-05-02", "2026-06-10"]


def test_a_broken_file_does_not_stop_the_rest(lake, monkeypatch):
    FakeNse(monkeypatch, {"equities": [listed("1"), listed("2", symbol="XYZ")]}, {"1": b"<html></xbrl>", "2": xml({})})
    df = ingest_insider.run(lake, date(2026, 6, 20))
    assert list(df["symbol"]) == ["XYZ"]


def test_fetch_xml_refuses_other_hosts():
    with pytest.raises(source.NotXbrl):
        source.fetch_xml(None, "https://example.com/a.xml")


def test_insider_failure_leaves_the_other_parts_running(lake, monkeypatch):
    done = []
    monkeypatch.setattr(ingest_filings, "run_announcements", lambda *a, **k: 0)
    monkeypatch.setattr(ingest_filings, "run_fii_dii", lambda lake: done.append("fii") or pd.DataFrame({"date": []}))
    monkeypatch.setattr(ingest_filings, "run_deals", lambda lake: done.append("deals") or pd.DataFrame())

    def refused(*a, **k):
        raise NseUnavailable("no answer")

    monkeypatch.setattr(ingest_insider, "fetch", refused)
    with pytest.raises(NseUnavailable):
        ingest_filings.run(date(2026, 12, 13), date(2026, 12, 23), lake=lake)
    assert done == ["fii", "deals"]


def test_the_old_feed_is_never_fetched_again(lake, monkeypatch):
    asked = []
    monkeypatch.setattr(nse_filings, "fetch_insider_trades", lambda c, a, b: asked.append((a, b)) or [])
    monkeypatch.setattr(ingest_insider, "run", lambda lake, today: [1, 2])
    (lake.raw_dir("nse_insider", "2026-04-01") / "insider.json").write_text(json.dumps([]), encoding="utf-8")
    assert ingest_filings.run_insider(lake, date(2026, 4, 1), date(2026, 12, 23), pause=0) == 2
    assert asked == [(date(2026, 5, 1), date(2026, 5, 2))]
