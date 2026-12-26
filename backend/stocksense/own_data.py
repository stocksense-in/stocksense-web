"""
One switch for a site with nothing from Yahoo Finance or Screener.in on it.

    STOCKSENSE_NO_YAHOO=on      on the API's host, and on the engine PC if it publishes the data files; off by default

Their terms don't allow republishing, and they refuse requests without warning. With the switch off, their figures
still fill the gaps the filings leave (docs/decisions.md 43, 49 and 62). With it on, `rows` empties every column they
wrote before anything else reads it, and puts in what filings and the exchange give:

  price, day move     the exchange's last close (charts.json)
  52-week high, low   of its closing prices, which are the ones charts.json holds
  market value        that close × the shares the company has filed (share_count.py)
  price to book       that value ÷ the owners' equity on its last half-year balance sheet
  dividend yield      dividends of the last twelve months ÷ that close
  name, sector        NSE's name; the sector from the company's own filings (filed_sector.py), "Other" when they don't settle it

P/E, return on equity, margin, growth, promoter holding and debt to equity then come from filings or not at all, and
Yahoo's silence no longer confirms anything. Charts it alone has (one day, SENSEX) are gone, and so is the part of the
geopolitics study that rests on its commodity and currency prices.
"""

from __future__ import annotations

import json
from datetime import date, timedelta

from . import share_count

# Every column of the `stocks` table that Yahoo's or Screener.in's figures can reach, the scores worked out from them included.
COLUMNS = ("name", "sector", "industry", "market_cap", "price", "price_change_pct", "week52_high", "week52_low", "pe_ratio", "pb_ratio",
           "roe", "debt_equity", "net_margin", "dividend_yield", "promoter_holding", "revenue_cagr_3yr", "composite_score",
           "score_coverage", "last_updated")
PARTS = {"companies": "more_companies", "counts": "more_counts", "sheets": "more_sheets", "one_offs": "more_one_offs"}  # of earnings.json, from own_figures.py
INDICES = ("SENSEX",)  # the one index NSE's files don't have

# NSE's old industry labels, on the announcements of companies listed before it stopped giving them. filed_sector.py reads them
# as one witness among others; `sector` below is what is left when its file is missing.
INDUSTRIES = {
    "bank": ("Banks",),
    "nbfc": ("Finance", "Finance - Housing", "Financial Institution"),
    "it": ("Computers - Software",),
    "electronics": ("Computers - Hardware", "Telecommunication - Equipment", "Cables - Telecom", "Electronics - Industrial"),
    "auto": ("Auto Ancillaries", "Tyres", "Automobiles - 4 Wheelers", "Automobiles - 2 And 3 Wheelers"),
    "telecom": ("Media & Entertainment", "Telecommunication - Services", "Printing And Publishing"),
    "consumer": ("Textile Products", "Textiles - Cotton", "Textiles - Synthetic", "Hotels", "Gems Jewellery And Watches",
                 "Consumer Durables", "Leather And Leather Products", "Cycles"),
    "fmcg": ("Sugar", "Food And Food Processing", "Personal Care", "Tea And Coffee", "Brew/Distilleries", "Cigarettes", "Solvent Extraction"),
    "pharma": ("Pharmaceuticals",),
    "materials": ("Steel And Steel Products", "Cement And Cement Products", "Chemicals - Inorganic", "Chemicals - Organic",
                  "Chemicals - Speciality", "Fertilisers", "Paper And Paper Products", "Pesticides And Agrochemicals", "Metals", "Mining",
                  "Paints", "Petrochemicals", "Aluminium", "Dyes And Pigments", "Packaging", "Plastic And Plastic Products"),
    "industrial": ("Construction", "Electrical Equipment", "Engineering", "Travel And Transport", "Ceramics And Sanitaryware",
                   "Castings/Forgings", "Shipping", "Bearings", "Cables - Power", "Compressors / Pumps", "Diesel Engines", "Abrasives",
                   "Fastners", "Electrodes", "Transmission Towers", "Refractories", "Airconditioners"),
    "energy": ("Oil Exploration/Production", "Refineries", "Lubricants"),
    "utilities": ("Power", "Gas"),
}
SECTOR_OF = {label: code for code, labels in INDUSTRIES.items() for label in labels}
SECTOR_OF_KIND = {"bank": "bank", "finance": "nbfc", "insurance": "finance"}


def sector(label: str | None, kind: str | None) -> str | None:
    """Our sector code from the exchange and the filings alone; None when neither says."""
    return SECTOR_OF_KIND.get(kind or "") or SECTOR_OF.get(label or "")


def fill(doc: dict | None) -> dict | None:
    """earnings.json with what own_figures.py found for the companies that have no usual figure. Only for a site without Yahoo."""
    if not doc:
        return doc
    return {**{k: v for k, v in doc.items() if k not in PARTS.values()}, **{k: {**(doc.get(k) or {}), **(doc.get(more) or {})} for k, more in PARTS.items()}}


def _round(value: float | None, digits: int = 2) -> float | None:
    return None if value is None else round(value, digits)


