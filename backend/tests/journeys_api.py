"""
The API that frontend/scripts/journeys.mjs walks through the site with: the data files in backend/data, and made-up news,
closes and issues in place of what the real one asks other sites for. So a run needs no network, lake or database, and
finds the same thing every time.

    python tests/journeys_api.py 8003 http://127.0.0.1:3002        # from backend/; the second is the site that may ask
"""

from __future__ import annotations

import os
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

ALWAYS_EMPTY = ("SUPABASE_URL", "SUPABASE_SERVICE_KEY", "SUPABASE_ANON_KEY", "NEXT_PUBLIC_SUPABASE_URL", "STOCKSENSE_LAKE_DIR", "STOCKSENSE_DATA_URL")
STEPS = {"1d": (75, timedelta(minutes=5)), "5d": (5, timedelta(days=1)), "1mo": (22, timedelta(days=1)),
         "6mo": (126, timedelta(days=1)), "1y": (250, timedelta(days=1)), "5y": (260, timedelta(weeks=1))}


def closes(symbol: str, range_: str) -> list[tuple[int, float]]:
    """A gentle wave that is the same on every run, ending on the last hour."""
    count, step = STEPS[range_]
    end, seed = datetime.now(timezone.utc).replace(minute=0, second=0, microsecond=0), sum(map(ord, symbol))
    return [(int((end - step * (count - 1 - i)).timestamp()), round(500 + seed + 40 * (((i + seed) % 20) / 10 - 1) ** 2 + i * 0.2, 2)) for i in range(count)]


def headlines() -> list:
    from stocksense.sources.news import Headline
    now = datetime.now(timezone.utc)
    said = ["Crude oil prices jump after a supply cut", "RBI keeps the repo rate unchanged", "Rupee falls against the dollar"]
    return [Headline(f"{t} (made up)", f"https://example.com/news/{i}", "Example News", now - timedelta(hours=i + 1)) for i, t in enumerate(said)]


def company_headlines(name: str) -> list:
    from stocksense.sources.news import Headline
    return [Headline(f"{name} reports its quarterly results (made up)", "https://example.com/news/company", "Example News", datetime.now(timezone.utc) - timedelta(hours=2))]


class Exchange:
    """NSE's IPO pages on a day with nothing open and nothing coming."""
    current_issues = upcoming_issues = past_issues = staticmethod(lambda: [])
    category_subscription = staticmethod(lambda symbol: {"dataList": []})


if __name__ == "__main__":
    port, site = int(sys.argv[1]), sys.argv[2]
    # Set, so that a .env file with the real ones can't fill them in (config.py never replaces what is there).
    os.environ.update(dict.fromkeys(ALWAYS_EMPTY, ""), API_CORS_ORIGINS=site)
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
    import uvicorn
    from stocksense.api import create_app
    uvicorn.run(create_app(headlines=headlines, company_headlines=company_headlines, history=closes, nse=Exchange), host="127.0.0.1", port=port, access_log=False, log_level="warning")
