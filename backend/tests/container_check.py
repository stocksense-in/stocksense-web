"""
Runs the API's container as it would run at launch (docs/launch-checklist.md, step 6) and looks at it from outside. Made for
.github/workflows/container.yml: it needs Linux and Docker, which the college PC hasn't. Python's own library only.

    docker build -t stocksense-api . && python tests/container_check.py stocksense-api        # from backend/
    python tests/container_check.py stocksense-api --after-deploy    # also: how slow it is on a shared processor that has used up its credit

Nothing is asked of the internet: the container sits in a network without a way out, and the database and the download of the data
files are stand-ins on this computer (launch_stand_ins.py). The limits below are far from what was measured, because a
GitHub runner's speed varies; they are there to catch a real step back.
"""

from __future__ import annotations

import argparse
import http.client
import json
import os
import subprocess
import sys
import tempfile
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import date, timedelta
from pathlib import Path
from typing import Callable

import launch_stand_ins as stand_ins
from pdf_fixture import make_prospectus

MEMORY_MB, PROCESSORS = 1024, 1.0  # the planned server: one machine with 1 GB
MAX_IMAGE_MB = 700
MAX_START_SECONDS = 45      # until /health answers
MAX_CURRENT_SECONDS = 120   # until the evening's files are in place and the market is read
MAX_HELD_MB = 820           # what the processes hold; the rest of a 1 GB machine is for its system and for files being written
MAX_ANSWER_SECONDS = 5      # any page's data, asked for the first time
MAX_SCAN_SECONDS = 80       # a prospectus: the reader gives up at 90
GRACE_SECONDS = 30          # what the host has to allow (kill_timeout); uvicorn waits 20 for answers under way
OWN_USER = "10001"
NETWORK, NAME = "stocksense-check", "stocksense-check"
KEY = "made-up-key-for-this-check"

problems: list[str] = []
found: list[tuple[str, str]] = []


def expect(holds: bool, otherwise: str) -> bool:
    if not holds:
        problems.append(otherwise)
        print(f"::error::{otherwise}", flush=True)
    return holds


def note(what: str, value: str) -> None:
    found.append((what, value))
    print(f"{what}: {value}", flush=True)


def docker(*args: str, check: bool = True) -> str:
    done = subprocess.run(["docker", *args], capture_output=True, text=True)
    if check and done.returncode:
        raise RuntimeError(f"docker {args[0]}: {done.stderr.strip()[-800:]}")
    return done.stdout.strip()


class Answer:
    def __init__(self, status: int, headers: dict[str, str], body: bytes, seconds: float):
        self.status, self.headers, self.body, self.seconds = status, headers, body, seconds

    @property
    def json(self):
        return json.loads(self.body)


class Server:
    """Asks the API at `host`. Each visitor has an address of his own, in the header the host's proxy would write."""

    def __init__(self, host: str, port: int = 8000):
        self.host, self.port = host, port

    def ask(self, path: str, visitor: str = "203.0.113.1", body: bytes | None = None, timeout: float = 120, **headers: str) -> Answer:
        began = time.monotonic()
        line = http.client.HTTPConnection(self.host, self.port, timeout=timeout)
        try:
            line.request("GET" if body is None else "POST", path, body, {"X-Forwarded-For": visitor, **{k.replace("_", "-"): v for k, v in headers.items()}})
            reply = line.getresponse()
            return Answer(reply.status, {k.lower(): v for k, v in reply.getheaders()}, reply.read(), time.monotonic() - began)
        finally:
            line.close()

    def read_prospectus(self, pdf: bytes, visitor: str) -> Answer:
        edge = "made-up-boundary"
        form = f'--{edge}\r\nContent-Disposition: form-data; name="file"; filename="made-up.pdf"\r\nContent-Type: application/pdf\r\n\r\n'.encode() + pdf + f"\r\n--{edge}--\r\n".encode()
        return self.ask("/prospectus/scan", visitor, form, Content_Type=f"multipart/form-data; boundary={edge}")

    def wait(self, ready: Callable[[Answer], bool], seconds: float) -> float | None:
        """Seconds until /health answers and `ready` holds for it."""
        began = time.monotonic()
        while time.monotonic() - began < seconds:
            try:
                if ready(self.ask("/health", timeout=seconds)):
                    return time.monotonic() - began
            except (OSError, http.client.HTTPException):
                pass
            time.sleep(0.05)
        return None