def _prices(charts: dict | None, symbol: str) -> dict:
    """The last close, the day's move and the year's highest and lowest closes, from charts.json."""
    series = ((charts or {}).get("symbols") or {}).get(symbol)
    if not series:
        return {}
    traded = [(day, close) for day, close in zip(charts["days"], series["d"]) if close is not None]
    if not traded:
        return {}
    day, close = traded[-1]
    since = (date.fromisoformat(day) - timedelta(days=365)).isoformat()
    year = [c for d, c in traded if d > since]
    return {"price": close, "price_change_pct": round((close / traded[-2][1] - 1) * 100, 2) if len(traded) > 1 else None,
            "week52_high": max(year), "week52_low": min(year), "last_updated": f"{day}T10:00:00+00:00"}


def rows(given: list[dict], doc: dict | None, charts: dict | None, dividends: dict | None, today: date | None = None) -> list[dict]:
    """The `stocks` rows with nothing in them but the symbol and what filings and the exchange say. `doc` is earnings.json."""
    today, doc = today or date.today(), doc or {}
    counts, sheets, listed = (doc.get(k) or {} for k in ("counts", "sheets", "listed"))
    paid = (dividends or {}).get("companies") or {}
    out = []
    for old in given:
        symbol = old["symbol"]
        name, code = listed.get(symbol) or (None, None)
        row = {**dict.fromkeys(COLUMNS), "symbol": symbol, "name": name or symbol, "sector": code or "general", "no_yahoo": True,
               **_prices(charts, symbol)}
        if price := row["price"]:
            count = share_count.fresh(counts.get(symbol), today)
            if count and not count.get("open"):
                row["market_cap"] = round(price * count["n"], 1)
                owners = (sheets.get(symbol) or {}).get("owners")
                if owners and owners > 0 and not sheets[symbol].get("used_up"):
                    row["pb_ratio"] = _round(row["market_cap"] / owners)
            if symbol in paid:
                row["dividend_yield"] = _round(100 * (paid[symbol].get("ttm_per_share") or 0) / price)
        out.append(row)
    return out


def quotes(charts: dict | None) -> dict | None:
    """charts.json without the index only Yahoo has, in case an older file still holds it."""
    if not charts:
        return charts
    return {**charts, "symbols": {s: v for s, v in charts["symbols"].items() if s not in INDICES}}


# The kinds of event whose dates come from the RBI's decisions and from GDELT's count of the news. The others are days on
# which one of Yahoo's prices moved (oil, the rupee, gold, the S&P 500, the VIX, US yields); a new kind is left out until it is added here.
OWN_EVENTS = frozenset({"rbi_cut", "rbi_hike", "global_conflict", "india_tension", "middle_east_conflict", "sanctions"})


def analogues(doc: dict | None) -> dict | None:
    """geo_analogues.json without the events and the sector that rest on Yahoo's prices."""
    if not doc:
        return doc
    theirs = {name for name, source in doc.get("sector_sources", {}).items() if "yahoo" in source.lower()}
    return {**doc, "sector_sources": {k: v for k, v in doc.get("sector_sources", {}).items() if k not in theirs},
            "events": [{**e, "sectors": [c for c in e["sectors"] if c["sector"] not in theirs]} for e in doc["events"] if e["code"] in OWN_EVENTS]}


# ── export, on the engine ───────────────────────────────────────────────────

def said_by_exchange(lake) -> tuple[dict[str, str], dict[str, str]]:
    """Each symbol's name, and the last industry NSE gave it on an announcement that says something."""
    names, labels = {}, {}
    for path in sorted((lake.raw / "nse_announcements").glob("*/announcements.json")):
        for a in json.loads(path.read_text(encoding="utf-8")):
            if a.get("symbol") and a.get("sm_name"):
                names[a["symbol"]] = a["sm_name"].strip()
            label = (a.get("smIndustry") or "-").strip()
            if a.get("symbol") and label != "-" and (label in SECTOR_OF or labels.get(a["symbol"]) not in SECTOR_OF):  # "Miscellaneous" replaces nothing
                labels[a["symbol"]] = label
    if "announcements" in lake.datasets():
        got = lake.query("select symbol, arg_max(company, date) as name from announcements where company is not null group by symbol")
        names.update({s: n for s, n in zip(got["symbol"], got["name"]) if n})
    from .symbols import CACHE_FILE  # here, because a deployed API has no use for the downloader it brings

    if CACHE_FILE.exists():  # NSE's list of shares comes last, so its names win
        names.update({s["symbol"]: s["name"] for s in json.loads(CACHE_FILE.read_text(encoding="utf-8")) if s["name"]})
    return names, labels


def listed(lake, results, sectors: dict[str, dict] | None = None) -> dict[str, list]:
    """earnings.json's `listed`: {symbol: [name, sector code or None]}. `sectors` is filed_sector.load(); without it, the sector is
    NSE's old label or the kind of results filed, as far as those go."""
    kinds = results.sort_values("period_end").groupby("symbol")["kind"].last().to_dict()
    names, labels = said_by_exchange(lake)
    def code(s: str) -> str | None:
        return sector(labels.get(s), kinds.get(s)) if sectors is None else (sectors.get(s) or {}).get("code")

    return {s: [names.get(s), code(s)] for s in sorted(names.keys() | labels.keys() | kinds.keys())}
