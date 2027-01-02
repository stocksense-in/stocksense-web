"""
With delayed prices on, nothing newer than the cut-off may leave the API, whichever route is asked.

The proof is in two halves. Here: every route is asked twice, in two worlds that differ in every price since the
cut-off, and has to answer the same both times. (tests/test_delayed.py does the same to the files the engine makes.)
With the switch off the two worlds must give different answers, or the made-up data would prove nothing.

A new route fails until it is listed in ROUTES; a new data file until it is in delayed.TWINS or delayed.NOT_PRICED.
"""

import copy
import re
import sys
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

import pandas as pd
import pytest
from fastapi.routing import APIRoute
from fastapi.testclient import TestClient

from conftest import row
from stocksense import charts, delayed, published, rhp, sip_history
from stocksense.api import create_app
from stocksense.config import DATA_DIR
from stocksense.market import DelayedMarket, MarketData
from stocksense.sources.news import Headline

api = sys.modules["stocksense.api.app"]  # the module; the package names its app the same
TODAY = datetime.now(delayed.IST).date()
NOW = datetime.now(timezone.utc)
LIMIT = delayed.last_day()
OLD, NEW = LIMIT.isoformat(), TODAY.isoformat()

PRICED, PLAIN = "comes from prices", "doesn't"
# path as the app writes it: (does it come from prices, what to ask for)
ROUTES = {
    "/health": (PRICED, ["/health"]),
    "/market/indices": (PRICED, ["/market/indices"]),
    "/market/overview": (PRICED, ["/market/overview"]),
    "/sectors": (PLAIN, ["/sectors"]),
    "/stocks": (PRICED, ["/stocks", "/stocks?sort=market_cap&cap=large", "/stocks?sort=change_pct", "/stocks?sort=pe&max_pe=20",
                         "/stocks?insiders=buying", "/stocks?symbols=TCS,FRESH", "/stocks?ideas=true"]),
    "/stocks/search": (PRICED, ["/stocks/search?q=limited"]),
    "/stocks/work": (PRICED, ["/stocks/work"]),  # what each company is worth, and how much of it is traded
    "/stocks/names": (PRICED, ["/stocks/names"]),  # the largest first, by market value
    "/directory": (PLAIN, ["/directory"]),
    "/addresses": (PLAIN, ["/addresses"]),
    "/stocks/{symbol}/business": (PLAIN, ["/stocks/TCS/business"]),
    "/stocks/actions": (PLAIN, ["/stocks/actions?symbols=TCS"]),
    "/learn/metrics": (PRICED, ["/learn/metrics?sector=it"]),
    "/learn/metrics/{metric}": (PRICED, ["/learn/metrics/pe"]),  # the other five: test_only_the_pe_of_the_metrics_moves_with_prices
    "/learn/sip-history": (PRICED, ["/learn/sip-history"]),
    "/learn/crashes": (PRICED, ["/learn/crashes"]),
    "/stocks/{symbol}/dividends": (PRICED, ["/stocks/TCS/dividends"]),
    "/stocks/{symbol}/trading": (PRICED, ["/stocks/TCS/trading"]),
    "/stocks/sme/{symbol}": (PRICED, ["/stocks/sme/TINY"]),
    "/etfs": (PRICED, ["/etfs", "/etfs?q=funds", "/etfs?symbols=FUNDBEES"]),
    "/etfs/{symbol}": (PRICED, ["/etfs/FUNDBEES"]),
    "/stocks/{symbol}/holders": (PLAIN, ["/stocks/TCS/holders"]),
    "/stocks/{symbol}/concall": (PLAIN, ["/stocks/TCS/concall"]),
    "/stocks/{symbol}/events": (PRICED, ["/stocks/TCS/events"]),
    "/themes": (PRICED, ["/themes"]),
    "/themes/{theme_id}": (PRICED, ["/themes/water"]),
    "/economy": (PLAIN, ["/economy"]),
    "/alerts": (PRICED, ["/alerts?days=30", "/alerts?kind=price_move"]),
    "/calendar": (PLAIN, ["/calendar"]),
    "/stocks/{symbol}/news": (PLAIN, ["/stocks/TCS/news"]),  # headlines may quote a price: the publisher's words, not covered
    "/stocks/{symbol}/financials": (PRICED, ["/stocks/TCS/financials"]),
    "/stocks/{symbol}": (PRICED, ["/stocks/TCS", "/stocks/FRESH"]),
    "/stocks/{symbol}/history": (PRICED, [f"/stocks/{s}/history?range={r}" for s in ("TCS", "NIFTY50", "SENSEX") for r in ("1d", "5d", "1mo", "1y", "5y")]),
    "/news": (PLAIN, ["/news"]),
    "/geopolitics": (PLAIN, ["/geopolitics"]),
    "/geopolitics/analogues": (PRICED, ["/geopolitics/analogues"]),
    "/geopolitics/analogues/{code}": (PRICED, ["/geopolitics/analogues/crude"]),
    "/ipos": (PLAIN, ["/ipos"]),  # offer prices and bids, not a market's prices
    "/ipos/pipeline": (PRICED, ["/ipos/pipeline"]),
    "/ipos/record": (PRICED, ["/ipos/record"]),
    "/ipos/listings": (PRICED, ["/ipos/listings?days=365"]),
    "/mf/categories": (PLAIN, ["/mf/categories"]),  # NAVs: docs/decisions.md 47
    "/mf/funds": (PLAIN, ["/mf/funds"]),
    "/mf/funds/{code}": (PLAIN, ["/mf/funds/1"]),
    "/prospectus/rules": (PRICED, ["/prospectus/rules"]),
    "/prospectus/scan": (PRICED, ["POST"]),
}
# Where a date newer than the cut-off may stand, because it isn't the day of a price: (route, key)
NEWER = {
    "updated_at", "generated_at", "published", "released",  # when something was read, written or published
    ("/health", "files"), ("/alerts", "days"), ("/alerts", "date"), ("/calendar", "date"), ("/calendar", "start"), ("/calendar", "end"),
    ("/stocks/{symbol}/financials", "filed"), ("/stocks/{symbol}/events", "at"), ("/stocks/{symbol}/events", "as_of"),
    ("/ipos", "opens"), ("/ipos", "closes"), ("/ipos/pipeline", "filed"), ("/ipos/listings", "listed"),
    ("/mf/categories", "as_of"), ("/mf/funds", "as_of"), ("/mf/funds", "nav_date"), ("/mf/funds/{code}", "nav_date"), ("/mf/funds/{code}", "date"),
    ("/learn/metrics/{metric}", "read_on"),  # filings; the period they cover ends long before
    ("/stocks/{symbol}/business", "date"), ("/stocks/actions", "as_of"), ("/stocks/actions", "ex_date"), ("/economy", "as_of"),
}