class Container(Server):
    def __init__(self, image: str, *options: str, **settings: str):
        docker("rm", "-f", NAME, check=False)
        given = [x for k, v in settings.items() for x in ("-e", f"{k}={v}")]
        self.began = time.monotonic()
        self.id = docker("run", "-d", "--name", NAME, "--network", NETWORK, "--memory", f"{MEMORY_MB}m", "--memory-swap", f"{MEMORY_MB}m", *(options or ("--cpus", str(PROCESSORS))), *given, image)
        state = json.loads(docker("inspect", self.id))[0]
        super().__init__(state["NetworkSettings"]["Networks"][NETWORK]["IPAddress"])
        self.group = Path("/sys/fs/cgroup") / Path(f"/proc/{state['State']['Pid']}/cgroup").read_text().strip().split("::/")[-1]
        self.held, self.over = 0.0, threading.Event()
        threading.Thread(target=self._watch, daemon=True).start()

    def _numbers(self, name: str) -> dict[str, int]:
        return {k: int(v) for k, v in (line.split() for line in (self.group / name).read_text().splitlines())}

    def holds(self) -> float:
        """MB the processes hold, without the kernel's copies of files, which it lets go of when memory is short."""
        now = self._numbers("memory.stat")
        return (now["anon"] + now["shmem"] + now["slab_unreclaimable"]) / 1048576

    def _watch(self) -> None:
        while not self.over.wait(0.1):
            try:
                self.held = max(self.held, self.holds())
            except (OSError, ValueError, KeyError):  # it has ended
                return

    def processor(self) -> float:
        return self._numbers("cpu.stat")["usage_usec"] / 1e6

    def ended_for_memory(self) -> int:
        return self._numbers("memory.events")["oom_kill"]

    def log(self) -> str:
        done = subprocess.run(["docker", "logs", self.id], capture_output=True, text=True)
        return done.stdout + done.stderr

    def stop(self, signal: str = "SIGTERM") -> tuple[float, int]:
        """(seconds, exit code). Docker ends it by force after GRACE_SECONDS, and the code is then 137."""
        began = time.monotonic()
        docker("stop", "--signal", signal, "-t", str(GRACE_SECONDS), self.id)
        took = time.monotonic() - began
        self.over.set()
        return took, json.loads(docker("inspect", self.id))[0]["State"]["ExitCode"]


# ── what is asked ────────────────────────────────────────────────────────────

def _list_of(*keys: str, least: int = 1) -> Callable:
    return lambda a: isinstance(a, list) and len(a) >= least and all(k in a[0] for k in keys)


def _holding(**least: int) -> Callable:
    return lambda a: isinstance(a, dict) and all(len(a[k]) >= n for k, n in least.items())


ADDRESSES: dict[str, Callable] = {
    "/market/overview": lambda a: len(a["indices"]) >= 3 and len(a["sectors"]) >= 10 and len(a["movers"]["gainers"]) == 5,
    "/market/indices": _list_of("symbol", "price", least=3),
    "/stocks": lambda a: a["total"] > 2000 and len(a["results"]) == 50 and {"symbol", "name", "price", "score"} <= a["results"][0].keys(),
    "/stocks/search?q=tata": _list_of("symbol", "name", least=5),
    "/stocks/TCS": lambda a: a["stock"]["symbol"] == "TCS" and a["stock"]["price"] > 0 and {"score", "peers", "themes"} <= a.keys(),
    "/stocks/TCS/history?range=1y": _holding(points=200),
    "/stocks/TCS/history?range=5y": _holding(points=200),
    "/stocks/TCS/financials": _holding(quarters=8, years=3),
    "/stocks/TCS/holders": _holding(quarters=4),
    "/stocks/TCS/events": _holding(announcements=1),
    "/sectors": _list_of("code", "label", "stocks", least=10),
    "/addresses": _holding(companies=2000, funds=1000, themes=5),
    "/directory": _holding(companies=2000, funds=1000),
    "/themes": _holding(themes=5),
    "/mf/categories": _holding(categories=20),
    "/mf/funds": lambda a: a["total"] > 1000 and len(a["funds"]) == 50,
    "/ipos/record": _holding(boards=1),
    "/learn/metrics": _holding(metrics=5),
    "/learn/crashes": _holding(episodes=3),
    "/calendar": _holding(events=1),
    "/prospectus/rules": _list_of("id", "title", "why", least=8),
}
CUT_OFF = ("/news", "/geopolitics", "/ipos", "/stocks/TCS/news", "/stocks/TCS/history?range=1d")  # they need other sites, which can't be reached here


