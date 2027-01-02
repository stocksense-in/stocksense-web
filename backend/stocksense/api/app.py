"""
Routes. Each handler is thin: fetch from MarketData / news / charts, call a pure
function in analytics, geo or rhp, return a schema.

State lives on app.state so tests can inject fixtures:
    create_app(market=MarketData(rows=[...]), headlines=lambda: [...])
"""

from __future__ import annotations

import asyncio
import json
import threading
import time
from contextlib import asynccontextmanager
from dataclasses import replace
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from typing import Callable, Literal

from fastapi import FastAPI, File, HTTPException, Query, Request, Response, UploadFile
from fastapi.concurrency import run_in_threadpool
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware

from .. import analytics, benchmarks, blend, charts, company_news, earnings, filed, geo, ipo, one_offs, rhp
from .. import dividends as dividends_mod
from .. import events as events_mod
from .. import extra_watch as watch_mod
from .. import ideas as ideas_mod
from .. import insolvency as insolvency_mod
from .. import holders as own
from .. import mf as mf_mod
from .. import old_symbols as old_symbols_mod
from .. import delayed as late_mod
from .. import own_data
from .. import published
from .. import business as business_mod
from .. import concalls as concalls_mod
from .. import themes as themes_mod
from .. import etf as etf_mod
from .. import sme as sme_mod
from .. import trading as trading_mod
from .. import scan_worker
from .. import valuation as valuation_mod
from .. import work as work_mod
from ..allowance import Allowance
from ..config import BACKEND_DIR, DATA_DIR, get_settings
from ..log import get_logger
from ..market import INDEX_SYMBOLS, DelayedMarket, MarketData, Stock, TTLCache
from ..scoring import GUIDE, WEIGHTS, healthy_range, score_stock, yardstick
from ..sectors import SECTOR_LABELS
from ..sources import chart, news, nse_ipo, sebi_offers
from . import schemas
from .edge import NEVER, CacheHeaders, OnlyOurCdn, RequestLimits, UploadLimits, visitor

log = get_logger(__name__)

NEWS_TTL_SECONDS = 15 * 60
IPO_TTL_SECONDS = 5 * 60  # subscription numbers update through the bidding day
LISTINGS_TTL_SECONDS = 6 * 3600
CHART_TTL_SECONDS = {"1d": 120, "5d": 600}  # intraday refreshes often; daily ranges hourly
MAX_UPLOAD_BYTES = 60 * 1024 * 1024  # DRHPs run 10–40 MB
MAX_CONCURRENT_SCANS = 2  # each keeps a CPU core busy for up to a minute and a half
SCAN_WAIT_SECONDS = 5  # for one of them to end, before a visitor is told that they are busy
HEALTH_SECONDS = 5  # no limit holds for /health, so it is worked out once for all who ask in this time
REQUEST_BURST_SECONDS = 20  # so much of a visitor's allowance may be used at once: a class behind one address opens the same page together
OLD_SYMBOL_DAYS = 3 * 365  # a list of holdings can carry a symbol that stopped trading this long ago
MAX_OUTSIDE_REQUESTS = 8  # charts and company news fetched for a visitor; a slow source must not take every thread
YAHOO_AT_ONCE, YAHOO_A_SECOND = 60, 0.5  # charts we ask Yahoo for, whoever wants them: 1,800 an hour. The rest come from our own files
YAHOO_EACH_AT_ONCE, YAHOO_EACH_A_SECOND = 20, 0.2  # and for one visitor
MAX_WAITING = 16  # of the 40 threads, those that may wait for such a source's first answer, whoever fetches it
ANALOGUES_PATH = DATA_DIR / "geo_analogues.json"  # written by `python -m stocksense event-study`
VALUATION_PATH = DATA_DIR / "valuation_context.json"  # written by `python -m stocksense valuation-context`
FINANCIALS_PATH = DATA_DIR / "financials.json"  # written by `python -m stocksense financials-export`
CHARTS_PATH = DATA_DIR / "charts.json"  # written daily by `python -m stocksense charts-export`
ALERTS_PATH = DATA_DIR / "alerts.json"  # written daily by `python -m stocksense alerts-export`
CALENDAR_PATH = DATA_DIR / "calendar.json"  # written daily by `python -m stocksense calendar-export`
HOLDERS_PATH = DATA_DIR / "holders.json"  # written by `python -m stocksense holders-export`
DIVIDENDS_PATH = DATA_DIR / "dividends.json"  # written by `python -m stocksense dividends-export`
OLD_SYMBOLS_PATH = DATA_DIR / "old_symbols.json"  # written daily by `python -m stocksense old-symbols-export`
SHARE_NAMES_PATH = DATA_DIR / "share_names.json"  # written daily by `python -m stocksense share-names-export`
SHARE_ACTIONS_PATH = DATA_DIR / "share_actions.json"  # written daily by `python -m stocksense share-actions-export`
TRADING_PATH = DATA_DIR / "trading.json"  # written daily by `python -m stocksense trading-export`
ETFS_PATH = DATA_DIR / "etfs.json"  # written daily by `python -m stocksense etf-export`
SME_PATH = DATA_DIR / "sme.json"  # written daily by `python -m stocksense sme-export`
BUSINESS_PATH = DATA_DIR / "business.json"  # written weekly by `python -m stocksense business-export`
CONCALLS_PATH = DATA_DIR / "concalls.json"  # written weekly by `python -m stocksense concalls-export`
THEMES_PATH = DATA_DIR / "themes.json"  # written weekly by `python -m stocksense themes-export`
INSOLVENCY_PATH = DATA_DIR / "insolvency.json"  # written daily by `python -m stocksense insolvency-export`
EXTRA_WATCH_PATH = DATA_DIR / "extra_watch.json"  # written daily by `python -m stocksense extra-watch-export`
EVENTS_PATH = DATA_DIR / "events.json"  # written daily by `python -m stocksense events-export`
IPO_PROSPECTUS_PATH = DATA_DIR / "ipo_prospectus.json"  # written by `python -m stocksense ingest-rhp`
IPO_PIPELINE_PATH = DATA_DIR / "ipo_pipeline.json"  # written daily by `python -m stocksense ipo-pipeline`
ECONOMY_PATH = DATA_DIR / "economy.json"  # written weekly by `python -m stocksense ingest-india-macro`
MF_PATH = DATA_DIR / "mf.json"  # written daily by `python -m stocksense mf-export`
SIP_HISTORY_PATH = DATA_DIR / "sip_history.json"  # written weekly by `python -m stocksense sip-history`
IPO_RECORD_PATH = DATA_DIR / "ipo_record.json"  # written daily by `python -m stocksense ipo-record`
CRASH_REPLAY_PATH = DATA_DIR / "crash_replay.json"  # written weekly by `python -m stocksense crash-replay`
# NSE's own list with ISINs (symbols.CACHE_FILE). It ships in the image, so it isn't a _PATH: those are published every night.
NSE_LIST = BACKEND_DIR / "_nse_symbols_cache.json"
SMALLER_CR = analytics.CAP_BANDS["small"][1]  # ₹ crore
BENCHMARKS_TTL_SECONDS = 5 * 60  # peer quartiles change only when fundamentals do

Range = Literal["1d", "5d", "1mo", "6mo", "1y", "5y"]
SortField = Literal["score", "market_cap", "change_pct", "pe", "roe", "de", "name"]
CapBand = Literal["large", "mid", "small"]
FundSort = Literal["return_1y", "return_3y", "return_5y", "rolling_3y_beat_pct", "volatility", "max_drawdown",
                   "age_years", "expense_ratio", "name"]


WITHHELD_NOTE = ("Not scored while the company is in insolvency. The score reads past profits and debts, and what happens to "
                 "the shares now depends on the lenders and the tribunal instead.")


def _stock_out(s: Stock, cases: dict | None = None, watch: dict | None = None) -> schemas.StockOut:
    """`cases` is insolvency.json: a company in insolvency carries its status and never a score. `watch` is
    extra_watch.json when it is recent."""
    case = ((cases or {}).get("companies") or {}).get(s.symbol)
    if case:
        case = {**case, "link": events_mod.full_link(case.get("link")), "quote": "" if insolvency_mod.letterhead(case["quote"]) else case["quote"]}
    return schemas.StockOut(**_scored(s, cases).to_dict(), one_off_gain=one_offs.summary(s), used_up=filed.used_up(s), sector_label=SECTOR_LABELS.get(s.sector, "Other"), insolvency=case,
                            watch=watch_mod.of(watch, s.symbol))


def _scored(s: Stock, cases: dict | None) -> Stock:
    return replace(s, score=None) if insolvency_mod.level_of(cases, s.symbol) == insolvency_mod.STOP else s


NO_PROMOTER_NOTE = ("Its filings show no promoter group: it is owned by institutions and the public, which is normal for "
                    "banks and widely held companies. The score still counts this figure for now.")
NOT_APPLICABLE_NOTE = ("Promoter holding isn't scored: the company has no promoter group (it is owned by institutions and "
                       "the public), so the other metrics carry its weight.")
NO_DEBT_RATIO_NOTE = ("Debt to equity isn't used: a bank or an insurer works with other people's money, so that figure says little "
                      "about it, and the other metrics carry its weight.")


def _no_promoter_group(holders: dict | None) -> bool:
    """The latest filed shareholding pattern shows no promoter group."""
    quarters = (holders or {}).get("quarters") or []
    return bool(quarters) and quarters[-1].get("promoter_pct") is not None and quarters[-1]["promoter_pct"] <= 0


def _names_of(labels: list[str]) -> str:
    return ", ".join(m if m.isupper() or m[:3].isupper() or m.startswith("P/E") else m[0].lower() + m[1:] for m in labels)