# ── the made-up data: `k` multiplies every price since `until` ──────────────

def _days(until: str, back: int = 420) -> pd.DatetimeIndex:
    return pd.bdate_range(end=until, periods=back)


def _closes(until: str, k: float) -> pd.DataFrame:
    days = _days(until)
    return pd.concat([pd.DataFrame({"date": days, "symbol": s, "close": [base * (1 + i / 1000) * (k if d.date() > LIMIT else 1) for i, d in enumerate(days)]})
                      for s, base in (("TCS", 100.0), ("INFY", 200.0), ("NIFTY50", 20_000.0))])


def _stock_deal(day: str, k: float) -> dict:
    return {"date": day, "kind": "bulk", "client": "A Fund", "side": "buy", "quantity": 100, "price": 10 * k, "value_cr": 11 * k}


def priced_files(until: str, k: float) -> dict[str, dict]:
    """Every file with prices in it, as an export run on `until` would write it."""
    study = {"sector": "IT Services", "horizon_days": 1, "n": 5, "mean_excess_pct": k, "median_excess_pct": k, "hit_rate": 0.5,
             "ci_low_pct": -k, "ci_high_pct": k, "baseline_pct": 0.0, "notable": False}
    sip = sip_history.build(pd.DataFrame({"date": _days(until, 1600), "close": [100 * (k if d.date() > LIMIT else 1) + i / 10 for i, d in enumerate(_days(until, 1600))]}), periods=(3,))
    flag = {"id": "losses", "title": "Has been making losses", "severity": "high", "summary": "Lost money", "track_record": f"did {k}"}
    return {
        "charts.json": charts.build(_closes(until, k)),
        "trading.json": {
            "source": "NSE", "as_of": until, "study": {"since": "2011-01-31", "gains": [5], "groups": [{"from": 1, "to": 100, "periods": {
                "1m": {"cases": 9, "closed": [k], "touched": [k], "lower": 1.0, "halved": 0.0, "stopped": 0.0}}}]},
            "companies": {"TCS": {"last_day": until, "first_day": None, "series": "EQ", "typical": round(1000 * k), "recent": round(900 * k),
                                  "sessions": 60, "days_traded": 60, "one_price_days": 0, "group": 0, "moves": {"1m": {"pct": k, "market_pct": k}},
                                  "fall": {"pct": -k, "high_date": "2025-01-01", "low_date": until, "back_date": None}}}},
        "sme.json": {"source": "NSE", "as_of": until, "lots": {"TINY": 1200}, "watch": None, "companies": {"TINY": {
            "last_day": until, "first_day": None, "series": "SM", "typical": round(1000 * k), "recent": round(900 * k), "sessions": 60, "days_traded": 60,
            "one_price_days": 0, "moves": {"1m": {"pct": k, "market_pct": k}}, "fall": None, "price": 10 * k}}},
        "etfs.json": {"source": "NSE and AMFI", "as_of": until, "nav_to": until, "days": [until], "weeks": [until], "closed": [], "etfs": [{
            "symbol": "FUNDBEES", "was": ["FUNDS"], "isin": "INF1", "code": 1, "name": "A Funds ETF", "amc": "A", "kind": "shares", "group": "broad", "follows": "Nifty 50", "pays_out": False,
            "launched": None, "listed": None, "price": 10 * k, "price_date": until, "split": None, "nav": 9 * k, "nav_date": until,
            "gap": {"pct": k, "date": until, "price": 10 * k, "nav": 9 * k, "year": {"days": 60, "from": until, "typical": k, "middle": k, "wide": 1, "low": -k, "low_date": until, "high": k, "high_date": until}},
            "traded": {"typical": round(1000 * k), "sessions": 60, "none": 0, "quiet": 1, "last_day": until},
            "returns": {"y1": k, "y3": k, "y5": None, "since": {"pct": k, "from": "2016-12-23"}}, "price_1y": k, "fall": {"pct": -k, "peak": "2020-01-01", "trough": until, "recovered": None}, "year": None,
            "alike": None, "w0": 0, "w": [9 * k], "gaps": [k]}]},
        "alerts.json": {"generated_at": NEW, "days": [NEW, until], "alerts": [
            {"date": until, "symbol": "TCS", "kind": "price_move", "value": 6 * k, "text": f"TCS rose {6 * k}%"},
            {"date": until, "symbol": "TCS", "kind": "big_deal", "value": 60 * k, "text": f"Somebody bought ₹{60 * k} cr"},
            {"date": NEW, "symbol": "TCS", "kind": "results_filed", "value": None, "text": "TCS filed its results"}]},
        "events.json": {"generated_at": NEW, "source": "NSE", "since": "2025-01-01", "insiders_until": until, "deals_since": "2026-01-01", "companies": {"TCS": {
            "announcements": [{"at": f"{NEW}T10:00", "group": "results", "category": "Results", "title": "Results", "link": None}], "counts": {"results": 1},
            "insiders": {"bought_cr": 5 * k, "sold_cr": 0.0, "buys": 1, "sells": 0, "trades": [
                {"date": until, "person": "P", "role": "Director", "side": "buy", "value_cr": 5 * k, "pct_after": 1.0}]},
            "deals": [_stock_deal(until, k)]}}},
        "financials.json": {"source": "NSE", "unit": "₹ crore", "companies": {"TCS": {
            "basis": "consolidated", "kind": "company", "revenue_means": "revenue", "quarters": [], "years": [], "margin_history": None,
            "reactions": [{"period_end": "2026-06-30", "filed": f"{NEW} 18:00:00", "revenue_yoy_pct": 1.0, "profit_yoy_pct": 2.0,
                           "move_1d_pct": k, "excess_1d_pct": k, "move_5d_pct": k, "excess_5d_pct": k}] if until > OLD else [],
            "reaction_note": f"After {k} results", "metrics": {"as_of": "2026-06-30", "net_margin": 1.0, "revenue_cagr_3yr": 1.0, "roe": 1.0, "debt_equity": 0.1}}}},
        "dividends.json": {"generated": NEW, "source": "NSE", "companies": {"TCS": {
            "years": [], "ttm_per_share": 4.0, "paid_years_in_a_row": 3, "last_dividend": {"ex_date": OLD, "per_share": 4.0}, "capital_actions": [],
            "large": [{"ex_date": (date.fromisoformat(until) - timedelta(days=4)).isoformat(), "per_share": 4.0, "pct": 3 * k}]}}},
        "valuation_context.json": {"market_index": "NIFTY_50", "sector_index": {"it": "NIFTY_IT"}, "indices": {c: {
            "as_of": until, "since": "2021-04-01", "years": 5.0, "pe": 20 * k, "median_pe": 25.0, "p25_pe": 20.0, "p75_pe": 30.0,
            "higher_than_pct_of_days": 40, "reading": "around its usual level"} for c in ("NIFTY_50", "NIFTY_IT")}},
        "sip_history.json": sip,
        "crash_replay.json": {"as_of": until, "episodes": [{
            "id": "a", "index": "NIFTY 50", "every": "2 weeks", "start": "2020-01-01", "end": "2020-11-01", "dividend_yield": None, "steps": [], "monthly": [],
            "fall": {"high_date": "2020-01-01", "high": 100.0, "low_date": "2020-03-23", "low": 60.0, "pct": -0.4, "back_date": until}, "path": [[until, 100 * k]]}]},
        "geo_analogues.json": {"generated_at": NEW, "data_from": "2012-01-01", "data_through": until, "benchmark": "NIFTY 50", "horizons_days": [1],
                               "method": "m", "notable_share": {"1": 0.05 * k}, "sector_sources": {}, "events": [
                                   {"code": "crude", "label": "Crude jumps", "rule": "r", "occurrences": 5, "first": "2013-01-01", "last": until,
                                    "recent": [{"date": until, "evidence": []}], "sectors": [study]}]},
        "rhp_evidence.json": {"as_of": until, "listed_from": "2016-02", "listed_to": "2026-05", "rules": {"losses": {
            "flagged": 100, "clear": 300, "verdict": "no clear difference", "median_flagged": -0.1 * k, "median_clear": 0.0, "weak_flagged": 0.5, "weak_clear": 0.4}}},
        "ipo_record.json": {"as_of": until, "index": "NIFTY 500", "includes_dividends": False, "bands": [0.0], "left_out": {}, "boards": {"mainboard": {
            "issues": 10, "first": "2016-02-01", "last": until, "gone": 0, "after": {}, "years": [],
            "day_one": {"n": 10, "p10": 0.1, "p25": 0.1, "p50": 0.2 * k, "p75": 0.3, "p90": 0.4, "mean": 0.2, "below": 3, "bands": [3, 7]}}},
            "recent": {"FRESH": [until, 10 * k, 50 * k, until]} if until > OLD else {}},
        "ipo_pipeline.json": {"generated": NEW, "window_days": 45, "issues": [{"company": "Fresh Limited", "filed": NEW, "url": "https://sebi", "price_band": None,
                                                                              "price_band_url": None, "pages": 10, "flags": [flag], "clear": 3, "low": 0}]},
    }