def look_at_answers(api: Server) -> None:
    slowest = ("", 0.0)
    for path, right in ADDRESSES.items():
        reply = api.ask(path)
        try:
            as_it_should = reply.status == 200 and right(reply.json)
        except (ValueError, KeyError, TypeError, IndexError):
            as_it_should = False
        expect(as_it_should, f"{path} answered {reply.status} with something else than it should: {reply.body[:200]!r}")
        expect(reply.seconds < MAX_ANSWER_SECONDS, f"{path} took {reply.seconds:.1f} s")
        expect("max-age" in reply.headers.get("cache-control", ""), f"{path} doesn't say how long a CDN may keep it")
        slowest = max(slowest, (path, reply.seconds), key=lambda x: x[1])
    missing = api.ask("/stocks/NOSUCH")
    expect(missing.status == 404 and "NOSUCH" in missing.json["detail"], f"/stocks/NOSUCH answered {missing.status}")
    note("Addresses with the right answer", f"{len(ADDRESSES)} asked, the slowest {slowest[0]} in {slowest[1] * 1000:.0f} ms")
    for path in CUT_OFF:
        reply = api.ask(path)
        expect(reply.status in (200, 503) and reply.seconds < 20, f"{path} answered {reply.status} after {reply.seconds:.1f} s with the other sites out of reach")


