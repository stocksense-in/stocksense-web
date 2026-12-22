"""
Would the StockSense score, and the screens behind "Fits my profile", have helped?

    python -m stocksense track-record --check     # what can be rebuilt, before any return is looked at
    python -m stocksense track-record             # the study; prints the tables of the report

The study rebuilds the published score (blend.py on scoring.py, not a copy) on past dates from what had
been filed by then, and measures the total return that followed. Everything below was fixed, and
committed, before the first return was computed; nothing here may be tuned to a result.

Dates      30 June and 31 December: by then the March and September quarters are due. First 30 June 2012
           (the market index starts in February 2012), last the one whose period has ended.
Known      a filing counts from `filed_at`, a shareholding pattern from `submitted`. A filing without a
           time counts from UNDATED_DAYS after its quarter. Figures older than MAX_AGE_DAYS don't count.
Companies  ordinary shares on NSE's main board that could really be traded: half or more of the last
           60 market days with a trade on 80% of them and a middle daily turnover of ₹10 lakh.
Stand-in   return on equity and debt to equity need a balance sheet, which the lake has only from March
           2025. Until then the score is worked out as the published one treats missing figures: left
           out, the other weights scaled up. Only its rule to refuse such a score is lifted.
Bought at  the next trading day's close, in equal amounts, held 1 or 3 years, dividends put back in.
Gone       a share that stops trading keeps its last price as cash, or is worth nothing when its
           filings show insolvency or it last traded in the exchange's non-compliance series (BZ).
Compared   with the NIFTY 500 with its dividends, and with the middle share of all that could be traded.
Overlap    periods share months, so intervals come from resampling whole runs of dates as long as the
           holding period, never single dates or single shares.

Measured   first the average return of each band (what an equal split earned), then its middle share, how many
           lost money, how many lost half, and the worst fall on the way. Both 1 and 3 years count.
Also run   shares with ₹1 crore a day or more; dates from June 2019, when few shares had left since; departed
           shares worth nothing; the fixed curves without the comparison with peers. None can become the headline.

"Helped" means all of: Strong beat Weak on average, the 95% interval is above zero, and Strong was ahead
on at least two dates in three. The opposite is "hurt". Anything else is "no clear difference".

The test is fair enough to show people only if both hold:
  F1  where both can be worked out, the stand-in agrees with the full score: rank correlation of
      0.80 or more, and the same band (Strong / Fair / Weak) for two companies in three.
  F2  the companies we can't score because they left the exchange (the lake has results only for
      companies still listed) can't turn the answer round: with every one of them counted as Strong,
      and then as Weak, at its real return, the average difference keeps its sign.
"""

from __future__ import annotations

from concurrent.futures import ProcessPoolExecutor
from dataclasses import dataclass, field
from datetime import date

import duckdb
import numpy as np
import pandas as pd

from . import benchmarks as bm
from . import blend, events, filing_metrics, insolvency
from .lake import Lake
from .scoring import WEIGHTS

FIRST = pd.Timestamp("2012-06-30")
YEARS = (1, 3)
MAX_AGE_DAYS = filing_metrics.MAX_AGE_DAYS
UNDATED_DAYS = 60
WINDOW = 60                 # market days looked at for "could be traded"
MIN_DAYS_TRADED = 0.8
MIN_TURNOVER = 1e6          # ₹ a day, the middle day
MIN_SCORED = 300            # a date with fewer scored companies isn't used
MIN_GROUP = 5               # nor a group with fewer
STRONG, FAIR = 65, 45       # the site's words for a score (frontend lib/today.ts)
BANDS = ("Strong", "Fair", "Weak")
INDEX = ("S_P_CNX_500", "NIFTY_500")
SERIES = ("EQ", "BE", "BZ")
STAND_IN = ("pe", "margin", "promoter", "cagr")
F1_RANK, F1_SAME = 0.80, 2 / 3
RESAMPLES, SEED = 5000, 7
# The site's profile screens (frontend lib/profile.ts RULES): ₹ crore, score, holdings shown.
SCREENS = {"conservative": (100_000, 60), "moderate": (30_000, 55), "aggressive": (5_000, 50)}
CAPS = {"conservative": ("large",), "moderate": ("large", "mid"), "aggressive": ("large", "mid", "small")}
SHOWN = 12
SIZES = (("largest 100", 1, 100), ("101 to 250", 101, 250), ("251 to 500", 251, 500), ("smaller", 501, 10**6))


