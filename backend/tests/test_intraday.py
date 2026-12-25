"""Charts that come from Yahoo: one answer for all visitors, and only so many questions."""
import httpx
import pytest
from fastapi.testclient import TestClient

from stocksense.api import create_app
from stocksense.sources import chart


class Yahoo:
    def __init__(self):
        self.asked = []

    def __call__(self, symbol, range_):
        self.asked.append(symbol)
        return [(1, 100.0 + len(self.asked))]


@pytest.fixture
def yahoo():
    return Yahoo()


def _visitors(market, source, **settings):
    app = create_app(market=market, headlines=lambda: [], history=source)
    for name, value in settings.items():
        setattr(app.state, name, value)
    return app, lambda n: TestClient(app, client=(f"203.0.113.{n}", 1))


SYMBOLS = ("INFY", "TCS", "WIPRO", "HDFCBANK", "SBIN", "ICICIBANK", "NIFTY50", "SENSEX")


def _day(client, symbol):
    return client.get(f"/stocks/{symbol}/history?range=1d")


def test_visitors_share_one_answer(market, yahoo):
    _, visitor = _visitors(market, yahoo)
    got = {_day(visitor(n), "INFY").json()["points"][0]["close"] for n in range(40)}
    assert len(got) == 1 and yahoo.asked == ["INFY"]


def test_yahoo_is_asked_only_so_often_whoever_asks(market, yahoo):
    from stocksense.allowance import Allowance
    _, visitor = _visitors(market, yahoo, yahoo=Allowance(3, 0.0001))
    answers = [_day(visitor(n), s) for n, s in enumerate(SYMBOLS)]
    assert len(yahoo.asked) == 3
    assert all(a.status_code == 200 for a in answers) and [bool(a.json()["points"]) for a in answers] == [True] * 3 + [False] * 5
    assert answers[-1].headers["cache-control"] == "no-store"  # an empty chart for want of a turn isn't kept
    assert _day(visitor(99), "INFY").json()["points"]  # what is known is still given


def test_one_visitor_cannot_use_up_everybodys_turns(market, yahoo):
    from stocksense.allowance import Allowance
    _, visitor = _visitors(market, yahoo, yahoo_each=Allowance(2, 0.0001))
    mine = visitor(1)
    assert [bool(_day(mine, s).json()["points"]) for s in SYMBOLS[:4]] == [True, True, False, False]
    assert _day(mine, "INFY").json()["points"]
    # and what the one was refused is there for the next, at once
    assert _day(visitor(2), "WIPRO").json()["points"]


def test_an_older_answer_stands_in_when_there_is_no_turn_for_a_newer_one(market, yahoo, monkeypatch):
    import sys

    from stocksense.allowance import Allowance
    app, visitor = _visitors(market, yahoo)
    first = _day(visitor(1), "INFY").json()["points"]
    monkeypatch.setitem(sys.modules["stocksense.api.app"].CHART_TTL_SECONDS, "1d", 0)
    app.state.yahoo_each = Allowance(1, 0.0001)
    app.state.yahoo_each.take("203.0.113.1")
    assert _day(visitor(1), "INFY").json()["points"] == first and yahoo.asked == ["INFY"]


def test_charts_of_our_own_need_no_turn(market, yahoo):
    from stocksense.allowance import Allowance
    none = Allowance(1, 0.0001)
    none.take("everybody"), none.take("203.0.113.1")
    _, visitor = _visitors(market, yahoo, yahoo=none, yahoo_each=none, own_history=lambda s, r: None if r == "1d" else [(1, 5.0)])
    assert visitor(1).get("/stocks/INFY/history?range=1y").json()["points"] and yahoo.asked == []


def test_when_yahoo_says_no_the_answer_is_an_empty_chart(market, monkeypatch):
    def refuse(url, **_):
        return httpx.Response(429, request=httpx.Request("GET", url))

    monkeypatch.setattr(chart.httpx, "get", refuse)
    got = TestClient(create_app(market=market, headlines=lambda: [])).get("/stocks/INFY/history?range=1d")
    assert got.status_code == 200 and got.json()["points"] == []
