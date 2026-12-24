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
import subprocess
import sys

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
        log.warning(f"Prospectus scan ended with code {done.returncode}: {done.stderr[-300:].decode('utf-8', 'replace').strip()}")
        raise rhp.ScanError(UNREADABLE) from exc
    if "error" in answer:
        raise rhp.ScanError(answer["error"])
    return answer


def main() -> None:
    try:
        import resource  # not on Windows

        resource.setrlimit(resource.RLIMIT_AS, (MEMORY_BYTES, MEMORY_BYTES))
    except (ImportError, ValueError, OSError):
        pass
    try:
        answer = rhp.scan_pdf(sys.stdin.buffer.read()).to_dict()
    except rhp.ScanError as exc:
        answer = {"error": str(exc)}
    sys.stdout.write(json.dumps(answer))


if __name__ == "__main__":
    main()
