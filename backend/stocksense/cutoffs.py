"""
Where the lines for P/E and net margin come from (scoring.PE_LINES and MARGIN_LINES): what companies of each kind had
over ten years, as known on 30 June of each year from the results filed by then and that day's prices. Every year
counts the same, however many companies it has. A quarter and three quarters of the way up are the two lines, in whole
numbers, with two limits: a margin under FLOOR_MARGIN is always weak, and so is a P/E over CAP_PE.

    python -m stocksense cutoffs        # prints them beside the ones in use; changes nothing

Only companies listed today have a kind, so the ones that left count for "all companies" alone, and only when the lake
has them. Nothing here looks at what a share did afterwards.
"""

from __future__ import annotations

from concurrent.futures import ProcessPoolExecutor

import duckdb
import pandas as pd

from . import scoring
from .lake import Lake
from .log import get_logger

log = get_logger(__name__)

MIN_COMPANIES = 20      # different companies, for lines of their own
FLOOR_MARGIN = 2        # %: of companies that kept 0 to 2%, one in six made a loss a year later; at 5 to 8%, one in eighteen
CAP_PE = 50             # ₹100 of shares stands for ₹2 of yearly profit
COLUMNS = {"pe": "pe_ratio", "margin": "net_margin"}


def quantile(df: pd.DataFrame, column: str, q: float) -> float:
    """The value `q` of the way up `column`, each `year` counting the same."""
    d = df.dropna(subset=[column]).sort_values(column)
    weight = 1 / d.groupby("year")[column].transform("size")
    return float(d[column][weight.cumsum() >= q * weight.sum() - 1e-9].iloc[0])


def lines(years: pd.DataFrame, metric: str) -> dict[str, tuple[int, int]]:
    """{kind: (where weak ends, where strong begins)} from rows of `year`, `sector`, `symbol` and the figures."""
    column = COLUMNS[metric]
    rows = years.dropna(subset=[column])
    kinds = {s: g for s, g in rows.groupby("sector")
             if s != "general" and s not in (scoring.NEWAGE_SECTORS if metric == "pe" else ()) and g["symbol"].nunique() >= MIN_COMPANIES}
    out = {}
    for kind, g in {"general": rows, **kinds}.items():
        low, high = round(quantile(g, column, 0.25)), round(quantile(g, column, 0.75))
        out[kind] = (min(high, CAP_PE), low) if metric == "pe" else (max(low, FLOOR_MARGIN), high)
    return out


def _prices(lake: Lake, day: pd.Timestamp) -> dict[str, float]:
    """The last close as traded in the ten days to `day`, under today's symbols."""
    root = lake.clean.as_posix()
    with duckdb.connect() as con:
        return dict(con.execute(f"""
            select coalesce(m.current_symbol, e.symbol), arg_max(e.close, e.date)
            from read_parquet('{root}/eod_prices/*/*.parquet', hive_partitioning = true) e
            left join '{root}/symbol_map/data.parquet' m on m.traded_symbol = e.symbol and e.date >= m.valid_from and e.date < m.until
            where e.series in ('EQ', 'BE', 'BZ') and e.close > 0 and e.date <= ? and e.date > ? group by 1""",
                                [day.date(), (day - pd.Timedelta(days=10)).date()]).fetchall())


def history(lake: Lake, sectors: dict[str, str], workers: int = 6) -> pd.DataFrame:
    """Every company's figures on 30 June of each year in scoring.HISTORY."""
    from . import track_record as tr
    x = tr.load_inputs(lake, sectors)
    days = [pd.Timestamp(f"{y}-06-30") for y in range(scoring.HISTORY[0], scoring.HISTORY[1] + 1)]
    jobs = [tr.Inputs(x.results[(x.results["filed"] <= d) & (x.results["period_end"] > d - pd.DateOffset(years=5))],
                      x.holdings[x.holdings["submitted"] <= d], x.factors, sectors, _prices(lake, d)) for d in days]
    with ProcessPoolExecutor(workers) as pool:
        found = pd.concat(pool.map(tr.scores_on, days, jobs), ignore_index=True)
    return found.assign(year=found["date"].dt.year)


def report(years: pd.DataFrame) -> str:
    out = []
    for metric, used in (("margin", scoring.MARGIN_LINES), ("pe", scoring.PE_LINES)):
        found = lines(years, metric)
        out.append(f"{metric}: weak ends, strong begins")
        for kind in sorted(found.keys() | used.keys()):
            now, new = used.get(kind), found.get(kind)
            out.append(f"  {kind:<12} in use {now}   from the filings {new}{'' if now == new else '   <-- differs'}")
    return "\n".join(out)


def run() -> None:
    from .track_record import sectors_now
    lake = Lake.from_settings()
    log.info("\n" + report(history(lake, sectors_now())))
