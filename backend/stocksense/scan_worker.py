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
from pathlib import Path

from . import rhp
from .config import BACKEND_DIR
from .log import get_logger

log = get_logger(__name__)

SCAN_SECONDS = 90  # hosts and CDNs give up on an answer after about 100 s
MEMORY_BYTES = 400 * 1024 * 1024  # Linux only; a 600-page prospectus was measured at 133 MB
KEPT_VARIABLES = ("PATH", "SYSTEMROOT", "TEMP", "TMP", "TMPDIR", "HOME", "LANG")  # no keys beside a stranger's file
TOO_LONG = "This PDF took too long to read. Try the RHP rather than a longer draft, or a version without scanned pages."
UNREADABLE = "Couldn't read this PDF. It may be damaged."


def scan(data: bytes, seconds: float = SCAN_SECONDS) -> dict:
    """The scan's result. Raises rhp.ScanError with words for the visitor when there is none."""
    try:
        done = subprocess.run([sys.executable, "-m", "stocksense.scan_worker"], input=data, capture_output=True,
                              timeout=seconds, cwd=BACKEND_DIR,
                              env={k: os.environ[k] for k in KEPT_VARIABLES if k in os.environ})
    except subprocess.TimeoutExpired as exc:
        raise rhp.ScanError(TOO_LONG) from exc
    try:
        answer = json.loads(done.stdout)
    except ValueError as exc:  # it ran out of memory or crashed; the reason is for us, not the visitor
        log.warning(f"Prospectus scan ended with code {done.returncode}: {kind_of(done.stderr)}")
        raise rhp.ScanError(UNREADABLE) from exc
    if "error" in answer:
        raise rhp.ScanError(answer["error"])
    return answer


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
    try:
        answer = rhp.scan_pdf(sys.stdin.buffer.read()).to_dict()
    except rhp.ScanError as exc:
        answer = {"error": str(exc)}
    sys.stdout.write(json.dumps(answer))


if __name__ == "__main__":
    main()
