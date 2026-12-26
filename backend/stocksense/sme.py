"""
Shares on NSE's board for small and medium companies (SME, "Emerge"), which StockSense doesn't cover: no page, no score.
Tips in chat groups are often about them, so "Check a tip" says what the price files and NSE's lists can answer.
Written to backend/data/sme.json, which the API serves at /stocks/sme/{symbol}.

    python -m stocksense sme-export     -> backend/data/sme.json   (daily, about 260 kB)

  trading   as in trading.json: rupees traded on a typical day, days without a trade, moves beside the market, worst fall;
            and the last close as it was traded. No counts of past rises: those are for the main board only
  lots      the shares in one lot, from the lot column of NSE's own daily price file (each share's newest file)
  watch     NSE's extra-watch lists for them, in the shape of extra_watch.json. One of the lists is for companies with an
            insolvency case. It is all we have on that: NSE's announcements, as we collect them, leave this board out

Shares of these boards that are also on the main board are left out. BSE's own small-firm board isn't here at all.
"""

from __future__ import annotations

import io
import json
import zipfile
from datetime import date, timedelta
from pathlib import Path

import pandas as pd

from . import extra_watch, trading
from .config import DATA_DIR
from .eod import breaks_by_share
from .files import write_atomic
from .share_names import MAIN, RIGHTS, SME, TRADED_DAYS

OUTPUT = DATA_DIR / "sme.json"
DELIVERY_ONLY = ("ST", "SZ")


def read_lots(files: list[bytes]) -> dict[str, tuple[int, str]]:
    """Symbol → shares in a lot and the name in NSE's price file, which is cut at 24 letters. `files`: daily zips, the newest first."""
    out: dict[str, tuple[int, str]] = {}
    for content in files:
        with zipfile.ZipFile(io.BytesIO(content)) as z:
            raw = pd.read_csv(z.open(next(n for n in z.namelist() if n.lower().endswith(".csv"))), dtype=str, keep_default_na=False,
                              usecols=lambda c: c.strip() in ("TckrSymb", "SctySrs", "NewBrdLotQty", "FinInstrmNm"))
        raw.columns = [c.strip() for c in raw.columns]
        if not {"TckrSymb", "SctySrs", "NewBrdLotQty", "FinInstrmNm"} <= set(raw.columns):
            break  # the format before July 2024 has no lots
        for r in raw[raw["SctySrs"].str.strip().isin(SME)].itertuples():
            lot = r.NewBrdLotQty.strip()
            if lot.isdigit() and int(lot) > 0:
                out.setdefault(r.TckrSymb.strip().upper(), (int(lot), r.FinInstrmNm.strip()))
    return out


def lots_in(lake) -> dict[str, tuple[int, str]]:
    """From the price files of the last TRADED_DAYS. A lot isn't a price, so a lake seen up to an earlier day gives today's."""
    folders = sorted((lake.raw / "nse_bhavcopy").glob("20*-*-*"), reverse=True)
    if not folders:
        return {}
    oldest = (date.fromisoformat(folders[0].name) - timedelta(days=TRADED_DAYS)).isoformat()
    return read_lots([f.read_bytes() for d in folders if d.name >= oldest for f in d.glob("BhavCopy_NSE_CM_*.zip")])


def build(rows: pd.DataFrame, market: pd.Series, first_days: dict[str, pd.Timestamp], as_of: pd.Timestamp, on_main: set[str], lots: dict[str, int],
          watch: dict | None, known: dict[str, list[pd.Timestamp]] | None = None) -> dict:
    """`rows`: a row a day for each SME share, as trading.daily gives them. `as_of`: the newest day of prices. `on_main`: symbols trading on the main board."""
    sessions = pd.DatetimeIndex(sorted(rows["date"].unique()))
    close = rows.pivot(index="date", columns="symbol", values="close").reindex(sessions)
    cut = pd.DataFrame(trading.all_breaks(close, known), index=sessions, columns=close.columns)
    companies = {}
    for symbol, own in rows.set_index("date").groupby("symbol", sort=True):
        if (as_of - own.index[-1]).days > TRADED_DAYS or symbol in on_main or RIGHTS.search(symbol):
            continue
        broken = cut.index[cut[symbol]]
        first = first_days.get(symbol, own.index[0])
        entry = trading.company(own[own.index >= broken[-1]] if len(broken) else own, sessions, market, first)
        companies[symbol] = {**entry, "first_day": first.date().isoformat() if first > sessions[0] else None, "price": round(float(own["close_traded"].iloc[-1]), 2)}
    return {"source": "NSE end-of-day prices, adjusted for splits, bonuses, rights and demergers, and NSE's surveillance indicators",
            "as_of": as_of.date().isoformat(), "companies": companies,
            "lots": {s: n for s, n in sorted(lots.items()) if s not in on_main and not RIGHTS.search(s)}, "watch": watch}


def write(lake, output: Path = OUTPUT) -> dict:
    boards = ", ".join(f"'{s}'" for s in MAIN + SME)
    first = lake.query(f"select symbol, min(date) as d from eod_adjusted where series in ({boards}) group by symbol")
    as_of = pd.Timestamp(lake.query("select max(date) as day from eod_prices")["day"].iloc[0])
    main = lake.query(f"select distinct symbol from eod_prices where series in {MAIN} and date >= ?", [(as_of - pd.Timedelta(days=TRADED_DAYS)).date()])
    index = lake.query("select date, close from index_prices where index = ? order by date", [trading.MARKET])
    market = pd.Series(index["close"].to_numpy(), index=pd.to_datetime(index["date"]))
    doc = build(trading.daily(lake, SME), market, dict(zip(first["symbol"], pd.to_datetime(first["d"]))), as_of, set(main["symbol"]),
                {s: n for s, (n, _) in lots_in(lake).items()}, extra_watch.on_board(lake, SME, DELIVERY_ONLY), breaks_by_share(lake))
    output.parent.mkdir(parents=True, exist_ok=True)
    write_atomic(output, json.dumps(doc, separators=(",", ":"), ensure_ascii=False))
    return doc


# ── for the API ─────────────────────────────────────────────────────────────

def of(doc: dict | None, symbol: str, listed: dict[str, str | None]) -> dict | None:
    """
    One share's answer, or None when it isn't an SME share we know. `listed`: symbol → name, from share_names.json.
    Without price figures (none that are old enough, or none yet) it is still said to be an SME share.
    """
    symbol, doc = symbol.upper(), doc or {}
    entry = (doc.get("companies") or {}).get(symbol)
    if symbol not in listed and entry is None:
        return None
    figures = {k: v for k, v in entry.items() if k != "price"} if entry else None
    return {"symbol": symbol, "name": listed.get(symbol), "price": entry["price"] if entry else None, "lot": (doc.get("lots") or {}).get(symbol),
            "trading": {"symbol": symbol, "source": doc["source"], "as_of": doc["as_of"], **figures, "alike": None} if figures else None,
            "watch": extra_watch.of(extra_watch.current(doc.get("watch")), symbol)}
