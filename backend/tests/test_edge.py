"""What a CDN and a browser are told about each answer, and the limits on uploads."""
import asyncio
import json
import sys

import httpx
import pytest
from fastapi.testclient import TestClient

from pdf_fixture import SAMPLE_DRHP, make_pdf
from stocksense import rhp, scan_worker
from stocksense.api import create_app
from stocksense.api.edge import UploadLimits, cache_control


@pytest.fixture
def client(market):
    return TestClient(create_app(market=market, headlines=lambda: [], history=lambda s, r: [(1, 100.0)]))


@pytest.mark.parametrize("path, query, status, expected", [
    ("/stocks/INFY", "", 200, "public, max-age=30, s-maxage=60"),
    ("/stocks/INFY/history", "range=1d", 200, "public, max-age=30, s-maxage=60"),
    ("/stocks/INFY/history", "range=1y", 200, "public, max-age=120, s-maxage=300"),
    ("/stocks/INFY/events", "", 200, "public, max-age=300, s-maxage=1800"),
    ("/mf/funds/120503", "", 200, "public, max-age=300, s-maxage=1800"),
    ("/ipos", "", 200, "public, max-age=120, s-maxage=300"),
    ("/stocks", "symbols=INFY,TCS", 200, "private, max-age=30"),
    ("/health", "", 200, "no-store"),
    ("/ipos", "", 503, "no-store"),
    ("/stocks/NOSUCH", "", 404, "public, max-age=60"),
])
def test_how_long_each_answer_may_be_kept(path, query, status, expected):
    assert cache_control(path, query, status).startswith(expected)


@pytest.mark.parametrize("path, query, expected", [
    ("/stocks/INFY", "", "public, max-age=30, s-maxage=60"),
    ("/stocks/INFY/trading", "", "public, max-age=30, s-maxage=60"),
    ("/stocks/INFY/history", "range=1y", "public, max-age=30, s-maxage=60"),
    ("/alerts", "symbols=INFY", "private, max-age=30"),
    ("/health", "", "no-store"),
])
def test_with_delayed_prices_no_answer_outlives_the_others(path, query, expected):
    assert cache_control(path, query, 200, late=True) == expected


def test_every_public_route_has_a_rule(client):
    paths = [p.replace("{symbol}", "INFY").replace("{theme_id}", "x").replace("{code}", "1")
             for p, ops in client.app.openapi()["paths"].items() if "get" in ops]
    assert [p for p in paths if cache_control(p, "", 200) == "no-store"] == ["/health"]


def test_an_unchanged_answer_is_sent_as_304(client):
    first = client.get("/stocks/INFY")
    again = client.get("/stocks/INFY", headers={"If-None-Match": first.headers["etag"]})
    assert first.status_code == 200 and again.status_code == 304 and again.content == b""
    assert client.get("/stocks/TCS").headers["etag"] != first.headers["etag"]


def test_one_kept_copy_works_for_every_site_and_encoding(client):
    """A CDN may keep the answer to the first request it sees, and that one may come without an Origin."""
    for headers in ({}, {"Origin": "http://localhost:3000"}, {"Origin": "https://elsewhere.example"}):
        got = client.get("/stocks?page_size=100", headers=headers)
        assert got.headers["access-control-allow-origin"] == "*"
        assert "origin" not in got.headers.get("vary", "").lower()
        assert got.headers["x-content-type-options"] == "nosniff"


def test_uploads_stay_with_our_own_site(client):
    ask = {"Access-Control-Request-Method": "POST", "Access-Control-Request-Headers": "x-anything"}
    assert client.options("/prospectus/scan", headers={**ask, "Origin": "http://localhost:3000"}).status_code == 200
    assert client.options("/prospectus/scan", headers={**ask, "Origin": "https://elsewhere.example"}).status_code == 400


def test_unknown_symbols_never_reach_the_chart_source(market):
    asked = []
    c = TestClient(create_app(market=market, headlines=lambda: [], history=lambda s, r: asked.append(s) or [(1, 1.0)]))
    assert c.get("/stocks/NOSUCHCO%3Fx=1/history").json()["points"] == []
    assert c.get("/stocks/nifty50/history").json()["points"] and asked == ["NIFTY50"]


# ── uploads ──

def _through(limits, chunks, client=("1.2.3.4", 1), headers=()):
    """Send one POST through UploadLimits in the current event loop; returns (status, detail)."""
    async def run():
        sent, parts = [], list(chunks)

        async def receive():
            part = parts.pop(0)
            if isinstance(part, float):
                await asyncio.sleep(part)
                part = b""
            return {"type": "http.request", "body": part, "more_body": bool(parts)}

        async def send(message):
            sent.append(message)

        await limits({"type": "http", "method": "POST", "path": "/", "client": client, "headers": list(headers)}, receive, send)
        return sent[0]["status"], json.loads(sent[1]["body"])["detail"]
    return run()


async def _reader(scope, receive, send):
    while (await receive()).get("more_body"):
        pass
    await send({"type": "http.response.start", "status": 200, "headers": []})
    await send({"type": "http.response.body", "body": b'{"detail": "read"}'})