def _coverage_note(score: int | None, missing: list[str], not_applicable: list[str] | None = None, left_open: list[str] | None = None,
                   used_up: str | None = None) -> str | None:
    """Plain words for a score built on fewer than six metrics. `left_open`: figures out of it because of a one-off gain.
    `used_up`: the date of the balance sheet by which losses have used up the owners' money, so two figures can't exist."""
    if used_up:
        why = (f"Losses have used up the money its owners put in, by its balance sheet for {date.fromisoformat(used_up):%B %Y}, so its debt and its "
               "return can't be measured against that money. That is a warning in itself, and worse than a weak figure.")
        return f"{why} {'It has no score for that reason.' if score is None else 'The score is built without one or both of them, so read it with that in mind.'}"
    if left_open:
        it = "it" if len(left_open) == 1 else "them"
        why = f"Part of its profit may not come again, which makes {_names_of(left_open)} unclear"
        if score is None:
            return (f"{why}. Without {it} too few figures are left for a score" + (f" (also missing: {_names_of(missing)})." if missing else "."))
        rest = _coverage_note(score, missing, not_applicable)
        return f"{why}, so the score leaves {it} out." + (f" {rest}" if rest else "")
    left_aside = " ".join(note for label, note in ((GUIDE["de"]["label"], NO_DEBT_RATIO_NOTE), (GUIDE["promoter"]["label"], NOT_APPLICABLE_NOTE))
                          if label in (not_applicable or []))
    if not missing:
        return left_aside or None
    names = _names_of(missing)
    if score is None:
        return f"Not enough data to score this company (missing: {names})."
    total = 6 - len(not_applicable or [])
    text = (f"This score uses {total - len(missing)} of {total} measures: {names} isn't known, so the others carry "
            "its weight. Treat it as a rougher guide." if len(missing) == 1 else
            f"This score uses {total - len(missing)} of {total} measures (missing: {names}). The others carry their weight, "
            "so treat it as a rougher guide.")
    return f"{text} {left_aside}" if left_aside else text


def _now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def _verdict(score: int | None) -> str | None:
    if score is None:
        return None
    return "Strong" if score >= 65 else "Fair" if score >= 45 else "Weak"


_json_cache: dict[Path, tuple[float, dict]] = {}
_json_lock = threading.Lock()  # two visitors after a file changed shouldn't both read its 10 MB


def _load_json(path: Path) -> dict | None:
    """A published JSON file, re-read only when it changes on disk."""
    try:
        mtime = path.stat().st_mtime
    except FileNotFoundError:
        return None
    cached = _json_cache.get(path)
    if cached is None or cached[0] != mtime:
        with _json_lock:
            cached = _json_cache.get(path)
            if cached is None or cached[0] != mtime:
                try:
                    cached = _json_cache[path] = (mtime, json.loads(path.read_text(encoding="utf-8")))
                except (OSError, ValueError) as exc:  # being replaced this moment: the last one read stands
                    log.warning(f"{path.name} can't be read: {type(exc).__name__}")
    return cached[1] if cached else None


def load_analogues(path: Path = ANALOGUES_PATH) -> dict | None:
    """The published event study (backend/data/geo_analogues.json)."""
    return _load_json(path)


def load_valuation(path: Path = VALUATION_PATH) -> dict | None:
    """Sector valuations vs their history (backend/data/valuation_context.json)."""
    return _load_json(path)


def load_charts(path: Path = CHARTS_PATH) -> dict | None:
    """Daily and weekly closes from our own EOD history (backend/data/charts.json)."""
    return _load_json(path)


def eod_history(symbol: str, range_: str) -> list[tuple[int, float]]:
    """Closing prices from charts.json; Yahoo only for the intraday chart and symbols it lacks."""
    points = charts.points(load_charts(), symbol, range_)
    return points if points is not None else chart.history(symbol, range_)


def own_history(symbol: str, range_: str) -> list[tuple[int, float]]:
    """The same without Yahoo (stocksense/own_data.py): no intraday chart, and none for a symbol charts.json lacks."""
    return charts.points(own_data.quotes(load_charts()), symbol, range_) or []


def load_financials(path: Path = FINANCIALS_PATH) -> dict | None:
    """Company financials from filings (backend/data/financials.json)."""
    return _load_json(path)


def load_holders(path: Path = HOLDERS_PATH) -> dict | None:
    """Promoter holding over time and pledges (backend/data/holders.json)."""
    return _load_json(path)


def load_alerts(path: Path = ALERTS_PATH) -> dict | None:
    """Recent alerts for every company (backend/data/alerts.json)."""
    return _load_json(path)


def load_calendar(path: Path = CALENDAR_PATH) -> dict | None:
    """What is coming up: results, ex-dates, IPOs, RBI decisions (backend/data/calendar.json)."""
    return _load_json(path)


def load_share_actions(path: Path = SHARE_ACTIONS_PATH) -> dict | None:
    """What a holder received on each ex-date (backend/data/share_actions.json)."""
    return _load_json(path)


def load_share_names(path: Path = SHARE_NAMES_PATH) -> dict | None:
    """Earlier symbols, and the shares on the SME board (backend/data/share_names.json)."""
    return _load_json(path)


def load_old_symbols(path: Path = OLD_SYMBOLS_PATH) -> dict | None:
    """What renamed, split and merged companies became (backend/data/old_symbols.json)."""
    return _load_json(path)


def load_trading(path: Path = TRADING_PATH) -> dict | None:
    """Traded value, past moves, and how often shares rose by how much (backend/data/trading.json)."""
    return _load_json(path)


def load_sme(path: Path = SME_PATH) -> dict | None:
    """Lots, traded value, past moves and NSE's lists for shares on the SME board (backend/data/sme.json)."""
    return _load_json(path)


def load_etfs(path: Path = ETFS_PATH) -> dict | None:
    """ETFs on NSE: market price beside NAV, traded value and past stretches (backend/data/etfs.json)."""
    return _load_json(path)


def load_dividends(path: Path = DIVIDENDS_PATH) -> dict | None:
    """Dividends and capital actions (backend/data/dividends.json)."""
    return _load_json(path)


def load_economy(path: Path = ECONOMY_PATH) -> dict | None:
    """India's macro series at a glance (backend/data/economy.json)."""
    return _load_json(path)


def load_sip_history(path: Path = SIP_HISTORY_PATH) -> dict | None:
    """What monthly SIPs into NIFTY 50 returned from every start month (backend/data/sip_history.json)."""
    return _load_json(path)


def load_ipo_record(path: Path = IPO_RECORD_PATH) -> dict | None:
    """How past IPOs did, by board and by year (backend/data/ipo_record.json)."""
    return _load_json(path)


def load_crash_replay(path: Path = CRASH_REPLAY_PATH) -> dict | None:
    """Past market falls, step by step (backend/data/crash_replay.json)."""
    return _load_json(path)


def load_events(path: Path = EVENTS_PATH) -> dict | None:
    """Notable announcements and insider trades per company (backend/data/events.json)."""
    return _load_json(path)


def load_insolvency(path: Path = INSOLVENCY_PATH) -> dict | None:
    """Companies with an insolvency case of their own, each with the filing that says so (backend/data/insolvency.json)."""
    return _load_json(path)


def load_extra_watch(path: Path = EXTRA_WATCH_PATH) -> dict | None:
    """Shares on NSE's extra-watch lists (backend/data/extra_watch.json), however old: see extra_watch.current."""
    return _load_json(path)


def load_concalls(path: Path = CONCALLS_PATH) -> dict | None:
    """Each company's latest earnings call, quoted: results, guidance, changes (backend/data/concalls.json)."""
    return _load_json(path)


def load_business(path: Path = BUSINESS_PATH) -> dict | None:
    """What each company does and where its sales come from, quoted from its filings (backend/data/business.json)."""
    return _load_json(path)


def load_themes(path: Path = THEMES_PATH) -> dict | None:
    """Companies by theme, each with its own filing as evidence (backend/data/themes.json)."""
    return _load_json(path)


def load_ipo_prospectus(path: Path = IPO_PROSPECTUS_PATH) -> dict | None:
    """Each mainboard IPO's prospectus flags and SEBI link (backend/data/ipo_prospectus.json)."""
    return _load_json(path)


def load_ipo_pipeline(path: Path = IPO_PIPELINE_PATH) -> dict | None:
    """RHPs filed with SEBI in recent weeks, scanned (backend/data/ipo_pipeline.json)."""
    return _load_json(path)


def load_mf(path: Path = MF_PATH) -> dict | None:
    """Direct-plan growth funds: returns, risk, category medians, weekly NAVs (backend/data/mf.json)."""
    return _load_json(path)


def load_delayed(name: str) -> dict | None:
    """A file of backend/data/delayed/, if its prices are at least 30 days old. None means no prices: never look elsewhere."""
    doc = _load_json(late_mod.OUTPUT / name)
    return doc if late_mod.old_enough(doc) else None


def load_isins(path: Path = NSE_LIST) -> dict[str, str]:
    """{symbol: ISIN} from NSE's list of companies, which ships with the code: it isn't one of the nightly data files."""
    return {row["symbol"]: row["isin"] for row in _load_json(path) or [] if row.get("isin")}


def _file_dates(delayed: bool = False) -> dict[str, str | None]:
    """The day each data file runs to."""
    return {name: published.date_of(_load_json(DATA_DIR / name)) for name in published.FILES
            if not (delayed and name in late_mod.PRICED)} | (
        {f"{late_mod.FOLDER}/{late_mod.PRICES}": published.date_of(load_delayed(late_mod.PRICES))} if delayed else {})


def _warm(app: FastAPI) -> None:
    state = app.state
    for load in (state.market.stocks, state.insolvency, state.events, state.holders, state.financials, state.dividends,
                 state.mutual_funds, state.trading, state.charts, state.warm_news):
        try:
            load()
        except Exception as exc:  # noqa: BLE001 — warming is best-effort; requests will retry the load
            log.warning(f"Not ready at the start: {type(exc).__name__}: {exc}")


