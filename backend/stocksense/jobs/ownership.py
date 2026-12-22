"""
Ownership job — promoter holding and 3-year revenue CAGR, then re-scores the stock.

Each metric tries, in order: Yahoo Finance → Screener.in → the hardcoded
large-cap table in sources/fallbacks.py. Where Yahoo's accounts aren't in rupees
(Infosys, HCL Technologies), growth comes from the company's own filings instead,
then Screener.in, and is otherwise left missing. Slower than `fundamentals` (one
Screener page per gap), so run it daily rather than intraday.

Replaces the old fetch_nse.py.

    python -m stocksense ownership --symbols INFY TCS
"""

from __future__ import annotations

import json
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import date
from pathlib import Path

from .. import filing_metrics
from ..config import DATA_DIR
from ..db import Store, now_iso
from ..log import get_logger
from ..scoring import score_row
from ..sources import screener, yahoo
from ..sources.fallbacks import FALLBACKS
from ..symbols import Symbol, chunks, select

log = get_logger(__name__)


FINANCIALS = DATA_DIR / "financials.json"  # published by financials-export, so there is no lake to need


def filed_growth(symbol: str, today: date | None = None, path: Path = FINANCIALS) -> float | None:
    """3-year revenue growth from the company's own filings, in rupees, if they are recent enough."""
    try:
        metrics = json.loads(path.read_text(encoding="utf-8"))["companies"][symbol]["metrics"]
        age = ((today or date.today()) - date.fromisoformat(metrics["as_of"])).days
    except (OSError, ValueError, KeyError, TypeError):
        return None
    return metrics.get("revenue_cagr_3yr") if age <= filing_metrics.MAX_AGE_DAYS else None


def _ownership(sym: Symbol, stored: dict) -> dict:
    promoter = stored.get("promoter_holding")  # fundamentals job already tried Yahoo
    if promoter is None:
        promoter = screener.promoter_holding(sym.symbol)
    if promoter is None:
        promoter = FALLBACKS.get(sym.symbol, {}).get("promoter")

    cagr, currency = yahoo.revenue_growth(sym)
    foreign = currency is not None and currency != yahoo.RUPEE
    if foreign:
        log.info(f"  {sym.symbol}: Yahoo's accounts are in {currency}; growth taken from its filings")
        cagr = filed_growth(sym.symbol)
    if cagr is None:
        cagr = screener.sales_cagr_3yr(sym.symbol)
    if cagr is None and not foreign:
        cagr = FALLBACKS.get(sym.symbol, {}).get("cagr")

    return {"promoter_holding": promoter, "revenue_cagr_3yr": cagr, "foreign": foreign}


def _merged(base: dict, found: dict) -> dict:
    """The stored row with what was found. A gap keeps the stored value, except growth where the
    accounts are in another currency: the stored one may be in that currency, so it goes."""
    found = dict(found)
    foreign = found.pop("foreign", False)
    row = {**base, **{k: v for k, v in found.items() if v is not None}}
    if foreign:
        row["revenue_cagr_3yr"] = found["revenue_cagr_3yr"]
    return row


def run(
    store: Store,
    symbols: list[str] | None = None,
    limit: int | None = None,
    workers: int = 4,
    batch_size: int = 50,
    refresh_symbols: bool = False,
) -> None:
    targets = select(symbols, limit, refresh_symbols)
    log.info(f"Ownership + growth for {len(targets)} stocks")
    stored = store.existing_stocks([t.symbol for t in targets])

    for number, batch in enumerate(chunks(targets, batch_size), start=1):
        log.info(f"Batch {number}: {batch[0].symbol} … {batch[-1].symbol}")
        with ThreadPoolExecutor(max_workers=workers) as pool:
            results = list(pool.map(lambda s: _ownership(s, stored.get(s.symbol, {})), batch))

        rows = []
        for sym, found in zip(batch, results):
            base = stored.get(sym.symbol, {"symbol": sym.symbol, "name": sym.name})
            row = _merged(base, found)
            score = score_row(row)  # provisional (fixed curves); _rescore_all sets the published blend
            row["composite_score"] = score.composite
            row["score_coverage"] = score.coverage
            row["last_updated"] = now_iso()
            rows.append(row)
            log.info(
                f"  {sym.symbol:<12} promoter={found['promoter_holding']}  "
                f"cagr={found['revenue_cagr_3yr']}  score={score.composite}"
            )
        store.upsert_stocks(rows)
        time.sleep(1)  # be polite to Screener.in between batches

    log.info("Done.")
    _rescore_all(store)


def _rescore_all(store: Store) -> None:
    """Scores compare each stock with its sector peers, so refresh everyone's once the batch is in."""
    if store.use_db:
        from . import rescore

        rescore.run(store)