def plain_files() -> dict[str, dict]:
    return {
        "calendar.json": {"generated_at": NEW, "start": NEW, "end": NEW, "events": [
            {"date": NEW, "kind": "results", "symbol": "TCS", "company": "TCS", "detail": "Results", "amount": None, "last_day": None, "confirmed": True, "source_url": None}]},
        "share_actions.json": {"as_of": NEW, "since": "2026-01-01", "symbols": {"TCS": [{"ex_date": NEW, "shares": 2, "dividend": None, "other": None, "subject": "Bonus 1:1"}]}},
        "share_names.json": {"as_of": NEW, "was": {"OLDTCS": "TCS"}, "sme": [["TINY", "Tiny Limited"]]},
        "holders.json": {"generated": NEW, "source": "NSE", "companies": {"TCS": {"quarters": [], "pledge": None}}},
        "business.json": {"source": "filings", "companies": {"TCS": {"about": {"quote": "It writes software.", "source": "Annual report, page 9", "date": NEW, "link": None}, "risks": []}}},
        "concalls.json": {"generated": NEW, "source": "NSE", "companies": {"TCS": {
            "filed": "2026-10-20", "source": "https://nse", "previous_filed": None, "highlights": [], "guidance": [], "changes": []}}},
        "themes.json": {"generated_at": NEW, "since": "2024-01-01", "source": "filings", "left_out": [], "themes": [{
            "id": "water", "name": "Water", "line": "Pipes", "what": "w", "why": "y", "wrong": [], "counts": "c", "companies": [
                {"symbol": s, "near": True, "share": None, "filings": 1, "latest": "2026-08-01", "evidence": []} for s in ("TCS", "INFY", "WIPRO", "SBIN", "ICICIBANK")]}]},
        "economy.json": {"as_of": NEW, "series": []},
        "mf.json": {"as_of": NEW, "generated": NEW, "notes": {}, "categories": [], "weeks": [NEW], "funds": [FUND]},
        "insolvency.json": {"generated_at": NEW, "companies": {}},
        "ipo_prospectus.json": {"generated": NEW, "ipos": {}},
    }


