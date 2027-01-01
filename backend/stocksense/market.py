"""
Read side of the database: every stock with its latest price, as typed objects.

The API and any read-only consumer go through MarketData. It reads Supabase's
REST endpoint (read-only anon key when available), caches results briefly, and
falls back to backend/data/snapshot.json when Supabase isn't configured or
can't be reached — so the API keeps answering during an outage.
"""

from __future__ import annotations

import json
import threading
import time
from collections import OrderedDict
from dataclasses import asdict, dataclass
from datetime import date, datetime, timedelta, timezone
from itertools import islice
from pathlib import Path
from typing import Callable

import httpx

from . import delayed, earnings, filed as others, own_data
from .config import DATA_DIR, SNAPSHOT_PATH, get_settings
from .log import get_logger
from .sectors import by_industry

log = get_logger(__name__)

STOCKS_TTL_SECONDS = 900  # fundamentals change daily; every read counts against the database's monthly traffic
PRICES_TTL_SECONDS = 60  # prices change by the minute
DIVIDENDS_PATH = DATA_DIR / "dividends.json"
CHARTS_PATH = DATA_DIR / "charts.json"  # the exchange's own closes, written each night on the engine PC
RETRY_SECONDS = 30  # after a failed load
LONG_AGO_SECONDS = 600
# Reading the ~2,600 rows takes about 3 s in all. A database that needs longer than this to start answering is down.
DATABASE_TIMEOUT = httpx.Timeout(10, connect=4)
PAGE_SIZE = 1000  # PostgREST's default maximum rows per request
# A stock whose data is this much older than the latest pipeline run is treated as
# stale — usually delisted or renamed (e.g. merged companies). Relative to the
# newest row, so a paused pipeline doesn't make every stock stale at once.
STALE_AFTER_DAYS = 7
WHOLE_MARKET = 1000  # fewer rows (the offline snapshot's 70) can't be scored against their peers
INDEX_SYMBOLS = {
    "NIFTY50": "NIFTY 50",
    "SENSEX": "SENSEX",
    "BANKNIFTY": "BANK NIFTY",
    "INDIAVIX": "India VIX",
}


@dataclass(frozen=True)
class Quote:
    symbol: str
    price: float
    change_pct: float | None
    updated_at: str | None
    # An exchange close stands until the next session opens: anything stamped before this shows the same close or an older one.
    holds_until: float | None = None


@dataclass(frozen=True)
class Stock:
    """
    One NSE stock. Percent fields are percentages (31.2 = 31.2%); `de` is a ratio
    (0.4 = 0.4×); `market_cap` is ₹ crore. Any field may be None.
    """

    symbol: str
    name: str
    sector: str
    industry: str | None
    market_cap: float | None
    price: float | None
    change_pct: float | None
    week52_high: float | None
    week52_low: float | None
    pe: float | None
    pb: float | None
    roe: float | None
    de: float | None
    margin: float | None
    dividend_yield: float | None
    promoter: float | None
    cagr: float | None
    score: int | None
    updated_at: str | None  # when its fundamentals were read
    stale: bool = False
    price_at: str | None = None  # when `price` was taken; often newer than updated_at
    pe_from: str | None = None  # filings | continuing | yahoo, or why there is none: loss | unclear (stocksense/earnings.py)
    pe_to: str | None = None  # the last of the four quarters of profit behind it
    sources: dict | None = None  # {margin | roe | cagr | promoter: [where it came from, to when]} (stocksense/filed.py)
    how: dict | None = None  # {profit | cagr | de: what it rests on, in codes of earnings.HOW} when that isn't the usual
    one_off: list | None = None  # exceptional items inside the last four quarters' profit, and the profit before them and tax
    split_up: str | None = None  # the day a part of it became another company, within four years (stocksense/filed.py)
    one_offs: dict | None = None  # one-off gains in the figures shown, and what is left without them (stocksense/one_offs.py)

    def to_dict(self) -> dict:
        return asdict(self)


def _num(value) -> float | None:
    if value is None or value == "":
        return None
    try:
        return float(value)
    except (TypeError, ValueError):
        return None


