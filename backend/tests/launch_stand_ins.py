"""
What a deployed API reaches out to, made up and on this computer: a database with a whole market in it, and a place to
download the evening's data files from. container_check.py runs the container against them. Python's own library only.

    python tests/launch_stand_ins.py 8901 /some/folder     # serves both on 127.0.0.1:8901, to try an API against by hand
"""

from __future__ import annotations

import json
import random
import re
import shutil
import sys
import threading
from datetime import date, datetime, timedelta, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

BACKEND = Path(__file__).resolve().parent.parent
COMPANIES = 2600  # as in the real database
DATED = ("as_of", "generated_at", "generated")  # where a file says what day it is from (stocksense/published.py)
RELEASE = "/releases/download/data"  # the end of the address on GitHub


def listed() -> list[dict]:
    return json.loads((BACKEND / "_nse_symbols_cache.json").read_text(encoding="utf-8"))


def database_rows(now: datetime | None = None) -> dict[str, list[dict]]:
    """Both tables as the API reads them: the snapshot's companies, and the rest of NSE's list with a snapshot company's figures."""
    now = (now or datetime.now(timezone.utc)).replace(tzinfo=None, microsecond=0)
    real = json.loads((BACKEND / "data" / "snapshot.json").read_text(encoding="utf-8"))
    known = {r["symbol"]: r for r in real["stocks"]}
    names = {**{s: r["name"] for s, r in known.items()}, **{r["symbol"]: r["name"] for r in listed()}}
    chosen = sorted([*known, *[s for s in names if s not in known][:COMPANIES - len(known)]])
    patterns = list(known.values())
    stocks = [{**(known.get(s) or patterns[i % len(patterns)]), "symbol": s, "name": names[s], "last_updated": now.isoformat()} for i, s in enumerate(chosen)]
    indices = [p for p in real["prices"] if p["symbol"] not in known]
    prices = [{"symbol": r["symbol"], "price": r["price"], "change_pct": r["price_change_pct"], "updated_at": now.isoformat()} for r in stocks]
    return {"stocks": stocks, "live_prices": sorted([*prices, *[{**p, "updated_at": now.isoformat()} for p in indices]], key=lambda p: p["symbol"])}


def made_up_charts(today: date, seed: int = 3) -> dict:
    """charts.json isn't in the repository, and it is the largest file but for a few. This one has its form and its size."""
    dice = random.Random(seed)
    days = [d for d in (today - timedelta(days=i) for i in range(400)) if d.weekday() < 5][:270][::-1]
    fridays = [today - timedelta(days=(today.weekday() - 4) % 7 + 7 * i) for i in range(262)][::-1]

    def walk(start: float, count: int) -> list[float]:
        out = [start]
        while len(out) < count:
            out.append(round(out[-1] * dice.uniform(0.98, 1.021), 2))
        return out

    symbols = {**{r["symbol"]: 0 for r in listed()}, "NIFTY50": 0, "BANKNIFTY": 0, "INDIAVIX": 0}
    return {"as_of": days[-1].isoformat(), "days": [d.isoformat() for d in days], "weeks": [d.isoformat() for d in fridays], "starts": {},
            "symbols": {s: {"d": walk(round(dice.uniform(20, 4000), 2), len(days)), "w": walk(round(dice.uniform(20, 4000), 2), len(fridays))} for s in symbols}}


def engine_folder(into: Path, today: date | None = None) -> Path:
    """backend/data as the college PC would have it tonight: the repository's files with today's date on them, and the charts."""
    today = today or date.today()
    shutil.copytree(BACKEND / "data", into, ignore=shutil.ignore_patterns(".tmp-*", "delayed"), dirs_exist_ok=True)
    for path in into.glob("*.json"):
        doc = json.loads(path.read_text(encoding="utf-8"))
        for key in DATED:
            if isinstance(doc, dict) and isinstance(doc.get(key), str):
                doc[key] = today.isoformat() + doc[key][10:]
        path.write_text(json.dumps(doc, ensure_ascii=False), encoding="utf-8")
    (into / "charts.json").write_text(json.dumps(made_up_charts(today)), encoding="utf-8")
    return into


def delayed_twins(engine: Path, names: list[str], day: date) -> None:
    """What `delayed-export` leaves in delayed/, made from the files beside it: they are `names`, and prices.json. Only their dates are right."""
    folder = engine / "delayed"
    folder.mkdir()
    for name in names:
        doc = json.loads((engine / name).read_text(encoding="utf-8"))
        (folder / name).write_text(json.dumps({**doc, "prices_to": day.isoformat()}, ensure_ascii=False), encoding="utf-8")
    tables, on = database_rows(), day.isoformat()
    known = {r["symbol"] for r in tables["stocks"]}
    prices = {"as_of": on, "shares_as_of": date.today().isoformat(), "generated": date.today().isoformat(), "prices_to": on, "lag_days": 30, "source": "made up", "profits": {},
              "stocks": {r["symbol"]: {"day": on, "price": r["price"], "change_pct": 1.0, "high": r["week52_high"], "low": r["week52_low"], "dividends": 0.0} for r in tables["stocks"] if r["price"]},
              "indices": {p["symbol"]: {"day": on, "price": p["price"], "change_pct": 1.0} for p in tables["live_prices"] if p["symbol"] not in known}}
    (folder / "prices.json").write_text(json.dumps(prices), encoding="utf-8")


class StandIns(ThreadingHTTPServer):
    """`downloads`: the folder with the zip and its manifest. `asked` lists what was asked for, with the key that came with it."""

    daemon_threads = True

    def __init__(self, address: tuple[str, int], downloads: Path):
        self.tables, self.downloads = database_rows(), downloads
        self.asked: list[tuple[str, str | None]] = []
        super().__init__(address, _Answers)

    def start(self) -> "StandIns":
        threading.Thread(target=self.serve_forever, daemon=True).start()
        return self

    @property
    def port(self) -> int:
        return self.server_address[1]


class _Answers(BaseHTTPRequestHandler):
    server: StandIns

    def log_message(self, *args) -> None:
        pass

    def _send(self, status: int, body: bytes = b"", **headers: str) -> None:
        self.send_response(status)
        for name, value in {"Content-Length": str(len(body)), **headers}.items():
            self.send_header(name.replace("_", "-"), value)
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self) -> None:  # noqa: N802 — the name http.server looks for
        url = urlsplit(self.path)
        self.server.asked.append((url.path, self.headers.get("apikey")))
        if url.path.startswith(f"{RELEASE}/"):  # GitHub answers with the address of another server
            return self._send(302, Location=f"/elsewhere/{url.path.rsplit('/', 1)[1]}?signature=made-up")
        if url.path.startswith("/elsewhere/"):
            path = self.server.downloads / url.path.rsplit("/", 1)[1]
            return self._send(200, path.read_bytes(), Content_Type="application/octet-stream") if path.is_file() else self._send(404)
        rows = self.server.tables.get(url.path.removeprefix("/rest/v1/"))
        if rows is None:
            return self._send(404)
        first, last = map(int, re.fullmatch(r"(\d+)-(\d+)", self.headers.get("Range", "0-999")).groups())
        wanted = parse_qs(url.query).get("select", ["*"])[0]
        page = rows[first:min(last + 1, first + 1000)]
        if wanted != "*":
            page = [{k: r.get(k) for k in wanted.split(",")} for r in page]
        self._send(200, json.dumps(page).encode(), Content_Type="application/json")


if __name__ == "__main__":
    StandIns(("127.0.0.1", int(sys.argv[1])), Path(sys.argv[2])).serve_forever()
