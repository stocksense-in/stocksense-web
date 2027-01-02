import json
from datetime import date

import pandas as pd
import pytest
from fastapi.testclient import TestClient

from conftest import PRICES, ROWS
from stocksense import insolvency as ins
from stocksense.api import create_app
from stocksense.lake import Lake
from stocksense.market import MarketData

TODAY = date(2026, 12, 22)
CIRP = "Corporate Insolvency Resolution Process"
WRAP = "{} has informed the Exchange regarding {}"


def signal(text, company="Asha Mills Limited", category=CIRP):
    return ins.signal_of(category, WRAP.format(company, text), company)


@pytest.mark.parametrize("text, expected", [
    # Real wordings, with the company's name changed where it mattered
    ("Post Facto Intimation about 10th CoC Meeting held on 16.12.2026 in matter of Asha Mills Limited in CIRP", "running"),
    ("Public announcement has been made by IRP in form A on 16", "running"),
    ("Copy of Newspaper Published for Unaudited Standalone Financial Results of the Asha Mills Limited (Under CIRP)", "running"),
    ("replacement of the Resolution Professional and appointment of M/s. Waterfall Insolvency Professional Private Limited as the Resolution Professional", "running"),
    ("List of creditors as on 31.08.2026", "running"),
    ("'Admission of the Insolvency Petition filed by the Operational Creditor - Copy of Order of Hon ble NCLT'.", "admitted"),
    ("Corporate Insolvency Resolution Process- Admission of petition filed by Financial Creditor and Appointment of Interim Resolution Professional.", "running"),
    ("commencement of corporate insolvency resolution process", "admitted"),
    ("Admission of the application under Section 7 of Insolvency and Bankruptcy Code, 2016.", "admitted"),
    ("CIRP proceedings- Stay granted by Hon'ble NCLAT, Chennai Bench.", "stay"),
    ("filing of application by Indian Bank under Section 7 of the Insolvency and Bankruptcy Code, 2016", "petition"),
    ("Canara Bank has filed an application for initiation of Corporate Insolvency Resolution Process (\"CIRP\") against the Company", "petition"),
    ("the order passed by NCLAT setting aside the order of NCLT Ahmedabad bench dated October 07, 2026", "ended"),
    ("the Hon'ble NCLT, Mumbai Bench has passed an order for Withdrawal of CIRP.", "ended"),
    ("CIRP-Withdrawal Application.", "bare"),
    ("NATIONAL COMPANY LAW APPELLATE TRIBUNAL AT CHENNAI has dismissed the appeal filed against the order of NCLT, by the suspended Director", "running"),
    ("the NCLT Order received for the Commencement of Liquidation Process and Appointment of Liquidator", "liquidation"),
    ("Clarification w.r.t announcement in relation to application for liquidation by resolution professional", "running"),
    ("Approval of Resolution Plan of Fair Plan Distributors Private Limited by Hon'ble NCLT", "plan"),
    ("CIRP - Intimation of the approval of Resolution Plan by the Committee of Creditors", "running"),
    ("the Approval of Resolution Plans by Hon'ble NCLT", "bare"),  # one project at a time: the company's case goes on
    (CIRP, "bare"),
])
def test_what_a_filing_says_about_the_companys_own_case(text, expected):
    assert signal(text) == expected


@pytest.mark.parametrize("text", [
    "Updates on Resolution Plan submitted by JSW Steel Coated Products Limited in the Corporate Insolvency Resolution Process ( CIRP ) of Colour Roof (India) Limited",
    "'Initiation of Corporate Insolvency Resolution Process (CIRP) against Ansal Lotus Melange Projects Private Limited, a joint venture company'",
    "'LOI Received From Resolution Professional Of Vidarbha Industries Power Limited - Letter of Intent'",
    "NCLT order in favour of Asha and directing initiation of CIRP against the M/s. Global Medicines Limited (Corporate Debtor)",
    "Admission of Corporate Insolvency Resolution Process (CIRP) against our Customer (JUD Cements Limited).",
    "that application for initiation of CIRP for Vidarbha Industries Power Limited, a subsidiary of the Company has been filed",
    "Acquisition of Raigarh Champa Rail Infrastructure on receipt of Letter of Intent from Committee of Creditors",
    "the change in Code of Conduct (CoC) for insiders",
])
def test_someone_elses_case_is_not_the_companys(text):
    assert signal(text) == "other"