def band(score: float) -> str:
    return "Strong" if score >= STRONG else "Fair" if score >= FAIR else "Weak"


def cap_of(crore: float) -> str:
    return "large" if crore >= 100_000 else "mid" if crore >= 30_000 else "small"


def rank_corr(a: pd.Series, b: pd.Series) -> float:
    """Spearman's rank correlation (pandas' own needs scipy)."""
    return float(a.rank().corr(b.rank()))


def dates_until(last: pd.Timestamp, years: int) -> list[pd.Timestamp]:
    """Half-year ends whose holding period of `years` is over by `last`."""
    days = pd.date_range(FIRST, last, freq="6ME")
    return [d for d in days if d + pd.DateOffset(years=years) <= last]


# ── what was known on a day ─────────────────────────────────────────────────

def filed_days(results: pd.DataFrame) -> pd.Series:
    at = pd.to_datetime(results["filed_at"].str.title(), format="%d-%b-%Y %H:%M:%S", errors="coerce")
    at = at.fillna(pd.to_datetime(results["filed_at"].str.title(), format="%d-%b-%Y %H:%M", errors="coerce"))
    return at.fillna(pd.to_datetime(results["period_end"]) + pd.Timedelta(days=UNDATED_DAYS)).dt.normalize()


def share_factor(factors: dict[str, pd.DataFrame], symbol: str, day: pd.Timestamp) -> float:
    """How many of today's shares one share on `day` has become (splits and bonuses only)."""
    f = factors.get(symbol)
    if f is None:
        return 1.0
    hit = f[(f["valid_from"] <= day) & (day < f["valid_to"])]
    return float(hit["volume_factor"].iloc[0]) if len(hit) else 1.0


def shares_known(known: pd.DataFrame, factors: dict[str, pd.DataFrame], day: pd.Timestamp) -> dict[str, float]:
    """Shares outstanding on `day`, in crore, from the paid-up capital in the latest filing. A filing with a split
    or bonus between its quarter's end and its filing is passed over: its capital may be from either side."""
    k = known[(known["paid_up_capital"] > 0) & (known["face_value"] > 0)].sort_values(["period_end", "filed"], ascending=False)
    out = {}
    for symbol, g in k.groupby("symbol", sort=False):
        for r in g.head(6).itertuples():
            then, filed = share_factor(factors, symbol, r.period_end), share_factor(factors, symbol, r.filed)
            if then == filed:
                out[symbol] = r.paid_up_capital / r.face_value * then / share_factor(factors, symbol, day)
                break
    return out


def composite(stock, benches: bm.Benchmarks, only: tuple[str, ...] = tuple(WEIGHTS)) -> int:
    """The published score's weighted average over the figures in `only`, without its rule on the fewest figures."""
    parts = {k: v["score"] for k, v in blend.metric_parts(stock, benches).items() if k in only}
    return round(sum(parts[k] * WEIGHTS[k] for k in parts) / sum(WEIGHTS[k] for k in parts))


@dataclass
class Inputs:
    """What one day's scores need; small enough to send to another process."""
    results: pd.DataFrame
    holdings: pd.DataFrame
    factors: dict[str, pd.DataFrame]
    sectors: dict[str, str]
    prices: dict[str, float] = field(default_factory=dict)  # last traded price by the day, as traded


