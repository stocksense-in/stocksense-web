"""
Prices at least 30 days old, everywhere or nowhere.

SEBI's circular of 8 May 2026 lets price data be used for education only with a lag of thirty days. Whether that
binds this site is for a lawyer to say (docs/launch-checklist.md, step 1). If it does, one switch applies it:

    STOCKSENSE_DELAYED_PRICES=on             on the engine PC and on the API's host; off by default
    python -m stocksense delayed-export      once by hand; the daily run does it from then on

One day rules everything: the last session whose close is 30 whole days old. The engine works out every figure that
comes from share or index prices as it stood that evening, by running the usual exports on a lake whose prices end
there (`Lake.up_to`), and writes them to backend/data/delayed/ under the same names. With the switch on, the API reads
those and never the live files, Supabase's prices, Yahoo's charts or anything else newer. A file that is missing, or
whose prices are too new, counts as no prices at all: nothing falls back to a newer one.

  prices.json   each share's close, day move, year's high and low, and dividends in the year before, on that day; the
                indices; and the profits that had been filed by then, for the P/E
  the others    TWINS below, each stamped `prices_to`

Prices are in today's shares, as on the charts: a 1:1 bonus since then halves the close of that day. A practice
portfolio needs that, because it gets the bonus shares on the ex-date.

What isn't taken from prices (results, shareholding, announcements, dividends in rupees, corporate actions, issue
prices of IPOs) stays up to date. Mutual fund NAVs are left as they are: see docs/decisions.md 47. Those of ETFs end with
the prices, because an ETF's NAV all but says what it trades at.
"""

from __future__ import annotations

import json
import tempfile
from datetime import date, datetime, time, timedelta, timezone
from fractions import Fraction
from pathlib import Path

import pandas as pd

from . import earnings
from . import filed as filed_rules
from . import one_offs
from .config import DATA_DIR
from .exact import exact, half_up
from .files import write_atomic
from .log import get_logger

log = get_logger(__name__)

IST = timezone(timedelta(hours=5, minutes=30))
LAG_DAYS = 30
FOLDER = "delayed"
OUTPUT = DATA_DIR / FOLDER
PRICES = "prices.json"
HEADER = "X-Prices-As-Of"
NO_PRICES = "none"
LATE_DAYS = 6     # the export runs daily: further behind the cut-off than this, and /health says so
ACTIVE_DAYS = 30  # a share that hadn't traded for this long had no price to speak of, as in charts.py
UNTIMED_DAYS = 75  # results are due 45 days after a quarter, 60 after a year
SERIES = ("EQ", "BE", "BZ", "SM", "ST", "SZ")
UNDATED = "undated"  # why a P/E is missing: only Yahoo has one, and it doesn't say which quarters are in it

# Published files with something in them that comes from share or index prices. With the switch on, neither the API nor
# the published bundle uses them; the engine writes a twin of each (but the snapshot, whose prices are dropped as it is read).
TWINS = ("charts.json", "trading.json", "sme.json", "etfs.json", "alerts.json", "events.json", "financials.json", "dividends.json", "valuation_context.json",
         "sip_history.json", "crash_replay.json", "geo_analogues.json", "rhp_evidence.json", "ipo_pipeline.json", "ipo_record.json")
PRICED = (*TWINS, "snapshot.json")
# The rest, each with the reason it needs no delay. A new data file has to go in one of the two (tests/test_delayed_api.py).
NOT_PRICED = {
    "business.json": "what companies say of themselves in their filings",
    "calendar.json": "dates, dividends in rupees, and the prices companies set for their own issues",
    "concalls.json": "what companies said",
    "earnings.json": "filed results",
    "economy.json": "official statistics and the 10-year government bond yield",
    "extra_watch.json": "NSE's lists: which shares are on them, not the prices that put them there",
    "holders.json": "shareholding filings",
    "insolvency.json": "filings",
    "ipo_prospectus.json": "what prospectuses say",
    "mf.json": "mutual fund NAVs, which the funds publish: left alone, and a question for the lawyer",
    "old_symbols.json": "symbols, names and filings",
    "promoters.json": "shareholding filings",
    "share_actions.json": "corporate actions",
    "share_names.json": "symbols and names",
    "themes.json": "filings",
}
# Alerts that say nothing about a price. Any other kind, a new one included, has to be old enough.
UNPRICED_ALERTS = frozenset({"results_filed", "large_order", "promoter_stake", "pledge_change"})


def last_day(now: datetime | None = None) -> date:
    """The newest day whose prices may be shown: its 15:30 close is 30 whole days old, whatever the hour is now."""
    return (now or datetime.now(timezone.utc)).astimezone(IST).date() - timedelta(days=LAG_DAYS + 1)


