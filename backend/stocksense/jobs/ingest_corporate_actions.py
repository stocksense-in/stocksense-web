"""
Corporate actions job — NSE's corporate actions and symbol changes into the lake,
then the split/bonus adjustment tables and the `eod_adjusted` view (stocksense/eod.py).

    python -m stocksense ingest-corporate-actions
    python -m stocksense check-eod            # data checks on the price history

Raw copies: raw/nse_corporate_actions/<today>/actions.json, actions_sme.json and symbolchange.csv.
Run it after `ingest-bhavcopy` (the adjustment checks read the prices) and again
every day: a split or bonus must be known before its ex-date to be adjusted out of that
day's charts and alerts (the engine runs it daily).
"""

from __future__ import annotations

import json
from datetime import date

import pandas as pd

from .. import eod
from ..lake import Lake
from ..log import get_logger
from ..sources import nse_corporate

log = get_logger(__name__)

SOURCE = "nse_corporate_actions"
START = date(2010, 1, 1)
KEEP_SHARE = 0.9  # the whole history comes in one answer; one much shorter than what we hold is a fault, not news


def run(lake: Lake | None = None, today: date | None = None) -> None:
    lake = lake or Lake.from_settings()
    today = today or date.today()
    folder = lake.raw_dir(SOURCE, today)

    until = date(today.year + 1, 12, 31)  # ex-dates announced ahead too
    rows = {board: nse_corporate.fetch_actions(START, until, board=board) for board in nse_corporate.BOARDS}
    boards = {board: nse_corporate.actions_frame(r) for board, r in rows.items()}
    if "corporate_actions" in lake.datasets():
        sme = lake.query("select series in ('SM', 'ST', 'SZ') as sme, count(*) n from corporate_actions group by 1").set_index("sme")["n"]
        for board, new in boards.items():  # each on its own: an empty SME list would drown in the other's 35,000 rows
            held = int(sme.get(board == "sme", 0))
            if len(new) < KEEP_SHARE * held:
                raise ValueError(f"NSE returned {len(new)} corporate actions ({board}) against {held} held; keeping what we have")
    actions = nse_corporate.add_filed(pd.concat(boards.values(), ignore_index=True)).sort_values(["ex_date", "symbol"]).reset_index(drop=True)
    for board, name in (("equities", "actions.json"), ("sme", "actions_sme.json")):
        (folder / name).write_text(json.dumps(rows[board]), encoding="utf-8")
    changes_csv = nse_corporate.fetch_symbol_changes()
    (folder / "symbolchange.csv").write_bytes(changes_csv)

    changes = nse_corporate.symbol_changes_frame(changes_csv)
    lake.write_table(actions, "corporate_actions", refresh=False)
    lake.write_table(changes, "symbol_changes", refresh=False)
    log.info(f"Corporate actions: {len(actions)} rows, {len(changes)} symbol changes")
    eod.build_adjustments(lake, actions, changes)


def check(lake: Lake | None = None) -> dict:
    lake = lake or Lake.from_settings()
    report = eod.check(lake)
    for key, value in report.items():
        if isinstance(value, list) and len(value) > 12:
            value = value[:12] + [f"… {len(value) - 12} more"]
        print(f"{key}: {value}")
    return report