def stock_from_row(row: dict, stale: bool = False) -> Stock:
    """Database row (column names from schema.sql) → Stock."""
    score = _num(row.get("composite_score"))
    return Stock(
        symbol=row["symbol"],
        name=row.get("name") or row["symbol"],
        sector=row.get("sector") or "general",
        industry=row.get("industry"),
        market_cap=_num(row.get("market_cap")),
        price=_num(row.get("price")),
        change_pct=_num(row.get("price_change_pct")),
        week52_high=_num(row.get("week52_high")),
        week52_low=_num(row.get("week52_low")),
        pe=_num(row.get("pe_ratio")),
        pb=_num(row.get("pb_ratio")),
        roe=_num(row.get("roe")),
        de=_num(row.get("debt_equity")),
        margin=_num(row.get("net_margin")),
        dividend_yield=_num(row.get("dividend_yield")),
        promoter=_num(row.get("promoter_holding")),
        cagr=_num(row.get("revenue_cagr_3yr")),
        score=int(score) if score is not None else None,
        updated_at=row.get("last_updated"),
        stale=stale,
        price_at=(row["price_at"] if "price_at" in row else row.get("last_updated")) if _num(row.get("price")) is not None else None,
        pe_from=row.get("pe_from"),
        pe_to=row.get("pe_to"),
        sources=row.get("sources"),
        one_off=row.get("one_off"),
        how=row.get("how"),
        split_up=row.get("split_up"),
        one_offs=row.get("one_offs"),
    )


def quote_from_row(row: dict) -> Quote:
    return Quote(
        symbol=row["symbol"],
        price=float(row["price"]),
        change_pct=_num(row.get("change_pct")),
        updated_at=row.get("updated_at"),
    )


def _timestamp(iso: str | None) -> float:
    if not iso:
        return 0.0
    try:
        at = datetime.fromisoformat(iso.replace("Z", "+00:00"))
        return (at if at.tzinfo else at.replace(tzinfo=timezone.utc)).timestamp()  # Supabase leaves UTC unsaid
    except ValueError:
        return 0.0


def official_closes(doc: dict | None) -> dict[str, Quote]:
    """Each symbol's last close in charts.json, as a quote taken at that day's 15:30 IST close. It stands until the session after
    the file's own last day opens: a share that is suspended, or that nobody traded, has had no newer price. Yahoo goes on stamping
    the old one with today's date (Hindware Home Innovation, suspended since 11 December 2026)."""
    if not doc or not doc.get("days"):
        return {}
    days, out = doc["days"], {}
    opens = date.fromisoformat(days[-1]) + timedelta(days=1)
    while opens.weekday() >= 5:
        opens += timedelta(days=1)
    for symbol, series in doc["symbols"].items():
        last = list(islice(((day, close) for day, close in zip(reversed(days), reversed(series["d"])) if close is not None), 2))
        if not last:
            continue
        day, close = last[0]
        before = last[1][1] if len(last) > 1 else None
        out[symbol] = Quote(
            symbol=symbol, price=close, change_pct=round((close / before - 1) * 100, 2) if before else None,
            updated_at=f"{day}T10:00:00+00:00",
            holds_until=datetime(opens.year, opens.month, opens.day, 3, 45, tzinfo=timezone.utc).timestamp(),
        )
    return out


def newest(quote: Quote | None, close: Quote | None) -> Quote | None:
    """The exchange's close, unless the quote was taken after the next session opened."""
    if quote is None or close is None:
        return quote or close
    return quote if _timestamp(quote.updated_at) >= (close.holds_until or 0) else close


def _at_price(stock: Stock, price: float) -> dict:
    """
    P/E, P/B, market value and dividend yield as they stand at `price`: they were read with an older
    one, and earnings, book value, shares and dividends don't change overnight. A move of more than
    about a fifth may be a split or bonus, which changes the shares too, so those are left as read.
    """
    moved = price / stock.price if stock.price else 1.0
    if not 0.8 <= moved <= 1.25:
        return {}
    return {
        "pe": round(stock.pe * moved, 2) if stock.pe is not None else None,
        "pb": round(stock.pb * moved, 2) if stock.pb is not None else None,
        "market_cap": round(stock.market_cap * moved, 1) if stock.market_cap is not None else None,
        "dividend_yield": round(stock.dividend_yield / moved, 2) if stock.dividend_yield is not None else None,
    }


