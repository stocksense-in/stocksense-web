import gzip
import json
from datetime import date

import httpx
import pytest

from stocksense.jobs import ingest_rhp, ipo_pipeline
from stocksense.lake import Lake

TODAY = date(2026, 11, 29)
ROWS = [  # titles as SEBI's register gives them, newest first
    {"date": "2026-11-23", "title": "Monomark Engineering (India) Limited - RHP", "url": "https://sebi/monomark.html"},
    {"date": "2026-11-12", "title": "Crystal Crop Protection Limited� RHP", "url": "https://sebi/crystal.html"},
    {"date": "2026-10-26", "title": "BLS Polymers Limited - Addendum to RHP and Price Band", "url": "https://sebi/bls-band.html"},
    {"date": "2026-10-26", "title": "SFC Environmental Technologies Ltd. - Addendum to RHP", "url": "https://sebi/sfc-add.html"},
    {"date": "2026-10-22", "title": "SFC Environmental Technologies Ltd.- RHP", "url": "https://sebi/sfc.html"},
    {"date": "2026-10-19", "title": "BLS Polymers Limited � RHP", "url": "https://sebi/bls.html"},
    {"date": "2026-10-15", "title": "Jio Platforms Limited � RHP", "url": "https://sebi/jio.html"},
    {"date": "2026-09-23", "title": "Moneyview Limited - Corrigendum to RHP and Price Band", "url": "https://sebi/mv-band.html"},
    {"date": "2026-09-20", "title": "Moneyview Limited - RHP", "url": "https://sebi/mv.html"},
]


def test_recent_rhps_with_their_price_bands():
    got = {i["company"]: i for i in ipo_pipeline.recent(ROWS, TODAY)}
    # 45 days back from 29 Nov is 15 Oct: Moneyview (September) is out, Jio (15 Oct) just in
    assert list(got) == ["Monomark Engineering (India) Limited", "Crystal Crop Protection Limited",
                         "SFC Environmental Technologies Ltd.", "BLS Polymers Limited", "Jio Platforms Limited"]
    assert got["BLS Polymers Limited"]["price_band"] == "2026-10-26"
    assert got["BLS Polymers Limited"]["price_band_url"] == "https://sebi/bls-band.html"
    assert got["BLS Polymers Limited"]["url"] == "https://sebi/bls.html"  # the RHP, not the addendum
    assert got["SFC Environmental Technologies Ltd."]["price_band"] is None  # an addendum without a band
    assert got["Monomark Engineering (India) Limited"]["key"] == "monomark engineering"


def test_a_price_band_from_before_a_refiled_rhp_is_not_shown():
    rows = [{"date": "2026-11-20", "title": "Acme Limited - RHP", "url": "new"},
            {"date": "2026-11-01", "title": "Acme Limited - Addendum to RHP and Price Band", "url": "old-band"},
            {"date": "2026-10-25", "title": "Acme Limited - RHP", "url": "old"}]
    [acme] = ipo_pipeline.recent(rows, TODAY)
    assert acme["url"] == "new" and acme["price_band"] is None


def test_scanned_keeps_medium_and_high_flags_with_track_records():
    item = ipo_pipeline.recent(ROWS, TODAY)[0]
    pages = ["Our top ten customers contributed 85% of our revenue from operations. " * 2,
             "The company has incurred losses in the last three financial years. " * 3] + ["filler text " * 50] * 3
    out = ipo_pipeline.scanned(item, pages)
    assert out["pages"] == 5 and out["company"] == "Monomark Engineering (India) Limited"
    assert out["flags"] and all(f["severity"] in ("high", "medium") for f in out["flags"])
    assert [f["severity"] for f in out["flags"]] == sorted((f["severity"] for f in out["flags"]), key=lambda s: s != "high")
    assert {"id", "title", "summary", "track_record"} <= set(out["flags"][0])
    assert ipo_pipeline.scanned(item, None) == {**{k: item[k] for k in ("company", "filed", "url", "price_band", "price_band_url")},
                                                "opens": None, "closes": None, "pages": 0, "flags": [], "clear": 0, "low": 0}