def scores_on(day: pd.Timestamp, x: Inputs) -> pd.DataFrame:
    """Every company's rebuilt figures and scores as of `day`: `stand_in` (no balance sheet) and `full` (the
    published score, where it can be worked out)."""
    r = x.results[(x.results["filed"] <= day) & (x.results["period_end"] > day - pd.DateOffset(years=5))]
    m = filing_metrics.latest(r)
    m = m[(day - pd.to_datetime(m["as_of"])).dt.days <= MAX_AGE_DAYS]
    h = x.holdings[(x.holdings["submitted"] <= day) & (x.holdings["quarter_end"] > day - pd.Timedelta(days=MAX_AGE_DAYS))]
    m = filing_metrics.with_promoter(m, h) if len(h) else m.assign(promoter_holding=np.nan)
    m = m.dropna(subset=["ttm_net_profit"]).copy()
    shares = shares_known(r, x.factors, day)
    m["market_cap"] = [shares.get(s, np.nan) * x.prices.get(s, np.nan) for s in m["symbol"]]
    # Loss-making companies have no P/E on the site either (Yahoo sends none), so the score leaves it out.
    m["pe_ratio"] = (m["market_cap"] / m["ttm_net_profit"]).where(m["ttm_net_profit"] > 0)
    m["sector"] = [x.sectors.get(s, "general") for s in m["symbol"]]
    rows = [{k: (None if isinstance(v, float) and not np.isfinite(v) else v) for k, v in row.items()} for row in m.to_dict("records")]
    stocks = [blend.as_stock(row) for row in rows]
    benches = bm.build(stocks)
    ready = [s.margin is not None and s.cagr is not None and row["market_cap"] is not None for s, row in zip(stocks, rows)]
    m["stand_in"] = [composite(s, benches, STAND_IN) if ok else None for s, ok in zip(stocks, ready)]
    m["full"] = [blend.blended_score(s, benches).composite if ok else None for s, ok in zip(stocks, ready)]
    m["date"] = day
    return m[["date", "symbol", "sector", "as_of", "market_cap", "pe_ratio", "roe", "debt_equity", "net_margin", "promoter_holding",
              "revenue_cagr_3yr", "stand_in", "full"]].reset_index(drop=True)


# ── prices ──────────────────────────────────────────────────────────────────

@dataclass
class Prices:
    total: pd.DataFrame     # date × symbol: what ₹1 became, dividends put back in; the last value is carried on
    traded: pd.DataFrame    # date × symbol: price as traded, carried on
    turnover: pd.DataFrame  # date × symbol: ₹; NaN when it didn't trade
    last_day: pd.Series     # symbol -> last day it traded
    last_series: pd.Series
    index: pd.Series        # the market with dividends


def load_prices(lake: Lake) -> Prices:
    root = lake.clean.as_posix()
    with duckdb.connect() as con:
        con.execute("set threads=6; set memory_limit='6GB'")
        con.execute(f"create view sm as select * from '{root}/symbol_map/data.parquet'")
        df = con.execute(f"""
            with p as (
              select coalesce(m.current_symbol, e.symbol) as symbol, e.date, e.series, e.close, e.turnover
              from read_parquet('{root}/eod_prices/*/*.parquet', hive_partitioning = true) e
              left join sm m on m.traded_symbol = e.symbol and e.date >= m.valid_from and e.date < m.until
              where e.series in {SERIES} and e.close > 0 and e.date >= '2012-01-01' and not regexp_matches(e.symbol, '-RE[0-9]*$')
              qualify row_number() over (partition by coalesce(m.current_symbol, e.symbol), e.date order by e.turnover desc) = 1),
            d as (
              select coalesce(m.current_symbol, a.symbol) as symbol, a.ex_date, sum(a.dividend) as dividend
              from '{root}/corporate_actions/data.parquet' a
              left join sm m on m.traded_symbol = a.symbol and a.ex_date >= m.valid_from and a.ex_date < m.until
              where a.dividend > 0 and a.series in ('EQ', 'BE', 'BZ') group by 1, 2)
            select p.symbol, p.date, p.series, p.close, p.turnover, coalesce(f.factor, 1) as factor, coalesce(d.dividend, 0) as dividend
            from p
            left join '{root}/adjustment_factors/data.parquet' f on f.symbol = p.symbol and p.date >= f.valid_from and p.date < f.valid_to
            left join d on d.symbol = p.symbol and d.ex_date = p.date
            order by p.symbol, p.date""").df()
        idx = con.execute(f"""select date, close, div_yield from read_parquet('{root}/index_prices/*/*.parquet', hive_partitioning = true,
                              union_by_name = true) where index in {INDEX} and close > 0 order by date""").df()
    df["date"] = pd.to_datetime(df["date"])
    g = df.groupby("symbol", sort=False)
    adjusted = df["close"] / df["factor"]
    grew = (adjusted + df["dividend"] / df["factor"]) / adjusted.groupby(df["symbol"], sort=False).shift(1)
    df["total"] = grew.fillna(1.0).groupby(df["symbol"], sort=False).cumprod()
    wide = lambda c: df.pivot(index="date", columns="symbol", values=c)  # noqa: E731
    idx["date"] = pd.to_datetime(idx["date"])
    idx = idx.drop_duplicates("date", keep="last").set_index("date")
    grew = idx["close"].pct_change().fillna(0) + idx["div_yield"].ffill().fillna(0) / 100 / 250
    return Prices(total=wide("total").ffill(), traded=wide("close").ffill(), turnover=wide("turnover"),
                  last_day=g["date"].last(), last_series=g["series"].last(), index=(1 + grew).cumprod())


