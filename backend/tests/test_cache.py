"""The API's cache under load and during an outage: one load at a time, and old values rather than a wait."""
import threading
import time

import httpx
import pytest

from stocksense.market import PRICES_TTL_SECONDS, STOCKS_TTL_SECONDS, MarketData, TTLCache


@pytest.fixture
def clock(monkeypatch):
    now = [1000.0]
    monkeypatch.setattr("stocksense.market.time.monotonic", lambda: now[0])
    return now


def _settled(cache, key):
    """Wait for a background refresh to finish."""
    for _ in range(200):
        if not cache.refreshing(key):
            return
        threading.Event().wait(0.01)
    raise AssertionError("the refresh never finished")


def test_a_crowd_asking_for_a_missing_value_loads_it_once():
    cache, calls, start = TTLCache(), [], threading.Event()

    def load():
        calls.append(1)
        start.wait(2)
        return "value"

    got = []
    crowd = [threading.Thread(target=lambda: got.append(cache.get("k", 60, load))) for _ in range(20)]
    for t in crowd:
        t.start()
    time.sleep(0.05)
    start.set()
    for t in crowd:
        t.join(5)
    assert got == ["value"] * 20 and len(calls) == 1


def test_an_old_value_is_served_while_the_new_one_loads(clock):
    cache, release = TTLCache(), threading.Event()
    assert cache.get("k", 30, lambda: "old") == "old"
    clock[0] += 31

    def slow():
        release.wait(5)
        return "new"

    assert cache.get("k", 30, slow) == "old"
    assert cache.get("k", 30, lambda: pytest.fail("a second load started")) == "old"
    release.set()
    _settled(cache, "k")
    assert cache.get("k", 30, lambda: pytest.fail("it was just loaded")) == "new"


def test_a_failed_refresh_keeps_the_old_value_and_is_not_retried_at_once(clock):
    cache, tries = TTLCache(), []

    def fails():
        tries.append(1)
        raise OSError("down")

    cache.get("k", 30, lambda: "old")
    clock[0] += 31
    assert cache.get("k", 30, fails) == "old"
    _settled(cache, "k")
    assert cache.get("k", 30, fails) == "old" and len(tries) == 1
    clock[0] += 31
    cache.get("k", 30, lambda: "new")
    _settled(cache, "k")
    assert cache.get("k", 30, fails) == "new"


def test_a_first_load_that_fails_is_remembered_so_a_crowd_does_not_wait_in_turn(clock):
    cache, tries = TTLCache(), []

    def fails():
        tries.append(1)
        raise OSError("down")

    for _ in range(5):
        with pytest.raises(OSError):
            cache.get("k", 300, fails)
    assert len(tries) == 1
    clock[0] += 31
    assert cache.get("k", 300, lambda: "up") == "up"


def test_the_cache_does_not_grow_without_end():
    cache = TTLCache(max_items=3)
    for i in range(10):
        cache.get(str(i), 60, lambda: i)
    assert len(cache) == 3
    assert cache.get("9", 60, lambda: "loaded again") == 9


# ── the market during an outage ──

ROW = {"symbol": "INFY", "name": "Infosys Limited", "sector": "it", "price": 100.0, "last_updated": "2026-12-24T10:00:00+00:00"}


@pytest.fixture
def market(monkeypatch, clock):
    m = MarketData(charts={}, filed={})
    m.source, m.up = "supabase", True

    def rows(table, columns):
        if not m.up:
            raise httpx.ConnectError("no route to host")
        return [ROW] if table == "stocks" else [{"symbol": "INFY", "price": 101.0, "updated_at": "2026-12-24T11:00:00+00:00"}]

    monkeypatch.setattr(m, "_select_all", rows)
    return m


def test_an_outage_leaves_the_last_good_companies_in_place(market, clock):
    assert [s.price for s in market.stocks()] == [101.0] and market.healthy
    market.up = False
    clock[0] += STOCKS_TTL_SECONDS + 1
    market.stocks()
    _settled(market._cache, "stocks")
    _settled(market._cache, "prices")
    assert [s.price for s in market.stocks()] == [101.0]
    assert market.serving == "supabase" and not market.healthy


def test_starting_during_an_outage_serves_the_snapshot_until_the_database_answers(market, clock):
    market.up = False
    assert len(market.stocks()) > 50 and market.serving == "snapshot" and not market.healthy
    market.up = True
    clock[0] += 31
    market.stocks()
    _settled(market._cache, "stocks")
    _settled(market._cache, "prices")
    assert [s.symbol for s in market.stocks()] == ["INFY"] and market.healthy


def test_an_empty_table_is_an_outage_not_an_empty_market(market, monkeypatch, clock):
    market.stocks()
    monkeypatch.setattr(market, "_select_all", lambda table, columns: [])
    clock[0] += STOCKS_TTL_SECONDS + 1
    market.stocks()
    _settled(market._cache, "stocks")
    assert len(market.stocks()) == 1 and not market.healthy


def test_the_merged_market_is_made_once_and_again_when_prices_change(market, clock):
    first = market.stocks()
    assert market.stocks() is first and market.stock("infy") is first[0]
    clock[0] += PRICES_TTL_SECONDS + 1
    market.stocks()
    _settled(market._cache, "prices")
    assert market.stocks() is not first


def test_when_the_files_change_the_next_to_ask_gets_what_follows_from_the_new_ones(clock):
    cache = TTLCache()
    assert cache.get("k", 900, lambda: "old") == "old"
    clock[0] += 1
    cache.expire()
    clock[0] += 1
    assert cache.get("k", 900, lambda: "new") == "new"
    assert cache.get("k", 900, lambda: pytest.fail("it is new")) == "new"


def test_a_failure_or_a_load_from_before_the_files_changed_does_not_stand(clock):
    cache = TTLCache()

    def missing():
        raise LookupError("not there yet")

    with pytest.raises(LookupError):
        cache.get("a", 900, missing)

    def under_way():
        clock[0] += 1
        cache.expire()  # the files change while it reads them
        clock[0] += 1
        return "old"

    cache.get("b", 900, under_way)
    assert cache.get("a", 900, lambda: "new") == "new" and cache.get("b", 900, lambda: "new") == "new"


def test_if_the_new_files_cannot_be_read_the_old_values_go_on_being_served(clock):
    cache, tries = TTLCache(), []
    cache.get("k", 900, lambda: "old")
    clock[0] += 1
    cache.expire()
    clock[0] += 1

    def fails():
        tries.append(1)
        raise OSError("down")

    assert [cache.get("k", 900, fails) for _ in range(3)] == ["old"] * 3 and len(tries) == 1
