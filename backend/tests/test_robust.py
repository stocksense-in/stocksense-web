"""What a stranger, a crowd or a source that is down can do to the API."""
import asyncio
import io
import subprocess
import sys
import threading
import time
from types import SimpleNamespace

import httpx
import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient

from stocksense import rhp, scan_worker
from stocksense.api import create_app
from stocksense.market import MarketData
from stocksense.sources import nse_ipo


class SlowNse:
    """NSE that answers after `held` is set, like the real one when it doesn't care for cloud servers."""
    def __init__(self, held):
        self.held = held

    def _wait(self, *_):
        self.held.wait(10)
        raise nse_ipo.NseUnavailable("down")

    current_issues = upcoming_issues = past_issues = category_subscription = _wait


@pytest.mark.parametrize("path", ["/stocks/INFY/history?range=1d", "/stocks/INFY/news", "/ipos", "/ipos/listings"])
def test_a_crowd_at_a_slow_source_leaves_threads_for_everybody_else(market, path):
    held = threading.Event()

    def slow(*_):
        held.wait(10)
        return []

    app = create_app(market=market, headlines=lambda: [], history=slow, company_headlines=slow, nse=SlowNse(held))

    async def run():
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test", timeout=30) as c:
            await c.get("/sectors")
            crowd = [asyncio.create_task(c.get(path)) for _ in range(120)]
            await asyncio.sleep(0.3)
            began = time.perf_counter()
            try:
                other = await asyncio.wait_for(c.get("/sectors"), 4)
                took = time.perf_counter() - began
            finally:
                held.set()
            return other.status_code, took, {r.status_code for r in await asyncio.gather(*crowd)}

    status, took, crowd = asyncio.run(run())
    assert status == 200 and took < 3 and crowd <= {200, 503}


def test_our_own_charts_never_wait_for_other_sites(market, monkeypatch):
    api = sys.modules["stocksense.api.app"]
    monkeypatch.setattr(api, "load_charts", lambda: {})
    monkeypatch.setattr(api.charts, "points", lambda doc, symbol, range_: [(1, 100.0)] if range_ != "1d" else None)
    monkeypatch.setattr(api.chart, "history", lambda *_: [(1, 100.0)])
    app = create_app(market=market, headlines=lambda: [])
    app.state.waiting = threading.BoundedSemaphore(1)
    app.state.waiting.acquire()  # somebody is waiting for another site, and there is no room for more
    c = TestClient(app)
    assert all(c.get(f"/stocks/INFY/history?range={r}").json()["points"] for r in ("1mo", "6mo", "1y", "5y"))
    assert c.get("/stocks/INFY/history?range=1d").json()["points"] == []  # today's comes from outside


# ── an answer that is empty only because something is down ──

def _down(*_):
    raise TimeoutError


@pytest.mark.parametrize("path", ["/stocks/INFY/history", "/stocks/INFY/history?range=1d", "/stocks/INFY/news", "/news", "/geopolitics"])
def test_an_answer_that_is_empty_because_a_source_is_down_is_not_kept(market, path):
    """A CDN would hand it out for minutes after the source is back, and for a day if we go down."""
    broken = TestClient(create_app(market=market, headlines=lambda: [], history=lambda s, r: [], company_headlines=_down))
    got = broken.get(path)
    assert got.status_code == 200 and got.headers["cache-control"] == "no-store"


def test_an_answer_that_is_empty_for_good_reason_is_kept(market):
    from stocksense.sources.news import Headline
    fine = TestClient(create_app(market=market, headlines=lambda: [Headline("Crude oil jumps on war fears", "https://a.example", "A", None)],
                                 history=lambda s, r: [(1, 1.0)], company_headlines=lambda q: [Headline("Somebody else", "https://a.example", "A", None)]))
    for path in ("/stocks/NOSUCH/history", "/stocks/INFY/news", "/news?topic=nothing", "/news", "/stocks/INFY/history"):
        assert "s-maxage" in fine.get(path).headers["cache-control"], path


