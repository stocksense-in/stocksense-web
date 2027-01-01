"""
Scans one prospectus in a process of its own: PDF on stdin, JSON on stdout.

    python -m stocksense.scan_worker < prospectus.pdf

Reading a prospectus is minutes of pure Python work for a long one, and anyone may upload anything. In the
API's own process it would slow every other visitor, and a PDF built to never end would hold a thread for
good. Here it has its own CPU core, can be stopped, and gives its memory back when it ends.
"""

from __future__ import annotations

import json
import os
import re
import subprocess
import sys
import tempfile
import threading
import time
from contextlib import nullcontext
from pathlib import Path
from typing import BinaryIO, Callable

from . import rhp
from .config import BACKEND_DIR
from .log import get_logger

log = get_logger(__name__)

SCAN_SECONDS = 90  # hosts and CDNs give up on an answer after about 100 s
STEP_SECONDS = 25  # for opening the file, and for any one page: pages take a twentieth of a second, the heaviest one or two
MEMORY_BYTES = 400 * 1024 * 1024  # Linux only; a 600-page prospectus was measured at 133 MB
KEPT_VARIABLES = ("PATH", "SYSTEMROOT", "TEMP", "TMP", "TMPDIR", "HOME", "LANG")  # no keys beside a stranger's file
TOO_LONG = "This PDF took too long to read. Try the RHP rather than a longer draft, or a version without scanned pages."
UNREADABLE = "Couldn't read this PDF. It may be damaged."


def scan(pdf: bytes | BinaryIO, seconds: float = SCAN_SECONDS, stop: threading.Event | None = None) -> dict:
    """The scan's result; `pdf` may be an open file. Raises rhp.ScanError with words for the visitor when there is none. `stop` ends it early."""
    done = _run([sys.executable, "-m", "stocksense.scan_worker"], pdf, seconds, stop)
    try:
        answer = json.loads(done.stdout)
    except ValueError as exc:  # it ran out of memory or crashed; the reason is for us, not the visitor
        log.warning(f"Prospectus scan ended with code {done.returncode}: {kind_of(done.stderr)}")
        raise rhp.ScanError(UNREADABLE) from exc
    if "error" in answer:
        raise rhp.ScanError(answer["error"])
    return answer


def _run(command: list[str], pdf: bytes | BinaryIO, seconds: float, stop: threading.Event | None) -> subprocess.CompletedProcess:
    """
    Runs it with `pdf` as its input until it is done, its time is up or `stop` is set. It is given the file itself and not a pipe:
    on Linux, communicate() sends nothing more once it has timed out, so a file that wasn't through in the first quarter of a second never
    arrived. And this way the API doesn't hold a copy.
    """
    until = time.monotonic() + seconds
    with (tempfile.TemporaryFile() if isinstance(pdf, bytes) else nullcontext(pdf)) as file:
        if isinstance(pdf, bytes):
            file.write(pdf)
        number = file.fileno()  # first: a small upload is only now written to the disk
        file.flush()
        os.lseek(number, 0, os.SEEK_SET)
        with subprocess.Popen(command, stdin=number, stdout=subprocess.PIPE, stderr=subprocess.PIPE, cwd=BACKEND_DIR,
                              env={k: os.environ[k] for k in KEPT_VARIABLES if k in os.environ}) as process:
            try:
                while True:
                    try:
                        out, err = process.communicate(timeout=min(0.25, max(0.0, until - time.monotonic())))
                        return subprocess.CompletedProcess(command, process.returncode, out, err)
                    except subprocess.TimeoutExpired:
                        if time.monotonic() >= until or (stop is not None and stop.is_set()):
                            raise rhp.ScanError(TOO_LONG) from None
            finally:
                process.kill()  # does nothing to one that has ended


class Pace:
    """
    Watches the reading from inside, so that a file made to take for ever gives its place back early. It is given up when one step
    takes STEP_SECONDS, or when a fifth of the time is gone and it would need more than twice the whole of it. The pages are gone
    through in two rounds, all of them quickly and then those a rule may match in full (rhp.pdf_pages), so each round is judged by its own pages. The three slowest pages count once: a cover full of drawings says nothing about the rest.
    """

    def __init__(self, clock: Callable[[], float] = time.monotonic):
        self._clock = clock
        self.began = self.round = self.step = clock()
        self.slowest: list[float] = []
        self.over = False

    def page_done(self, done: int, pages: int) -> None:
        """Called before each page with how many of this round have been read."""
        last, self.step = self.step, self._clock()
        self.slowest = sorted([*self.slowest, self.step - last])[-3:]
        if not done:
            self.round, self.slowest = self.step, []
        before, spent = self.round - self.began, self.step - self.round
        once = sum(self.slowest)
        needed = before + once + (spent - once) / max(done, 1) * pages
        if before + spent > SCAN_SECONDS / 5 and spent > SCAN_SECONDS / 10 and needed > 2 * SCAN_SECONDS:
            raise rhp.ScanError(TOO_LONG)

    def watch(self) -> None:
        """In a thread of its own: a page that never ends can't look at the clock itself."""
        while not self.over:
            if self._clock() - self.step > STEP_SECONDS:
                sys.stdout.write(json.dumps({"error": TOO_LONG}))
                sys.stdout.flush()
                os._exit(0)
            time.sleep(0.25)


def kind_of(stderr: bytes) -> str:
    """The kind of the last error, without its words: they can quote the stranger's file."""
    named = re.findall(r"^([A-Za-z_][\w.]*(?:Error|Exception|Interrupt))(?=:|\s*$)", stderr.decode("utf-8", "replace"), re.MULTILINE)
    return named[-1] if named else "no message"


def set_limits() -> None:
    try:
        Path("/proc/self/oom_score_adj").write_text("1000")  # if the container runs short of memory, end this and not the API
    except OSError:
        pass
    try:
        import resource  # not on Windows

        resource.setrlimit(resource.RLIMIT_AS, (MEMORY_BYTES, MEMORY_BYTES))
    except (ImportError, ValueError, OSError):
        pass


def main() -> None:
    set_limits()
    data, pace = sys.stdin.buffer.read(), Pace()
    threading.Thread(target=pace.watch, daemon=True).start()
    try:
        answer = rhp.scan_pdf(data, pace.page_done).to_dict()
    except rhp.ScanError as exc:
        answer = {"error": str(exc)}
    pace.over = True
    sys.stdout.write(json.dumps(answer))


if __name__ == "__main__":
    main()