def case(*filings, today=TODAY):
    rows = pd.DataFrame([{"symbol": "ASHA", "company": "Asha Mills Limited", "category": c, "summary": WRAP.format("Asha Mills Limited", t),
                          "attachment": None, "broadcast_at": pd.Timestamp(d)} for d, c, t in filings])
    return ins.build(rows, today)["companies"].get("ASHA")


def test_a_running_case_is_in_insolvency_since_its_first_filing():
    found = case(("2025-06-18", CIRP, CIRP), ("2025-07-23", CIRP, "Public announcement has been made by IRP in form A on 16"))
    assert (found["status"], found["level"], found["since"], found["date"]) == ("in_insolvency", "stop", "2025-06-18", "2025-07-23")
    assert found["quote"].startswith("Public announcement has been made by IRP")


def test_an_admission_alone_is_an_open_case_and_a_set_aside_ends_it():
    admitted = ("2026-10-08", CIRP, "admission of the insolvency petition filed by the operational creditor")
    assert (case(admitted)["status"], case(admitted)["why"], case(admitted)["level"]) == ("open_case", "admitted", "caution")
    ended = case(admitted, ("2026-10-30", CIRP, "the order passed by NCLAT setting aside the order of NCLT dated October 07, 2026"))
    assert (ended["status"], ended["level"], ended["since"]) == ("ended", "note", None)


def test_a_stay_pauses_until_the_lenders_meet_again():
    start = [("2025-12-19", CIRP, "commencement of CIRP"), ("2026-01-06", CIRP, "receiving stay order dated Jan 6 in CIRP")]
    assert case(*start)["why"] == "stayed"
    assert case(*start, ("2026-11-27", CIRP, "CIRP Outcome of 1st CoC Meeting"))["status"] == "in_insolvency"


def test_the_category_or_a_petition_alone_is_never_a_verdict():
    bare = [(f"2026-{m:02d}-05", CIRP, CIRP) for m in range(1, 12)]
    assert (case(*bare)["status"], case(*bare)["level"]) == ("unclear", "note")
    assert case(("2026-12-21", CIRP, "filing of application by Indian Bank under Section 7 of the Code"))["status"] == "petition"


def test_a_manager_named_in_passing_opens_no_case():
    assert case(("2026-02-16", "General Updates", "a communication from the Interim Resolution Professional of KTLP")) is None


def test_an_old_case_nobody_mentions_is_not_called_insolvent():
    old = [("2022-01-10", CIRP, "commencement of CIRP"), ("2024-08-13", CIRP, "Prior intimation of the 4th CoC meeting")]
    assert (case(*old)["status"], case(*old)["why"], case(*old)["level"]) == ("open_case", "quiet", "caution")
    assert case(*old, today=date(2028, 1, 1))["level"] == "note"


def test_a_rescue_plan_and_liquidation():
    start = [("2025-01-10", CIRP, "commencement of CIRP"), ("2025-03-10", CIRP, "2nd CoC meeting")]
    plan = case(*start, ("2026-12-09", CIRP, "Approval of Resolution plan by Tribunal"))
    assert (plan["status"], plan["level"]) == ("plan_approved", "caution")
    wound = case(*start, ("2026-11-18", CIRP, "the NCLT Order received for the Commencement of Liquidation Process and Appointment of Liquidator"))
    assert (wound["status"], wound["level"], wound["since"]) == ("in_liquidation", "stop", "2025-01-10")


