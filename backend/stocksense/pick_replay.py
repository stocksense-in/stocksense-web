"""
Would "Fits my profile" and the companies in a plan have been the same on other evenings?

    python -m stocksense pick-replay answers.json <folder> --evenings 11

`answers.json` is what frontend/scripts/suggestions-audit.mjs --save keeps: the API's answer to each question the site asks.
The same questions are asked again as of each of the last evenings, and each evening's answers are written beside it for
frontend/scripts/suggestions-churn.mjs to read. Reads the lake and the database, writes only to the folder. What is put back to the evening:
the closing price and all that moves with it (market value, P/E, so every company's score against its peers), NSE's
extra-watch lists and the red-flag filings. What isn't: results, shareholding and debt filed since. Between mid-October and
mid-November, when most companies file, lists move more than this shows.
"""

from __future__ import annotations

import json
from copy import deepcopy
from dataclasses import replace
from datetime import date
from pathlib import Path

from fastapi.testclient import TestClient

from . import benchmarks, extra_watch
from .api.app import create_app, load_charts, load_events
from .blend import blended_score
from .files import write_atomic
from .market import MarketData, Stock

LIST_DAYS = 40  # files of NSE's lists to read before an evening: enough to say who is on one


def as_of(stocks: list[Stock], closes: dict[str, float], today: dict[str, float]) -> list[Stock]:
    """The companies at an evening's closes, scored again among themselves. One without a close that day has no price."""
    out = []
    for s in stocks:
        then, now = closes.get(s.symbol), today.get(s.symbol)
        if not then or not now:
            out.append(replace(s, price=None))
            continue
        k = then / now
        out.append(replace(s, price=then, pe=s.pe and round(s.pe * k, 2), pb=s.pb and round(s.pb * k, 2), market_cap=s.market_cap and round(s.market_cap * k, 1)))
    benches = benchmarks.build(out)
    return [s if s.score is None else replace(s, score=blended_score(s, benches).composite) for s in out]


def filed_by(events: dict, day: str) -> dict:
    """Red flags filed after `day` weren't there yet."""
    events = deepcopy(events)
    for entry in events["companies"].values():
        later = sum(1 for a in entry["announcements"] if a["group"] == "warning" and a["at"][:10] > day)
        if later:
            entry["counts"]["warning"] = max(0, entry["counts"].get("warning", 0) - later)
    return events


class _Evening(MarketData):
    def __init__(self, stocks: list[Stock]):
        super().__init__(rows=[])
        self._then = stocks

    def stocks(self) -> list[Stock]:
        return self._then

    fresh_stocks = stocks


def run(lake, answers: Path, out: Path, evenings: int = 11) -> list[str]:
    asked = json.loads(answers.read_text(encoding="utf-8"))
    prices, events = load_charts(), load_events()
    now = MarketData().fresh_stocks()
    days = prices["days"][-evenings:]
    watch = {d: f for d, f in extra_watch._frames(lake).items() if (date.fromisoformat(days[-1]) - d).days < evenings * 2 + LIST_DAYS}
    at = [{s: c[i] for s, c in ((s, charts_of(v)) for s, v in prices["symbols"].items()) if len(c) >= -i} for i in range(-evenings, 0)]
    out.mkdir(parents=True, exist_ok=True)
    for day, closes in zip(days, at):
        lists = extra_watch.build({d: f for d, f in watch.items() if d.isoformat() <= day})
        lists["as_of"] = date.today().isoformat()  # as fresh as it was that evening
        filings = filed_by(events, day)
        client = TestClient(create_app(market=_Evening(as_of(now, closes, at[-1])), events=lambda filings=filings: filings, extra_watch=lambda lists=lists: lists))
        got = {path: client.get(path).json() if path.startswith("/stocks?") else answer for path, answer in asked.items()}
        write_atomic(out / f"{day}.json", json.dumps(got, ensure_ascii=False, separators=(",", ":")))
    return days


def charts_of(entry: dict) -> list:
    return entry.get("d") or []