def with_quote(stock: Stock, quote: Quote | None) -> Stock:
    """Use the live price when it is newer than the fundamentals job's price."""
    if quote is None:
        return stock
    if stock.price is not None and _timestamp(stock.updated_at) > (quote.holds_until or _timestamp(quote.updated_at)):
        return stock
    return Stock(**{**stock.to_dict(), **_at_price(stock, quote.price), "price": quote.price, "price_at": quote.updated_at,
                    "change_pct": quote.change_pct if quote.change_pct is not None else stock.change_pct})


_EMPTY = object()


class _Entry:
    __slots__ = ("lock", "value", "error", "began", "loaded_at", "retry_at", "refreshing")

    def __init__(self):
        self.lock = threading.Lock()  # held during the first load: a crowd waits for one load instead of starting many
        self.value: object = _EMPTY
        self.error: Exception | None = None
        self.began = 0.0  # when the load of `value` (or the one that gave `error`) set out
        self.loaded_at = 0.0
        self.retry_at = 0.0
        self.refreshing: threading.Event | None = None


class TTLCache:
    """
    Caches one value per key. Thread-safe. The API serves from a pool of 40 threads, so no key may tie them up:

    - a value past its `ttl` is still served while one background thread loads the new one;
    - a refresh that fails keeps the old value, and is tried again after RETRY_SECONDS;
    - a first load happens once however many ask, and its failure is remembered for RETRY_SECONDS;
    - only the caller that starts the refresh of a long-out-of-date value waits for it, and only briefly;
    - after `expire` all of this starts at once, also for a load that was under way then.
    """

    def __init__(self, max_items: int = 4000):
        self._lock = threading.Lock()
        self._items: OrderedDict[str, _Entry] = OrderedDict()
        self._max_items = max_items
        self._expired = -1.0

    def __len__(self) -> int:
        return len(self._items)

    def get(self, key: str, ttl: float, load: Callable[[], object]):
        with self._lock:
            entry = self._items.setdefault(key, _Entry())
            self._items.move_to_end(key)
            while len(self._items) > self._max_items:
                self._items.popitem(last=False)
        if entry.value is _EMPTY:
            self._first_load(entry, load, self._expired)
        elif time.monotonic() - entry.loaded_at >= ttl or entry.began <= self._expired:
            self._refresh(entry, ttl, load, self._expired)
        return entry.value

    def has(self, key: str) -> bool:
        """Whether a value is there, however old: then `get` answers without waiting for a load."""
        entry = self._items.get(key)
        return entry is not None and entry.value is not _EMPTY

    def fresh(self, key: str, ttl: float) -> bool:
        """Whether `get` would answer without a load."""
        entry = self._items.get(key)
        return entry is not None and entry.value is not _EMPTY and time.monotonic() - entry.loaded_at < ttl

    def last(self, key: str):
        """The value there is, however old. LookupError without one."""
        entry = self._items.get(key)
        if entry is None or entry.value is _EMPTY:
            raise LookupError(key)
        return entry.value

    def refreshing(self, key: str) -> bool:
        entry = self._items.get(key)
        return entry is not None and entry.refreshing is not None

    def clear(self) -> None:
        with self._lock:
            self._items.clear()

    def expire(self) -> None:
        """What the values were made from has changed. They are still served until the new ones are there."""
        self._expired = time.monotonic()

    @staticmethod
    def _first_load(entry: _Entry, load: Callable[[], object], expired: float) -> None:
        with entry.lock:
            if entry.value is not _EMPTY:
                return
            if entry.error is not None and time.monotonic() < entry.retry_at and entry.began > expired:
                raise entry.error.with_traceback(None)
            entry.began = time.monotonic()
            try:
                value = load()
            except Exception as exc:
                entry.error, entry.retry_at = exc, time.monotonic() + RETRY_SECONDS
                raise
            entry.loaded_at, entry.error = time.monotonic(), None
            entry.value = value

    @staticmethod
    def _refresh(entry: _Entry, ttl: float, load: Callable[[], object], expired: float) -> None:
        with entry.lock:
            now = time.monotonic()
            age = now - entry.loaded_at
            outdated = entry.began <= expired
            if entry.refreshing is not None or now < entry.retry_at or (age < ttl and not outdated):
                return
            done = entry.refreshing = threading.Event()

        def run() -> None:
            began = time.monotonic()
            try:
                value = load()
                entry.began, entry.loaded_at = began, time.monotonic()
                entry.value = value
            except Exception as exc:  # noqa: BLE001 — whatever went wrong, the old value stands
                log.warning(f"Refresh failed, serving the last good data: {type(exc).__name__}: {exc}")
                entry.retry_at = time.monotonic() + RETRY_SECONDS
            finally:
                entry.refreshing = None
                done.set()

        threading.Thread(target=run, daemon=True).start()
        if outdated or age > LONG_AGO_SECONDS:  # the first visitor of the morning shouldn't get last night's prices
            done.wait(2)