class FakeSebi:
    """The register's first page, a filing page with a PDF link, and the PDF."""

    def __init__(self):
        self.calls = []

    def get(self, url):
        self.calls.append(url)
        if "HomeAction" in url:
            body = "".join(f"<tr><td>{date.fromisoformat(r['date']).strftime('%b %d, %Y')}</td><td><a href='{r['url']}' "
                           f"title=\"{r['title']}\">x</a></td></tr>" for r in ROWS[:1])
            return httpx.Response(200, text=body + " of 1 records", request=httpx.Request("GET", url))
        if url.endswith(".html"):
            html = "<iframe src='viewer?file=https://www.sebi.gov.in/sebi_data/attachdocs/nov-2026/mono.pdf'>"
            return httpx.Response(200, text=html, request=httpx.Request("GET", url))
        return httpx.Response(200, content=b"%PDF-fake", request=httpx.Request("GET", url))

    def post(self, *a, **k):
        raise AssertionError("one page has every record")


def test_run_downloads_new_rhps_once_and_exports(tmp_path, monkeypatch):
    lake = Lake(tmp_path / "lake").ensure()
    out = tmp_path / "ipo_pipeline.json"
    monkeypatch.setattr(ipo_pipeline, "EXPORT", out)
    monkeypatch.setattr(ipo_pipeline, "PAUSE_SECONDS", 0)
    monkeypatch.setattr(ipo_pipeline, "REGISTER_PAGES", 1)
    monkeypatch.setattr(ingest_rhp, "_extract", lambda pdf: _fake_extract(pdf))
    monkeypatch.setattr(ipo_pipeline.time, "sleep", lambda s: None)
    monkeypatch.setattr(ingest_rhp.time, "sleep", lambda s: None)

    sebi = FakeSebi()
    doc = ipo_pipeline.run(lake=lake, today=TODAY, client=sebi)
    [issue] = doc["issues"]
    assert issue["company"] == "Monomark Engineering (India) Limited" and issue["pages"] == 3
    assert json.loads(out.read_text(encoding="utf-8"))["issues"][0]["filed"] == "2026-11-23"
    pdfs = [c for c in sebi.calls if c.endswith(".pdf")]
    assert len(pdfs) == 1

    sebi2 = FakeSebi()
    ipo_pipeline.run(lake=lake, today=TODAY, client=sebi2)
    assert not [c for c in sebi2.calls if c.endswith(".pdf") or c.endswith("monomark.html")]  # already on disk


def _fake_extract(pdf: str):
    from pathlib import Path

    path = Path(pdf)
    with gzip.open(ingest_rhp._pages_file(path), "wt", encoding="utf-8") as f:
        json.dump(["page one", "page two", "page three"], f)
    return pdf, 3, None


@pytest.mark.parametrize("text, opens, closes", [
    ("BID/ISSUE OPENS ON Tuesday, December 22, 2026 BID/ISSUE CLOSES ON** Thursday, December 24, 2026^ ^ UPI", "2026-12-22", "2026-12-24"),
    ("BID/OFFER OPENS ON THURSDAY, DECEMBER 17, 2026 BID/OFFER CLOSES ON# MONDAY, DECEMBER 21, 2026", "2026-12-17", "2026-12-21"),
    ("BID/ OFFER PERIOD OPENS AND CLOSES ON* December 16, 2026 BID/ OFFER OPENS ON December 17, 2026 BID/ OFFER CLOSES ON December 21 2026^",
     "2026-12-17", "2026-12-21"),  # the first date is the anchor investors' day
    ("BID / OFFER OPENS ON: December 17, 2026 BID / OFFER CLOSES ON: December 21, 2026", "2026-12-17", "2026-12-21"),
    ("BID/OFFER OPENS ON [●] BID/OFFER CLOSES ON [●]", None, None),
    ("BID/OFFER OPENS ON December 21, 2026 BID/OFFER CLOSES ON December 17, 2026", None, None),  # unreadable: closes first
])
def test_issue_dates_from_the_cover(text, opens, closes):
    assert ipo_pipeline.issue_dates(["cover " + text, "page two"]) == (opens, closes)