def tradable(p: Prices, day: pd.Timestamp) -> list[str]:
    w = p.turnover.loc[:day].iloc[-WINDOW:]
    often = w.notna().sum() >= MIN_DAYS_TRADED * len(w)
    recent = w.iloc[-5:].notna().any()
    return list(w.columns[often & recent & (w.median() >= MIN_TURNOVER)])


def path(p: Prices, symbols: list[str], day: pd.Timestamp, years: int, broke: set[str], all_lost: bool = False) -> pd.DataFrame:
    """What ₹1 in each share became, day by day, from the close after `day` for `years`."""
    days = p.total.index
    start = days[days.searchsorted(day, side="right")]
    span = p.total.loc[start:start + pd.DateOffset(years=years), symbols]
    out = span / span.iloc[0]
    for s in symbols:
        last = p.last_day[s]
        if last < out.index[-1] - pd.Timedelta(days=30) and (all_lost or s in broke or p.last_series[s] == "BZ"):
            out.loc[out.index > last, s] = 0.0
    return out


# ── the screens ─────────────────────────────────────────────────────────────

def shown(passing: pd.DataFrame, screen: str, score: str = "stand_in") -> list[str]:
    """The companies "Fits my profile" would list: `queries` (50 a size band by score) then `pick` (sectors take turns)."""
    top = pd.concat([passing[passing["market_cap"].map(cap_of) == c].sort_values(score, ascending=False).head(50) for c in CAPS[screen]])
    top = top.sort_values([score, "market_cap"], ascending=False)
    queues = [list(g["symbol"]) for _, g in top.groupby("sector", sort=False)]
    out: list[str] = []
    for i in range(max((len(q) for q in queues), default=0)):
        out += [q[i] for q in queues if len(q) > i]
    return out[:SHOWN]


# ── uncertainty ─────────────────────────────────────────────────────────────

def interval(values: np.ndarray, block: int, seed: int = SEED) -> tuple[float, float]:
    """95% interval for the mean of a series in time order, resampling runs of `block` dates (circular)."""
    values = np.asarray(values, dtype=float)
    n = len(values)
    rng = np.random.default_rng(seed)
    starts = rng.integers(0, n, size=(RESAMPLES, int(np.ceil(n / block))))
    picks = (starts[:, :, None] + np.arange(block)) % n
    means = values[picks.reshape(RESAMPLES, -1)[:, :n]].mean(axis=1)
    lo, hi = np.percentile(means, [2.5, 97.5])
    return float(lo), float(hi)


def verdict(spreads: np.ndarray, block: int) -> str:
    lo, hi = interval(spreads, block)
    if lo > 0 and (spreads > 0).mean() >= 2 / 3:
        return "helped"
    return "hurt" if hi < 0 and (spreads < 0).mean() >= 2 / 3 else "no clear difference"


# ── putting it together ─────────────────────────────────────────────────────

def load_inputs(lake: Lake, sectors: dict[str, str]) -> Inputs:
    results = lake.query("select * from financial_results")
    results["period_end"] = pd.to_datetime(results["period_end"])
    results["filed"] = filed_days(results)
    holdings = lake.query("select symbol, quarter_end, submitted, promoter_pct from shareholding where submitted is not null")
    for c in ("quarter_end", "submitted"):
        holdings[c] = pd.to_datetime(holdings[c])
    f = lake.query("select * from adjustment_factors")
    f["valid_from"] = pd.to_datetime(f["valid_from"].astype(str), errors="coerce").fillna(pd.Timestamp("1900-01-01"))
    f["valid_to"] = pd.to_datetime(f["valid_to"].astype(str), errors="coerce").fillna(pd.Timestamp("2200-01-01"))
    return Inputs(results, holdings, {s: g for s, g in f.groupby("symbol")}, sectors)