def old_enough(doc: dict | None, now: datetime | None = None) -> bool:
    """The file says how new its prices are, and they are old enough."""
    try:
        return date.fromisoformat((doc or {}).get("prices_to") or "") <= last_day(now)
    except (TypeError, ValueError):
        return False


def is_late(prices_to: str | None, now: datetime | None = None) -> bool:
    """The export has stopped: the prices are older than they need to be, or there are none."""
    return prices_to is None or date.fromisoformat(prices_to) < last_day(now) - timedelta(days=LATE_DAYS)


# ── export, on the engine ───────────────────────────────────────────────────

def _change(now, before) -> float | None:
    return round((now / before - 1) * 100, 2) if before == before and before else None


def _r2(value) -> float | None:
    return None if value is None or value != value else round(float(value), 2)


def _quotes(lake, day: date) -> dict[str, dict]:
    """Each share on its last day of trading up to `day`. `lake` holds no prices after it."""
    series = ", ".join(f"'{s}'" for s in SERIES)
    rows = lake.query(f"""
        with one as (select date, symbol, close, high, low from eod_adjusted
                     where date > ? and series in ({series}) and close > 0
                     qualify row_number() over (partition by symbol, date order by volume desc nulls last) = 1),
             moved as (select *, lag(close) over (partition by symbol order by date) as before from one),
             year as (select symbol, max(high) as top, min(low) filter (where low > 0) as bottom from one
                      where date > ? group by symbol)
        select m.symbol, m.date, m.close, m.before, y.top, y.bottom from moved m join year y using (symbol)
        where m.date >= ? qualify row_number() over (partition by m.symbol order by m.date desc) = 1
        order by m.symbol
    """, [day - timedelta(days=400), day - timedelta(days=365), day - timedelta(days=ACTIVE_DAYS)])
    paid = _dividends(lake, day)
    return {r.symbol: {"day": str(r.date)[:10], "price": _r2(r.close), "change_pct": _change(r.close, r.before),
                       "high": _r2(r.top), "low": _r2(r.bottom), "dividends": half_up(paid.get(r.symbol, 0.0)) if paid is not None else None}
            for r in rows.itertuples()}


def _dividends(lake, day: date) -> dict[str, Fraction] | None:
    """₹ a share paid in the year to `day`, in the same shares as the prices: ₹10 before a 1:1 bonus is ₹5 a share now."""
    if "corporate_actions" not in lake.datasets():
        return None
    got = lake.query("""
        select a.symbol, a.dividend, coalesce(p.factor, 1) as factor from corporate_actions a
        left join (select date, symbol, max(adj_factor) as factor from eod_adjusted where date > ? group by date, symbol) p
          on p.symbol = a.symbol and p.date = a.ex_date
        where a.kind = 'dividend' and a.dividend > 0 and a.ex_date > ? and a.ex_date <= ? order by a.symbol
    """, [day - timedelta(days=365), day - timedelta(days=365), day])
    paid: dict[str, Fraction] = {}
    for r in got.itertuples():
        paid[r.symbol] = paid.get(r.symbol, Fraction(0)) + exact(r.dividend) / exact(r.factor)
    return paid


def _indices(lake, day: date) -> dict[str, dict]:
    from .charts import INDICES

    names = {v: k for k, v in INDICES.items()}
    rows = lake.query(f"""
        select index as code, date, close, lag(close) over (partition by index order by date) as before from index_prices
        where date > ? and close > 0 and index in ({', '.join(repr(n) for n in names)})
        qualify row_number() over (partition by index order by date desc) = 1
    """, [day - timedelta(days=ACTIVE_DAYS)])
    found = {names[r.code]: {"day": str(r.date)[:10], "price": _r2(r.close), "change_pct": _change(r.close, r.before)} for r in rows.itertuples()}
    return {name: found[name] for name in INDICES if name in found}


def _filed_by(results: pd.DataFrame, filed: pd.Series, moment: datetime) -> pd.Series:
    """Which results were public at `moment`. NSE gives no time for about one in twenty. A company files its own and its group's
    together, so the other's time stands in; with neither, they count from UNTIMED_DAYS after the quarter, when even late ones are in."""
    when = pd.to_datetime(filed)
    when = when.fillna(when.groupby([results["symbol"], results["period_end"]]).transform("max"))
    when = when.fillna(pd.to_datetime(results["period_end"]) + timedelta(days=UNTIMED_DAYS))
    return when <= moment


