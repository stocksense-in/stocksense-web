"""The data files' way from the engine PC to a deployed API."""
import json
import subprocess
import sys
import threading
import time
from dataclasses import replace
from datetime import date

import httpx
import pytest
from fastapi.testclient import TestClient

from stocksense import published
from stocksense.api import create_app
from stocksense.market import DelayedMarket


def _folder(path, **dates):
    path.mkdir(exist_ok=True)
    for name, day in dates.items():
        (path / f"{name}.json").write_text(json.dumps({"as_of": day, "of": path.name}), encoding="utf-8")
    return path


def _host(files):
    """A client whose server holds `files` and counts what was asked for."""
    asked = []

    def answer(request):
        name = request.url.path.rsplit("/", 1)[1]
        asked.append(name)
        return httpx.Response(200, content=files[name]) if name in files else httpx.Response(404)

    return lambda: httpx.Client(transport=httpx.MockTransport(answer)), asked


def _of(folder, name):
    return json.loads((folder / f"{name}.json").read_text(encoding="utf-8"))["of"]


def test_newer_files_are_taken_and_older_ones_left(tmp_path):
    engine = _folder(tmp_path / "engine", events="2026-12-24", mf="2026-12-01", alerts="2026-12-24")
    server = _folder(tmp_path / "server", events="2026-11-27", mf="2026-12-21")
    data, manifest = published.pack(engine)
    connect, asked = _host({published.BUNDLE: data, published.MANIFEST: json.dumps(manifest).encode()})
    have = published.fetch("https://data.example", server, client=connect())
    assert [_of(server, n) for n in ("events", "mf", "alerts")] == ["engine", "server", "engine"]
    assert published.fetch("https://data.example", server, have, client=connect()) == have
    assert asked == [published.MANIFEST, published.BUNDLE, published.MANIFEST]  # nothing new: only the small file


def test_a_bundle_that_does_not_match_its_manifest_changes_nothing(tmp_path):
    server = _folder(tmp_path / "server", events="2026-11-27")
    data, manifest = published.pack(_folder(tmp_path / "engine", events="2026-12-24"))
    connect, _ = _host({published.BUNDLE: data + b"x", published.MANIFEST: json.dumps(manifest).encode()})
    with pytest.raises(ValueError, match="doesn't match"):
        published.fetch("https://data.example", server, client=connect())
    assert _of(server, "events") == "server"


def test_only_known_names_are_unpacked(tmp_path, monkeypatch):
    engine = _folder(tmp_path / "engine", events="2026-12-24", extra="2026-12-24")
    monkeypatch.setitem(published.FILES, "extra.json", None)
    data, manifest = published.pack(engine)
    monkeypatch.delitem(published.FILES, "extra.json")
    server = _folder(tmp_path / "server")
    connect, _ = _host({published.BUNDLE: data, published.MANIFEST: json.dumps(manifest).encode()})
    published.fetch("https://data.example", server, client=connect())
    assert [p.name for p in server.iterdir()] == ["events.json"]


def test_publishing_uploads_the_zip_before_the_manifest(tmp_path):
    ran = []
    published.publish(_folder(tmp_path / "engine", events="2026-12-24"), run=lambda cmd, **kw: ran.append(cmd))
    assert [published.BUNDLE in " ".join(c) for c in ran] == [True, False]
    assert all(c[:3] == ["gh", "release", "upload"] and "--clobber" in c and published.REPO in c for c in ran)


def test_a_half_written_file_is_never_published(tmp_path):
    engine = _folder(tmp_path / "engine", events="2026-12-24")
    (engine / "mf.json").write_text('{"as_of": "2026-', encoding="utf-8")
    with pytest.raises(ValueError):
        published.pack(engine)


def test_old_and_missing_files_are_named():
    today = date(2026, 12, 25)
    dates = {name: "2026-12-24" for name in published.FILES}
    assert published.too_old(dates, today) == []
    assert published.too_old({**dates, "events.json": "2026-11-27", "holders.json": "2026-12-10", "mf.json": None}, today) == ["events.json", "mf.json"]
    assert published.too_old({**dates, "ipo_prospectus.json": "2026-01-01"}, today) == []


def test_every_file_the_api_reads_is_published():
    api = sys.modules["stocksense.api.app"]
    read = {p.name for k, p in vars(api).items() if k.endswith("_PATH")}
    assert read <= set(published.FILES)


def test_health_says_when_the_files_are_old(market, monkeypatch):
    api = sys.modules["stocksense.api.app"]
    monkeypatch.setattr(api, "_file_dates", lambda *_: {name: "2020-01-01" for name in published.FILES})
    body = TestClient(create_app(market=market, headlines=lambda: [])).get("/health").json()
    assert body["status"] == "degraded" and "events.json" in body["old_files"] and body["files"]["events.json"] == "2020-01-01"


def test_the_engine_publishes_only_when_switched_on(tmp_path, monkeypatch):
    from stocksense.jobs import engine_daily
    from stocksense.lake import Lake
    names = lambda: [s.name for s in engine_daily.default_steps(Lake(tmp_path), 1, date(2026, 12, 25))]  # noqa: E731
    settings = engine_daily.get_settings()
    monkeypatch.setattr(engine_daily, "get_settings", lambda: replace(settings, publish_data=False))
    assert "data_publish" not in names()
    monkeypatch.setattr(engine_daily, "get_settings", lambda: replace(settings, publish_data=True))
    assert names()[-1] == "data_publish"


def test_gh_gets_no_chance_to_ask_questions(tmp_path):
    seen = []
    published.publish(_folder(tmp_path / "engine", events="2026-12-24"), run=lambda cmd, **kw: seen.append(kw))
    assert all(kw["stdin"] is subprocess.DEVNULL and kw["check"] for kw in seen)


def test_the_api_is_told_when_new_files_are_in_place_and_only_then(tmp_path, monkeypatch):
    stop, answers, told = threading.Event(), ["one", "one", OSError("down"), "two"], []

    def fetch(*_):
        answer = answers.pop(0)
        if not answers:
            stop.set()
        if isinstance(answer, Exception):
            raise answer
        return answer

    monkeypatch.setattr(published, "fetch", fetch)
    published.keep_current("https://data.example", stop, tmp_path, every=0, changed=lambda: told.append(len(answers)))
    assert told == [3, 0]


def test_delayed_prices_that_arrive_after_the_start_are_shown_at_once():
    """A new container has no delayed file until it has fetched them, and by then the market has been read without one."""
    files: dict = {}
    market = DelayedMarket(rows=[{"symbol": "TCS", "price": 200.0, "market_cap": 1000.0, "last_updated": "2026-12-24T10:00:00"}], prices=lambda: files.get("prices"))
    assert market.stock("TCS").price is None and market.prices_as_of() is None
    files["prices"] = {"as_of": "2026-11-23", "stocks": {"TCS": {"day": "2026-11-23", "price": 180.0, "change_pct": 1.0, "high": 210.0, "low": 150.0, "dividends": 0.0}}}
    time.sleep(0.05)
    market.files_changed()
    time.sleep(0.05)
    assert market.stock("TCS").price == 180.0 and market.prices_as_of() == "2026-11-23"
