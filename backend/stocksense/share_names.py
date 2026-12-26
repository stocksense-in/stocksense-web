"""
Names a share goes by besides its own: the symbols it had before, and the companies on NSE's board for small
firms (SME), which StockSense doesn't cover. "Check a tip" reads a pasted message with them inside the browser,
so that "Zomato" finds Eternal and an SME share is called one instead of "not found".

    python -m stocksense share-names-export     -> backend/data/share_names.json   (daily)

    {"as_of": "2026-12-24", "was": {"ZOMATO": "ETERNAL"}, "sme": [["ABCLTD", "ABC Limited"], ["XYZ", null]]}
"""

from __future__ import annotations

import json
import re
from datetime import date
from pathlib import Path

import pandas as pd

from .config import DATA_DIR
from .files import write_atomic

OUTPUT = DATA_DIR / "share_names.json"
MAIN = ("EQ", "BE", "BZ")
SME = ("SM", "ST", "SZ")
TRADED_DAYS = 90  # an SME share can go weeks without a trade
RIGHTS = re.compile(r"-RE\d*$")  # rights entitlements trade for some days beside the share
CUT = 23  # letters: a name in the price file this long may have been cut


def spelled(name: str) -> str | None:
    """
    "SECURE CREDENTIALS LIMITE", as NSE's price file has it, in ordinary spelling and without its cut-off last word:
    "Secure Credentials". The file cuts names at 24 letters or so, so a word at the end of a long one may be half a word.
    """
    words = name.split()
    if len(name) >= CUT and len(words) > 1 and words[-1] not in ("LIMITED", "LTD"):
        words.pop()
    if len(words) > 2 and words[-1] in ("L", "LI", "LIM", "LIMI", "LIMIT", "LIMITE"):
        words.pop()
    return " ".join(w if len(w) <= 3 and w not in ("LTD", "AND", "THE", "CO") else w.capitalize() for w in words) or None


def build(traded: pd.DataFrame, renamed: pd.DataFrame, issues: pd.DataFrame, as_of: date, filed: dict[str, str] | None = None) -> dict:
    """
    `traded`: symbol and the series it last traded in. `renamed`: traded_symbol, current_symbol, as in symbol_map.
    `issues`: symbol, company, as in ipo_issues, the only place the lake has an SME company's name in full.
    `filed`: symbol → its name in NSE's price file, for those that aren't in it.
    """
    main = set(traded.loc[traded["series"].isin(MAIN), "symbol"])
    small = sorted(set(traded.loc[traded["series"].isin(SME), "symbol"]) - main)
    small = [s for s in small if not RIGHTS.search(s)]
    names = {s: spelled(n) for s, n in (filed or {}).items()} | dict(zip(issues["symbol"], issues["company"]))
    # Symbols of funds and bonds change too, so only those of shares trading now. A symbol another company has since taken is dropped.
    was = {r.traded_symbol: r.current_symbol for r in renamed.itertuples()
           if r.current_symbol in main and r.traded_symbol != r.current_symbol and r.traded_symbol not in main}
    return {"source": "NSE symbol changes, daily prices and public issues", "as_of": as_of.isoformat(),
            "was": dict(sorted(was.items())), "sme": [[s, names.get(s)] for s in small]}


def write(lake, output: Path = OUTPUT) -> dict:
    from .sme import lots_in

    traded = lake.query(f"""
        select symbol, arg_max(series, date) as series, max(date) as last from eod_prices
        where series in {MAIN + SME} and date >= (select max(date) from eod_prices) - interval {TRADED_DAYS} day group by symbol""")
    doc = build(traded, lake.query("select traded_symbol, current_symbol from symbol_map"),
                lake.query("select symbol, company from ipo_issues where symbol is not null"), pd.Timestamp(traded["last"].max()).date(),
                {s: name for s, (_, name) in lots_in(lake).items()})
    output.parent.mkdir(parents=True, exist_ok=True)
    write_atomic(output, json.dumps(doc, separators=(",", ":"), ensure_ascii=False))
    return doc