@dataclass(frozen=True)
class _Listing:
    """The merged market, with the rows and quotes it was made from."""

    rows: list[dict]
    quotes: dict[str, Quote]
    stocks: list[Stock]
    fresh: list[Stock]
    by_symbol: dict[str, Stock]


class MarketData:
    """
    Source of stocks and quotes. Construct with no arguments in production;
    tests pass `rows` / `price_rows` to run without a network.
    """

    def __init__(
        self,
        rows: list[dict] | None = None,
        price_rows: list[dict] | None = None,
        snapshot_path: Path = SNAPSHOT_PATH,
        charts: dict | None = None,
        filed: dict | None = None,
        promoters: dict | None = None,
        dividends: dict | None = None,
        no_yahoo: bool | None = None,
    ):
        self._static = rows is not None
        self._rows = rows or []
        self._price_rows = price_rows or []
        self._snapshot_path = snapshot_path
        self._charts = charts
        self._filed = filed
        self._promoters = promoters
        self._dividends = dividends
        self._cache = TTLCache()
        self._quotes: tuple | None = None
        self._kept: _Listing | None = None
        self._read: set[str] = set()  # tables read from Supabase at least once
        self._failing: set[str] = set()  # tables whose last read failed
        settings = get_settings()
        self.no_yahoo = settings.no_yahoo if no_yahoo is None else no_yahoo
        self._url = settings.supabase_url
        self._key = settings.supabase_anon_key or settings.supabase_service_key
        self.source = "fixture" if self._static else ("supabase" if self._url and self._key else "snapshot")

    @property
    def serving(self) -> str:
        """Where the stocks being served come from: the snapshot, when Supabase hasn't answered since the start."""
        return "snapshot" if self.standing_in else self.source

    @property
    def standing_in(self) -> bool:
        """Whether 70 companies stand in for the whole market. Then a company that isn't there may well exist."""
        return self.source == "supabase" and "stocks" not in self._read

    @property
    def healthy(self) -> bool:
        """False while the last read of a table failed or the snapshot stands in for Supabase."""
        return not self._failing and self.serving != "snapshot"

    # ── public ──────────────────────────────────────────────────────────────

    def quotes(self) -> dict[str, Quote]:
        """Latest price of every symbol. Shared between requests: don't change it."""
        rows = self._cache.get("prices", self._ttl("live_prices", PRICES_TTL_SECONDS), lambda: self._load("live_prices", "symbol,price,change_pct,updated_at", "prices"))
        closes = self._cache.get("closes", STOCKS_TTL_SECONDS, self._load_closes)
        kept = self._quotes
        if kept is None or kept[0] is not rows or kept[1] is not closes:
            quotes = {r["symbol"]: quote_from_row(r) for r in rows if r.get("price") is not None}
            kept = self._quotes = (rows, closes, {s: newest(quotes.get(s), closes.get(s)) for s in quotes.keys() | closes.keys()})
        return kept[2]

    def _load_closes(self) -> dict[str, Quote]:
        return official_closes(self._load_charts())

    def _load_charts(self) -> dict | None:
        charts = self._charts
        if charts is None and not self._static:
            try:
                charts = json.loads(CHARTS_PATH.read_text(encoding="utf-8"))
            except (OSError, ValueError):  # not on a public server, or being rewritten: the saved prices stand
                return None
        return own_data.quotes(charts) if self.no_yahoo else charts

    def stocks(self) -> list[Stock]:
        """Every stock, including stale ones (flagged). Use fresh_stocks() for lists and rankings. Shared: don't change it."""
        return self._listing().stocks

    def _listing(self) -> _Listing:
        """The merged market. Making it takes about 40 ms, so it is kept until the rows or the quotes change."""
        rows = self._cache.get("stocks", self._ttl("stocks", STOCKS_TTL_SECONDS), self._load_stocks)
        quotes = self.quotes()
        kept = self._kept
        if kept is None or kept.rows is not rows or kept.quotes is not quotes:
            latest = max((_timestamp(r.get("last_updated")) for r in rows), default=0.0)
            cutoff = latest - STALE_AFTER_DAYS * 86_400
            stocks = [
                self._priced(stock_from_row(r, stale=_timestamp(r.get("last_updated")) < cutoff), quotes)
                for r in rows
            ]
            kept = self._kept = _Listing(rows, quotes, stocks, [s for s in stocks if not s.stale], {s.symbol: s for s in stocks})
        return kept

    def _priced(self, stock: Stock, quotes: dict[str, Quote]) -> Stock:
        return with_quote(stock, quotes.get(stock.symbol))

    def _filings(self) -> tuple[dict | None, dict | None]:
        """earnings.json and promoters.json."""
        filed, promoters = (self._filed, self._promoters) if self._static else (self._filed or _read(earnings.OUTPUT), self._promoters or _read(others.PROMOTERS))
        return own_data.fill(filed) if self.no_yahoo else filed, promoters

    def _paid(self) -> dict | None:
        """dividends.json: what NSE lists as paid."""
        return self._dividends or (None if self._static else _read(DIVIDENDS_PATH))

    def _load_stocks(self) -> list[dict]:
        """The rows with the figures companies filed in place of Yahoo's, and the scores that follow from them."""
        # A row stored before an industry's sector was put right is read as if it had been: it is rewritten only when Yahoo is asked again
        rows = [r if (code := by_industry(r.get("industry"))) in (None, r.get("sector")) else {**r, "sector": code} for r in self._load("stocks", "*", "stocks")]
        filed, promoters = self._filings()
        return earnings.settle(rows, filed, promoters=promoters, rescore=len(rows) >= WHOLE_MARKET or self._static, dividends=self._paid())

    def fresh_stocks(self) -> list[Stock]:
        return self._listing().fresh

    def stock(self, symbol: str) -> Stock | None:
        return self._listing().by_symbol.get(symbol.upper())

    def indices(self) -> list[dict]:
        quotes = self.quotes()
        return [
            {"symbol": symbol, "label": label, **_quote_fields(quotes[symbol])}
            for symbol, label in INDEX_SYMBOLS.items()
            if symbol in quotes
        ]

    def refresh(self) -> None:
        """Drop cached data so the next request reads fresh rows."""
        self._cache.clear()

    def files_changed(self) -> None:
        """New data files have arrived (stocksense/published.py). Prices and scores rest on some of them, and would otherwise follow up to 15 minutes later."""
        self._cache.expire()

    def _ttl(self, table: str, seconds: float) -> float:
        """How long a table's rows stand; not for long when they are the snapshot's, standing in for Supabase."""
        return seconds if self.source != "supabase" or table in self._read else RETRY_SECONDS

    # ── loading ─────────────────────────────────────────────────────────────

    def _load(self, table: str, columns: str, snapshot_key: str) -> list[dict]:
        if not self.no_yahoo:
            return self._load_saved(table, columns, snapshot_key)
        if table != "stocks":  # `live_prices` is Yahoo's: the exchange's closes stand alone
            return []
        # Emptied here, where they come in, so that nothing after this has seen what Yahoo said
        return own_data.rows(self._load_saved(table, columns, snapshot_key), self._filings()[0], self._load_charts(), self._paid())

    def _load_saved(self, table: str, columns: str, snapshot_key: str) -> list[dict]:
        if self._static:
            return self._rows if table == "stocks" else self._price_rows
        if self.source == "supabase":
            try:
                rows = self._select_all(table, columns)
                if not rows:
                    raise ValueError(f"`{table}` came back empty")  # a lost read policy, not an empty market
                self._read.add(table)
                self._failing.discard(table)
                return rows
            except (httpx.HTTPError, ValueError) as exc:
                self._failing.add(table)
                if table in self._read:
                    raise  # the cache goes on serving the last good rows; the snapshot has only 70 companies
                log.warning(f"Supabase unavailable ({type(exc).__name__}: {exc}); serving the snapshot for `{table}`")
        return self._snapshot().get(snapshot_key, [])

    def _select_all(self, table: str, columns: str) -> list[dict]:
        headers = {"apikey": self._key, "Authorization": f"Bearer {self._key}"}
        rows: list[dict] = []
        with httpx.Client(base_url=f"{self._url}/rest/v1", headers=headers, timeout=DATABASE_TIMEOUT) as client:
            for offset in range(0, 100_000, PAGE_SIZE):
                resp = client.get(
                    f"/{table}",
                    params={"select": columns, "order": "symbol"},
                    headers={"Range": f"{offset}-{offset + PAGE_SIZE - 1}"},
                )
                resp.raise_for_status()
                page = resp.json()
                rows.extend(page)
                if len(page) < PAGE_SIZE:
                    break
        return rows

    def _snapshot(self) -> dict:
        if not self._snapshot_path.exists():
            return {}
        return json.loads(self._snapshot_path.read_text(encoding="utf-8"))


