"""Requests are counted by visitor, and only our own CDN gets in when a key is set."""
import asyncio
import sys

import httpx
import pytest
from fastapi.testclient import TestClient

from stocksense.api import create_app
from stocksense.api.edge import OnlyOurCdn, RequestLimits


async def _fine(scope, receive, send):
    await send({"type": "http.response.start", "status": 200, "headers": []})
    await send({"type": "http.response.body", "body": b"{}"})


def _ask(app, client="203.0.113.9", path="/stocks", headers=(), method="GET"):
    sent = []

    async def send(message):
        sent.append(message)

    asyncio.run(app({"type": "http", "method": method, "path": path, "client": (client, 1) if client else None, "headers": list(headers)}, None, send))
    return sent[0]["status"], {k.decode(): v.decode() for k, v in sent[0]["headers"]}


# ── how many requests ──

def test_a_visitor_who_asks_too_much_is_told_when_to_come_back():
    limits = RequestLimits(_fine, per_second=0.01, burst=5)
    assert [_ask(limits)[0] for _ in range(6)] == [200] * 5 + [429]
    status, headers = _ask(limits)
    assert 90 <= int(headers["retry-after"]) <= 100 and headers["cache-control"] == "no-store"
    assert headers["access-control-allow-origin"] == "*"  # or the site can't tell it from a broken connection
    assert _ask(limits, client="198.51.100.4")[0] == 200


def test_an_uptime_monitor_is_never_turned_away():
    limits = RequestLimits(_fine, per_second=1, burst=1)
    assert {_ask(limits, path="/health")[0] for _ in range(50)} == {200}


def test_health_is_worked_out_once_for_many_who_ask(market, monkeypatch):
    app = create_app(market=market, headlines=lambda: [])
    counted, stocks = [], market.stocks
    monkeypatch.setattr(sys.modules["stocksense.api.app"], "HEALTH_SECONDS", 1000)
    monkeypatch.setattr(market, "stocks", lambda: counted.append(1) or stocks())
    c = TestClient(app)
    first = c.get("/health").json()
    once = len(counted)
    assert once and all(c.get("/health").json() == first for _ in range(20)) and len(counted) == once
    app.state.health = (app.state.health[0] - 1001, first)
    c.get("/health")
    assert len(counted) > once


def test_one_ipv6_connection_counts_once_and_a_made_up_header_counts_for_nothing():
    limits = RequestLimits(_fine, per_second=0.01, burst=2)
    got = [_ask(limits, client=f"2001:db8:1:2::{i:x}", headers=[(b"x-forwarded-for", f"198.51.100.{i}".encode())])[0] for i in range(1, 5)]
    assert got == [200, 200, 429, 429]


def test_the_same_computer_is_not_counted_unless_it_speaks_for_somebody_else():
    """The site in development, and a script of ours, ask from 127.0.0.1. A proxy says for whom it asks."""
    limits = RequestLimits(_fine, per_second=0.01, burst=1)
    assert [_ask(limits, client="127.0.0.1")[0] for _ in range(3)] == [200] * 3
    assert [_ask(limits, client="127.0.0.1", headers=[(b"x-forwarded-for", b"127.0.0.1")])[0] for _ in range(2)] == [200, 429]


def test_many_visitors_leave_nothing_behind():
    limits = RequestLimits(_fine, per_second=1000, burst=1000, max_visitors=100)
    for i in range(500):
        _ask(limits, client=f"198.51.{i // 250}.{i % 250}")
    assert len(limits.allowance) <= 100


def test_the_api_has_the_limit_and_a_setting_for_it(market, monkeypatch):
    def app(per_second):
        monkeypatch.setattr(sys.modules["stocksense.api.app"], "REQUEST_BURST_SECONDS", 20)
        return create_app(market=market, headlines=lambda: [], requests_per_second=per_second)

    async def crowd(api, n=30):
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=api, client=("203.0.113.9", 1)), base_url="http://test") as c:
            return [(await c.get("/sectors")).status_code for _ in range(n)]

    assert 10 <= asyncio.run(crowd(app(0.5))).count(200) < 30
    assert set(asyncio.run(crowd(app(0)))) == {200}


# ── a key that only our CDN knows ──

KEY = "a-long-made-up-key-for-a-test"


@pytest.mark.parametrize("given, status", [([], 403), ([(b"x-edge-key", b"wrong")], 403), ([(b"x-edge-key", KEY.encode())], 200),
                                           ([(b"x-edge-key", b"next-one-while-changing-it")], 200), ([(b"x-edge-key", "é".encode("latin-1"))], 403)])
def test_with_a_key_only_our_cdn_gets_in(given, status):
    door = OnlyOurCdn(_fine, keys=(KEY, "next-one-while-changing-it"))
    assert _ask(door, headers=given)[0] == status
    assert _ask(door, headers=given, method="POST", path="/prospectus/scan")[0] == status
    assert _ask(door, path="/health")[0] == 200  # the host asks around the CDN whether we are up


def test_the_key_is_off_unless_it_is_set(market):
    open_, shut = (TestClient(create_app(market=market, headlines=lambda: [], edge_keys=k)) for k in ((), (KEY,)))
    assert open_.get("/sectors").status_code == 200
    got = shut.get("/sectors")
    assert got.status_code == 403 and KEY not in got.text
    assert shut.get("/sectors", headers={"X-Edge-Key": KEY}).status_code == 200


def test_a_key_too_short_to_be_one_stops_the_start(market):
    """Better than an API that looks closed and isn't."""
    with pytest.raises(ValueError, match="STOCKSENSE_EDGE_KEY"):
        create_app(market=market, headlines=lambda: [], edge_keys=("x",))


def test_the_settings_are_read_from_the_environment(monkeypatch):
    from stocksense import config
    monkeypatch.setattr(config, "_load_dotenv_files", lambda: None)
    for name, value, field, expected in [("STOCKSENSE_EDGE_KEY", " one , two ", "edge_keys", ("one", "two")), ("STOCKSENSE_EDGE_KEY", "", "edge_keys", ()),
                                         ("STOCKSENSE_REQUESTS_PER_SECOND", "12", "requests_per_second", 12), ("STOCKSENSE_REQUESTS_PER_SECOND", "0", "requests_per_second", 0),
                                         ("STOCKSENSE_REQUESTS_PER_SECOND", "", "requests_per_second", 30), ("STOCKSENSE_REQUESTS_PER_SECOND", "lots", "requests_per_second", 30)]:
        monkeypatch.setenv(name, value)
        assert getattr(config.get_settings.__wrapped__(), field) == expected, (name, value)