def _profits(lake, day: date) -> dict[str, dict]:
    """earnings.json as it would have been at that day's close: only what companies had filed by then."""
    from . import financials
    from .results_reaction import filed_time

    results = lake.query("select * from financial_results")
    results = results[_filed_by(results, results["filed_at"].map(filed_time), datetime.combine(day, time(15, 30)))]
    # Splits, bonuses and demergers since then stay in: the prices are in today's shares too
    actions = financials.share_moves(lake)
    actions = actions[actions["kind"] != "rights"]
    patterns = None  # a second source for how many shares there are, as in financials.write_earnings
    if {"pledges", "shareholding"} <= set(lake.datasets()):
        patterns = earnings.patterns(lake.query("select symbol, fetched, shp_quarter_end, promoter_pct, promoter_shares from pledges"),
                                     lake.query("select symbol, quarter_end from shareholding"))
    keep = ("to", "profit", "shares", "sound", "demerged", "continuing", "own")
    return {s: {k: e[k] for k in keep if k in e} for s, e in financials.build_earnings(results, actions, patterns, lake).items()}


def _on_its_day(alert: dict) -> str:
    """An alert is written on its day: "X fell 5.4% today". Read a month later, the day needs its date."""
    when = date.fromisoformat(alert["date"])
    return alert["text"].replace(" today", f" on {when.day} {when:%b}") if alert["kind"] not in UNPRICED_ALERTS else alert["text"]


def without_new_prices(name: str, doc: dict | None, day: date) -> dict | None:
    """A twin made by leaving things out of the live file, for those that aren't worked out from the lake again."""
    if doc is None:
        return None
    if name == "alerts.json":
        kept = [a for a in doc["alerts"] if a["kind"] in UNPRICED_ALERTS or a["date"] <= day.isoformat()]
        return {**doc, "alerts": [{**a, "text": _on_its_day(a)} for a in kept]}
    if name == "rhp_evidence.json":  # a study of returns after listing, redone by hand: whole or not at all
        return doc if (doc.get("as_of") or "9999") <= day.isoformat() else None
    if name == "ipo_pipeline.json":  # each flag quotes that study; the API puts the sentence back if the study is old enough
        return {**doc, "issues": [{**i, "flags": [{**f, "track_record": None} for f in i.get("flags", [])]} for i in doc.get("issues", [])]}
    raise ValueError(f"no rule for {name}")


def write(lake, folder: Path = OUTPUT, live: Path = DATA_DIR, now: datetime | None = None) -> dict:
    """Every price-derived file as it stood on the cut-off day. None is replaced until all have been worked out."""
    from . import charts, crash_replay, dividends, etf, events, financials, ipo_record, sip_history, sme, trading, valuation
    from .jobs import event_study

    limit = last_day(now)
    old = lake.up_to(limit)
    found = old.query("select max(date)::varchar as day from eod_prices")["day"].iloc[0]
    if not isinstance(found, str):
        raise RuntimeError(f"the lake has no prices up to {limit}")
    day, today = date.fromisoformat(found[:10]), (now or datetime.now(timezone.utc)).astimezone(IST).date()
    builders = {
        "charts.json": lambda out: charts.write(old, out, today=day),
        "trading.json": lambda out: trading.write(old, out),
        "sme.json": lambda out: sme.write(old, out),  # NSE's lists and the lots in it aren't prices, and stay the newest
        "etfs.json": lambda out: etf.write(old, out),  # with no NAV newer than its prices: one gives the other away
        "events.json": lambda out: events.write(old, out, today=today),
        "financials.json": lambda out: financials.write(old, out, with_earnings=False),  # _profits has what had been filed by then
        "dividends.json": lambda out: dividends.write(old, out),  # every dividend, but its share of the price only up to that day
        "valuation_context.json": lambda out: valuation.write(old, out),
        "sip_history.json": lambda out: sip_history.write(old, out),
        "crash_replay.json": lambda out: crash_replay.write(old, out),
        "geo_analogues.json": lambda out: event_study.publish(old, out),
        "ipo_record.json": lambda out: ipo_record.write(old, out),
    }
    docs: dict[str, dict | None] = {}
    with tempfile.TemporaryDirectory() as tmp:
        for name in TWINS:
            source = Path(tmp) / name
            if name in builders:
                builders[name](source)
                docs[name] = json.loads(source.read_text(encoding="utf-8"))
            else:
                source = live / name
                docs[name] = without_new_prices(name, json.loads(source.read_text(encoding="utf-8")) if source.exists() else None, day)
            log.info(f"Delayed prices: {name} {'left out' if docs[name] is None else 'ready'}")
    # Which splits and bonuses the prices allow for: practice portfolios need it, or a halved price would look like a fall
    shares = str(lake.query("select max(date)::varchar as day from eod_prices")["day"].iloc[0])[:10]
    docs[PRICES] = {"as_of": day.isoformat(), "shares_as_of": shares, "generated": today.isoformat(), "lag_days": LAG_DAYS,
                    "source": "NSE end-of-day prices, adjusted for splits, bonuses, rights and demergers; profits filed by that day",
                    "indices": _indices(old, day), "stocks": _quotes(old, day), "profits": _profits(old, day)}
    folder.mkdir(parents=True, exist_ok=True)
    for name, doc in docs.items():  # prices.json comes last: it says which day the site is on
        if doc is None:
            (folder / name).unlink(missing_ok=True)
        else:
            write_atomic(folder / name, json.dumps({**doc, "prices_to": day.isoformat()}, separators=(",", ":"), ensure_ascii=False))
    return docs[PRICES]