FUND = {
    "code": 1, "name": "A Fund", "amc": "A", "group": "Equity", "category": "Flexi Cap", "isin": None, "nav": 10.0, "nav_date": NEW, "launched": None,
    "history_from": "2016-01-01", "age_years": 10.0, "min_investment": 500.0, "expense_ratio": None, "return_1y": 1.0, "return_3y": 1.0, "return_5y": 1.0,
    "rolling_3y_beat_pct": 50.0, "rolling_3y_periods": 9, "volatility": 1.0, "max_drawdown": -1.0, "drawdown_peak": None, "drawdown_trough": None, "w0": 0, "w": [10.0],
}
SYMBOLS = {"TCS": ("it", 800_000), "INFY": ("it", 420_000), "WIPRO": ("it", 250_000), "SBIN": ("bank", 790_000), "ICICIBANK": ("bank", 950_000), "FRESH": ("fmcg", 9_000)}


def rows(k: float) -> list[dict]:
    """Supabase's rows: every column that comes from a price moves with `k`, each stock by its own amount."""
    out = []
    for n, (symbol, (sector, cap)) in enumerate(SYMBOLS.items()):
        move = 1 + (k - 1) * (n + 1) / 3
        out.append({**row(symbol, sector, cap=cap * move, price=100.0 * (n + 1) * move, chg=k + n, score=min(99, int(40 * k) + n), pe=(15 + n) * move),
                    "week52_high": 900.0 * k, "week52_low": 10 * k, "pb_ratio": 3 * k, "dividend_yield": 1 / k, "last_updated": f"{NEW}T00:00:00"})
    return out


