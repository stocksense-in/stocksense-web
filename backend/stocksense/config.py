"""
Environment and settings — the only place that reads environment variables.

Lookup order for the .env file: backend/.env, then the repo root .env.local / .env.
Old variable names (NEXT_PUBLIC_SUPABASE_SERVICE_KEY, NEXT_PUBLIC_UPSTOX_*) still
work so existing .env files keep running, but new setups should use the names
in backend/.env.example.
"""

from __future__ import annotations

import os
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path

from dotenv import load_dotenv

BACKEND_DIR = Path(__file__).resolve().parent.parent
REPO_DIR = BACKEND_DIR.parent
DATA_DIR = BACKEND_DIR / "data"

# Offline copy of ~70 large caps. The API serves it when Supabase isn't configured or is down.
SNAPSHOT_PATH = DATA_DIR / "snapshot.json"


def _load_dotenv_files() -> None:
    for candidate in (BACKEND_DIR / ".env", REPO_DIR / ".env.local", REPO_DIR / ".env"):
        if candidate.exists():
            # Earlier files win: override=False keeps values that are already set.
            load_dotenv(candidate, override=False)


def _switch(name: str, default: bool) -> bool:
    value = os.getenv(name, "").strip().lower()
    return value in ("1", "true", "yes", "on") if value else default


def _strict_switch(name: str) -> bool:
    """A switch that a typo must not leave off: anything but an empty value or a plain no turns it on."""
    return os.getenv(name, "").strip().lower() not in ("", "0", "false", "no", "off")


def _number(name: str, default: float) -> float:
    try:
        value = float(os.getenv(name, ""))
    except ValueError:
        return default
    return value if 0 <= value < 1e9 else default


def _first_env(*names: str) -> str:
    for name in names:
        value = os.getenv(name)
        if value:
            return value
    return ""


@dataclass(frozen=True)
class Settings:
    supabase_url: str
    supabase_service_key: str
    # Read-only public key. The API uses it when set, so a leak can't write data.
    supabase_anon_key: str
    # Origins allowed to call the API from a browser (comma-separated in API_CORS_ORIGINS).
    api_cors_origins: tuple[str, ...]
    upstox_api_key: str
    upstox_api_secret: str
    upstox_redirect_uri: str
    upstox_access_token: str
    # Root of the local data lake (Parquet + DuckDB) on the engine machine. See lake.py.
    lake_dir: str = ""
    # Local language model (Ollama) on the engine machine. See llm.py.
    llm_url: str = "http://127.0.0.1:11434"
    llm_model: str = "gemma4:12b-it-q4_K_M"
    # Off until they are right often enough to show anyone (the bars and scores: ml/reports/).
    filings_answers: bool = False  # the model's answers about filings; anything that shows them must check this
    # Where a deployed API fetches the engine's data files (stocksense/published.py). Unset: the files beside it.
    data_url: str = ""
    publish_data: bool = False  # engine: upload them after the daily run
    # Nothing from Yahoo Finance or Screener.in, anywhere (stocksense/own_data.py)
    no_yahoo: bool = False
    # Only prices at least 30 days old, everywhere (stocksense/delayed.py). On the engine, it also makes the files that needs.
    delayed_prices: bool = False
    # How many requests one visitor may make each second in the long run (stocksense/api/edge.py). 0: no limit of our own.
    requests_per_second: float = 30
    # Set: the API answers only requests in which our CDN has written one of these (docs/launch-checklist.md, step 7).
    edge_keys: tuple[str, ...] = ()
    call_summaries: bool = False   # written call summaries in the export the API serves

    @property
    def has_supabase(self) -> bool:
        return bool(self.supabase_url and self.supabase_service_key)


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    _load_dotenv_files()
    return Settings(
        supabase_url=_first_env("SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_URL"),
        # Service-role key: bypasses row-level security, so it must never reach the browser.
        supabase_service_key=_first_env(
            "SUPABASE_SERVICE_KEY", "SUPABASE_KEY", "NEXT_PUBLIC_SUPABASE_SERVICE_KEY"
        ),
        supabase_anon_key=_first_env("SUPABASE_ANON_KEY", "NEXT_PUBLIC_SUPABASE_ANON_KEY"),
        api_cors_origins=tuple(
            o.strip()
            for o in (_first_env("API_CORS_ORIGINS") or "http://localhost:3000").split(",")
            if o.strip()
        ),
        upstox_api_key=_first_env("UPSTOX_API_KEY", "NEXT_PUBLIC_UPSTOX_API_KEY"),
        upstox_api_secret=_first_env("UPSTOX_API_SECRET", "NEXT_PUBLIC_UPSTOX_API_SECRET"),
        upstox_redirect_uri=_first_env("UPSTOX_REDIRECT_URI", "NEXT_PUBLIC_UPSTOX_REDIRECT_URI")
        or "http://localhost:8000/callback",
        upstox_access_token=_first_env("UPSTOX_ACCESS_TOKEN", "NEXT_PUBLIC_UPSTOX_ACCESS_TOKEN"),
        lake_dir=_first_env("STOCKSENSE_LAKE_DIR"),
        llm_url=_first_env("STOCKSENSE_LLM_URL") or Settings.llm_url,
        llm_model=_first_env("STOCKSENSE_LLM_MODEL") or Settings.llm_model,
        filings_answers=_switch("STOCKSENSE_FILINGS_ANSWERS", Settings.filings_answers),
        data_url=_first_env("STOCKSENSE_DATA_URL"),
        publish_data=_switch("STOCKSENSE_PUBLISH_DATA", Settings.publish_data),
        no_yahoo=_strict_switch("STOCKSENSE_NO_YAHOO"),
        delayed_prices=_strict_switch("STOCKSENSE_DELAYED_PRICES"),
        requests_per_second=_number("STOCKSENSE_REQUESTS_PER_SECOND", Settings.requests_per_second),
        edge_keys=tuple(k.strip() for k in _first_env("STOCKSENSE_EDGE_KEY").split(",") if k.strip()),
        call_summaries=_switch("STOCKSENSE_CALL_SUMMARIES", Settings.call_summaries),
    )