class DelayedMarket(MarketData):
    """
    The same market at prices at least 30 days old (stocksense/delayed.py). `prices` gives prices.json, or None when
    there is none that is old enough: then no stock has a price, a market value, a P/E or a score, and there are no indices.
    Neither the `live_prices` table nor the live charts are ever read.
    """

    def __init__(self, *args, prices: Callable[[], dict | None], **kwargs):
        super().__init__(*args, **kwargs)
        self._prices = prices

    def _late(self) -> dict | None:
        try:
            return self._cache.get("late", PRICES_TTL_SECONDS, self._found)
        except LookupError:
            return None

    def _found(self) -> dict:
        doc = self._prices()
        if doc is None:  # raising, so that a file that comes back is picked up soon, and one being replaced isn't missed
            raise LookupError("no prices that are old enough")
        return doc

    def prices_as_of(self) -> str | None:
        """For the X-Prices-As-Of header: the day of the prices, and the day whose shares they are in (splits and bonuses since)."""
        doc = self._late()
        if doc is None:
            return None
        return doc["as_of"] + (f"; shares={doc['shares_as_of']}" if doc.get("shares_as_of") else "")

    def quotes(self) -> dict[str, Quote]:
        """The indices. The stocks' own prices are in their rows."""
        doc = self._late()
        if self._quotes is None or self._quotes[0] is not doc:
            self._quotes = (doc, {symbol: Quote(symbol=symbol, price=q["price"], change_pct=q["change_pct"], updated_at=f"{q['day']}T10:00:00+00:00")
                                  for symbol, q in (doc or {}).get("indices", {}).items()})
        return self._quotes[1]

    def _priced(self, stock: Stock, quotes: dict[str, Quote]) -> Stock:
        return stock

    def _load_charts(self) -> dict | None:
        """Each share's one old close, in the form of charts.json: what own_data.py needs to work out market values without Yahoo."""
        stocks = (self._late() or {}).get("stocks") or {}
        days = sorted({q["day"] for q in stocks.values()})
        return {"days": days, "symbols": {s: {"d": [q["price"] if d == q["day"] else None for d in days]} for s, q in stocks.items()}} if days else None

    def _load_stocks(self) -> list[dict]:
        rows = self._load("stocks", "*", "stocks")
        return delayed.settle(rows, self._late(), *self._filings(), whole_market=len(rows) >= WHOLE_MARKET or self._static, dividends=self._paid())


def _read(path: Path) -> dict | None:
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):  # missing, or being rewritten: Yahoo's figures stand
        log.warning(f"{path.name} can't be read; the figures it holds are Yahoo's")
        return None


def _quote_fields(q: Quote) -> dict:
    return {"price": q.price, "change_pct": q.change_pct, "updated_at": q.updated_at}
