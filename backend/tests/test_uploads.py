"""Slow uploads and slow prospectuses must not keep the reader from everybody else."""
import asyncio
import sys
import tempfile
import threading
import time
from types import SimpleNamespace

import httpx
import pytest

from pdf_fixture import SAMPLE_DRHP, make_pdf
from stocksense import rhp, scan_worker
from stocksense.api import create_app
from stocksense.api.edge import UploadLimits


async def _reads_all(scope, receive, send):
    while (await receive()).get("more_body"):
        pass
    await send({"type": "http.response.start", "status": 200, "headers": []})
    await send({"type": "http.response.body", "body": b"{}"})


async def _upload(limits, chunks, client="1.2.3.4"):
    """One POST, in which a number is a pause, an Event a wait for it and None the visitor going away.
    Answers (status, headers, seconds)."""
    sent, parts, began = [], list(chunks), time.perf_counter()

    async def receive():
        while parts and isinstance(parts[0], (int, float, asyncio.Event)):
            pause = parts.pop(0)
            await (pause.wait() if isinstance(pause, asyncio.Event) else asyncio.sleep(pause))
        if not parts or parts[0] is None:
            return {"type": "http.disconnect"}
        return {"type": "http.request", "body": parts.pop(0), "more_body": bool(parts)}

    async def send(message):
        sent.append(message)

    await limits({"type": "http", "method": "POST", "path": "/", "client": (client, 1), "headers": []}, receive, send)
    return (sent[0]["status"], dict(sent[0]["headers"]), time.perf_counter() - began) if sent else (None, {}, time.perf_counter() - began)


# ── receiving ──

def test_an_upload_that_stalls_is_cut_off_long_before_its_time_is_up():
    limits = UploadLimits(_reads_all, max_bytes=1000, seconds=60, stall=0.1, grace=60)
    status, _, took = asyncio.run(_upload(limits, [b"x", 50, b"y"]))
    assert status == 408 and took < 30 and limits.uploading == []


def test_an_upload_that_only_drips_is_cut_off_too():
    limits = UploadLimits(_reads_all, max_bytes=10**6, seconds=600, stall=60, grace=0.2, slowest=100)
    status, _, took = asyncio.run(_upload(limits, [b"x", 0.05] * 2000))
    assert status == 408 and took < 60
    assert asyncio.run(_upload(limits, [b"x" * 100, 0.05] * 20 + [b"x"]))[0] == 200  # far faster than it has to be


def test_a_handful_of_slow_uploads_leaves_room_for_everybody_else():
    async def run():
        limits = UploadLimits(_reads_all, max_bytes=1000)
        go = asyncio.Event()
        slow = [asyncio.create_task(_upload(limits, [b"x", go, b"y"], client=f"1.1.1.{i}")) for i in range(8)]
        await asyncio.sleep(0.05)
        other = await _upload(limits, [b"x"], client="2.2.2.2")
        go.set()
        return other[0], [r[0] for r in await asyncio.gather(*slow)]

    assert asyncio.run(run()) == (200, [200] * 8)


def test_when_all_places_are_taken_the_answer_comes_at_once_and_says_when():
    async def run():
        limits = UploadLimits(_reads_all, max_bytes=1000, at_once=2)
        go = asyncio.Event()
        slow = [asyncio.create_task(_upload(limits, [b"x", go, b"y"], client=f"1.1.1.{i}")) for i in range(2)]
        await asyncio.sleep(0.05)
        got = await _upload(limits, [b"x"], client="2.2.2.2")  # answered while the others still hold their places
        go.set()
        await asyncio.gather(*slow)
        return got

    status, headers, _ = asyncio.run(run())
    assert status == 503 and headers[b"retry-after"]


def test_a_visitor_who_leaves_while_uploading_frees_the_place():
    limits = UploadLimits(_reads_all, max_bytes=1000)
    asyncio.run(_upload(limits, [b"x", None]))
    assert limits.uploading == []


# ── one visitor's share of the reading ──

def test_one_visitor_cannot_have_long_files_read_without_end():
    async def slow_reader(scope, receive, send):
        while (await receive()).get("more_body"):
            pass
        await asyncio.sleep(0.15)
        await _reads_all(scope, lambda: _done(), send)

    async def _done():
        return {"more_body": False}

    async def run():
        limits = UploadLimits(slow_reader, max_bytes=1000, reading=0.3, given_back=0.001)
        mine = [(await _upload(limits, [b"x"]))[0] for _ in range(4)]
        return mine, await _upload(limits, [b"x"]), (await _upload(limits, [b"x"], client="2.2.2.2"))[0]

    mine, refused, other = asyncio.run(run())
    assert mine[0] == 200 and mine[-1] == 429 and other == 200
    assert refused[0] == 429 and int(refused[1][b"retry-after"]) >= 1


def test_a_slow_line_does_not_use_up_the_reading():
    async def run():
        limits = UploadLimits(_reads_all, max_bytes=1000, reading=0.8, given_back=0.001)
        return [(await _upload(limits, [b"x", 1.0, b"y"]))[0] for _ in range(2)]

    assert asyncio.run(run()) == [200] * 2


# ── reading ──

def _post(app, client="1.2.3.4"):
    c = httpx.AsyncClient(transport=httpx.ASGITransport(app=app, client=(client, 1)), base_url="http://test", timeout=60)
    return c.post("/prospectus/scan", files={"file": ("d.pdf", b"%PDF-1.4", "application/pdf")})


