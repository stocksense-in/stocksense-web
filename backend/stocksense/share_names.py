"""
Names a share goes by besides its own: the symbols it had before, and the companies on NSE's board for small
firms (SME), which StockSense doesn't cover. "Check a tip" reads a pasted message with them inside the browser,
so that "Zomato" finds Eternal and an SME share is called one instead of "not found".

    python -m stocksense share-names-export     -> backend/data/share_names.json   (daily)

    {"as_of": "2026-12-24", "was": {"ZOMATO": "ETERNAL"}, "sme": [["ABCLTD", "ABC Limited"], ["XYZ", null]]}
"""

from __future__ import annotations

import json
from datetime import date
from pathlib import Path

import pandas as pd

from .config import DATA_DIR
from .files import write_atomic

OUTPUT = DATA_DIR / "share_names.json"
MAIN = ("EQ", "BE", "BZ")
SME = ("SM", "ST", "SZ")
TRADED_DAYS = 90  # an SME share can go weeks without a trade


def build(traded: pd.DataFrame, renamed: pd.DataFrame, issues: pd.DataFrame, as_of: date) -> dict:
    """
    `traded`: symbol and the series it last traded in. `renamed`: traded_symbol, current_symbol, as in symbol_map.
    `issues`: symbol, company, as in ipo_issues, the only place the lake has an SME company's name.
    """
    main = set(traded.loc[traded["series"].isin(MAIN), "symbol"])
    small = sorted(set(traded.loc[traded["series"].isin(SME), "symbol"]) - main)
    names = dict(zip(issues["symbol"], issues["company"]))
    # Symbols of funds and bonds change too, so only those of shares trading now. A symbol another company has since taken is dropped.
    was = {r.traded_symbol: r.current_symbol for r in renamed.itertuples()
           if r.current_symbol in main and r.traded_symbol != r.current_symbol and r.traded_symbol not in main}
    return {"source": "NSE symbol changes, daily prices and public issues", "as_of": as_of.isoformat(),
            "was": dict(sorted(was.items())), "sme": [[s, names.get(s)] for s in small]}


def write(lake, output: Path = OUTPUT) -> dict:
    traded = lake.query(f"""
        select symbol, arg_max(series, date) as series, max(date) as last from eod_prices
        where series in {MAIN + SME} and date >= (select max(date) from eod_prices) - interval {TRADED_DAYS} day group by symbol""")
    doc = build(traded, lake.query("select traded_symbol, current_symbol from symbol_map"),
                lake.query("select symbol, company from ipo_issues where symbol is not null"), pd.Timestamp(traded["last"].max()).date())
    output.parent.mkdir(parents=True, exist_ok=True)
    write_atomic(output, json.dumps(doc, separators=(",", ":"), ensure_ascii=False))
    return doc