def prices_file(until: str = OLD) -> dict:
    """delayed/prices.json. FRESH was listed after the cut-off, so it isn't there."""
    quotes = {s: {"day": until, "price": 90.0 * (n + 1), "change_pct": n - 1.5, "high": 120.0 * (n + 1), "low": 50.0, "dividends": 3.0}
              for n, s in enumerate(SYMBOLS) if s != "FRESH"}
    return {"as_of": until, "shares_as_of": NEW, "generated": NEW, "lag_days": 30, "source": "NSE", "stocks": quotes,
            "indices": {"NIFTY50": {"day": until, "price": 24_000.0, "change_pct": 0.4}},
            "profits": {s: {"to": "2026-09-30", "profit": 9000.0 + n, "shares": [cap / (100.0 * (n + 1))], "sound": True}
                        for n, (s, (_, cap)) in enumerate(SYMBOLS.items()) if s != "SBIN"}}  # only Yahoo has a P/E for SBIN


class Nse:
    @staticmethod
    def past_issues():
        return [{"symbol": "TCS", "company": "TCS", "securityType": "EQ", "listingDate": (LIMIT - timedelta(days=20)).strftime("%d-%b-%Y"), "issuePrice": "80"},
                {"symbol": "FRESH", "company": "Fresh Limited", "securityType": "EQ", "listingDate": TODAY.strftime("%d-%b-%Y"), "issuePrice": "80"}]

    @staticmethod
    def current_issues():
        return [{"symbol": "ABC", "companyName": "ABC", "issueStartDate": TODAY.strftime("%d-%b-%Y"), "issueEndDate": TODAY.strftime("%d-%b-%Y"), "issuePrice": "Rs.90 to Rs.100"}]

    upcoming_issues = staticmethod(lambda: [])
    category_subscription = staticmethod(lambda symbol: {})


