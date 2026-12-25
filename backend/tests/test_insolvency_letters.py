"""What each company's own letter says, from real ones: the subject and the lines that settle it."""

from datetime import date

import pandas as pd
import pytest

from stocksense import events, insolvency as ins, insolvency_letters as letters
from stocksense.jobs import ingest_insolvency_letters as job
from stocksense.lake import Lake

TODAY = date(2026, 12, 25)
CIRP = "Corporate Insolvency Resolution Process"
TO = "To, The Manager, Listing Department, National Stock Exchange of India Limited, Bandra (East), Mumbai 400 051. "
REAL = {
    "ABAN": ("Aban Offshore Limited", "running", "Sub: Order of the Hon'ble NCLAT, Chennai. Please find attached the order dated 27th November 2026 of Hon'ble NCLAT, Chennai in connection with the "
             "Corporate Insolvency Resolution Process. Yours Faithfully, For Aban Offshore Limited (Undergoing CIRP) Shailesh Desai Resolution Professional"),
    # NSE still lists it under its old name
    "DPSCLTD": ("DPSC Limited", "running", "Sub: Intimation under Regulation 30 - Order dated 18th December, 2026 by the Hon'ble Supreme Court of India. Please find the order, which is self-explanatory. "
                "For India Power Corporation Limited (Under CIRP) MS Mano Ranjani, Resolution Professional for India Power Corporation Limited"),
    "GAYAPROJ": ("Gayatri Projects Limited", "ended", "Sub.: Intimation of order of the NCLT allowing withdrawal of CIRP Petition u/s 12A of the Insolvency and Bankruptcy Code 2016. Gayatri Projects Limited was undergoing "
                 "Corporate Insolvency Process. Pursuant to the same, the CIRP process against the Company stands closed. Erstwhile Resolution Professional for Gayatri Projects Limited"),
    "VISACHROME": ("VISA Chrome Limited", "ended", "Sub: Intimation under Regulation 30. The Hon'ble National Company Law Tribunal has allowed the withdrawal of application for initiating Corporate Insolvency Resolution Process "
                   "(CIRP) against VISA Steel Limited, which had earlier been admitted. Pursuant to the same, the CIRP process against the Company stands closed."),
    "HITECHGEAR": ("The Hi-Tech Gears Limited", "stay", "Sub: Updates on Corporate Insolvency Resolution Process Ref: Order dated October 07, 2026, passed by NCLAT regarding continuation of interim STAY on CIRP process and fixed up next "
                   "hearing on November 06, 2026."),
    "AKSHOPTFBR": ("Aksh Optifibre Limited", "stay", "Subject: Update on appellate proceedings before the Hon'ble NCLAT. The Hon'ble NCLAT directed that the Interim Resolution Professional (\"IRP\") shall not take any further steps "
                   "pursuant to the impugned order of the Hon'ble NCLT."),
    "SVPGLOB": ("SVP GLOBAL TEXTILES LIMITED", "other", "Subject: Admission of Corporate Insolvency Resolution Process (\"CIRP\") against Subsidiary Company. The NCLT has admitted the application filed by Canara Bank Limited and initiated "
                "the CIRP against Shrivallabh Pittie Enterprises Private Limited, a subsidiary of the Company."),
    "RPOWER": ("Reliance Power Limited", "petition", "Sub: Disclosure under Regulation 30. Export Import Bank of the United States has filed an application under Section 7 of IBC, 2016 against the Company alleging default of debt by Samalkot "
               "Power Limited (SPL), a subsidiary, guaranteed by the Company."),
    "NIBL": ("NRB Industrial Bearings Limited", "ended", "Sub: Updates. The company informed that an application was filed seeking the initiation of the CIRP, and we wish to inform you that the NCLT has dismissed the Application as it was "
             "withdrawn by the Applicant."),
    "ANSALAPI": ("Ansal Properties & Infrastructure Limited", "projects", "Reg: Outcome of the 54th Meeting of Committee of Creditors. Corporate Insolvency Resolution Process under Insolvency and Bankruptcy Code, 2016 has now been "
                 "confined to Lucknow and Rajasthan projects of the Company. These Projects are currently managed by Shri Navneet Kumar Gupta, Resolution Professional."),
    "ANKITMETAL": ("Ankit Metal & Power Limited", "running", "Sub: Intimation for the 34th Meeting of Committee of Creditors (CoC) of Ankit Metal & Power Limited, which is currently undergoing the Corporate Insolvency Resolution Process (CIRP)"),
    "ZICOM": ("Zicom Electronic Security Systems Limited", "plan", "Sub: Intimation under Regulation 30 – Pronouncement of Order dated September 24, 2026 under Section 31 of the Insolvency and Bankruptcy Code, 2016 "
              "approving resolution plan for Zicom Electronic Security Systems Limited (Under CIRP) by the Hon’ble National Company Law Tribunal, Mumbai Bench"),
    "HINDNATGLS": ("Hindusthan National Glass & Industries Limited", "running", "Sub: Intimation regarding filing of CoC approved Resolution Plan with the NCLT. The Resolution Professional of Hindusthan National Glass & "
                   "Industries Limited has filed the plan."),
    "BIDDER": ("Asha Mills Limited", "unread", "Sub: Trading window. The trading window for dealing in the securities of the Company stays closed until the results are declared, as informed earlier this month to the exchange."),
}


@pytest.mark.parametrize("symbol", REAL)
def test_what_a_letter_says_about_the_company_that_filed_it(symbol):
    company, expected, text = REAL[symbol]
    assert letters.signal(TO + text, company) == expected