def rebuild(x: Inputs, p: Prices, days: list[pd.Timestamp], workers: int = 6) -> pd.DataFrame:
    """scores_on for every day, side by side, with whether each share could be traded."""
    jobs = []
    for d in days:
        r = x.results[(x.results["filed"] <= d) & (x.results["period_end"] > d - pd.DateOffset(years=5))]
        h = x.holdings[(x.holdings["submitted"] <= d) & (x.holdings["quarter_end"] > d - pd.Timedelta(days=MAX_AGE_DAYS))]
        jobs.append(Inputs(r, h, x.factors, x.sectors, p.traded.loc[:d].iloc[-1].dropna().to_dict()))
    if workers > 1:
        with ProcessPoolExecutor(workers) as pool:
            parts = list(pool.map(scores_on, days, jobs))
    else:
        parts = [scores_on(d, j) for d, j in zip(days, jobs)]
    for d, part in zip(days, parts):
        part["tradable"] = part["symbol"].isin(set(tradable(p, d)))
    return pd.concat(parts, ignore_index=True)


def closeness(scores: pd.DataFrame) -> pd.DataFrame:
    """F1, per date: how well the stand-in agrees with the full score."""
    out = []
    both = scores.dropna(subset=["stand_in", "full"])
    both = both[both["tradable"]]
    for d, g in both.groupby("date"):
        out.append({"date": d, "companies": len(g), "rank": rank_corr(g["stand_in"], g["full"]),
                    "same_band": (g["stand_in"].map(band) == g["full"].map(band)).mean(),
                    "middle_gap": (g["stand_in"] - g["full"]).abs().median()})
    return pd.DataFrame(out)


def coverage(scores: pd.DataFrame, p: Prices, last: pd.Timestamp) -> pd.DataFrame:
    """Per date: shares that could be traded, how many have a score, and how many have since left the exchange."""
    out = []
    for d, g in scores.groupby("date"):
        could = tradable(p, d)
        scored = set(g.loc[g["stand_in"].notna() & g["tradable"], "symbol"])
        gone = [s for s in could if p.last_day[s] < last - pd.Timedelta(days=30)]
        out.append({"date": d, "tradable": len(could), "scored": len(scored), "gone_since": len(gone), "gone_scored": len(scored & set(gone)),
                    "with_promoter": int(g[g["symbol"].isin(scored)]["promoter_holding"].notna().sum()),
                    "full_score": int((g["full"].notna() & g["tradable"]).sum())})
    return pd.DataFrame(out)


def red_flagged(lake: Lake, days: list[pd.Timestamp]) -> dict[pd.Timestamp, set[str]]:
    """Companies with a red-flag filing in the year before each day, or an insolvency case open on it."""
    ann = lake.query("select coalesce(m.current_symbol, a.symbol) as symbol, a.category, a.summary, a.broadcast_at from announcements a "
                     "left join symbol_map m on m.traded_symbol = a.symbol and a.date >= m.valid_from and a.date < m.until where a.symbol is not null "
                     "and a.category in (select c from kinds)", frames={"kinds": _warning_kinds(lake)})
    ann = ann[[events.group_of(c, s) == "warning" for c, s in zip(ann["category"], ann["summary"])]]
    at = pd.to_datetime(ann["broadcast_at"])
    cases = {s: insolvency.read(g) for s, g in insolvency.load(lake).groupby("symbol")}
    out = {}
    for d in days:
        flagged = set(ann.loc[(at <= d) & (at > d - pd.Timedelta(days=events.WINDOW_DAYS)), "symbol"])
        for s, filings in cases.items():
            known = [f for f in filings if f.day <= d.date()]
            found = insolvency.decide(known, d.date()) if known else None
            if found and found["level"] in (insolvency.STOP, insolvency.CAUTION):
                flagged.add(s)
        out[d] = flagged
    return out


def _warning_kinds(lake: Lake) -> pd.DataFrame:
    kinds = lake.query("select distinct category as c from announcements where category is not null")
    return kinds[[events.group_of(c) == "warning" for c in kinds["c"]]]


def insolvent(lake: Lake) -> set[str]:
    """Companies whose filings ever showed insolvency at work: a share that stopped trading is then worth nothing."""
    out = set()
    for s, g in insolvency.load(lake).groupby("symbol"):
        if any(f.signal in ("running", "admitted", "liquidation", "plan") for f in insolvency.read(g)):
            out.add(s)
    return out


def sectors_now() -> dict[str, str]:
    from .market import MarketData
    found = {s.symbol: s.sector for s in MarketData().stocks()}
    if len(found) < 1500:
        raise RuntimeError(f"Only {len(found)} stocks: the database wasn't reached, and the score needs each company's sector")
    return found


def today_or(last: date | None, p: Prices) -> pd.Timestamp:
    return pd.Timestamp(last) if last else p.total.index[-1]