def twins(until: str = OLD) -> dict[str, dict]:
    files = {**priced_files(until, 1.0), delayed.PRICES: prices_file(until)}
    return {f"{delayed.FOLDER}/{name}": {**doc, "prices_to": until} for name, doc in files.items()}


def client(monkeypatch, k: float, late: dict[str, dict] | None = None) -> TestClient:
    """The API in the world where every new price is `k` times what it might have been. `late`: the files of
    data/delayed/, with the switch on; None leaves it off."""
    files = {**plain_files(), **priced_files(NEW, k), **(late or {})}
    seen = []

    def read(path: Path):
        name = path.relative_to(DATA_DIR).as_posix()
        seen.append(name)
        return copy.deepcopy(files.get(name))

    def yahoo(symbol, range_):
        assert late is None, "Yahoo's charts are live"
        return [(int(datetime.now(timezone.utc).timestamp()), 100 * k)]

    monkeypatch.setattr(api, "_load_json", read)
    monkeypatch.setattr(api.chart, "history", yahoo)
    monkeypatch.setattr(rhp, "_evidence_doc", lambda: files["rhp_evidence.json"])
    monkeypatch.setattr(api.scan_worker, "scan", lambda data, stop=None: {"pages": 1, "clear": [], "findings": [
        {"id": "losses", "title": "Losses", "severity": "high", "summary": "s", "why": "w", "evidence": [], "track_record": rhp.track_record("losses")}]})
    live = {"rows": rows(k), "price_rows": [{"symbol": s, "price": 111.0 * k, "change_pct": k, "updated_at": f"{NEW}T09:00:00"} for s in (*SYMBOLS, "NIFTY50", "SENSEX")],
            "charts": files["charts.json"]}
    market = MarketData(**live) if late is None else DelayedMarket(**live, prices=lambda: api.load_delayed(delayed.PRICES))
    news = [Headline("Oil jumps as war spreads", "https://x", "Paper", NOW)]
    app = create_app(market=market, nse=Nse, headlines=lambda: news, company_headlines=lambda name: news, isins=dict, delayed=late is not None)
    out = TestClient(app)
    out.files_read = seen
    return out


def ask(c: TestClient, path: str, url: str):
    res = c.post(path, files={"file": ("a.pdf", b"%PDF", "application/pdf")}) if url == "POST" else c.get(url)
    assert res.status_code == 200, f"{url}: {res.status_code} {res.text[:200]}"
    return res


