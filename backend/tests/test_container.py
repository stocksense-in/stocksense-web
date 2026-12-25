"""The container installs requirements-api.txt only, so the API may import nothing else."""
import asyncio
import re
import subprocess
import sys
from pathlib import Path

import pytest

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


@pytest.mark.parametrize("header, visitor", [
    ("203.0.113.9", "203.0.113.9"),
    ("6.6.6.6, 203.0.113.9, 162.158.1.1", "203.0.113.9"),  # through Cloudflare, with an address the visitor made up in front
    ("6.6.6.6, 203.0.113.9", "203.0.113.9"),               # straight to the host
    ("6.6.6.6, 203.0.113.9, 162.158.1.1, 198.51.100.7", "203.0.113.9"),  # a host that adds the app's own address
    ("6.6.6.6, 2001:db8::9, 2a06:98c0::1", "2001:db8::9"),
])
def test_a_visitor_cannot_choose_the_address_we_see(header, visitor):
    from uvicorn.middleware.proxy_headers import ProxyHeadersMiddleware
    trusted = re.search(r"FORWARDED_ALLOW_IPS=(\S+)", (BACKEND / "Dockerfile").read_text(encoding="utf-8")).group(1)
    seen = []

    async def app(scope, receive, send):
        seen.append(scope["client"][0])

    scope = {"type": "http", "client": ("172.16.4.2", 1), "headers": [(b"x-forwarded-for", header.encode())]}
    asyncio.run(ProxyHeadersMiddleware(app, trusted if trusted == "*" else f"{trusted},198.51.100.7")(scope, None, None))
    assert seen == [visitor]