def test_while_the_reader_is_full_no_thread_waits_and_the_answer_is_busy(market, monkeypatch):
    go = threading.Event()
    monkeypatch.setattr(sys.modules["stocksense.api.app"], "SCAN_WAIT_SECONDS", 0.3)
    monkeypatch.setattr(scan_worker, "scan", lambda data, stop=None: go.wait(60) and {"pages": 1, "findings": [], "clear": []})
    app = create_app(market=market, headlines=lambda: [])

    async def run():
        reading = [asyncio.create_task(_post(app, f"1.1.1.{i}")) for i in range(2)]
        while app.state.scan_slots._value:
            await asyncio.sleep(0.05)
        await asyncio.sleep(0.2)
        threads = threading.active_count()
        third = asyncio.create_task(_post(app, "1.1.1.9"))
        await asyncio.sleep(0.15)
        more = threading.active_count() - threads
        refused = await third
        go.set()
        return [r.status_code for r in await asyncio.gather(*reading)], refused, more

    read, refused, more_threads = asyncio.run(run())
    assert read == [200, 200] and refused.status_code == 503 and more_threads == 0
    assert app.state.scan_slots.acquire(blocking=False)


def test_a_visitor_who_leaves_while_a_file_is_read_frees_the_reader(market, monkeypatch):
    stopped = threading.Event()

    def scan(data, stop=None):
        assert stop.wait(30), "nobody said that the visitor had left"
        stopped.set()
        raise rhp.ScanError("stopped")

    monkeypatch.setattr(scan_worker, "scan", scan)
    app = create_app(market=market, headlines=lambda: [])
    body = (b'--b\r\nContent-Disposition: form-data; name="file"; filename="d.pdf"\r\nContent-Type: application/pdf\r\n\r\n%PDF-1.4\r\n--b--\r\n')

    async def run():
        parts = [{"type": "http.request", "body": body, "more_body": False}]
        gone = asyncio.get_running_loop().time() + 0.3

        async def receive():
            if parts:
                return parts.pop(0)
            if asyncio.get_running_loop().time() < gone:  # Starlette only takes a look, and cancels this
                await asyncio.sleep(60)
            return {"type": "http.disconnect"}

        async def send(message):
            pass

        scope = {"type": "http", "method": "POST", "path": "/prospectus/scan", "raw_path": b"/prospectus/scan", "query_string": b"", "root_path": "", "scheme": "http",
                 "client": ("1.2.3.4", 1), "server": ("test", 80), "headers": [(b"content-type", b"multipart/form-data; boundary=b"), (b"content-length", str(len(body)).encode())]}
        await asyncio.wait_for(app(scope, receive, send), 40)

    asyncio.run(run())
    assert stopped.is_set() and app.state.scan_slots._value == 2


def test_a_scan_nobody_waits_for_is_ended():
    stop, began = threading.Event(), time.perf_counter()
    threading.Timer(0.2, stop.set).start()
    with pytest.raises(rhp.ScanError):
        scan_worker._run([sys.executable, "-c", "import time; time.sleep(100)"], b"", 100, stop)
    assert time.perf_counter() - began < 50


@pytest.mark.parametrize("given", ["bytes", "upload"])
def test_a_large_file_arrives_whole_however_late_its_reader_begins(given):
    sent = b"%PDF-" + bytes(3_000_000)
    upload = tempfile.SpooledTemporaryFile(max_size=10**7)  # what a small upload still is when it has arrived
    upload.write(sent)
    code = "import sys, time; time.sleep(1); print(len(sys.stdin.buffer.read()))"
    with upload:
        done = scan_worker._run([sys.executable, "-c", code], sent if given == "bytes" else upload, 60, None)
    assert int(done.stdout) == len(sent)


def test_one_page_that_never_ends_is_given_up_long_before_the_whole_time(monkeypatch):
    code = ("import time\nfrom stocksense import rhp, scan_worker as w\nw.STEP_SECONDS = 0.5\n"
            "def scan(data, page_done):\n    page_done(0, 2); time.sleep(100)\nrhp.scan_pdf = scan\nw.main()")
    began = time.perf_counter()
    done = scan_worker._run([sys.executable, "-c", code], b"%PDF-", 100, None)
    assert "too long" in done.stdout.decode() and time.perf_counter() - began < 60


def test_a_file_that_cannot_be_done_in_time_is_given_up_early():
    clock = SimpleNamespace(now=0.0)
    pace = scan_worker.Pace(clock=lambda: clock.now)
    for page in range(100):  # 40 s for 400 pages: like a long prospectus on a small server
        pace.page_done(page, 400)
        clock.now += 0.1
    pace = scan_worker.Pace(clock=lambda: clock.now)
    with pytest.raises(rhp.ScanError, match="too long"):
        for page in range(100):
            pace.page_done(page, 5000)
            clock.now += 0.5
    assert page < 60


def _refused_after(pages_then_seconds):
    """The seconds after which the reading is given up, or None. Rounds of (pages, seconds for each page)."""
    clock = SimpleNamespace(now=0.0)
    pace = scan_worker.Pace(clock=lambda: clock.now)
    try:
        for seconds in pages_then_seconds:
            for page, each in enumerate(seconds):
                pace.page_done(page, len(seconds))
                clock.now += each
    except rhp.ScanError:
        return clock.now
    return None


def test_the_few_pages_read_in_full_dont_make_a_good_file_look_hopeless():
    assert _refused_after([[0.06] * 600, [0.9] * 40]) is None  # 72 s, on a small server
    assert _refused_after([[15, 8] + [0.06] * 600, [6] + [0.5] * 40]) is None  # a cover full of drawings
    assert _refused_after([[0.01] * 600, [5] * 100]) < 40  # hopeless in the second round only
    assert _refused_after([[1] * 600]) < 20


def test_the_worker_still_reads_a_prospectus():
    assert scan_worker.scan(make_pdf(SAMPLE_DRHP))["pages"] == rhp.scan_pdf(make_pdf(SAMPLE_DRHP)).pages