def everything(c: TestClient) -> dict[tuple[str, str], object]:
    clock = re.compile(r'"updated_at":"[^"]+"')  # two routes say when they were asked
    return {(path, url): clock.sub("", ask(c, path, url).text) for path, (_, urls) in ROUTES.items() for url in urls}


def dates_in(value, key=""):
    """(key, day) for every date and Unix time in an answer."""
    if isinstance(value, dict):
        for k, v in value.items():
            yield from dates_in(v, "files" if key == "files" else k)
    elif isinstance(value, list):
        for v in value:
            yield from dates_in(v, key)
    elif isinstance(value, str):
        yield from ((key, day) for day in re.findall(r"\b20\d\d-\d\d-\d\d\b", value))
        yield from ((key, datetime.strptime(d, "%d %B %Y").date().isoformat()) for d in re.findall(r"\b\d{1,2} [A-Z][a-z]+ 20\d\d\b", value))
    elif key == "t":
        yield key, datetime.fromtimestamp(value, delayed.IST).date().isoformat()


# ── the tests ───────────────────────────────────────────────────────────────

def test_every_route_and_file_is_classified(monkeypatch):
    app = client(monkeypatch, 1.0).app
    there = {r.path for r in app.routes if isinstance(r, APIRoute)}
    assert there == set(ROUTES), "say in ROUTES whether a new route's answer comes from prices, and give it something to be asked"
    assert set(published.FILES) == set(delayed.PRICED) | set(delayed.NOT_PRICED), "say in delayed.py whether a new file has prices in it"
    assert not set(delayed.PRICED) & set(delayed.NOT_PRICED)


def test_with_the_switch_off_answers_follow_the_newest_prices(monkeypatch):
    """So the made-up data does reach every priced route, and the test below means something."""
    one, two = everything(client(monkeypatch, 1.0)), everything(client(monkeypatch, 1.3))
    for path, (kind, urls) in ROUTES.items():
        moved = [url for url in urls if one[path, url] != two[path, url]]
        # /health says when the prices are from, which is the same day in both
        assert (kind == PRICED) == bool(moved) or path == "/health", f"{path} is classified wrongly, or its made-up data has no price in it"


def test_only_the_pe_of_the_metrics_moves_with_prices(monkeypatch):
    """The site keeps the other five in its pages for hours, where the switch can't reach them (docs/decisions.md 72)."""
    one, two = client(monkeypatch, 1.0), client(monkeypatch, 1.3)
    asked = {m: [c.get(f"/learn/metrics/{m}").json() for c in (one, two)] for m in ("pe", "roe", "de", "margin", "promoter", "cagr")}
    assert all(a["everyone"]["companies"] for a, _ in asked.values())
    assert [m for m, (a, b) in asked.items() if a != b] == ["pe"]


def test_with_the_switch_on_no_new_price_changes_any_answer(monkeypatch):
    one, two = everything(client(monkeypatch, 1.0, twins())), everything(client(monkeypatch, 1.3, twins()))
    assert [url for url in one if one[url] != two[url]] == []


def test_with_the_switch_on_no_price_is_dated_after_the_cut_off(monkeypatch):
    c = client(monkeypatch, 1.3, twins())
    for path, (_, urls) in ROUTES.items():
        for url in urls:
            res = ask(c, path, url)
            assert res.headers[delayed.HEADER] == f"{OLD}; shares={NEW}"  # the day of the prices, and the splits they allow for
            newer = {(key, day) for key, day in dates_in(res.json()) if day > OLD and key not in NEWER and (path, key) not in NEWER}
            assert not newer, f"{url} dates a price after {OLD}, or a new kind of date has to go in NEWER"


def test_with_the_switch_on_live_price_files_are_not_even_opened(monkeypatch):
    c = client(monkeypatch, 1.3, twins())
    everything(c)
    assert not set(c.files_read) & set(delayed.PRICED)
    assert {f"{delayed.FOLDER}/{name}" for name in delayed.TWINS} <= set(c.files_read)


