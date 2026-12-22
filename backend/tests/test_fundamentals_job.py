"""The fundamentals job must not look successful when Yahoo refused most of it."""

import pytest

from stocksense.jobs import fundamentals
from stocksense.symbols import Symbol


class FakeStore:
    use_db = False

    def __init__(self):
        self.saved = []

    def existing_stocks(self, symbols):
        return {}

    def upsert_stocks(self, rows):
        self.saved += rows


def _run(monkeypatch, answering):
    targets = [Symbol(symbol=s, name=s, series="EQ", isin="") for s in ("A", "B", "C", "D")]
    monkeypatch.setattr(fundamentals, "select", lambda *a: targets)
    monkeypatch.setattr(fundamentals.yahoo, "fundamentals", lambda t: {"symbol": t.symbol, "price": 10.0} if t.symbol in answering else None)
    store = FakeStore()
    try:
        fundamentals.run(store)
    finally:
        _run.saved = [r["symbol"] for r in store.saved]


def test_a_few_missing_stocks_are_normal(monkeypatch):
    _run(monkeypatch, {"A", "B"})
    assert _run.saved == ["A", "B"]


def test_mostly_refused_fails_after_saving_what_arrived(monkeypatch):
    with pytest.raises(RuntimeError, match="3 of 4 stocks"):
        _run(monkeypatch, {"A"})
    assert _run.saved == ["A"]