# ── reading, in the API ─────────────────────────────────────────────────────

ROW_PRICES = ("price", "price_change_pct", "week52_high", "week52_low", "market_cap", "pe_ratio", "pb_ratio", "dividend_yield",
              "composite_score", "score_coverage")


def _pe(row: dict, price: float, value: float | None, profits: dict | None, day: date, count: dict | None) -> dict:
    """The P/E on that day: the value then over the profits filed by then. Yahoo's can't be dated, so it only checks ours."""
    live_pe, live_price = earnings._positive(row.get("pe_ratio")), earnings._positive(row.get("price"))
    then = {"price": price, "market_cap": value, "pe_ratio": live_pe * price / live_price if live_pe and live_price else None,
            "no_yahoo": row.get("no_yahoo")}
    got = earnings.choose(then, profits, day, count)
    return {"pe_ratio": None, "pe_from": UNDATED, "pe_to": None} if got["pe_from"] == earnings.YAHOO else got


def settle(rows: list[dict], doc: dict | None, filed: dict | None, promoters: dict | None, whole_market: bool,
           today: date | None = None, dividends: dict | None = None) -> list[dict]:
    """
    Copies of the `stocks` rows with every price-derived column as it stood on the day of `doc` (prices.json), or empty
    where it doesn't say. Margin, return on equity, growth and promoter holding stay the newest filed. The live price
    and market value are read for one thing, how many shares there are: the one divided by the other.
    """
    quotes, profits = ((doc or {}).get(k) or {} for k in ("stocks", "profits"))
    counts = (filed or {}).get("counts") or {}
    day = date.fromisoformat(doc["as_of"]) if doc else None
    out = []
    for row, now in zip(rows, earnings.settle(rows, filed, today=today, rescore=False, promoters=promoters, dividends=dividends)):
        new = {**now, **dict.fromkeys(ROW_PRICES), "price_at": None, "pe_from": None, "pe_to": None}
        q = quotes.get(row.get("symbol"))
        if q and day:
            live_price, live_value = earnings._positive(now.get("price")), earnings._positive(now.get("market_cap"))
            value = round(live_value / live_price * q["price"], 1) if live_price and live_value else None
            new |= {"price": q["price"], "price_change_pct": q["change_pct"], "price_at": f"{q['day']}T10:00:00+00:00",
                    "week52_high": q["high"], "week52_low": q["low"], "market_cap": value,
                    "dividend_yield": round(100 * q["dividends"] / q["price"], 2) if q["dividends"] is not None else None,
                    **_pe(row, q["price"], value, profits.get(row["symbol"]), day, counts.get(row["symbol"]))}
        if (profits.get(row.get("symbol")) or {}).get("to") != ((filed or {}).get("companies", {}).get(row.get("symbol")) or {}).get("to"):
            new["one_off"] = None  # exceptional items in the newest four quarters, not in the four behind this P/E
        # The P/E may be on four other quarters than the margin and the return on equity beside it
        new["one_offs"] = one_offs.lasting(((filed or {}).get("one_offs") or {}).get(row.get("symbol")), new,
                                           ((filed or {}).get("companies") or {}).get(row.get("symbol")), today or date.today(),
                                           ((filed or {}).get("partial") or {}).get(row.get("symbol")))
        if filed_rules.in_a_year(new.get("split_up"), today or date.today()):
            new["dividend_yield"] = None  # paid by the company it was; the year's range in prices.json is adjusted for it
        out.append(new)
    if doc and whole_market:  # fewer companies can't be scored against their peers, and the saved scores hold today's P/E
        from .blend import rescore_rows

        for new, score in zip(out, rescore_rows(out)):
            new["composite_score"], new["score_coverage"] = score.composite, score.coverage
    return out


class PricesAsOf:
    """
    Says on every answer which day the prices are from, so that no page has to guess. Only added with the switch on.

        X-Prices-As-Of: 2026-11-23; shares=2026-12-24    closing prices of 23 November, in the shares of 24 December
        X-Prices-As-Of: none                             switched on, but there are no prices that are old enough
    """

    def __init__(self, app, as_of):
        self.app, self.as_of = app, as_of

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            return await self.app(scope, receive, send)

        async def told(message):
            if message["type"] == "http.response.start":
                message["headers"] = [*message["headers"], (HEADER.lower().encode(), (self.as_of() or NO_PRICES).encode()),
                                      (b"access-control-expose-headers", HEADER.encode())]
            await send(message)

        await self.app(scope, receive, told)