def test_words_are_cleaned():
    assert ins.words("X Limited has informed the Exchange regarding approval of Resolu&#1048991;on Plan") == "approval of Resolution Plan"
    long = "Pursuant to Regulation 30 of SEBI (Listing Obligations and Disclosure Requirements) Regulations, 2015 (LODR), we hereby inform you that the 5th CoC meeting was held"
    assert ins.quote_of(long).startswith("The 5th CoC meeting")
    assert ins.quote_of("news item captioned NCLT admits Asha for insolvency. The response is awaited") == "News the exchange asked it about: NCLT admits Asha for insolvency"


def test_write_reads_the_lake(tmp_path):
    lake = Lake(tmp_path / "lake").ensure()
    assert ins.write(lake, tmp_path / "none.json", TODAY)["companies"] == {}
    day = date(2026, 12, 1)
    lake.write_table(pd.DataFrame([{"symbol": "ASHA", "company": "Asha Mills Limited", "category": CIRP, "summary": WRAP.format("Asha Mills Limited", "3rd CoC meeting"),
                                               "attachment": ins.short_link("https://nsearchives.nseindia.com/corporate/a.pdf"), "broadcast_at": pd.Timestamp(day)}]), "announcements")
    ins.write(lake, tmp_path / "x.json", TODAY)
    assert json.loads((tmp_path / "x.json").read_text(encoding="utf-8"))["companies"]["ASHA"]["link"] == "a.pdf"


def _client(level, status="in_insolvency"):
    doc = {"companies": {"INFY": {"status": status, "level": level, "why": None, "since": "2026-01-05", "date": "2026-12-01", "quote": "CoC meeting", "link": "a.pdf"}}}
    return TestClient(create_app(market=MarketData(rows=ROWS, price_rows=PRICES), headlines=lambda: [], insolvency=lambda: doc))


def test_the_api_marks_the_company_and_withholds_its_score():
    c = _client("stop")
    d = c.get("/stocks/INFY").json()
    assert d["stock"]["insolvency"]["link"] == "https://nsearchives.nseindia.com/corporate/a.pdf"
    assert d["score"]["value"] is None and d["score"]["verdict"] is None and "insolvency" in d["score"]["coverage_note"]
    listed = {s["symbol"]: s for s in c.get("/stocks", params={"page_size": 200}).json()["results"]}
    assert listed["INFY"]["score"] is None and listed["INFY"]["insolvency"]["status"] == "in_insolvency"
    assert "INFY" not in [s["symbol"] for s in c.get("/stocks", params={"min_score": 1}).json()["results"]]
    assert "INFY" not in [s["symbol"] for s in c.get("/stocks", params={"ideas": True, "page_size": 200}).json()["results"]]
    assert "INFY" in [s["symbol"] for s in c.get("/stocks/search", params={"q": "INFY"}).json()]


def test_a_note_changes_nothing_but_the_line():
    c = _client("note", "petition")
    assert c.get("/stocks/INFY").json()["score"]["value"] is not None
    assert "INFY" in [s["symbol"] for s in c.get("/stocks", params={"ideas": True, "page_size": 200}).json()["results"]]


def test_no_start_date_when_an_earlier_filing_already_spoke_of_the_case():
    def at(day, signal):
        return ins.Filing(date.fromisoformat(day), signal, "Meeting of the Committee of Creditors", None)
    fresh = [at("2026-05-01", "running"), at("2026-12-01", "running")]
    today = date(2026, 12, 22)
    assert ins.decide(fresh, today)["since"] == "2026-05-01"
    # Educomp: the lenders met from 2017, one filing read as an ending, and then the case went on.
    found = ins.decide([at("2017-11-01", "running"), at("2020-01-10", "ended"), *fresh], today)
    assert found["status"] == "in_insolvency" and found["since"] is None


def test_a_letterhead_is_not_quoted_as_what_a_filing_says():
    assert ins.letterhead("No. IBBI/IPA-001/IP-P00640/2017-2018/11093 Email id: x AFA valid up to 31.12.2026")
    assert ins.letterhead("No.: IBBI/IPA-001/IP-P-02170/2020-2021/13367 Corr Add: Shop No 6")
    assert not ins.letterhead("Appointment of a professional, having IP Registration No. IBBI/IPA-001/IP-P00590/2017-18/11029")
