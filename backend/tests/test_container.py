"""The container installs requirements-api.txt only, so the API may import nothing else."""
import re
import subprocess
import sys
from pathlib import Path

BACKEND = Path(__file__).resolve().parent.parent
PIPELINE_ONLY = ("requests", "supabase", "yfinance", "websockets", "flask", "schedule", "pyarrow")


def test_the_api_starts_without_the_pipelines_packages():
    code = f"import sys\nfor m in {PIPELINE_ONLY!r}: sys.modules[m] = None\nimport stocksense.api, stocksense.scan_worker, stocksense.published"
    done = subprocess.run([sys.executable, "-c", code], cwd=BACKEND, capture_output=True, text=True)
    assert done.returncode == 0, done.stderr[-600:]


def test_both_requirement_files_ask_for_the_same_versions():
    def lines(name):
        return {re.split(r"\s+#", x)[0].strip() for x in (BACKEND / name).read_text(encoding="utf-8").splitlines() if x and not x.startswith("#")}
    assert lines("requirements-api.txt") <= lines("requirements.txt")


def test_keys_stay_out_of_the_container():
    assert {".env", ".env.*", "upstox_token.json"} <= set((BACKEND / ".dockerignore").read_text(encoding="utf-8").split())


def test_the_container_keeps_no_request_log():
    """A request for prices names the shares someone owns; the privacy policy says that we don't write these down."""
    assert "--no-access-log" in (BACKEND / "Dockerfile").read_text(encoding="utf-8")