def test_the_order_stapled_behind_a_letter_is_not_the_letter():
    order = " NATIONAL COMPANY LAW TRIBUNAL MUMBAI BENCH Mr. X, Interim Resolution Professional of Asha Mills Limited"
    letter = TO + "Sub: Copy of the order. Please find the order dated 26 September. " + "This is for your information and records. " * 10
    assert letters.signal(letter + order, "Asha Mills Limited") == "unread"


def filed(symbol, *rows):
    return pd.DataFrame([{"symbol": symbol, "company": REAL[symbol][0], "category": CIRP, "summary": f"{REAL[symbol][0]} has informed the Exchange regarding {said}",
                          "attachment": f"https://x/{symbol}{i}.pdf", "broadcast_at": pd.Timestamp(day)} for i, (day, said) in enumerate(rows)])


def verdict(symbol, *rows, read=True):
    ann = filed(symbol, *rows)
    text = {ann["attachment"].iloc[-1]: TO + REAL[symbol][2]} if read else {}
    return ins.build(ann, TODAY, text)["companies"].get(symbol)


def test_a_wordless_filing_is_settled_by_its_letter():
    assert verdict("ABAN", ("2026-12-02", CIRP))["status"] == "in_insolvency"
    assert verdict("ABAN", ("2026-12-02", CIRP), read=False)["status"] == "unclear"
    assert verdict("SVPGLOB", ("2026-09-04", CIRP)) is None  # its subsidiary's case is no line on its page
    assert verdict("GAYAPROJ", ("2024-01-18", "the 12th CoC meeting"), ("2025-09-12", CIRP))["status"] == "ended"


def test_without_a_letter_that_names_it_no_company_is_called_insolvent():
    # The short text speaks of a lenders' meeting and says nothing of whose; its letter couldn't be read
    found = verdict("ABAN", ("2026-12-02", "Outcome of the 4th CoC meeting"), read=False)
    assert (found["status"], found["level"]) == ("open_case", "caution")


def test_a_builders_case_cut_down_to_some_projects_is_not_the_companys():
    found = verdict("ANSALAPI", ("2025-02-25", "commencement of CIRP"), ("2026-07-15", "the outcome of the 54th CoC meeting of Fernhill"))
    assert (found["status"], found["level"], found["why"]) == ("open_case", "caution", "projects")


def test_the_copy_of_the_order_that_ended_a_case_doesnt_open_it_again():
    rows = [ins.Filing(date(2024, 1, 1), "running", "3rd CoC meeting", None), ins.Filing(date(2025, 9, 26), "ended", "withdrawal", None),
            ins.Filing(date(2025, 9, 29), "running", "a copy of the Order", None)]
    assert ins.decide(rows, TODAY)["status"] == "ended"


def test_the_lenders_last_minutes_dont_undo_an_approved_plan():
    # Zicom: the plan of 24 September 2026 was filed on the 28th, and the vote of the lenders' August meeting an hour after it
    rows = [ins.Filing(date(2024, 1, 3), "running", "25th CoC meeting", None), ins.Filing(date(2026, 9, 28), "plan", "approval of the plan", None),
            ins.Filing(date(2026, 9, 28), "running", "e-voting of the 47th meeting of the CoC", None), ins.Filing(date(2026, 11, 4), "running", "the appeal (Under CIRP)", None)]
    assert ins.decide(rows, TODAY)["status"] == "plan_approved"
    again = [*rows, ins.Filing(date(2026, 12, 15), "running", "1st CoC meeting", None)]  # they meet again: the plan has failed
    assert ins.decide(again, TODAY)["status"] == "in_insolvency"


def test_scans_read_by_hand_are_named():
    assert letters.by_hand("https://nsearchives.nseindia.com/corporate/GENSOLRP_18062025172822_nclt.pdf") == "running"
    assert letters.by_hand("https://nsearchives.nseindia.com/corporate/ABHISHEK_05022025174433_Order.pdf") == "ended"
    assert letters.by_hand("https://nsearchives.nseindia.com/corporate/other.pdf") is None and letters.by_hand(None) is None


def test_someone_elses_case_is_no_red_flag():
    both = pd.concat([filed("SVPGLOB", ("2026-09-04", CIRP)), filed("ABAN", ("2026-12-02", CIRP))])
    text = {f"https://x/{s}0.pdf": TO + REAL[s][2] for s in ("SVPGLOB", "ABAN")}
    out = events.announcements(both, TODAY, text)
    assert (out["SVPGLOB"]["counts"], out["ABAN"]["counts"]) == ({"legal": 1}, {"warning": 1})


def test_the_job_fetches_each_letter_once(tmp_path, monkeypatch):
    lake = Lake(tmp_path).ensure()
    ann = filed("ABAN", ("2026-12-02", CIRP), ("2026-12-03", CIRP), ("2019-12-03", CIRP))
    lake.write_table(ann, "announcements")
    asked = []

    class Reply:
        status_code, content = 200, b"%PDF-"

        def raise_for_status(self):
            pass

    monkeypatch.setattr(job.httpx.Client, "get", lambda self, url: asked.append(url) or Reply())
    monkeypatch.setattr(job, "read_pdf", lambda data: (TO + REAL["ABAN"][2], None))
    assert job.run(lake, TODAY, pause=0) == 2 and len(asked) == 2  # the one of 2019 is too old to matter
    assert job.run(lake, TODAY, pause=0) == 0 and len(asked) == 2
    lake.write_table(pd.concat([ann, filed("SVPGLOB", ("2026-12-20", CIRP))]), "announcements")
    assert job.run(lake, TODAY, pause=0) == 1 and len(asked) == 3  # added to those read back from the lake
    assert ins.write(lake, tmp_path / "x.json", TODAY)["companies"]["ABAN"]["status"] == "in_insolvency"


def test_a_scan_says_so():
    assert job.read_pdf(b"<html>") == ("", "not a PDF")
