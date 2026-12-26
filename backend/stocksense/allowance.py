"""
How much each visitor may ask for: so much at once, and then as fast as it is given back.

    requests = Allowance(burst=600, per_second=30)
    wait = requests.take("203.0.113.9")     # 0 when given, else the seconds until it would be

One number is kept for each name, the moment its allowance is whole again. A name whose moment has passed is as good as new and is
forgotten, so the memory holds only those who were here in the last few seconds or minutes, and never more than `max_names`.
"""

from __future__ import annotations

import threading
import time
from collections import OrderedDict
from typing import Callable


class Allowance:
    def __init__(self, burst: float, per_second: float, max_names: int = 20_000, clock: Callable[[], float] = time.monotonic):
        self.burst, self.per_second, self.max_names, self._clock = burst, per_second, max_names, clock
        self._whole_at: OrderedDict[str, float] = OrderedDict()  # those heard from longest ago first
        self._lock = threading.Lock()

    def __len__(self) -> int:
        return len(self._whole_at)

    def take(self, name: str, amount: float = 1) -> float:
        """0 when `name` gets the amount. Otherwise nothing is taken, and the answer is how many seconds until it would get it."""
        with self._lock:
            now = self._clock()
            whole_at = max(self._whole_at.get(name, now), now) + amount / self.per_second
            wait = whole_at - now - self.burst / self.per_second
            if wait <= 1e-9:
                self._keep(name, whole_at, now)
                return 0.0
            self._keep(name, self._whole_at.get(name, now), now)
            return wait

    def charge(self, name: str, amount: float) -> None:
        """Takes what was used, known only afterwards. It may be more than was left: then the name waits longer."""
        with self._lock:
            now = self._clock()
            self._keep(name, max(self._whole_at.get(name, now), now) + amount / self.per_second, now)

    def _keep(self, name: str, whole_at: float, now: float) -> None:
        self._whole_at[name] = whole_at
        self._whole_at.move_to_end(name)
        for _ in range(3):  # a few each time: more leave than come, and no request waits for a long clean-up
            first = next(iter(self._whole_at))
            if self._whole_at[first] > now and len(self._whole_at) <= self.max_names:
                break
            del self._whole_at[first]
            if not self._whole_at:
                break
