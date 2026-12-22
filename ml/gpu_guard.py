"""
Give way on the shared GPU: other projects' jobs on this PC come first.

Before every item of a batch, `Guard.wait()` looks for anyone else's work: a model loaded on another
project's Ollama server, or more GPU memory in use than the desktop and our own model take. If there is
any, our model is unloaded and the batch waits until the GPU has been free for a few minutes.

What our own model takes is measured, by loading it onto a quiet GPU: Ollama's own figure can be far too
low (it said 1,120 MB for gemma4:12b, which took 9,083), and the difference looked like someone else's job.
"""

from __future__ import annotations

import subprocess
import time

import httpx

DESKTOP_MB = 4_500          # what Windows and its apps may hold, with some room
CONTEXT_MB = 5_000          # the most our model may take on top of its weights: anything above isn't ours
OTHER_SERVERS = ("http://127.0.0.1:11500",)
PAUSE = 60                  # seconds between looks while waiting
QUIET = 5                   # looks in a row with the GPU free before starting again
SETTLE = 3                  # seconds for memory to be handed back after unloading


def used_mb() -> int:
    out = subprocess.run(["nvidia-smi", "--query-gpu=memory.used", "--format=csv,noheader,nounits"],
                         capture_output=True, text=True, timeout=30, check=True).stdout
    return int(out.split()[0])


def has_model_loaded(url: str) -> bool:
    try:
        return bool(httpx.get(url + "/api/ps", timeout=5).json().get("models"))
    except (httpx.HTTPError, ValueError):
        return False  # it isn't running


class Guard:
    """`used`, `elsewhere` and `sleep` are injected in tests."""

    def __init__(self, llm, used=used_mb, elsewhere=has_model_loaded, sleep=time.sleep):
        self.llm, self.used, self.elsewhere, self.sleep = llm, used, elsewhere, sleep
        self.ours: int | None = None  # what our model takes, once measured

    def busy(self) -> str:
        """Who else is on the GPU, with the numbers, or "" when nobody is."""
        for url in OTHER_SERVERS:
            if self.elsewhere(url):
                return f"a model is loaded on {url}"
        used = self.used()
        ours = (self.ours or 0) if self.llm.loaded() else 0
        others = used - ours
        if others > DESKTOP_MB:
            return f"{used} MB used, {ours} MB of it ours, so {others} MB by others (the desktop may take {DESKTOP_MB})"
        return ""

    def wait(self) -> None:
        """Return with the GPU free and our model on it, however long that takes."""
        while True:
            if self.ours is None or not self.llm.loaded():
                self._stop_for_others(loaded=False)
                self._load()
            if not self.busy():
                return
            self._stop_for_others(loaded=True)

    def _load(self) -> None:
        """Load our model and measure what it took."""
        before = self.used()
        self.llm.load()
        took, most = self.used() - before, self.llm.weights_mb() + CONTEXT_MB
        self.ours = max(0, min(took, most))
        print(f"{self.llm.model} loaded: {self.ours} MB" + (f" ({took} MB more in use; over {most} isn't ours)" if took > most else ""),
              flush=True)

    def _stop_for_others(self, loaded: bool) -> None:
        """Unload our model, and wait while anyone else is using the GPU."""
        why = self.busy() if loaded else ""
        if loaded or self.llm.loaded():
            self.llm.unload()
            self.sleep(SETTLE)
        self.ours = None
        why = why or self.busy()
        if not why:
            return
        print(f"GPU in use: {why}. Waiting", flush=True)
        quiet = 0
        while quiet < QUIET:
            self.sleep(PAUSE)
            now = self.busy()
            if now and now != why:
                print(f"still in use: {now}", flush=True)
                why = now
            quiet = 0 if now else quiet + 1
        print("GPU free again", flush=True)
