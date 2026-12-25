"""What a stranger, a crowd or a source that is down can do to the API."""
import asyncio
import threading
import time

import httpx
import pytest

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


def test_a_crowd_at_our_own_charts_is_answered_in_full(market):
    app = create_app(market=market, headlines=lambda: [], history=lambda s, r: time.sleep(0.01) or [(1, 100.0)])

    async def run():
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test", timeout=30) as c:
            return await asyncio.gather(*[c.get(f"/stocks/{s}/history?range={r}") for s in ("INFY", "TCS", "NIFTY50") for r in ("1y", "5y", "6mo", "1mo") for _ in range(8)])

    assert all(r.json()["points"] for r in asyncio.run(run()))