def create_app(
    market: MarketData | None = None,
    headlines: Callable[[], list[news.Headline]] | None = None,
    history: Callable[[str, str], list[tuple[int, float]]] | None = None,
    nse=nse_ipo,
    analogues: Callable[[], dict | None] | None = None,
    valuation: Callable[[], dict | None] | None = None,
    financials: Callable[[], dict | None] | None = None,
    holders: Callable[[], dict | None] | None = None,
    dividends: Callable[[], dict | None] | None = None,
    share_actions: Callable[[], dict | None] | None = None,
    share_names: Callable[[], dict | None] | None = None,
    old_symbols: Callable[[], dict | None] | None = None,
    company_headlines: Callable[[str], list[news.Headline]] | None = None,
    alerts: Callable[[], dict | None] | None = None,
    events: Callable[[], dict | None] | None = None,
    calendar: Callable[[], dict | None] | None = None,
    economy: Callable[[], dict | None] | None = None,
    ipo_prospectus: Callable[[], dict | None] | None = None,
    ipo_pipeline: Callable[[], dict | None] | None = None,
    ipo_record: Callable[[], dict | None] | None = None,
    concalls: Callable[[], dict | None] | None = None,
    business: Callable[[], dict | None] | None = None,
    mutual_funds: Callable[[], dict | None] | None = None,
    sip_history: Callable[[], dict | None] | None = None,
    crash_replay: Callable[[], dict | None] | None = None,
    themes: Callable[[], dict | None] | None = None,
    insolvency: Callable[[], dict | None] | None = None,
    trading: Callable[[], dict | None] | None = None,
    sme: Callable[[], dict | None] | None = None,
    etfs: Callable[[], dict | None] | None = None,
    extra_watch: Callable[[], dict | None] | None = None,
    isins: Callable[[], dict[str, str]] | None = None,
    delayed: bool | None = None,
    requests_per_second: float | None = None,
    edge_keys: tuple[str, ...] | None = None,
) -> FastAPI:
    """`delayed`: only prices at least 30 days old (stocksense/delayed.py). By default, what STOCKSENSE_DELAYED_PRICES says.
    `requests_per_second` and `edge_keys`: see RequestLimits and OnlyOurCdn in edge.py, and the settings of the same names."""
    late = get_settings().delayed_prices if delayed is None else delayed

    def priced(name: str, given: Callable, load: Callable) -> Callable:
        """The reader of a file with prices in it: the 30-day-old one when that is switched on, and then no other."""
        assert name in late_mod.PRICED
        return (lambda: load_delayed(name)) if late else given or load

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        # Load the ~2,600 stocks in the background so the first visitor doesn't wait ~3 s.
        threading.Thread(target=_warm, args=(app,), daemon=True).start()
        stop = threading.Event()
        if get_settings().data_url:
            threading.Thread(target=published.keep_current, args=(get_settings().data_url, stop), kwargs={"changed": app.state.market.files_changed}, daemon=True).start()
        yield
        stop.set()

    app = FastAPI(
        lifespan=lifespan,
        title="StockSense API",
        version="1.0.0",
        description=(
            "Read-only market data for NSE stocks, StockSense scores, news-driven sector "
            "exposure and a prospectus risk scanner. For learning, not investment advice."
        ),
    )
    # The last one added is the first to see a request.
    app.add_middleware(UploadLimits, max_bytes=MAX_UPLOAD_BYTES + 64 * 1024)  # the form around the file adds a little
    app.add_middleware(
        CORSMiddleware,
        allow_origins=list(get_settings().api_cors_origins),
        allow_methods=["GET", "POST"],
        allow_headers=["*"],
    )
    app.add_middleware(CacheHeaders, late=late, brief=lambda: getattr(app.state.market, "standing_in", False))
    if late:
        app.add_middleware(late_mod.PricesAsOf, as_of=lambda: app.state.market.prices_as_of())
    # Lists of companies and dates shrink to about a sixth: seconds saved on a slow phone connection.
    app.add_middleware(GZipMiddleware, minimum_size=1000, compresslevel=5)
    each = get_settings().requests_per_second if requests_per_second is None else requests_per_second
    if each:
        app.add_middleware(RequestLimits, per_second=each, burst=each * REQUEST_BURST_SECONDS)
    keys = get_settings().edge_keys if edge_keys is None else edge_keys
    if keys:
        OnlyOurCdn(app, keys)  # a key that can't be one is told now, and not at the first request
        app.add_middleware(OnlyOurCdn, keys=keys)
    app.state.market = market or (DelayedMarket(prices=lambda: load_delayed(late_mod.PRICES)) if late else MarketData())
    if late and not isinstance(app.state.market, DelayedMarket):
        raise TypeError("With delayed prices on, the market has to be a DelayedMarket.")
    app.state.headlines = headlines or news.fetch_headlines
    app.state.company_headlines = company_headlines or news.fetch_company_headlines
    app.state.alerts = priced("alerts.json", alerts, load_alerts)
    app.state.charts = priced("charts.json", None, load_charts)
    app.state.calendar = calendar or load_calendar
    no_yahoo = getattr(app.state.market, "no_yahoo", False)
    # Yahoo's charts run to this minute, so with delayed prices on they are never asked for
    app.state.history = (lambda symbol, range_: charts.points(app.state.charts(), symbol, range_) or []) if late else own_history if no_yahoo else history or eod_history
    # What our own files can answer needs no turn in the queue for other sites, however many people ask (stock_history)
    app.state.own_history = app.state.history if late or no_yahoo else (lambda s, r: None) if history else (lambda s, r: charts.points(load_charts(), s, r))
    app.state.cache = TTLCache()
    app.state.nse = nse
    study = priced("geo_analogues.json", analogues, load_analogues)
    app.state.analogues = (lambda: own_data.analogues(study())) if no_yahoo else study
    app.state.valuation = priced("valuation_context.json", valuation, load_valuation)
    app.state.financials = priced("financials.json", financials, load_financials)
    app.state.holders = holders or load_holders
    app.state.dividends = priced("dividends.json", dividends, load_dividends)
    app.state.share_actions = share_actions or load_share_actions
    app.state.share_names = share_names or load_share_names
    app.state.old_symbols = old_symbols or load_old_symbols
    app.state.events = priced("events.json", events, load_events)
    app.state.economy = economy or load_economy
    app.state.ipo_prospectus = ipo_prospectus or load_ipo_prospectus
    app.state.ipo_pipeline = priced("ipo_pipeline.json", ipo_pipeline, load_ipo_pipeline)
    app.state.ipo_record = priced("ipo_record.json", ipo_record, load_ipo_record)
    app.state.concalls = concalls or load_concalls
    app.state.business = business or load_business
    app.state.mutual_funds = mutual_funds or load_mf
    app.state.sip_history = priced("sip_history.json", sip_history, load_sip_history)
    app.state.crash_replay = priced("crash_replay.json", crash_replay, load_crash_replay)
    app.state.themes = themes or load_themes
    app.state.insolvency = insolvency or load_insolvency
    app.state.trading = priced("trading.json", trading, load_trading)
    app.state.sme = priced("sme.json", sme, load_sme)
    app.state.etfs = priced("etfs.json", etfs, load_etfs)
    app.state.extra_watch = extra_watch or load_extra_watch
    app.state.isins = isins or load_isins
    app.state.health = (0.0, None)
    app.state.scan_slots = threading.BoundedSemaphore(MAX_CONCURRENT_SCANS)
    app.state.outside = threading.BoundedSemaphore(MAX_OUTSIDE_REQUESTS)
    app.state.yahoo = Allowance(YAHOO_AT_ONCE, YAHOO_A_SECOND)
    app.state.yahoo_each = Allowance(YAHOO_EACH_AT_ONCE, YAHOO_EACH_A_SECOND)
    app.state.waiting = threading.BoundedSemaphore(MAX_WAITING)

    def from_outside(load: Callable[[], list]) -> Callable[[], list]:
        """A load from someone else's site, for a visitor who is waiting: only a few of them at once."""
        def run():
            if not app.state.outside.acquire(timeout=1):
                raise TimeoutError("too many requests to other sites at once")
            try:
                return load()
            finally:
                app.state.outside.release()
        return run

    def kept(key: str, ttl: float, load: Callable):
        """A value that comes from someone else's site. Until there is one, only a few may wait for it; the rest get a TimeoutError
        soon, so that a slow source can't hold the threads everybody else needs."""
        cache = app.state.cache
        if cache.has(key):
            return cache.get(key, ttl, load)
        if not app.state.waiting.acquire(timeout=0.2):  # most first answers take milliseconds
            raise TimeoutError("too many are waiting for other sites")
        try:
            return cache.get(key, ttl, load)
        finally:
            app.state.waiting.release()

    def some(found: list) -> list:
        """The sources answer a failure with an empty list. Raising lets the cache keep what it had and try again soon."""
        if not found:
            raise LookupError("nothing came back")
        return found

    def track_record(rule: str) -> str | None:
        """How past IPOs with this flag did after listing. A study of prices, so with delayed prices on it must be old enough."""
        return rhp.track_record(rule, (load_delayed("rhp_evidence.json") or {}) if late else None)

    def market_of(request: Request) -> MarketData:
        return request.app.state.market

    def out(request: Request, s: Stock) -> schemas.StockOut:
        return _stock_out(s, request.app.state.insolvency(), watch_mod.current(request.app.state.extra_watch()))

    def with_known(request: Request, rows: list[dict]) -> list[dict]:
        """Says which companies have a page here, so that nothing links to one that doesn't."""
        return [{**r, "known": bool(r.get("symbol")) and market_of(request).stock(r["symbol"]) is not None} for r in rows]

    def _names(stocks: dict[str, Stock]) -> dict[str, str]:
        return {symbol: s.name for symbol, s in stocks.items()}

    def scored(request: Request, stocks: list[Stock]) -> list[Stock]:
        """The same companies with the scores of those in insolvency withheld, so none ranks or passes on one."""
        cases = request.app.state.insolvency()
        return [_scored(s, cases) for s in stocks]

    def whole_market(m: MarketData) -> None:
        """Before saying that a company doesn't exist, or that these are all there are. The site and search engines keep that for long."""
        if m.standing_in:
            raise HTTPException(503, "The list of companies can't be read right now. Try again in a minute.")

    # ── health ──────────────────────────────────────────────────────────────

    @app.get("/health", response_model=schemas.Health, tags=["meta"])
    def health(request: Request):
        """For an uptime monitor: `degraded` while the database can't be read or a data file hasn't been rewritten in time."""
        now, (told, answer) = time.monotonic(), request.app.state.health
        if answer is None or now - told >= HEALTH_SECONDS:
            answer = how_we_are(request)
            request.app.state.health = (now, answer)
        return answer

    def how_we_are(request: Request) -> schemas.Health:
        m = market_of(request)
        stocks = m.stocks()
        quotes = m.quotes()
        files = _file_dates(late)
        old = published.too_old(files, date.today(), late)
        updated = max((q.updated_at for q in quotes.values() if q.updated_at), default=None)
        return schemas.Health(
            status="ok" if m.healthy and not old else "degraded",
            data_source=m.serving,
            stocks=len(stocks),
            stale=sum(1 for s in stocks if s.stale),
            scored=sum(1 for s in stocks if s.score is not None and not s.stale),
            prices_updated_at=updated,
            files=files,
            old_files=old,
            no_yahoo=no_yahoo,
        )

    # ── market ──────────────────────────────────────────────────────────────

    @app.get("/market/indices", response_model=list[schemas.IndexQuote], tags=["market"])
    def indices(request: Request):
        return market_of(request).indices()

    @app.get("/market/overview", response_model=schemas.Overview, tags=["market"])
    def overview(request: Request, movers: int = Query(5, ge=1, le=20), top: int = Query(8, ge=1, le=30)):
        m = market_of(request)
        stocks = m.fresh_stocks()
        moves = analytics.movers(stocks, movers)
        return schemas.Overview(
            indices=m.indices(),
            breadth=analytics.breadth(stocks),
            sectors=analytics.sector_moves(stocks),
            movers=schemas.Movers(
                gainers=[out(request, s) for s in moves["gainers"]],
                losers=[out(request, s) for s in moves["losers"]],
            ),
            top_scored=[out(request, s) for s in analytics.top_scored(scored(request, stocks), top)],
        )

    @app.get("/sectors", tags=["market"])
    def sectors(request: Request):
        """Sector codes with labels and how many stocks each has — for filter dropdowns."""
        counts: dict[str, int] = {}
        for s in market_of(request).fresh_stocks():
            counts[s.sector] = counts.get(s.sector, 0) + 1
        return [
            {"code": code, "label": label, "stocks": counts.get(code, 0)}
            for code, label in sorted(SECTOR_LABELS.items(), key=lambda kv: kv[1])
            if code != "general"
        ]

    @app.get("/addresses", response_model=schemas.Addresses, tags=["meta"])
    def addresses(request: Request):
        """
        Everything that has a page of its own on the site, for its sitemap: every company, fund, ETF and theme covered, in no order of merit.
        `enough` is false where a page would have too little to say: a company that no longer trades or has no year of filed results, a fund younger
        than three years, an ETF younger than one. The site leaves those out of search engines.
        """
        results = (request.app.state.financials() or {}).get("companies") or {}
        stocks = sorted(market_of(request).stocks(), key=lambda s: s.symbol)
        whole_market(market_of(request))
        return {
            "companies": [{"symbol": s.symbol, "enough": s.symbol in results and not s.stale} for s in stocks],
            "funds": [{"code": f["code"], "name": f["name"], "enough": f.get("return_3y") is not None}
                      for f in sorted((request.app.state.mutual_funds() or {}).get("funds", []), key=lambda f: f["code"])],
            "themes": [t["id"] for t in (request.app.state.themes() or {}).get("themes", [])],
            "etfs": [{"symbol": e["symbol"], "was": e["was"], "enough": etf_mod.enough(e)} for e in (request.app.state.etfs() or {}).get("etfs", [])],
        }

    # ── stocks ──────────────────────────────────────────────────────────────

    @app.get("/stocks", response_model=schemas.ScreenPage, tags=["stocks"])
    def screen(
        request: Request,
        sector: str | None = Query(None, description="Sector code from /sectors"),
        cap: CapBand | None = None,
        min_cap: float | None = Query(None, ge=0, description="Market value of at least this much, ₹ crore"),
        min_score: float | None = Query(None, ge=0, le=100),
        max_pe: float | None = Query(None, gt=0),
        min_roe: float | None = None,
        max_de: float | None = Query(None, ge=0),
        sort: SortField = "score",
        order: Literal["asc", "desc"] | None = Query(None, description="Defaults to the natural order for `sort`"),
        page: int = Query(1, ge=1),
        page_size: int = Query(50, ge=1, le=200),
        symbols: str | None = Query(None, description="Only these comma-separated symbols (a watchlist), up to 100"),
        insiders: Literal["buying"] | None = Query(None, description="buying: promoters and directors bought more than "
                                                   "they sold on the market (the year to the end of NSE's feed)"),
        red_flags: Literal["none"] | None = Query(None, description="none: no red-flag filings in the past year"),
        funds: Literal["buying"] | None = Query(None, description="buying: foreign investors or mutual funds raised "
                                                "their stake by a point or more over the past year"),
        pledges: Literal["none", "rising"] | None = Query(
            None, description="none: promoters have pledged none of their stake (or there's no promoter group); "
                              "rising: promoters pledged or tied up 5+ points more of their stake over the past year"),
        watch: Literal["none"] | None = Query(None, description="none: leave out shares on one of NSE's extra-watch lists. Without a "
                                              "recent list (`watch_as_of` is null) nothing is left out"),
        ideas: bool = Query(False, description="true: for lists that suggest companies. Leaves out those in insolvency or with an open case, shares under extra "
                                               "watch, and those new to NSE, without a profit we can vouch for, with overdue results, largely pledged or "
                                               "little traded. Ignored with `symbols`"),
    ):
        """The screener: every NSE stock passing the filters, sorted and paginated."""
        filters = analytics.ScreenFilters(
            sector=sector, cap=cap, min_cap=min_cap, min_score=min_score, max_pe=max_pe, min_roe=min_roe, max_de=max_de,
            sort=sort, descending=None if order is None else order == "desc",
        )
        stocks = market_of(request).fresh_stocks()
        if ideas:
            cases = request.app.state.insolvency()
            stocks = [st for st in stocks if insolvency_mod.level_of(cases, st.symbol) not in (insolvency_mod.STOP, insolvency_mod.CAUTION)]
        if symbols:
            wanted = {x.strip().upper() for x in symbols.split(",") if x.strip()}
            if len(wanted) > 100:
                raise HTTPException(422, "Ask for at most 100 symbols at a time.")
            stocks = [st for st in market_of(request).stocks() if st.symbol in wanted]
        if insiders or red_flags:
            companies = (request.app.state.events() or {}).get("companies") or {}
            if insiders == "buying":
                stocks = [st for st in stocks if events_mod.insiders_buying(companies.get(st.symbol))]
            if red_flags == "none":
                stocks = [st for st in stocks if not events_mod.red_flags(companies.get(st.symbol))]
        if funds or pledges:
            owners = (request.app.state.holders() or {}).get("companies") or {}
            if funds == "buying":
                stocks = [st for st in stocks if own.funds_buying(owners.get(st.symbol))]
            if pledges == "none":
                stocks = [st for st in stocks if own.pledged_now(owners.get(st.symbol)) == 0]
            if pledges == "rising":
                stocks = [st for st in stocks if own.pledges_rising(owners.get(st.symbol))]
        rows = analytics.screen(scored(request, stocks), filters)
        lists = watch_mod.current(request.app.state.extra_watch())
        left_out = []
        if watch == "none" or (ideas and not symbols):
            left_out = [st for st in rows if watch_mod.watched(lists, st.symbol)] if ideas and page == 1 else []
            rows = [st for st in rows if not watch_mod.watched(lists, st.symbol)]
        facts = lambda s: None  # noqa: E731
        if ideas and not symbols:
            trading, owners, today = request.app.state.trading(), request.app.state.holders(), datetime.now(timezone.utc).date()
            rows, left_out = ([st for st in some if ideas_mod.why_not(st, trading, owners, today) is None] for some in (rows, left_out))
            facts = lambda s: schemas.IdeaFacts(**ideas_mod.facts(s.symbol, trading, owners))  # noqa: E731
        start = (page - 1) * page_size
        return schemas.ScreenPage(
            total=len(rows), page=page, page_size=page_size,
            results=[out(request, s).model_copy(update={"idea": facts(s)}) for s in rows[start : start + page_size]],
            watch_as_of=lists["as_of"] if lists else None, left_out=[out(request, s) for s in left_out[:page_size]],
        )

    @app.get("/stocks/search", response_model=list[schemas.StockOut], tags=["stocks"])
    def search(request: Request, q: str = Query(..., min_length=1, max_length=40), limit: int = Query(8, ge=1, le=25)):
        """An earlier symbol or name leads to what the company became: `was` says which. One we can't follow is still found itself."""
        stocks = {s.symbol: s for s in market_of(request).stocks()}
        names, doc = _names(stocks), request.app.state.old_symbols()
        gone = {b["symbol"]: b for b in old_symbols_mod.followed(doc, names)}
        asked, wanted = q.strip().upper(), old_symbols_mod.plain(q)
        exact = [b for s, b in gone.items() if s == asked or (wanted and wanted == old_symbols_mod.plain(b["name"]))]
        found: dict[str, schemas.StockOut] = {}
        for b in exact + [gone.get(s.symbol) or s for s in analytics.search(list(stocks.values()), q, limit)]:
            if isinstance(b, dict):
                for i in (i for i in b["into"] if i["page"]):
                    found.setdefault(i["symbol"], out(request, stocks[i["symbol"]]).model_copy(update={"was": schemas.Was(symbol=b["symbol"], what=b["what"])}))
            else:
                found.setdefault(b.symbol, out(request, b))
        return list(found.values())[:limit]

    @app.get("/directory", response_model=schemas.Directory, tags=["stocks"])
    def directory(request: Request):
        """
        Every company and fund StockSense covers, by name, symbol or code, and ISIN. A page that reads someone's own file
        looks things up in this whole list in the browser, so it never has to send what the file holds.
        """
        isins = request.app.state.isins()
        funds = (request.app.state.mutual_funds() or {}).get("funds", [])
        stocks, doc = {s.symbol: s for s in market_of(request).stocks()}, request.app.state.old_symbols()
        names, since = _names(stocks), (date.today() - timedelta(days=OLD_SYMBOL_DAYS)).isoformat()
        old = [old_symbols_mod.became(doc, s, names) for s, e in (doc or {}).get("symbols", {}).items() if (e["last"] or "") >= since or s in stocks]
        gone = {b["symbol"] for b in old}
        return {
            "companies": [{"symbol": s.symbol, "name": s.name, "isin": isins.get(s.symbol)} for s in stocks.values() if s.symbol not in gone],
            "old": old,
            "funds": [{"code": f["code"], "name": f["name"], "isin": f.get("isin"), "regular": bool(f.get("regular")),
                       "regular_isin": (f.get("regular") or {}).get("isin")} for f in funds],
            "etfs": [{k: e[k] for k in ("symbol", "name", "isin", "was")} for e in (request.app.state.etfs() or {}).get("etfs", [])],
        }

    @app.get("/stocks/names", response_model=schemas.ShareNames, tags=["stocks"])
    def share_names(request: Request):
        """
        Every covered company's symbol and name, the largest first, with earlier symbols and the shares on NSE's SME board.
        The same answer for everybody: "Check a tip" searches it in the browser, so a pasted message is never sent.
        """
        doc = request.app.state.share_names() or {"was": {}, "sme": []}
        stocks = {st.symbol: st for st in market_of(request).stocks()}
        was = {old: new for old, new in doc["was"].items() if new in stocks}
        names, ends = _names(stocks), request.app.state.old_symbols()
        old = [b for b in old_symbols_mod.followed(ends, names) if b["what"] == "merged" or len(b["into"]) > 1]
        gone = {b["symbol"] for b in old}
        rows = sorted((st for st in stocks.values() if st.symbol not in was and st.symbol not in gone), key=lambda st: -(st.market_cap or 0))
        return {"names": [(st.symbol, st.name) for st in rows], "was": was, "old": old,
                "sme": [(s, n) for s, n in doc["sme"] if s not in stocks],
                "etfs": [(e["symbol"], e["name"], e["was"]) for e in (request.app.state.etfs() or {}).get("etfs", [])]}

    @app.get("/stocks/work", response_model=schemas.Work, tags=["stocks"])
    def stocks_by_work(request: Request):
        """
        Every covered company's own words on what it does, with the share of sales where a filing gives one, or failing those the kind of
        business we hold for it: its size, how much of it is traded, and NSE's lists beside them. The browser searches it, so what someone looks for is never sent.
        """
        doc = request.app.state.business()
        if not doc:
            raise HTTPException(503, "What companies do isn't available right now.")
        whole_market(market_of(request))
        told, traded = work_mod.told_by(request.app.state.themes()), (request.app.state.trading() or {}).get("companies") or {}
        cases, lists = request.app.state.insolvency(), watch_mod.current(request.app.state.extra_watch())
        sources: dict[str, int] = {}
        rows = []
        for s in sorted(market_of(request).fresh_stocks(), key=lambda s: s.symbol):
            lines = [(kind, text, share, sources.setdefault(source, len(sources)), link)
                     for kind, text, share, source, link in work_mod.says(s.symbol, doc["companies"].get(s.symbol), (doc.get("more") or {}).get(s.symbol), told.get(s.symbol, []), s.industry)]
            case = ((cases or {}).get("companies") or {}).get(s.symbol)
            typical = traded.get(s.symbol, {}).get("typical")
            rows.append({"symbol": s.symbol, "name": s.name, "cap": None if s.market_cap is None else round(s.market_cap),
                         "typical": None if typical is None else round(typical), "price": s.price, "says": lines,
                         "watch": watch_mod.of(lists, s.symbol) if watch_mod.watched(lists, s.symbol) else None,
                         "insolvency": {**case, "link": events_mod.full_link(case.get("link"))} if case else None})
        return {"generated_at": doc.get("generated_at"), "watch_as_of": lists["as_of"] if lists else None, "sources": list(sources), "companies": rows}

    @app.get("/stocks/sme/{symbol}", response_model=schemas.SmeShare, tags=["stocks"])
    def sme_share(request: Request, symbol: str):
        """
        A share on NSE's board for small and medium companies, which isn't covered: its lot, how much of it is traded, how far
        it moved, and NSE's extra-watch lists. No score and no results. 404 for any other share, those only on BSE included.
        """
        if market_of(request).stock(symbol):
            raise HTTPException(404, f"{symbol.upper()} is on the main board")
        found = sme_mod.of(request.app.state.sme(), symbol, dict((request.app.state.share_names() or {}).get("sme") or []))
        if found is None:
            raise HTTPException(404, f"No SME share {symbol.upper()} on NSE")
        return found

    @app.get("/stocks/actions", response_model=schemas.ShareActions, tags=["stocks"])
    def share_actions_since(request: Request, symbols: str = Query(..., min_length=1, max_length=2000, description="Comma separated"),
                            since: date | None = Query(None, description="Ex-dates from this day on")):
        """
        What each share held became or received on its ex-dates: splits, bonuses and dividends, and
        rights or demergers, which have no simple figure. Practice portfolios apply them.
        """
        doc = request.app.state.share_actions()
        if doc is None:
            raise HTTPException(503, "Splits and bonuses aren't available right now.")
        start = max(since.isoformat() if since else "", doc["since"])
        wanted = list(dict.fromkeys(s.strip().upper() for s in symbols.split(",") if s.strip()))[:100]
        return {"as_of": doc["as_of"], "since": start,
                "symbols": {s: [a for a in doc["symbols"].get(s, []) if a["ex_date"] >= start] for s in wanted}}

    def _benchmarks(request: Request) -> benchmarks.Benchmarks:
        return request.app.state.cache.get("benchmarks", BENCHMARKS_TTL_SECONDS,
                                           lambda: benchmarks.build(market_of(request).fresh_stocks()))

    @app.get("/learn/metrics", response_model=schemas.LearnMetrics, tags=["learn"])
    def learn_metrics(request: Request, sector: str = Query("general", description="Sector code from /sectors, e.g. it, bank, fmcg")):
        """
        How to read a company in this sector: each metric's meaning, its weight in the
        score, the score's healthy range, what's typical among the sector's companies,
        how a company's stage changes the reading, and whether the sector itself is
        cheap or expensive today versus its own history. Teaching, not advice.
        """
        code = sector.lower()
        peer = _benchmarks(request)
        return schemas.LearnMetrics(
            sector=code,
            sector_label=SECTOR_LABELS.get(code, "All companies"),
            market_note=valuation_mod.sector_note(code, request.app.state.valuation()),
            stages={k: v for k, v in benchmarks.STAGE_TEXT.items() if v},
            metrics=[
                schemas.MetricGuide(
                    metric=m, label=GUIDE[m]["label"], measures=GUIDE[m]["measures"],
                    higher_is_better=GUIDE[m]["higher_is_better"], weight=WEIGHTS[m],
                    healthy_range=(r := healthy_range(m, code)) and r["text"], yardstick=yardstick(m, code),
                    peers=_typical(m, code, peer),
                    watch_for=GUIDE[m].get("watch_for"),
                )
                for m in WEIGHTS
            ],
        )

    @app.get("/learn/metrics/{metric}", response_model=schemas.UsualMetric, tags=["learn"])
    def learn_metric(request: Request, metric: Literal["pe", "roe", "de", "margin", "promoter", "cagr"]):
        """
        What is usual for one metric, in the whole market and in each kind of business: for the metric's own page.
        Only the P/E comes from share prices. The others are filed figures, so the site may keep them in its pages.
        """
        filed_in = "promoters.json" if metric == "promoter" else "earnings.json"
        return {**benchmarks.usual(metric, market_of(request).fresh_stocks(), _benchmarks(request)),
                "read_on": published.date_of(_load_json(DATA_DIR / filed_in))}

    @app.get("/learn/sip-history", response_model=schemas.SipHistory, tags=["learn"])
    def learn_sip_history(request: Request):
        """
        What a fixed monthly SIP into NIFTY 50 actually returned, for every start month since 2012 and
        holding periods of 3, 5, 7 and 10 years: the spread of yearly returns (XIRR), the worst and best
        start months, how often it beat a 7% fixed deposit and how often it lost money. The price index,
        so dividends are left out. History, not a forecast.
        """
        doc = request.app.state.sip_history()
        if not doc:
            return {"as_of": None, "periods": []}
        return doc

    @app.get("/learn/crashes", response_model=schemas.CrashReplay, tags=["learn"])
    def learn_crashes(request: Request):
        """
        Real market falls cut into steps: the index's close at each, and what could have been known that
        day (down days, the worst day, how nervous the market was, how long since it was this low). Then
        the deepest fall, when the old high was passed again, and the path after the end. Price indices,
        so dividends are left out. History, not a forecast.
        """
        return request.app.state.crash_replay() or {"as_of": None, "episodes": []}

    def _typical(metric: str, sector: str, peer: benchmarks.Benchmarks) -> dict | None:
        """The sector's typical range for a metric, without ranking any company."""
        bench = benchmarks.benchmark_for(peer, sector, metric)
        if bench is None:
            return None
        ctx = benchmarks.peer_context(metric, bench.quantile(0.5), sector, peer)
        return {**ctx, "better_than_pct": None, "standing": None,
                "text": f"Typical for {ctx['group']}: {ctx['typical_range']} (median of {ctx['peers']})."}

    def _financials_of(request: Request, symbol: str) -> dict | None:
        return ((request.app.state.financials() or {}).get("companies") or {}).get(symbol.upper())

    def _dividends_of(request: Request, symbol: str) -> dict | None:
        return ((request.app.state.dividends() or {}).get("companies") or {}).get(symbol.upper())

    @app.get("/stocks/{symbol}/dividends", response_model=schemas.Dividends, tags=["stocks"])
    def stock_dividends(request: Request, symbol: str):
        """Dividend per share by fiscal year, the last 12 months, the paying streak, and recent splits/bonuses."""
        entry = _dividends_of(request, symbol)
        if entry is None:
            raise HTTPException(404, f"No corporate actions for {symbol.upper()}")
        stock = market_of(request).stock(symbol)
        then = (stock.dividend_yield, valuation_mod.day_words(stock.price_at[:10])) if late and stock and stock.price_at else (None, "")
        return {"symbol": symbol.upper(), "source": request.app.state.dividends()["source"], **entry,
                "note": dividends_mod.note(entry, stock.price if stock else None, then if late else None,
                                         split_up=stock.split_up if stock and filed.in_a_year(stock.split_up, date.today()) else None)}

    @app.get("/stocks/{symbol}/trading", response_model=schemas.Trading, tags=["stocks"])
    def stock_trading(request: Request, symbol: str):
        """How much of the share is traded in rupees, how far it moved beside the market, its worst fall, and how often
        shares traded about as much rose by a given amount in a given time, counting those later delisted."""
        entry = trading_mod.for_company(request.app.state.trading(), symbol)
        if entry is None:
            raise HTTPException(404, f"No recent trading for {symbol.upper()}")
        return entry

    def _holders_of(request: Request, symbol: str) -> dict | None:
        return ((request.app.state.holders() or {}).get("companies") or {}).get(symbol.upper())

    @app.get("/stocks/{symbol}/holders", response_model=schemas.Holders, tags=["stocks"])
    def stock_holders(request: Request, symbol: str):
        """Promoter holding by quarter and the promoters' pledges, from shareholding filings."""
        entry = _holders_of(request, symbol)
        if entry is None:
            raise HTTPException(404, f"No shareholding filings for {symbol.upper()} yet")
        return {"symbol": symbol.upper(), "source": request.app.state.holders()["source"], **entry,
                "pledge": own.newest_pledge(entry), "trend_note": own.trend_note(entry), "pledge_warning": own.pledge_warning(entry),
                "institutions_note": own.institutions_note(entry), "pledge_note": own.pledge_note(entry)}

    def _events_of(request: Request, symbol: str) -> dict | None:
        return ((request.app.state.events() or {}).get("companies") or {}).get(symbol.upper())

    def _concall_of(request: Request, symbol: str) -> dict | None:
        return ((request.app.state.concalls() or {}).get("companies") or {}).get(symbol.upper())

    @app.get("/stocks/{symbol}/concall", response_model=schemas.Concall, tags=["stocks"])
    def stock_concall(request: Request, symbol: str):
        """The company's latest earnings call in its own words: results it reported, figures it expects, and
        how that guidance moved since the call before. Every line is a quote with the transcript's page."""
        entry = _concall_of(request, symbol)
        if entry is None:
            raise HTTPException(404, f"No earnings-call transcript for {symbol.upper()} yet")
        return {"symbol": symbol.upper(), "source_note": request.app.state.concalls().get("source", ""), **concalls_mod.lettered(entry)}

    def _business_of(request: Request, symbol: str) -> dict | None:
        return ((request.app.state.business() or {}).get("companies") or {}).get(symbol.upper())

    @app.get("/stocks/{symbol}/business", response_model=schemas.Business, tags=["stocks"])
    def stock_business(request: Request, symbol: str):
        """What the company does, who buys, where its sales come from and what it calls a risk: quotes and figures
        from its own filings, each with its date and link."""
        entry = _business_of(request, symbol)
        if entry is None:
            raise HTTPException(404, f"Nothing reliable in the filings we read for {symbol.upper()}")
        about = business_mod.unpack(entry)
        if about.get("sales") and symbol.upper() in work_mod.BY_CUSTOMER and about["sales"]["by"] != "region":
            about["sales"] = {**about["sales"], "by": "customer"}
        return {"symbol": symbol.upper(), "source_note": request.app.state.business().get("source", ""), **about}

    @app.get("/stocks/{symbol}/events", response_model=schemas.Events, tags=["stocks"])
    def stock_events(request: Request, symbol: str):
        """What the company told the exchange over the past year (results, orders, deals, ratings, management
        changes, red flags) and what its promoters and directors bought or sold on the market."""
        entry = _events_of(request, symbol)
        if entry is None:
            raise HTTPException(404, f"No notable announcements or insider trades for {symbol.upper()}")
        doc = request.app.state.events()
        return {"symbol": symbol.upper(), "source": doc.get("source", ""), "since": doc.get("since"),
                "as_of": published.date_of(doc),
                "insiders_until": doc.get("insiders_until"), "counts": entry.get("counts", {}),
                "announcements": [{**a, "link": events_mod.full_link(a.get("link"))} for a in entry.get("announcements", [])],
                "insiders": entry.get("insiders"),
                "insider_note": events_mod.insider_note(entry, doc.get("insiders_until")),
                "deals": entry.get("deals", []), "deals_since": doc.get("deals_since")}

    # ── themes ──────────────────────────────────────────────────────────────

    def _theme_summary(theme: dict, stocks: dict[str, Stock]) -> dict:
        kept = [c for c in theme["companies"] if c["symbol"] in stocks]
        return {"id": theme["id"], "name": theme["name"], "line": theme["line"], "companies": len(kept),
                "smaller": sum(stocks[c["symbol"]].market_cap is not None and stocks[c["symbol"]].market_cap < SMALLER_CR for c in kept),
                "stated": sum(c["share"] is not None and not c.get("mixed") for c in kept),
                "pe": themes_mod.typical_pe(stocks[c["symbol"]].pe for c in kept)}

    @app.get("/themes", response_model=schemas.Themes, tags=["stocks"])
    def themes_list(request: Request):
        """Niche areas such as defence, water and power equipment, with how many listed companies their own filings
        place in each and the group's middle P/E today beside the market's. In the order they are written, not ranked."""
        doc = request.app.state.themes() or {}
        stocks = {s.symbol: s for s in market_of(request).fresh_stocks()}
        return {"generated_at": doc.get("generated_at"), "since": doc.get("since"), "source": doc.get("source", ""),
                "market_pe": themes_mod.typical_pe(s.pe for s in stocks.values()),
                "themes": [_theme_summary(t, stocks) for t in doc.get("themes", [])], "left_out": doc.get("left_out", [])}

    @app.get("/themes/{theme_id}", response_model=schemas.ThemeDetail, tags=["stocks"])
    def theme_detail(request: Request, theme_id: str):
        """One theme: what it is, why money goes there, what usually goes wrong, and its companies, smallest first,
        each with the filing that puts it there and today's figures. Delisted and renamed companies are left out."""
        doc = request.app.state.themes() or {}
        theme = next((t for t in doc.get("themes", []) if t["id"] == theme_id.lower()), None)
        if theme is None:
            raise HTTPException(404, f"No theme called {theme_id}")
        stocks = {s.symbol: s for s in market_of(request).fresh_stocks()}
        results = (request.app.state.financials() or {}).get("companies") or {}
        trading = request.app.state.trading()
        traded = (trading or {}).get("companies") or {}
        today = ipo.today_ist()
        members = [{**c, "stock": out(request, stocks[c["symbol"]]), "trading": traded.get(c["symbol"]),
                    "order": themes_mod.sized_order(c["evidence"], themes_mod.year_sales(results.get(c["symbol"]), today), today),
                    "red_flags": events_mod.red_flags(_events_of(request, c["symbol"])),
                    "evidence": [{**e, "link": events_mod.full_link(e.get("link"))} for e in c["evidence"]]}
                   for c in theme["companies"] if c["symbol"] in stocks]
        members.sort(key=lambda c: (c["stock"].market_cap is None, c["stock"].market_cap or 0))
        return {**_theme_summary(theme, stocks), "what": theme["what"], "why": theme["why"], "wrong": theme["wrong"],
                "counts": theme["counts"], "odds": themes_mod.quiet_and_busy(trading), "generated_at": doc.get("generated_at"), "since": doc.get("since"),
                "market_pe": themes_mod.typical_pe(s.pe for s in stocks.values()), "members": members}

    @app.get("/economy", response_model=schemas.Economy, tags=["market"])
    def economy(request: Request):
        """India's economy at a glance: repo rate, inflation, industrial output, forex reserves and the 10-year
        bond yield, each as last published, with a year's comparison and why it matters for shares."""
        doc = request.app.state.economy()
        if not doc:
            return {"as_of": None, "series": []}
        return doc

    @app.get("/alerts", response_model=schemas.Alerts, tags=["stocks"])
    def recent_alerts(
        request: Request,
        symbols: str | None = Query(None, description="Comma-separated NSE symbols, e.g. a watchlist: INFY,TCS"),
        kind: str | None = Query(None, description="price_move | unusual_volume | results_filed | large_order | promoter_stake | pledge_change | big_deal"),
        days: int = Query(10, ge=1, le=30, description="Most recent trading sessions to include; price and volume alerts go back 10"),
        limit: int = Query(200, ge=1, le=1000),
    ):
        """What happened to companies over the last few sessions: big moves, unusual volume, results, orders, stake and pledge changes."""
        doc = request.app.state.alerts() or {}
        keep_days = set((doc.get("days") or [])[:days])
        wanted = {s.strip().upper() for s in symbols.split(",") if s.strip()} if symbols else None
        rows = [a for a in doc.get("alerts") or []
                if a.get("date") in keep_days and (wanted is None or a.get("symbol") in wanted) and (kind is None or a.get("kind") == kind)]
        rows.sort(key=lambda a: a.get("date") or "", reverse=True)  # newest day first; rule order kept within a day
        return {"generated_at": doc.get("generated_at"), "days": sorted(keep_days, reverse=True), "alerts": with_known(request, rows[:limit])}

    @app.get("/calendar", response_model=schemas.Calendar, tags=["stocks"])
    def calendar_events(
        request: Request,
        symbols: str | None = Query(None, description="Comma-separated NSE symbols, e.g. a watchlist: INFY,TCS"),
        kinds: str | None = Query(None, description="Comma-separated: results | dividend | split | bonus | rights | ipo_open | "
                                                    "ipo_close | ipo_listing | rbi_policy | holiday"),
        start: date | None = Query(None, alias="from", description="First day, YYYY-MM-DD; default a week ago"),
        end: date | None = Query(None, alias="to", description="Last day, YYYY-MM-DD; default 60 days ahead"),
        limit: int = Query(200, ge=1, le=1000),
    ):
        """What is coming up, soonest first: results dates, ex-dates for dividends, splits, bonuses and rights, IPO dates,
        RBI's rate decisions and market holidays. Events that belong to no company (RBI, holidays) are left out when `symbols` is given."""
        doc = request.app.state.calendar() or {}
        wanted = {s.strip().upper() for s in symbols.split(",") if s.strip()} if symbols else None
        kept = {k.strip().lower() for k in kinds.split(",") if k.strip()} if kinds else None
        rows = [e for e in doc.get("events") or []
                if (wanted is None or e.get("symbol") in wanted) and (kept is None or e.get("kind") in kept)
                and (start is None or e["date"] >= start.isoformat()) and (end is None or e["date"] <= end.isoformat())]
        rows.sort(key=lambda e: e["date"])  # the export's order is kept within a day
        return {"generated_at": doc.get("generated_at"), "start": doc.get("start"), "end": doc.get("end"), "sessions": doc.get("sessions") or [],
                "total": len(rows), "events": with_known(request, rows[:limit])}

    @app.get("/stocks/{symbol}/news", response_model=list[schemas.CompanyHeadline], tags=["stocks"])
    def stock_news(request: Request, response: Response, symbol: str, limit: int = Query(20, ge=1, le=50)):
        """Recent headlines that name the company (by its everyday name or NSE symbol), newest first."""
        stock = market_of(request).stock(symbol)
        if stock is None:
            raise HTTPException(404, f"Unknown symbol {symbol.upper()}")
        name = stock.name or stock.symbol

        def load():
            found = some(request.app.state.company_headlines(company_news.everyday_name(name) or stock.symbol))
            return company_news.company_news(found, name, stock.symbol, limit=50)

        try:
            rows = kept(f"cnews:{stock.symbol}", NEWS_TTL_SECONDS, from_outside(load))
        except Exception as exc:  # noqa: BLE001 — a news hiccup shouldn't break the company page
            log.warning(f"Company news failed for {stock.symbol}: {type(exc).__name__}: {exc}")
            rows = []
            response.headers["Cache-Control"] = NEVER
        return rows[:limit]

    @app.get("/stocks/{symbol}/financials", response_model=schemas.Financials, tags=["stocks"])
    def stock_financials(request: Request, symbol: str):
        """Quarterly and yearly revenue and profit from the company's own filings, on one basis."""
        doc = request.app.state.financials() or {}
        data = _financials_of(request, symbol)
        if data is None:
            raise HTTPException(404, f"No filed results for {symbol.upper()} yet")
        # The summary figures are the ones the score and every other page use (stocksense/filed.py)
        if (stock := market_of(request).stock(symbol)) is not None and stock.sources is not None:
            data = {**data, "metrics": {**data["metrics"], "net_margin": stock.margin, "revenue_cagr_3yr": stock.cagr,
                                        "roe": stock.roe, "debt_equity": stock.de}}
        return {"symbol": symbol.upper(), "source": doc["source"], "unit": doc["unit"], **data}

    @app.get("/stocks/{symbol}", response_model=schemas.StockDetail, tags=["stocks"])
    def stock_detail(request: Request, symbol: str, peers: int = Query(6, ge=0, le=15)):
        """One stock with its score explained metric by metric, and its largest sector peers."""
        m = market_of(request)
        stock = m.stock(symbol)
        if stock is None:
            whole_market(m)
            raise HTTPException(404, f"No NSE stock with symbol {symbol.upper()}.")
        metrics = {"pe": stock.pe, "roe": stock.roe, "de": stock.de, "margin": stock.margin, "promoter": stock.promoter, "cagr": stock.cagr}
        known_loss = blend.scored_as_loss(stock)  # counted: no P/E, scored 0
        coverage = score_stock(metrics, stock.sector).coverage + known_loss
        held_back = insolvency_mod.level_of(request.app.state.insolvency(), stock.symbol) == insolvency_mod.STOP
        value = None if held_back else stock.score
        stage = benchmarks.stage(stock)
        financials, holders = _financials_of(request, stock.symbol), _holders_of(request, stock.symbol)
        no_group = _no_promoter_group(holders)
        no_debt_ratio = stock.de is None and (stock.sector == "bank" or ((stock.sources or {}).get("de") or [None])[0] == filed.NOT_USED)
        not_applicable = [GUIDE[k]["label"] for k, so in (("de", no_debt_ratio), ("promoter", no_group and stock.promoter is None)) if so]
        missing = [GUIDE[k]["label"] for k, v in metrics.items()
                   if v is None and GUIDE[k]["label"] not in not_applicable and not (k == "pe" and known_loss)]
        breakdown = analytics.score_breakdown(stock, _benchmarks(request), request.app.state.valuation(), holders, financials)
        left_open = [part["label"] for part in breakdown if not part["counted"]]
        coverage -= len(left_open)
        if no_group:
            for part in breakdown:
                if part["metric"] == "promoter":  # what being near a line would mean doesn't apply
                    part["note"] = NO_PROMOTER_NOTE
        return schemas.StockDetail(
            stock=out(request, stock),
            score=schemas.ScoreDetail(
                value=value, verdict=_verdict(value), coverage=coverage,
                missing=missing, not_applicable=not_applicable,
                missing_notes={GUIDE[k]["label"]: why for k, v in metrics.items() if v is None and GUIDE[k]["label"] in missing
                               and (why := earnings.note(stock, no_yahoo) if k == "pe" else filed.note(k, stock, no_yahoo))},
                coverage_note=WITHHELD_NOTE if held_back else _coverage_note(stock.score, missing, not_applicable, left_open, filed.used_up(stock)),
                stage=stage, stage_text=benchmarks.STAGE_TEXT.get(stage),
                breakdown=breakdown,
            ),
            pe_note=earnings.note(stock, no_yahoo),
            peers=[out(request, s) for s in analytics.peers(m.fresh_stocks(), stock, peers)] if peers else [],
            available=schemas.Available(financials=financials is not None, holders=holders is not None,
                                        dividends=_dividends_of(request, stock.symbol) is not None,
                                        events=_events_of(request, stock.symbol) is not None,
                                        concall=_concall_of(request, stock.symbol) is not None,
                                        business=_business_of(request, stock.symbol) is not None,
                                        trading=trading_mod.has(request.app.state.trading(), stock.symbol)),
            themes=themes_mod.of_company(request.app.state.themes(), stock.symbol),
            became=old_symbols_mod.became(request.app.state.old_symbols(), stock.symbol, _names({s.symbol: s for s in m.stocks()})),
        )

    def from_yahoo(request: Request, sym: str, range_: str, ttl: float) -> list[tuple[int, float]]:
        """A chart our own files can't give. All visitors share one answer, and only a new question needs a turn. Raises when there is neither."""
        state, key = request.app.state, f"chart:{sym}:{range_}"
        # Outside the cache, which remembers a failure for everybody: this one is the visitor's own.
        if not state.cache.fresh(key, ttl) and state.yahoo_each.take(visitor(request.scope)):
            return state.cache.last(key)

        def ask():
            if state.yahoo.take("everybody"):
                raise LookupError("Yahoo has been asked enough for now")
            return some(state.history(sym, range_))
        return kept(key, ttl, from_outside(ask))

    @app.get("/stocks/{symbol}/history", response_model=schemas.History, tags=["stocks"])
    def stock_history(request: Request, response: Response, symbol: str, range: Range = "1y"):  # noqa: A002 — public query name
        """Closing prices. Also works for indices: NIFTY50, SENSEX, BANKNIFTY, INDIAVIX."""
        sym = symbol.upper()
        ttl = CHART_TTL_SECONDS.get(range, 3600)
        # Only names we know: anything else would be passed on to Yahoo, and kept in memory, at a stranger's wish.
        known = sym in INDEX_SYMBOLS or market_of(request).stock(sym) or sym in ((request.app.state.charts() or {}).get("symbols") or {})
        try:
            points = request.app.state.own_history(sym, range) if known else []
            if points is None:
                points = from_yahoo(request, sym, range, ttl)
            elif known:
                points = some(points)
        except (LookupError, TimeoutError):
            points = []
            response.headers["Cache-Control"] = NEVER
        marks, total = dividends_mod.on_chart(points, _dividends_of(request, sym)) if range != "1d" else ([], None)
        return schemas.History(symbol=sym, range=range, points=[{"t": t, "close": c} for t, c in points], dividends=marks, with_dividends_pct=total,
                               starts=charts.start_of(request.app.state.charts(), sym, range) if points else None)

    # ── news & geopolitics ──────────────────────────────────────────────────

    def _news(response: Response | None = None) -> tuple[str, list[geo.Event]]:
        """When the feeds were last read, and what they said."""
        def load():
            return _now(), geo.relevant_events(some(app.state.headlines()))

        try:
            return kept("news", NEWS_TTL_SECONDS, load)
        except (LookupError, TimeoutError):
            if response is not None:
                response.headers["Cache-Control"] = NEVER
            return _now(), []

    app.state.warm_news = _news

    @app.get("/news", response_model=list[schemas.NewsEvent], tags=["geopolitics"])
    def news_feed(
        response: Response,
        topic: str | None = Query(None, description="e.g. Conflict, Oil, Trade, Interest rates"),
        sector: str | None = Query(None, description="e.g. Oil & Gas, IT Services"),
        limit: int = Query(30, ge=1, le=100),
    ):
        """Market-moving headlines, tagged with topics and the sectors they affect."""
        events = _news(response)[1]
        if topic:
            events = [e for e in events if any(t.lower() == topic.lower() for t in e.topics)]
        if sector:
            events = [e for e in events if any(s.lower() == sector.lower() for s in e.sectors)]
        return [e.to_dict() for e in events[:limit]]

    @app.get("/geopolitics", response_model=schemas.Geopolitics, tags=["geopolitics"])
    def geopolitics(response: Response, events: int = Query(12, ge=0, le=50)):
        """Sector exposure computed from recent news, plus the headlines behind it."""
        read_at, all_events = _news(response)
        return schemas.Geopolitics(
            updated_at=read_at,
            exposure=geo.exposure(all_events),
            events=[e.to_dict() for e in all_events[:events]],
        )

    def _analogues(request: Request) -> dict:
        doc = request.app.state.analogues()
        if not doc:
            raise HTTPException(503, "The historical event study hasn't been published yet.")
        return doc

    @app.get("/geopolitics/analogues", response_model=schemas.Analogues, tags=["geopolitics"])
    def analogues(request: Request):
        """
        Event types the historical event study covers (crude spikes, rupee moves,
        conflict flare-ups, …), how often each happened and over which period.
        """
        doc = _analogues(request)
        return {**doc, "events": [{k: e[k] for k in schemas.AnalogueSummary.model_fields} for e in doc["events"]]}

    @app.get("/geopolitics/analogues/{code}", response_model=schemas.AnalogueDetail, tags=["geopolitics"])
    def analogue(
        request: Request,
        code: str,
        horizon: int | None = Query(None, description="Only this horizon (1, 3 or 10 trading days)"),
        notable: bool = Query(False, description="Only cells whose confidence interval excludes the baseline"),
    ):
        """
        What each sector did versus NIFTY 50 after past events of this type: average
        and median excess return, hit rate, 95% confidence interval and sample size,
        plus the latest occurrences with news evidence. Historical tendency, not a forecast.
        """
        event = next((e for e in _analogues(request)["events"] if e["code"] == code), None)
        if event is None:
            raise HTTPException(404, f"Unknown event type: {code}")
        cells = [c for c in event["sectors"]
                 if (horizon is None or c["horizon_days"] == horizon) and (not notable or c["notable"])]
        cells.sort(key=lambda c: (c["horizon_days"], c["mean_excess_pct"]))
        return {**event, "sectors": cells}

    # ── IPOs ────────────────────────────────────────────────────────────────

    def _nse(key: str, ttl: int, load: Callable):
        try:
            return kept(key, ttl, load)
        except (nse_ipo.NseUnavailable, TimeoutError) as exc:
            raise HTTPException(503, "NSE's IPO data is unavailable right now. Try again in a few minutes.") from exc

    @app.get("/ipos", response_model=schemas.IpoBoard, tags=["ipos"])
    def ipos(request: Request):
        """Open and upcoming IPOs on NSE, with live category-wise subscription for open mainboard issues."""
        nse = request.app.state.nse

        def load():
            current = {r["symbol"]: r for r in nse.current_issues()}
            listed = {r["symbol"]: r for r in nse.upcoming_issues()}
            issues = []
            for symbol in {**listed, **current}:
                raw = {**listed.get(symbol, {}), **current.get(symbol, {})}
                issue = ipo.build_issue(raw)
                if issue.status == "open" and issue.board == "mainboard":
                    try:
                        issue = ipo.build_issue(raw, ipo.parse_subscription(nse.category_subscription(symbol)))
                    except nse_ipo.NseUnavailable:
                        pass  # keep the overall figure from current_issues
                issues.append(issue)
            return _now(), issues

        read_at, issues = _nse("ipos", IPO_TTL_SECONDS, load)
        by_date = lambda i: (i.closes or i.opens or "", i.name)  # noqa: E731
        return schemas.IpoBoard(
            updated_at=read_at,
            open=[i.to_dict() for i in sorted((i for i in issues if i.status == "open"), key=by_date)],
            upcoming=[i.to_dict() for i in sorted((i for i in issues if i.status == "upcoming"), key=by_date)],
        )

    @app.get("/ipos/pipeline", response_model=schemas.IpoPipeline, tags=["ipos"])
    def ipo_pipeline(request: Request):
        """Red herring prospectuses filed with SEBI in recent weeks, newest first, each scanned for red flags.
        From filings only; empty until `ipo-pipeline` has run."""
        doc = request.app.state.ipo_pipeline() or {}
        issues = [dict(i) for i in doc.get("issues", [])]
        if issues:  # mark the ones that have since listed, by company name
            try:
                tracked = {sebi_offers.name_key(s.name): s.symbol for s in market_of(request).stocks() if s.name}
            except Exception:  # prices unavailable: show the filings without listing status
                tracked = {}
            for i in issues:
                i["symbol"] = tracked.get(sebi_offers.name_key(i["company"]))
        if late:
            for i in issues:
                i["flags"] = [{**f, "track_record": track_record(f["id"])} for f in i["flags"]]
        return {"updated_at": doc.get("generated"), "window_days": doc.get("window_days", 45), "issues": issues}

    @app.get("/ipos/record", response_model=schemas.IpoRecord, tags=["ipos"])
    def ipo_record(request: Request):
        """
        What happened to every IPO on NSE since 2016: the first day against the issue price, then 6 months, 1 year and
        3 years for someone who got shares and for someone who bought at the first day's close, each against NIFTY 500
        over the same dates. Companies that later stopped trading are counted, at their last price. The boards are kept
        apart. Prices only, no dividends. History, not a forecast.
        """
        return request.app.state.ipo_record() or {"as_of": None, "boards": {}}

    @app.get("/ipos/listings", response_model=list[schemas.Listing], tags=["ipos"])
    def ipo_listings(request: Request, days: int = Query(90, ge=1, le=365), board: Literal["mainboard", "sme"] | None = None):
        """How recent IPOs have done: return from issue price to the latest price. `close` and `day_one_pct` come from
        the exchange's daily file, so they are there for companies StockSense doesn't follow too."""
        past = _nse("ipo-past", LISTINGS_TTL_SECONDS, request.app.state.nse.past_issues)
        prices = {s.symbol: s.price for s in market_of(request).stocks() if s.price is not None}
        rows = ipo.recent_listings(past, prices, days, priced_to=(market_of(request).prices_as_of() or "")[:10] if late else None)
        scanned = (request.app.state.ipo_prospectus() or {}).get("ipos") or {}
        recorded = (request.app.state.ipo_record() or {}).get("recent") or {}
        for r in rows:
            entry = scanned.get(r["symbol"])
            r["prospectus"] = {"url": entry["url"], "flags": entry["flags"]} if entry else None
            if done := recorded.get(r["symbol"]):
                _, r["day_one_pct"], r["close"], r["close_date"] = done
        return [r for r in rows if board is None or r["board"] == board]

    # ── mutual funds ────────────────────────────────────────────────────────

    @app.get("/mf/categories", response_model=schemas.FundCategories, tags=["mutual funds"])
    def mf_categories(request: Request):
        """SEBI fund categories with how many direct-plan growth funds each has and their median returns and risk.
        From AMFI's public NAVs; empty until `mf-export` has run."""
        doc = request.app.state.mutual_funds() or {}
        return {"as_of": doc.get("as_of"), "notes": doc.get("notes", mf_mod.NOTES), "categories": doc.get("categories", [])}

    @app.get("/mf/funds", response_model=schemas.FundList, tags=["mutual funds"])
    def mf_funds(
        request: Request,
        category: str | None = Query(None, description="A category from /mf/categories, e.g. Flexi Cap"),
        group: str | None = Query(None, description="Equity, Hybrid, Debt, Index Fund, ..."),
        q: str | None = Query(None, max_length=80, description="Words in the fund's or AMC's name"),
        tracks: str | None = Query(None, description="What a passive fund follows: NIFTY 50, NIFTY Next 50, BSE Sensex, "
                                                     "NIFTY 100, NIFTY Midcap 150, NIFTY Smallcap 250, NIFTY 500, Gold, Silver"),
        sort: FundSort = "return_3y",
        order: Literal["asc", "desc"] | None = Query(None, description="Default: best first (largest returns, lowest "
                                                                        "volatility, smallest drawdown, oldest, "
                                                                        "cheapest)"),
        limit: int = Query(50, ge=1, le=500),
        offset: int = Query(0, ge=0),
        regular: bool = Query(False, description="Include each fund's regular plan; left out otherwise, to keep lists small"),
    ):
        """Direct-plan growth funds, filtered and sorted; funds without the sort figure (too young, or not published) come last.
        Past figures describe what happened, not what will."""
        doc = request.app.state.mutual_funds() or {}
        total, funds = mf_mod.find_funds(doc, category=category, group=group, q=q, tracks=tracks, sort=sort, order=order,
                                         limit=limit, offset=offset)
        if not regular:
            funds = [{k: v for k, v in f.items() if k != "regular"} for f in funds]
        return {"as_of": doc.get("as_of"), "total": total, "funds": funds}

    @app.get("/mf/funds/{code}", response_model=schemas.FundDetail, tags=["mutual funds"])
    def mf_fund(request: Request, code: int):
        """One fund (AMFI scheme code of its direct growth plan) with its weekly NAVs and its category's medians."""
        detail = mf_mod.fund_detail(request.app.state.mutual_funds(), code)
        if detail is None:
            raise HTTPException(404, f"No current direct-plan growth fund with AMFI code {code}.")
        return detail

    # ── ETFs ────────────────────────────────────────────────────────────────

    @app.get("/etfs", response_model=schemas.EtfList, tags=["ETFs"])
    def etf_list(request: Request, q: str | None = Query(None, min_length=1, max_length=60, description="A symbol, or words in the name or the index"),
                 symbols: str | None = Query(None, max_length=2000, description="Only these comma-separated symbols, today's or earlier ones: up to 100 that someone owns"),
                 limit: int = Query(1000, ge=1, le=1000)):
        """
        Exchange-traded funds on NSE, the most traded first. `gap` is the market price over the value of what a unit holds
        (NAV), on the newest day with both. Returns are of the NAV. Past figures describe what happened, not what will.
        """
        doc = request.app.state.etfs() or {}
        if symbols is not None:
            found, closed = etf_mod.owned(doc, symbols)
            return {"as_of": doc.get("as_of"), "nav_to": doc.get("nav_to"), "etfs": [etf_mod.brief(e) for e in found], "closed": closed}
        found = etf_mod.search(doc, q, limit) if q else sorted(doc.get("etfs", []), key=lambda e: (-e["traded"]["typical"], e["symbol"]))[:limit]
        return {"as_of": doc.get("as_of"), "nav_to": doc.get("nav_to"), "etfs": [etf_mod.brief(e) for e in found], "closed": [] if q else doc.get("closed", [])}

    @app.get("/etfs/{symbol}", response_model=schemas.EtfDetail, tags=["ETFs"])
    def etf_detail(request: Request, symbol: str):
        """One ETF by its NSE symbol, or one it used to have: its gap to NAV over a year, how much is traded, what it did, and others like it."""
        doc = request.app.state.etfs()
        found = etf_mod.find(doc, symbol)
        if not found:
            raise HTTPException(404, f"No ETF {symbol.upper()} on NSE")
        return etf_mod.detail(doc, found)

    # ── prospectus scanner ──────────────────────────────────────────────────

    @app.get("/prospectus/rules", tags=["prospectus"])
    def prospectus_rules():
        """What the scanner looks for."""
        return [{"id": r.id, "title": r.title, "why": r.why, "track_record": track_record(r.id)} for r in rhp.RULES]

    @app.post("/prospectus/scan", response_model=schemas.ScanResult, tags=["prospectus"])
    async def prospectus_scan(request: Request, file: UploadFile = File(..., description="DRHP or RHP as a text PDF")):
        """Upload a prospectus PDF; get its red flags with page-numbered quotes. The file is not stored."""
        slots, until = request.app.state.scan_slots, time.monotonic() + SCAN_WAIT_SECONDS
        while not slots.acquire(blocking=False):  # no thread waits: other pages need them
            if time.monotonic() >= until or await request.is_disconnected():
                raise HTTPException(503, "The scanner is busy with other prospectuses. Try again in a minute.", {"Retry-After": "60"})
            await asyncio.sleep(0.1)
        left = threading.Event()
        try:
            # The file stays on the disk: only the reader's own process loads it. UploadLimits has refused anything over MAX_UPLOAD_BYTES
            reading = asyncio.ensure_future(run_in_threadpool(lambda: scan_worker.scan(file.file, stop=left)))
            while not (await asyncio.wait({reading}, timeout=0.25))[0]:
                if await request.is_disconnected():  # nobody waits for the answer any more
                    left.set()
            result = reading.result()
            if late:  # the scanner's own process looks the study up by itself
                for finding in result["findings"]:
                    finding["track_record"] = track_record(finding["id"])
            return result
        except rhp.ScanError as exc:
            raise HTTPException(422, str(exc)) from exc
        finally:
            left.set()
            slots.release()

    return app


app = create_app()
