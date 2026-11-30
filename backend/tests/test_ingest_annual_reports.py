import gzip
import io
import json
import zipfile
from datetime import date

import httpx
import pytest

from stocksense import filings_qa as fq
from stocksense.jobs import ingest_annual_reports as job
from stocksense.lake import Lake

LISTING = [  # NSE lists the latest filing first; a revised 2025-26 report was filed after the original
    {"companyName": "Acme Limited", "fromYr": "2025", "toYr": "2026", "fileName": "https://x/AR_ACME_2026_rev.pdf"},
    {"companyName": "Acme Limited", "fromYr": "2025", "toYr": "2026", "fileName": "https://x/AR_ACME_2026.pdf"},
    {"companyName": "Acme Limited", "fromYr": "2024", "toYr": "2025", "fileName": "https://x/AR_ACME_2025.zip"},
    {"companyName": "Acme Limited", "fromYr": "2023", "toYr": "2024", "fileName": "https://x/AR_ACME_2024.pdf"},
    {"companyName": "Acme Limited", "fromYr": "-", "toYr": "-", "fileName": ""},
]


def a_zip(members: dict[str, bytes]) -> bytes:
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as z:
        for name, body in members.items():
            z.writestr(name, body)
    return buf.getvalue()


def test_latest_keeps_one_report_per_year_newest_first():
    got = job.latest(LISTING, years=2)
    assert [r["fileName"] for r in got] == ["https://x/AR_ACME_2026_rev.pdf", "https://x/AR_ACME_2025.zip"]
    assert len(job.latest(LISTING, years=10)) == 3  # the row without years is skipped


def test_pdfs_in_reads_a_pdf_or_the_pdfs_in_a_zip_and_nothing_else():
    assert job.pdfs_in(b"%PDF-1.7 report") == [("", b"%PDF-1.7 report")]
    data = a_zip({"../../evil/2_notice.pdf": b"%PDF-1.4 notice", "1_report.PDF": b"%PDF-1.4 report",
                  "readme.txt": b"hello", "fake.pdf": b"<html>not a pdf</html>"})
    # in member-name order, folders dropped from the name; the text file and the fake PDF left out
    assert job.pdfs_in(data) == [("2_notice.pdf", b"%PDF-1.4 notice"), ("1_report.PDF", b"%PDF-1.4 report")]
    assert job.pdfs_in(b"<html>moved</html>") == []


class FakeClient:
    def __init__(self, responses):
        self.responses, self.calls = responses, []

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        return False

    def get(self, url):
        self.calls.append(url)
        status, body = self.responses[url]
        content = json.dumps(body).encode() if isinstance(body, (dict, list)) else body
        return httpx.Response(status, content=content, request=httpx.Request("GET", url))


def test_download_saves_pdfs_and_zip_parts_marks_dead_links_and_builds(tmp_path, monkeypatch):
    lake = Lake(tmp_path).ensure()
    fake = FakeClient({
        job.LIST_URL.format(symbol="ACME"): (200, {"data": LISTING}),
        job.LIST_URL.format(symbol="GONE"): (200, {"data": [
            {"companyName": "Gone Limited", "fromYr": "2025", "toYr": "2026", "fileName": "https://x/AR_GONE.pdf"}]}),
        "https://x/AR_ACME_2026_rev.pdf": (200, b"%PDF-1.7 2026"),
        "https://x/AR_ACME_2025.zip": (200, a_zip({"b.pdf": b"%PDF-1.4 notice", "a.pdf": b"%PDF-1.4 report"})),
        "https://x/AR_GONE.pdf": (404, b""),
    })
    monkeypatch.setattr(job.httpx, "Client", lambda **kw: fake)
    assert job.download(lake, ["ACME", "GONE"], years=2, pause=0) == 3
    folder = lake.raw / job.SOURCE
    assert (folder / "2026-03-31" / "ACME_2025_2026.pdf").read_bytes() == b"%PDF-1.7 2026"
    assert (folder / "2025-03-31" / "ACME_2024_2025-1.pdf").read_bytes() == b"%PDF-1.4 report"  # a.pdf first
    assert json.loads((folder / "2025-03-31" / "ACME_2024_2025-2.json").read_text())["member"] == "b.pdf"
    assert (folder / "2026-03-31" / "GONE_2025_2026.missing").exists()
    calls = len(fake.calls)
    assert job.download(lake, ["ACME", "GONE"], years=2, pause=0) == 0
    assert len(fake.calls) == calls + 2  # lists only: nothing downloaded twice, the dead link not retried

    pages = {"ACME_2025_2026": ["Chairman's letter.", "The Board recommends a final dividend of Rs 12 per share."],
             "ACME_2024_2025-1": ["Statutory auditors: Price & Co, Chartered Accountants."],
             "ACME_2024_2025-2": ["Notice of the annual general meeting."]}
    for name, text in pages.items():
        day = "2026-03-31" if "2026" in name else "2025-03-31"
        (folder / day / f"{name}.pages.json.gz").write_bytes(gzip.compress(json.dumps(text).encode()))
    # a symbol with a hyphen in it, in one PDF
    (folder / "2026-03-31" / "BAJAJ-AUTO_2025_2026.json").write_text(json.dumps(
        {"symbol": "BAJAJ-AUTO", "from_yr": "2025", "to_yr": "2026", "url": "https://x/AR_BA.pdf", "member": ""}))
    (folder / "2026-03-31" / "BAJAJ-AUTO_2025_2026.pages.json.gz").write_bytes(gzip.compress(b'["Page one."]'))
    built = job.build(lake)
    assert built[["symbol", "to_yr", "part", "pages"]].values.tolist() == [
        ["ACME", 2025, 1, 1], ["ACME", 2025, 2, 1], ["ACME", 2026, 1, 2], ["BAJAJ-AUTO", 2026, 1, 1]]
    assert "annual_reports" in lake.datasets()

    hit = fq.ask_reports(lake, "acme", "What dividend does the board recommend?", k=1)[0]
    assert (hit.document, hit.page, hit.link) == ("FY2025-26", 2, "https://x/AR_ACME_2026_rev.pdf")
    hit = fq.ask_reports(lake, "ACME", "Who are the statutory auditors?", k=1, years=2)[0]
    assert (hit.document, hit.page) == ("FY2024-25 a.pdf", 1)
    with pytest.raises(LookupError, match="ingest-annual-reports"):
        fq.ask_reports(lake, "NOPE", "anything")


def test_year_end_and_stem():
    r = {"fromYr": "2025", "toYr": "2026"}
    assert job.year_end(r) == date(2026, 3, 31) and job.stem("M&M", r) == "M&M_2025_2026"