def read_prospectuses(api: Container) -> None:
    """Two at once, as many as the API reads, while somebody else goes on looking at pages."""
    short, long = make_prospectus(600, 25), make_prospectus(1000, 45, seed=8)
    used, waits, over = api.processor(), [], threading.Event()

    def look_around() -> None:
        while not over.wait(0.25):
            waits.append(api.ask("/market/overview", "203.0.113.50").seconds)

    with ThreadPoolExecutor(4) as pool:
        looking = pool.submit(look_around)
        sent = [pool.submit(api.read_prospectus, short, "203.0.113.11"), pool.submit(api.read_prospectus, long, "203.0.113.12")]
        time.sleep(3)
        again = api.read_prospectus(short[:1000], "203.0.113.11")
        replies = [s.result() for s in sent]
        over.set()
        looking.result()
    expect(again.status == 429 and "retry-after" in again.headers, f"a second prospectus from the same visitor got {again.status} and not 429")
    for reply, pages, size in zip(replies, (600, 1000), (len(short), len(long))):
        good = expect(reply.status == 200, f"the prospectus of {pages} pages answered {reply.status}: {reply.body[:200]!r}")
        if good:
            quoted = {e["page"] for f in reply.json["findings"] for e in f["evidence"]}
            expect({21, 41, 61} <= quoted, f"the prospectus of {pages} pages has flags on pages 21, 41 and 61, and these were found: {sorted(quoted)}")
        expect(reply.seconds < MAX_SCAN_SECONDS, f"the prospectus of {pages} pages took {reply.seconds:.0f} s")
        note(f"Prospectus of {pages} pages, {size / 1e6:.0f} MB", f"{reply.seconds:.1f} s, beside the other one")
    note("Both prospectuses", f"{api.processor() - used:.1f} s of processor time")
    waits.sort()
    note("A page's data meanwhile", f"{waits[len(waits) // 2] * 1000:.0f} ms in the middle, {waits[-1] * 1000:.0f} ms at worst, {len(waits)} asked")
    expect(waits[len(waits) // 2] < 2, "other visitors wait over 2 seconds while prospectuses are read")


def crowd(api: Container) -> None:
    """One visitor asks 1,500 times at once, and another one looks at a few pages meanwhile."""
    asked = [list(ADDRESSES)[i % len(ADDRESSES)] for i in range(1500)]
    used, began = api.processor(), time.monotonic()
    with ThreadPoolExecutor(41) as pool:
        others = pool.submit(lambda: [api.ask("/stocks/INFY", "203.0.113.30") for _ in range(20)])
        replies = list(pool.map(lambda p: api.ask(p, "203.0.113.20"), asked))
        others = others.result()
    took, used = time.monotonic() - began, api.processor() - used
    told = [r for r in replies if r.status == 429]
    answered = [r for r in replies if r.status == 200]
    expect(len(told) + len(answered) == len(replies), f"a crowd got {sorted({r.status for r in replies})} and not only 200 and 429")
    expect(len(answered) >= 600, f"only {len(answered)} of a visitor's first 600 requests were answered")
    expect(bool(told), "1,500 requests at once from one visitor met no limit")
    expect(all("retry-after" in r.headers and r.json.get("detail") for r in told), "a 429 doesn't say when to come back")
    expect(all(r.status == 200 for r in others), f"another visitor was refused in the crowd: {[r.status for r in others]}")
    note("1,500 requests at once from one visitor", f"{len(answered)} answered and {len(told)} told to wait, in {took:.1f} s ({used / len(answered) * 1000:.1f} ms of processor time for each answer)")
    note("Another visitor meanwhile", f"{sorted(r.seconds for r in others)[-1] * 1000:.0f} ms at worst")


# ── the steps ────────────────────────────────────────────────────────────────

def look_at_image(image: str) -> None:
    inside = docker("run", "--rm", "--network", "none", image, "sh", "-c",
                    "id -u; du -xsm / 2>/dev/null | cut -f1; touch stocksense/x 2>/dev/null && echo code; touch data/x && echo data; ls -A; "
                    "find / -xdev \\( -name '.env*' -o -name 'upstox_token*' \\) -print 2>/dev/null; true").split()
    user, size, seen = inside[0], int(inside[1]), inside[2:]
    note("Image", f"{size} MB, {json.loads(docker('image', 'inspect', image))[0]['Size'] / 1e6:.0f} MB to download")
    expect(size < MAX_IMAGE_MB, f"the image has grown to {size} MB")
    expect(user == OWN_USER, f"it runs as user {user} and not {OWN_USER}")
    expect("code" not in seen, "its user can change the program")
    expect(seen[0] == "data", "its user can't write into data/, so the evening's files can't come in")
    expect(set(seen) == {"_nse_symbols_cache.json", "data", "requirements-api.txt", "stocksense"}, f"there is more in it than it needs: {seen}")


def pack(image: str, engine: Path, out: Path, delayed: bool = False) -> Path:
    """The zip and manifest that `data-publish` would put on the release, made by the same code, which is in the image."""
    out.mkdir()
    code = (f"import json; from pathlib import Path; from stocksense import published as p; data, listing = p.pack(Path('/engine'), {delayed}); "
            "Path('/out', p.BUNDLE).write_bytes(data); Path('/out', p.MANIFEST).write_text(json.dumps(listing)); "
            f"missing = set(p.bundled({delayed})) - set(listing['files']); assert not missing, missing")
    docker("run", "--rm", "--network", "none", "--user", str(os.getuid()), "-v", f"{engine}:/engine:ro", "-v", f"{out}:/out", image, "python", "-c", code)
    return out


def tonights_files(image: str, folder: Path) -> Path:
    engine = stand_ins.engine_folder(folder / "engine")
    out = pack(image, engine, folder / "out")
    note("The evening's files", f"{sum(p.stat().st_size for p in engine.glob('*.json')) / 1e6:.0f} MB, {next(out.glob('*.zip')).stat().st_size / 1e6:.0f} MB as the zip")
    return out


def on_its_own(image: str) -> None:
    """No settings, no database, no network: it must still start and say how it is."""
    api = Container(image)
    took = api.wait(lambda a: a.status == 200, MAX_START_SECONDS)
    if not expect(took is not None, f"with no settings, /health didn't answer within {MAX_START_SECONDS} s:\n{api.log()[-1500:]}"):
        return
    health = api.ask("/health").json
    expect(health["data_source"] == "snapshot" and health["status"] == "degraded" and health["stocks"] > 50, f"with no settings, /health says {health}")
    expect(api.ask("/stocks/TCS").status == 200, "with no settings, TCS can't be read from the files in the image")
    stopped, code = api.stop("SIGINT")  # what Fly.io sends unless told otherwise
    expect(code == 0 and stopped < 10, f"with nothing to do, it took {stopped:.0f} s to stop and ended with {code}")
    note("With no settings and no network", f"/health after {took:.1f} s, stopped in {stopped:.1f} s")


def at_launch(outside: stand_ins.StandIns, gateway: str) -> dict[str, str]:
    address = f"http://{gateway}:{outside.port}"
    return {"SUPABASE_URL": address, "SUPABASE_ANON_KEY": KEY, "API_CORS_ORIGINS": "https://example.in,https://www.example.in",
            "STOCKSENSE_DATA_URL": address + stand_ins.RELEASE}


def rehearse(image: str, settings: dict[str, str], outside: stand_ins.StandIns) -> None:
    api = Container(image, **settings)
    took = api.wait(lambda a: a.status == 200, MAX_START_SECONDS)
    if not expect(took is not None, f"/health didn't answer within {MAX_START_SECONDS} s:\n{api.log()[-1500:]}"):
        return
    note("Started", f"/health after {took:.1f} s ({api.processor():.1f} s of processor time)")
    current = api.wait(lambda a: a.json["status"] == "ok", MAX_CURRENT_SECONDS)
    health = api.ask("/health").json
    if expect(current is not None, f"the evening's files weren't in place after {MAX_CURRENT_SECONDS} s: {health}\n{api.log()[-1500:]}"):
        note("The whole market and the evening's files in place", f"after {took + current:.1f} s ({api.processor():.1f} s of processor time)")
    expect(health["data_source"] == "supabase" and health["stocks"] == stand_ins.COMPANIES and not health["old_files"], f"/health says {health}")
    expect(outside.asked.count((f"{stand_ins.RELEASE}/stocksense-data.zip", None)) == 1, "the zip wasn't fetched exactly once")
    expect({key for path, key in outside.asked if path.startswith("/rest/")} == {KEY}, "the database was asked without its key")
    time.sleep(2)  # the last of what is read at the start
    note("Memory after the start", f"{api.holds():.0f} MB")

    processes = docker("top", api.id, "-eo", "pid,uid,args").splitlines()[1:]
    expect(all(p.split()[1] == OWN_USER for p in processes), f"not everything runs as user {OWN_USER}: {processes}")

    look_at_answers(api)
    note("Memory after every address was asked", f"{api.holds():.0f} MB")
    crowd(api)
    note("Memory after the crowd", f"{api.holds():.0f} MB, {api.held:.0f} MB at most until then")
    read_prospectuses(api)
    note("Most memory held at any time", f"{api.held:.0f} MB of {MEMORY_MB}")
    note("Memory at the end", f"{api.holds():.0f} MB")
    expect(api.held < MAX_HELD_MB, f"it held {api.held:.0f} MB, and a machine of {MEMORY_MB} MB has about {MAX_HELD_MB} to give")
    expect(api.ended_for_memory() == 0, "Linux ended a process because the memory had run out")
    expect(api.ask("/health").json["status"] == "ok", "after all this, /health isn't ok")

    # A new version is put online while somebody waits for a prospectus
    with ThreadPoolExecutor(1) as pool:
        waiting = pool.submit(api.read_prospectus, make_prospectus(600, 5), "203.0.113.40")
        time.sleep(1.5)
        stopped, code = api.stop()
        expect(code == 0 and stopped < GRACE_SECONDS - 3, f"it took {stopped:.0f} s to stop and ended with {code}")
        try:
            last = waiting.result()
            expect(last.status == 200, f"the prospectus being read when it was told to stop got {last.status}: {last.body[:200]!r}")
        except (OSError, http.client.HTTPException) as exc:
            expect(False, f"the prospectus being read when it was told to stop got no answer: {type(exc).__name__}")
    note("Told to stop while a prospectus was read", f"finished it and ended after {stopped:.1f} s")

    log = api.log()
    expect("Traceback" not in log, f"its log has an error:\n{log[log.find('Traceback') - 300:][:2500]}")
    expect("203.0.113." not in log and "/stocks/TCS" not in log and KEY not in log, "its log names a visitor, what was asked or the key")
    print(f"--- its log ---\n{log[-3000:]}\n---", flush=True)


def with_both_switches(image: str, settings: dict[str, str], outside: stand_ins.StandIns, folder: Path) -> None:
    """Delayed prices and no figures from Yahoo (the end of the checklist), which a launch may need: does it start, and does it need more room?"""
    day = date.today() - timedelta(days=33)
    names = docker("run", "--rm", "--network", "none", image, "python", "-c", "from stocksense.delayed import TWINS; print(*TWINS)").split()
    stand_ins.delayed_twins(folder / "engine", names, day)
    outside.downloads = pack(image, folder / "engine", folder / "out-delayed", delayed=True)
    api = Container(image, **settings, STOCKSENSE_DELAYED_PRICES="on", STOCKSENSE_NO_YAHOO="on")
    current = api.wait(lambda a: a.json["status"] == "ok", MAX_CURRENT_SECONDS)
    health = api.ask("/health").json
    if not expect(current is not None and health["no_yahoo"] and "delayed/prices.json" in health["files"], f"with both switches on, /health says {health}\n{api.log()[-1500:]}"):
        return
    for path in ("/market/overview", "/stocks/TCS", "/stocks/TCS/history?range=1y", "/stocks", "/directory", "/mf/funds"):
        reply = api.ask(path)
        told = reply.headers.get("x-prices-as-of", "")
        expect(reply.status == 200 and told.startswith(day.isoformat()), f"with both switches on, {path} answered {reply.status} with prices as of {told or 'no day'}")
    expect((api.ask("/stocks/TCS").json["stock"]["price"] or 0) > 0, "with both switches on, TCS has no price")
    time.sleep(2)
    note("With delayed prices and without Yahoo", f"everything in place after {current:.1f} s, {api.holds():.0f} MB, {api.held:.0f} MB at most")
    expect(api.held < MAX_HELD_MB and api.ended_for_memory() == 0, f"with both switches on it held {api.held:.0f} MB")
    api.stop()


def after_a_deploy(image: str, settings: dict[str, str]) -> None:
    """
    Fly.io's shared processor: a new machine may use 5 seconds of a whole one, and then 5 ms in every 80 until it has been idle for a while
    (https://docs.fly.io/machines/cpu-performance, read 1 January 2027). Only told, never a failure.
    """
    api = Container(image, "--cpu-period", "80000", "--cpu-quota", "80000", **settings)
    held_back = threading.Event()

    def credit() -> None:
        while not api.over.wait(0.02):
            if api.processor() >= 5:
                docker("update", "--cpu-quota", "5000", api.id)
                held_back.set()
                return

    threading.Thread(target=credit, daemon=True).start()
    first = api.wait(lambda a: a.status == 200, 300)
    current = api.wait(lambda a: a.json["status"] == "ok", 600)
    note("On a shared processor with 5 s of credit", f"/health after {first or 0:.0f} s, everything in place after {(first or 0) + (current or 0):.0f} s ({api.processor():.1f} s of processor time)")
    if not held_back.is_set():
        docker("update", "--cpu-quota", "5000", api.id)
    replies = [api.ask(p, timeout=300) for p in ("/market/overview", "/stocks/TCS", "/stocks/TCS/history?range=1y", "/directory")]
    note("Its credit used up: one page after another", ", ".join(f"{r.seconds * 1000:.0f} ms" for r in replies))
    reply = api.read_prospectus(make_prospectus(600, 25), "203.0.113.11")
    note("Its credit used up: a prospectus of 600 pages", f"answered {reply.status} after {reply.seconds:.0f} s" + ("" if reply.status == 200 else f": {reply.json.get('detail')}"))
    api.stop()


def main() -> int:
    options = argparse.ArgumentParser(description=__doc__.splitlines()[1])
    options.add_argument("image")
    options.add_argument("--after-deploy", action="store_true")
    given = options.parse_args()
    began = time.monotonic()
    docker("network", "rm", NETWORK, check=False)
    docker("network", "create", "--internal", NETWORK)
    gateway = json.loads(docker("network", "inspect", NETWORK))[0]["IPAM"]["Config"][0]["Gateway"]
    with tempfile.TemporaryDirectory() as folder:
        try:
            look_at_image(given.image)
            outside = stand_ins.StandIns((gateway, 0), tonights_files(given.image, Path(folder))).start()
            settings = at_launch(outside, gateway)
            on_its_own(given.image)
            rehearse(given.image, settings, outside)
            if given.after_deploy:
                after_a_deploy(given.image, settings)
            with_both_switches(given.image, settings, outside, Path(folder))
        finally:
            docker("rm", "-f", NAME, check=False)
            docker("network", "rm", NETWORK, check=False)
    note("This check", f"{time.monotonic() - began:.0f} s")
    lines = ["## The API's container", "", f"Limited to {MEMORY_MB} MB and {PROCESSORS:g} processor of this runner.", "", "| | |", "|---|---|", *[f"| {a} | {b} |" for a, b in found]]
    lines += ["", "### What is wrong", "", *[f"- {p.splitlines()[0]}" for p in problems]] if problems else ["", "Everything as it should be."]
    summary = os.environ.get("GITHUB_STEP_SUMMARY")
    if summary:
        with open(summary, "a", encoding="utf-8") as out:
            out.write("\n".join(lines) + "\n")
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())
