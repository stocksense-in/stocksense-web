"""
Give way on the shared GPU: other projects' jobs on this PC come first.

Before every item of a batch, `Guard.wait()` looks for anyone else's work: GPU memory in use beyond the
desktop's and our own model's, or a model loaded on another project's Ollama server. If there is any, our
model is unloaded and the batch waits until the GPU has been free for a few minutes.
"""

from __future__ import annotations

import subprocess
import time

import httpx

DESKTOP_MB = 4_500          # what Windows and its apps may hold, with some room
OTHER_SERVERS = ("http://127.0.0.1:11500",)
PAUSE = 60                  # seconds between looks while waiting
QUIET = 5                   # looks in a row with the GPU free before starting again


def used_mb() -> int:
    out = subprocess.run(["nvidia-smi", "--query-gpu=memory.used", "--format=csv,noheader,nounits"],
                         capture_output=True, text=True, timeout=30, check=True).stdout
    return int(out.split()[0])


def loaded_mb(url: str) -> int:
    """GPU memory of the models an Ollama server has loaded; 0 when it isn't running."""
    try:
        models = httpx.get(url + "/api/ps", timeout=5).json().get("models", [])
    except (httpx.HTTPError, ValueError):
        return 0
    return sum(max(m.get("size_vram", 0), 1 << 20) for m in models) // (1 << 20)


class Guard:
    def __init__(self, llm, sleep=time.sleep):
        self.llm, self.sleep = llm, sleep

    def busy(self) -> str:
        """Who else is on the GPU, or "" when nobody is."""
        for url in OTHER_SERVERS:
            if loaded_mb(url):
                return f"a model is loaded on {url}"
        others = used_mb() - loaded_mb(self.llm.url)
        return f"{others} MB used by others" if others > DESKTOP_MB else ""

    def wait(self) -> None:
        why = self.busy()
        if not why:
            return
        self.sleep(3)  # our own model may just be loading or unloading
        if not (why := self.busy()):
            return
        print(f"GPU in use ({why}): waiting", flush=True)
        self.llm.unload()
        quiet = 0
        while quiet < QUIET:
            self.sleep(PAUSE)
            quiet = 0 if self.busy() else quiet + 1
        print("GPU free again", flush=True)