@pytest.mark.parametrize("late", [{}, twins(NEW), {k: {**v, "prices_to": None} for k, v in twins().items()}], ids=["missing", "too new", "undated"])
def test_without_prices_that_are_old_enough_there_are_none(monkeypatch, late):
    c = client(monkeypatch, 1.3, late)
    assert c.get("/market/indices").json() == [] and c.get("/market/indices").headers[delayed.HEADER] == "none"
    stock = c.get("/stocks/TCS").json()["stock"]
    assert {stock[f] for f in ("price", "change_pct", "market_cap", "pe", "pb", "dividend_yield", "week52_high", "week52_low", "price_at", "score")} == {None}
    assert stock["roe"] is not None  # filings don't wait
    assert c.get("/stocks/TCS/history").json()["points"] == [] and c.get("/stocks/TCS/trading").status_code == 404
    assert c.get("/alerts?days=30").json()["alerts"] == [] and c.get("/geopolitics/analogues").status_code == 503
    assert c.get("/learn/metrics?sector=it").json()["market_note"] is None
    assert all(r["price"] is None and r["return_pct"] is None for r in c.get("/ipos/listings?days=365").json())
    assert all(r["track_record"] is None for r in c.get("/prospectus/rules").json())
    overview = c.get("/market/overview").json()
    assert overview["movers"] == {"gainers": [], "losers": []} and overview["sectors"] == [] and overview["top_scored"] == []
    health = c.get("/health").json()
    assert health["status"] == "degraded" and "delayed/prices.json" in health["old_files"]


def test_figures_belong_to_the_day_of_the_price(monkeypatch):
    c = client(monkeypatch, 1.3, twins())
    body = c.get("/stocks/TCS").json()
    s = body["stock"]
    assert (s["price"], s["change_pct"], s["price_at"][:10], s["week52_high"]) == (90.0, -1.5, OLD, 120.0)
    assert s["market_cap"] == pytest.approx(800_000 * 0.9, rel=1e-6)  # ₹90 for the shares there are
    assert s["pe"] == pytest.approx(s["market_cap"] / 9000, abs=0.01) and s["pe_from"] == "filings"
    assert s["dividend_yield"] == pytest.approx(3 / 90 * 100, abs=0.01)
    assert s["pb"] is None  # nobody says which day its book value is from
    assert "today" not in str(body["score"]["breakdown"]).lower().replace("today's margin", "")
    note = c.get("/stocks/TCS/dividends").json()["note"]
    assert "3.3% yield" in note and "₹90" not in note
    # Yahoo's P/E can't be set beside an older price, so SBIN has none, and says why
    sbin = c.get("/stocks/SBIN").json()
    assert sbin["stock"]["pe"] is None and sbin["stock"]["pe_from"] == "undated" and "doesn't say which results" in sbin["pe_note"]
    # Not listed yet on that day
    fresh = c.get("/stocks/FRESH").json()["stock"]
    assert fresh["price"] is None and fresh["market_cap"] is None


def test_the_switch_can_not_be_half_on(monkeypatch):
    with pytest.raises(TypeError):
        create_app(market=MarketData(rows=[]), delayed=True)
    from stocksense import config

    for said, on in (("on", True), ("ON", True), ("yess", True), ("off", False), ("", False), ("0", False)):
        monkeypatch.setenv("STOCKSENSE_DELAYED_PRICES", said)
        config.get_settings.cache_clear()
        assert config.get_settings().delayed_prices is on, said
    config.get_settings.cache_clear()


def test_with_the_switch_off_nothing_says_so(monkeypatch):
    assert delayed.HEADER not in client(monkeypatch, 1.0).get("/stocks/TCS").headers


def test_the_cut_off_leaves_thirty_whole_days():
    at = lambda text: delayed.last_day(datetime.fromisoformat(text))  # noqa: E731
    assert at("2026-12-25T00:01:00+05:30") == date(2026, 11, 24)  # closed at 15:30 that day, 30 days and 8 hours before
    assert at("2026-12-24T20:00:00+00:00") == date(2026, 11, 24)  # already the 25th in India
    assert at("2026-12-24T18:00:00+00:00") == date(2026, 11, 23)
