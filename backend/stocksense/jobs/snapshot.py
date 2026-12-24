"""
Snapshot job — copies a curated set of stocks from Supabase into
backend/data/snapshot.json, which the API serves when it has no database.

    python -m stocksense snapshot                 # the default ~70 large caps
    python -m stocksense snapshot --symbols INFY TCS
"""

from __future__ import annotations

import json

from .. import earnings
from .. import filed as others
from ..config import SNAPSHOT_PATH
from ..db import now_iso, supabase_client
from ..log import get_logger
from .rescore import load_rows

log = get_logger(__name__)

# Large, well-known companies across sectors — enough to make every page useful offline.
DEFAULT_SYMBOLS = """
RELIANCE TCS HDFCBANK ICICIBANK INFY BHARTIARTL SBIN ITC LT HINDUNILVR KOTAKBANK AXISBANK
BAJFINANCE MARUTI SUNPHARMA HCLTECH TITAN NTPC ONGC ASIANPAINT ULTRACEMCO WIPRO POWERGRID
TMPV ETERNAL ADANIENT ADANIPORTS JSWSTEEL TATASTEEL COALINDIA NESTLEIND BAJAJFINSV TECHM
HINDALCO GRASIM DRREDDY CIPLA BRITANNIA EICHERMOT HEROMOTOCO APOLLOHOSP TATACONSUM DIVISLAB
BPCL INDUSINDBK HAL BEL MTARTECH KAYNES RADICO TRENT DMART PIDILITIND HDFCLIFE SBILIFE M&M
DIXON POLYCAB PERSISTENT IRCTC PAYTM NYKAA JIOFIN VBL HAVELLS TATAPOWER BAJAJ-AUTO
SHRIRAMFIN CHOLAFIN
""".split()

INDICES = ["NIFTY50", "SENSEX", "BANKNIFTY", "INDIAVIX"]


def run(symbols: list[str] | None = None, path=SNAPSHOT_PATH) -> None:
    wanted = [s.upper() for s in symbols] if symbols else DEFAULT_SYMBOLS
    # Figures and scores as the API works them out: both need the whole market, which the snapshot doesn't have
    filed, promoters = (json.loads(p.read_text(encoding="utf-8")) if p.exists() else None for p in (earnings.OUTPUT, others.PROMOTERS))
    stocks = {r["symbol"]: r for r in earnings.settle(load_rows(), filed, promoters=promoters) if r["symbol"] in set(wanted)}
    prices = (
        supabase_client()
        .table("live_prices")
        .select("*")
        .in_("symbol", wanted + INDICES)
        .execute()
        .data
    )
    missing = sorted(set(wanted) - set(stocks))
    if missing:
        log.warning(f"Not in Supabase, skipped: {' '.join(missing)}")

    data = {
        "generated_at": now_iso(),
        "stocks": sorted(stocks.values(), key=lambda r: r["symbol"]),
        "prices": sorted(prices, key=lambda r: r["symbol"]),
    }
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, ensure_ascii=False, indent=1), encoding="utf-8")
    log.info(f"Wrote {len(stocks)} stocks and {len(prices)} prices to {path}")