def test_an_upload_over_the_limit_is_refused_with_or_without_a_stated_length():
    limits = UploadLimits(_reader, max_bytes=100)
    assert asyncio.run(_through(limits, [b"x" * 90]))[0] == 200
    assert asyncio.run(_through(limits, [b""], headers=[(b"content-length", b"101")]))[0] == 413
    assert asyncio.run(_through(limits, [b"x" * 60, b"x" * 60]))[0] == 413
    assert limits.uploading == []


def test_an_upload_that_never_ends_is_cut_off():
    assert asyncio.run(_through(UploadLimits(_reader, max_bytes=100, seconds=0.05), [b"x", 5.0, b"y"]))[0] == 408


def test_one_upload_from_each_address_and_a_few_in_all():
    limits = UploadLimits(_reader, max_bytes=100, at_once=2)

    async def crowd():
        first = [asyncio.create_task(_through(limits, [b"x", 0.2, b"y"], client=(ip, 1))) for ip in ("a", "b")]
        await asyncio.sleep(0.05)
        same, third = await _through(limits, [b"x"], client=("a", 2)), await _through(limits, [b"x"], client=("c", 1))
        return [s for s, _ in await asyncio.gather(*first)], same[0], third[0], (await _through(limits, [b"x"], client=("c", 1)))[0]

    assert asyncio.run(crowd()) == ([200, 200], 429, 503, 200)


def test_one_connection_with_many_ipv6_addresses_counts_once():
    """A home or phone line is given a whole /64: 18 billion billion addresses."""
    limits = UploadLimits(_reader, max_bytes=100)

    async def pair(a, b):
        first = asyncio.create_task(_through(limits, [b"x", 0.1, b"y"], client=(a, 1)))
        await asyncio.sleep(0.02)
        second = (await _through(limits, [b"x"], client=(b, 1)))[0]
        return (await first)[0], second

    assert asyncio.run(pair("2001:db8:1:2::1", "2001:db8:1:2:ffff::9")) == (200, 429)
    assert asyncio.run(pair("2001:db8:1:2::1", "2001:db8:1:3::1")) == (200, 200)
    assert asyncio.run(pair("testclient", "1.2.3.4")) == (200, 200)


def test_an_oversized_upload_gets_words_the_site_can_show(market, monkeypatch):
    monkeypatch.setattr(sys.modules["stocksense.api.app"], "MAX_UPLOAD_BYTES", 1024 * 1024)
    c = TestClient(create_app(market=market, headlines=lambda: []))
    got = c.post("/prospectus/scan", files={"file": ("d.pdf", b"%PDF-" + b"x" * 1200 * 1024, "application/pdf")},
                 headers={"Origin": "http://localhost:3000"})
    assert got.status_code == 413 and "over 1 MB" in got.json()["detail"]
    assert got.headers["access-control-allow-origin"] == "http://localhost:3000"  # or the browser hides the words


def test_a_scan_that_takes_too_long_is_stopped():
    with pytest.raises(rhp.ScanError, match="too long"):
        scan_worker.scan(make_pdf(SAMPLE_DRHP), seconds=0.01)


def test_the_scan_process_is_given_no_keys(monkeypatch):
    seen = {}

    def run(*args, **kwargs):
        seen.update(kwargs["env"])
        raise scan_worker.subprocess.TimeoutExpired("scan", 1)

    monkeypatch.setenv("SUPABASE_SERVICE_KEY", "not-a-real-key")
    monkeypatch.setattr(scan_worker.subprocess, "run", run)
    with pytest.raises(rhp.ScanError):
        scan_worker.scan(b"%PDF-")
    assert "PATH" in {k.upper() for k in seen} and not [k for k in seen if "SUPABASE" in k]


def test_a_crash_in_the_scan_is_told_in_plain_words(client):
    async def post():
        transport = httpx.ASGITransport(app=client.app)
        async with httpx.AsyncClient(transport=transport, base_url="http://test") as c:
            return await c.post("/prospectus/scan", files={"file": ("d.pdf", b"%PDF-1.4 broken", "application/pdf")})
    got = asyncio.run(post())
    assert got.status_code == 422 and "Traceback" not in got.text and "\\" not in got.json()["detail"]


def test_a_locked_prospectus_says_so():
    from io import BytesIO

    from pypdf import PdfReader, PdfWriter
    writer, out = PdfWriter(clone_from=PdfReader(BytesIO(make_pdf(SAMPLE_DRHP)))), BytesIO()
    writer.encrypt("secret", algorithm="RC4-128")
    writer.write(out)
    with pytest.raises(rhp.ScanError, match="password"):
        rhp.scan_pdf(out.getvalue())


def test_a_feed_cannot_slip_in_a_script_as_a_link():
    from stocksense.sources.news import parse_rss
    item = "<item><title>{}</title><link>{}</link></item>"
    feed = f"<rss><channel>{item.format('Good', 'https://a.example/x')}{item.format('Bad', 'javascript:alert(1)')}</channel></rss>"
    assert [h.title for h in parse_rss(feed, "Test")] == ["Good"]