# ── the snapshot of 70 companies, standing in for a database that hasn't answered since the start ──

@pytest.fixture
def standing_in(monkeypatch):
    m = MarketData()
    m.source = "supabase"

    def refuse(*_):
        raise httpx.ConnectError("no")

    monkeypatch.setattr(m, "_select_all", refuse)
    return m


def test_a_company_isnt_said_to_be_missing_while_the_database_is_down(standing_in):
    """The site keeps "not found" for six hours, and search engines then drop the address."""
    c = TestClient(create_app(market=standing_in, headlines=lambda: []))
    assert c.get("/stocks/INFY").status_code == 200
    for path in ("/stocks/20MICRONS", "/addresses"):
        got = c.get(path)
        assert (got.status_code, got.headers["cache-control"]) == (503, "no-store"), path


def test_answers_from_the_snapshot_are_kept_briefly(standing_in):
    c = TestClient(create_app(market=standing_in, headlines=lambda: []))
    for path in ("/stocks/names", "/directory", "/market/overview"):
        assert c.get(path).headers["cache-control"] == "public, max-age=30, s-maxage=60", path
    standing_in._read.add("stocks")  # it answered
    assert "s-maxage=1800" in c.get("/directory").headers["cache-control"]


# ── the prospectus reader ──

def test_a_waiting_upload_stays_on_the_disk(market, monkeypatch):
    """Up to twelve arrive at once and two are read: the others must not fill the memory with 60 MB each."""
    app = create_app(market=market, headlines=lambda: [])
    read = []
    app.state.scan_slots = SimpleNamespace(acquire=lambda blocking: False)

    class Watched(io.BytesIO):
        def read(self, *a):
            read.append(1)
            return super().read(*a)

    route = next(r for r in app.routes if getattr(r, "path", "") == "/prospectus/scan")
    async def stays():
        return False

    monkeypatch.setattr(sys.modules["stocksense.api.app"], "SCAN_WAIT_SECONDS", 0.2)
    with pytest.raises(HTTPException) as said:
        asyncio.run(route.endpoint(SimpleNamespace(app=app, is_disconnected=stays), SimpleNamespace(file=Watched(b"%PDF-"))))
    assert said.value.status_code == 503 and read == []


def test_nothing_from_a_strangers_file_reaches_the_log(monkeypatch, caplog):
    crashed = subprocess.CompletedProcess([], 1, b"", b"Traceback (most recent call last):\n  File \"x.py\"\npypdf.errors.PdfReadError: near b'Salary slip of A. Person'\n")
    monkeypatch.setattr(scan_worker, "_run", lambda *a: crashed)
    with pytest.raises(rhp.ScanError, match="damaged"):
        scan_worker.scan(b"%PDF-")
    assert "PdfReadError" in caplog.text and "code 1" in caplog.text and "Salary" not in caplog.text


@pytest.mark.parametrize("stderr, said", [
    (b"MemoryError", "MemoryError"), (b"MemoryError: \n", "MemoryError"), (b"", "no message"),
    (b"Killed by something, with words", "no message"), (b"a.b.OddError: x\nmore of the file: y", "a.b.OddError"),
])
def test_the_log_names_the_kind_of_failure(stderr, said):
    assert scan_worker.kind_of(stderr) == said


@pytest.mark.skipif(sys.platform != "linux", reason="the container's own system")
def test_short_of_memory_the_system_ends_the_scan_and_not_the_api():
    code = "from stocksense import scan_worker as w; w.set_limits(); import resource; print(open('/proc/self/oom_score_adj').read().strip(), resource.getrlimit(resource.RLIMIT_AS)[0])"
    done = subprocess.run([sys.executable, "-c", code], cwd=scan_worker.BACKEND_DIR, capture_output=True, text=True)
    assert done.stdout.split() == ["1000", str(scan_worker.MEMORY_BYTES)], done.stderr
