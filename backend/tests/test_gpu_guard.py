"""The guard that makes our GPU batches give way to other projects' jobs (ml/gpu_guard.py)."""

import sys
from pathlib import Path

import pytest

sys.path.append(str(Path(__file__).resolve().parents[2] / "ml"))

import gpu_guard  # noqa: E402

DESKTOP = 1_310


class Gpu:
    """A GPU with a desktop, our model and perhaps someone else's job on it; `then` runs at each sleep."""
    model = "ours"

    def __init__(self, footprint=9_083, weights=7_650):
        self.footprint, self.weights, self.others, self.other_server = footprint, weights, 0, False
        self.on, self.loads, self.sleeps, self.then = False, 0, [], lambda n: None
        self.during_load = 0

    def load(self):
        self.on, self.loads = True, self.loads + 1
        self.others += self.during_load

    def unload(self):
        self.on = False

    def loaded(self):
        return self.on

    def weights_mb(self):
        return self.weights

    def used(self):
        return DESKTOP + self.others + (self.footprint if self.on else 0)

    def sleep(self, seconds):
        self.sleeps.append(seconds)
        self.then(len(self.sleeps))

    def guard(self):
        return gpu_guard.Guard(self, used=self.used, elsewhere=lambda url: self.other_server, sleep=self.sleep)


@pytest.fixture
def gpu():
    return Gpu()


def test_our_own_model_is_not_someone_else_however_little_ollama_reports(gpu):
    guard = gpu.guard()  # nothing here asks Ollama for the model's memory: it said 1,120 MB for 9,083
    for _ in range(3):
        guard.wait()
    assert guard.ours == 9_083 and guard.busy() == ""
    assert gpu.loads == 1 and gpu.sleeps == []


def test_another_job_on_top_of_ours_stops_us_until_it_has_been_gone_a_while(gpu, capsys):
    guard = gpu.guard()
    guard.wait()
    gpu.others = 6_000
    assert "7310 MB by others" in guard.busy() and "9083 MB of it ours" in guard.busy()
    seen = []

    def then(n):
        seen.append(gpu.on)
        if n == 4:
            gpu.others = 0

    gpu.then = then
    guard.wait()
    assert not any(seen)  # our model was off the GPU the whole time
    assert gpu.sleeps.count(gpu_guard.PAUSE) == 2 + gpu_guard.QUIET
    assert gpu.on and guard.busy() == "" and "7310 MB by others" in capsys.readouterr().out


def test_a_model_on_another_projects_server_stops_us(gpu):
    guard = gpu.guard()
    guard.wait()
    gpu.other_server = True
    assert "11500" in guard.busy()
    gpu.then = lambda n: setattr(gpu, "other_server", n < 3)
    guard.wait()
    assert gpu.sleeps.count(gpu_guard.PAUSE) >= gpu_guard.QUIET and guard.busy() == ""


def test_we_do_not_load_onto_a_busy_gpu(gpu):
    gpu.others = 12_000
    gpu.then = lambda n: setattr(gpu, "others", 12_000 if n < 2 else 0) or (n < 2 and pytest.fail("loaded") if gpu.on else None)
    gpu.guard().wait()
    assert gpu.loads == 1 and gpu.sleeps


def test_a_job_that_starts_while_ours_loads_is_not_counted_as_ours(gpu):
    gpu.during_load = 14_000
    guard = gpu.guard()
    guard._load()
    assert guard.ours == 7_650 + gpu_guard.CONTEXT_MB
    assert "by others" in guard.busy()


def test_our_model_unloaded_by_ollama_is_loaded_and_measured_again(gpu):
    guard = gpu.guard()
    guard.wait()
    gpu.on = False
    guard.wait()
    assert gpu.loads == 2 and gpu.on
