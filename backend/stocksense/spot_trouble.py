"""
Could you have seen it coming? Real companies' filed figures as they stood on a past day, for /spot-the-trouble.

    python -m stocksense spot-export --departed E:\\stocksense\\departed     # → frontend/lib/data/spotTheTrouble.json

Run by hand: the dates never change and every ending is written and sourced by hand (spot_endings.py). It reads the
lake and the folder of companies that have since left the exchange (track_record.py), and writes to neither.

What follows was fixed, and committed, before any company or outcome was looked at. Nothing here may be tuned to a result.

Days       30 June 2013, 2014 and 2015. By then the March results are due. In those years every quarterly result also
           gave the shares promoters had pledged and one-off items, which later results leave out or put elsewhere. 2012
           is left out: its five years end before the insolvency law of December 2016 had run for a year.
Known      a result counts from the day it was first filed (track_record.first_filed). In a round every figure shown must
           also have been filed in that form by the day, so a later correction is never shown as if it had been known.
Companies  ordinary shares on NSE's main board that could really be traded (track_record.tradable), with eight quarters
           in a row up to 31 March, on one basis: the whole group where it was filed for all eight, else the company
           alone. Faulty filings are left out (filing_faults.py). Banks, lenders, insurers and investment companies are
           left out: interest is their raw material, so they are read in another way.
Followed   five years, FIVE below. "Trouble" is an official event, never a price: the company told the exchange that a
           tribunal had opened its insolvency or liquidation case, or its share stopped trading while in the exchange's
           non-compliance series (BZ) or was removed by the exchange. Beside it stands how many shares had lost three quarters of their value, dividends
           included. A share that left in any other way (a merger, a buyout) keeps its last price as cash.

Signs      over the last twelve months unless said otherwise, worked out only from figures in the table the reader sees:
  loss       it lost money: net profit is below zero
  interest   profit before interest, tax and one-off items is less than 1.5 times the interest
  cash       after paying interest, before tax and one-off items, it was short of cash: profit plus depreciation is below zero
  sales      sales are at least 10% under the twelve months before
  oneoff     half or more of its profit before tax came from one-off gains and other income
  pledge     its promoters had pledged at least half of their shares (the share at which SEBI has asked for reasons since 2019)
Second look  the same signs, pledges aside, on 30 June 2020 and 2021. The days between can't be used: most results filed in
           2016 and 2017 reached the exchange's list without their interest, and eight quarters are needed.
A sign "goes with trouble" if companies with it had trouble more often than companies without it, and the 95% interval of
that difference (resampling whole companies, because one company can count on three days) is above zero.

Changed after the first run, before any round was drawn: the filings behind the insolvency cases were read by hand, and 31
companies whose case was somebody else's or was undone at once no longer count, three the exchange removed now do
(spot_endings.py); and the second look dropped 2018 and 2019, where the interest was missing. No rule about signs changed.

Changed after the draw: a round's signs are now read from its own twelve quarters, and those must put the company in the
group it was drawn for. The study reads eight quarters, and where the whole group had filed only those eight, the round falls
back on the company alone: 6 of 438 candidates then showed other signs than the study had counted, Orbit Corporation among
the 13. The same 13 companies stay, and the counts of the study are untouched.

Rounds     four groups, so that no lesson is flattered:
  seen       three signs or more, and trouble within five years                                          4 rounds
  unseen     no sign at all, and trouble within five years                                               3 rounds
  survived   three signs or more, no trouble to this day, and worth at least what was paid five years on  3 rounds
  ordinary   one sign or none, and no trouble to this day, whatever its price did                        3 rounds
Within a group the companies are put in the order of a fixed hash of symbol and day, which nobody chose, and taken from
the top; a company is used once. A round also needs twelve quarters, none of them corrected or with an extraordinary item
(so that the table adds up), sales of ₹100 crore a year and ₹1 crore traded on the middle day, so that it was a company
people met. One whose ending can't be sourced is passed over, and spot_endings.py says which and why. If a group has too
few, it gets fewer rounds; it isn't filled from elsewhere. The page gives the rounds in the order of the same hash read
backwards, so that the groups come mixed.

Prices: decision 47 asks that prices shown for learning be 30 days old. These are exempt from its switch because they can
never be newer: they stop five years after the days above, on 30 June 2020 at the latest. No later price is written.
"""

from __future__ import annotations

import hashlib
import json
import re
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
import pandas as pd

from . import exceptional, filing_faults, insolvency
from . import track_record as tr
from .config import REPO_DIR
from .files import write_atomic
from .spot_endings import CASES, ENDINGS, PASSED_OVER, REMOVED
from .lake import Lake

OUTPUT = REPO_DIR / "frontend" / "lib" / "data" / "spotTheTrouble.json"
DAYS = tuple(pd.Timestamp(d) for d in ("2013-06-30", "2014-06-30", "2015-06-30"))
LATER = tuple(pd.Timestamp(d) for d in ("2020-06-30", "2021-06-30"))  # a second look, without pledges
FIVE = 5
SIGNS = ("loss", "interest", "cash", "sales", "oneoff", "pledge")
COVER, SALES_FALL, ONE_OFF, PLEDGED, LOST = 1.5, 0.10, 0.5, 50.0, 0.25
GROUPS = {"seen": 4, "unseen": 3, "survived": 3, "ordinary": 3}
FRIGHTENING = 3
ROUND_SALES, ROUND_TURNOVER = 100.0, 1e7
QUARTERS, ROUND_QUARTERS = 8, 12
RESAMPLES, SEED = 5000, 7
FIGURES = ["revenue", "other_income", "depreciation", "finance_cost", "profit_before_tax", "net_profit", "exceptional_items"]
LENDER = re.compile(r"\b(?:bank|financ\w*|finserv|finvest|fincorp\w*|capital|leasing|invest\w*|holdings?|credit|securities|broking|insurance|housing fin\w*|"
                    r"stock ?broking|microfin\w*|gold loan|asset management|exchange)\b", re.I)


# ── the figures ─────────────────────────────────────────────────────────────

def extras(doc: dict) -> dict:
    """What the lake's table of results doesn't hold, from one raw filing: one-off items, extraordinary items and pledged shares."""
    from .sources import nse_results
    f = (doc.get("detail") or {}).get("resultsData2") or {}
    num, raw = nse_results._num, nse_results._raw
    after = num(f, "re_pro_loss_bef_tax")
    before = [num(f, k) for k in ("re_pro_bef_int_n_excep", "re_pro_aft_int_bef_excep")]
    item = num(f, "re_excepn_items_new")
    if item is None and after is not None and after in before:
        item = 0.0
    one_off = next((v for b in before if (v := exceptional.signed(b, item, after)) is not None), None)
    pledged = raw(f, "re_per_encumber_shhd")
    unpledged = raw(f, "re_per_unencumber_shhd")
    if pledged is not None and not (0 <= pledged <= 100 and (unpledged is None or abs(pledged + unpledged - 100) < 1)):
        pledged = None
    return {"exceptional_items": one_off, "raw_pbt": after, "extraordinary": num(f, "re_extraord_items") or 0.0, "pledged": pledged,
            "company": (doc.get("filing") or {}).get("companyName")}


def _read(path: Path) -> dict | None:
    from .sources import nse_results
    try:
        doc = json.loads(path.read_text(encoding="utf-8"))
        return nse_results.normalise(doc["filing"], doc["detail"] or {}) | {"source": filing_faults.OLD_FEED} | extras(doc)
    except (ValueError, KeyError, TypeError, AttributeError):
        return None


def read_raw(root: Path, ends: set[str] | None = None) -> pd.DataFrame:
    """Every raw result under `root`/raw/nse_results (of the quarters `ends`), one row each, newest version last."""
    files = [f for d in sorted((root / "raw" / filing_faults.OLD_FEED).iterdir()) if ends is None or d.name in ends for f in d.glob("*.json")]
    with ThreadPoolExecutor(8) as pool:
        df = pd.DataFrame([r for r in pool.map(_read, files) if r])
    df["_seq"] = pd.to_numeric(df["seq"], errors="coerce")
    return df.sort_values(["symbol", "period_end", "consolidated", "_seq"]).drop_duplicates(["symbol", "period_end", "consolidated"], keep="last").drop(columns="_seq")


def quarter_ends(days: tuple[pd.Timestamp, ...], quarters: int) -> set[str]:
    return {d.date().isoformat() for day in days for d in pd.date_range(end=day - pd.offsets.MonthEnd(3), periods=quarters, freq="QE")}


def load_results(lake: Lake, departed: Path, days: tuple[pd.Timestamp, ...]) -> pd.DataFrame:
    """Results of listed and departed companies that readers can use, with `filed` (first filed) and `version_filed`."""
    keys = ["symbol", "period_end", "consolidated"]
    held = lake.query("select * from financial_results")
    gone = Lake(departed).query("select * from financial_results")
    gone = gone[~gone["symbol"].isin(set(held["symbol"]))]
    more = [read_raw(root, quarter_ends(days, ROUND_QUARTERS)) for root in (lake.root, departed)]
    held, gone = [t.drop(columns=["exceptional_items"], errors="ignore").assign(period_end=pd.to_datetime(t["period_end"])).merge(
        m.assign(period_end=pd.to_datetime(m["period_end"]))[[*keys, "exceptional_items", "raw_pbt", "extraordinary", "pledged", "company"]], on=keys, how="left")
        for t, m in ((held, more[0]), (gone, more[1]))]
    df = pd.concat([held, gone], ignore_index=True)
    df["version_filed"] = tr.filed_days(df)
    first = pd.read_parquet(departed / "first_filed.parquet")
    df["filed"] = tr.first_filed(df.assign(filed=df["version_filed"]), first.assign(period_end=pd.to_datetime(first["period_end"])))
    # A unit error put right in the profit is put right in the one-off item too.
    scale = (df["profit_before_tax"] / df["raw_pbt"]).where(df["raw_pbt"].abs() > 0, 1.0)
    df["exceptional_items"] = df["exceptional_items"] * scale
    return filing_faults.readable(df)[0]


# ── one company on one day ──────────────────────────────────────────────────

def known_on(results: pd.DataFrame, day: pd.Timestamp) -> pd.DataFrame:
    return results[results["filed"] <= day]


def in_a_row(rows: pd.DataFrame, day: pd.Timestamp, quarters: int) -> pd.DataFrame | None:
    """`rows` (one company, known on `day`): its `quarters` quarters up to the March before `day` on one basis, oldest first."""
    ends = pd.date_range(end=day - pd.offsets.MonthEnd(3), periods=quarters, freq="QE")
    for group in (True, False):
        r = rows[(rows["consolidated"] == group) & rows["period_end"].isin(ends)].sort_values("period_end")
        if len(r) == quarters and r[["revenue", "finance_cost", "depreciation", "profit_before_tax", "net_profit"]].notna().all(axis=None):
            return r
    return None


def twelve_months(rows: pd.DataFrame) -> dict:
    """Four quarters added up. A one-off item that wasn't given counts as none."""
    s = rows[FIGURES].fillna(0).astype(float).sum()
    return {"sales": s["revenue"], "other": s["other_income"], "one_off": s["exceptional_items"], "interest": s["finance_cost"],
            "depreciation": s["depreciation"], "before_tax": s["profit_before_tax"], "net": s["net_profit"]}


def signs(now: dict, before: dict, pledged: float | None) -> list[str]:
    """The signs these figures show, by the rules at the top. lib/spot.ts has the same rules; a test keeps them equal."""
    ordinary = now["before_tax"] - now["one_off"]
    found = {
        "loss": now["net"] < 0,
        "interest": now["interest"] > 0 and ordinary + now["interest"] < COVER * now["interest"],
        "cash": ordinary + now["depreciation"] < 0,
        "sales": before["sales"] > 0 and now["sales"] <= (1 - SALES_FALL) * before["sales"],
        "oneoff": now["before_tax"] > 0 and now["one_off"] + now["other"] >= ONE_OFF * now["before_tax"],
        "pledge": pledged is not None and pledged >= PLEDGED,
    }
    return [k for k in SIGNS if found[k]]


def is_lender(kind: str, company: str | None) -> bool:
    return kind != "company" or bool(LENDER.search(company or ""))


def observe(results: pd.DataFrame, could: list[str], day: pd.Timestamp) -> pd.DataFrame:
    """One row a company that could be traded on `day`: its signs, or why it can't be read."""
    known = known_on(results, day)
    known = known[known["period_end"] > day - pd.DateOffset(months=3 * ROUND_QUARTERS + 6)]
    out = []
    groups = dict(tuple(known.groupby("symbol")))
    for symbol in could:
        rows = groups.get(symbol)
        if rows is None:
            out.append({"symbol": symbol, "date": day, "read": "no results"})
            continue
        names = rows["company"].dropna()
        if is_lender(rows["kind"].iloc[-1], names.iloc[-1] if len(names) else None):
            out.append({"symbol": symbol, "date": day, "read": "lender"})
            continue
        r = in_a_row(rows, day, QUARTERS)
        if r is None:
            late = not (rows["period_end"] == day - pd.offsets.MonthEnd(3)).any()
            out.append({"symbol": symbol, "date": day, "read": "no March result" if late else "gap"})
            continue
        now, before = twelve_months(r.iloc[-4:]), twelve_months(r.iloc[:4])
        # The pledge is the same whichever basis it was filed with.
        march = rows.loc[(rows["period_end"] == r["period_end"].iloc[-1]), "pledged"].dropna()
        pledged = float(march.max()) if len(march) else None
        found = signs(now, before, pledged)
        out.append({"symbol": symbol, "date": day, "read": "yes", "signs": found, "count": len(found), "pledged": pledged, "sales": now["sales"]})
    return pd.DataFrame(out)


# ── what followed ───────────────────────────────────────────────────────────

def cases(lake: Lake) -> dict[str, tuple[pd.Timestamp, str | None]]:
    """symbol -> the day of the first filing that shows an insolvency or liquidation case of its own, and its link."""
    ann = insolvency.load(lake)
    names = lake.query("select * from symbol_map")
    now = {r.traded_symbol: r.current_symbol for r in names.sort_values("until").itertuples()}
    ann["symbol"] = [now.get(s, s) for s in ann["symbol"]]
    out = {}
    for s, g in ann.groupby("symbol"):
        first = next((f for f in insolvency.read(g) if f.signal in ("running", "admitted", "liquidation")), None)
        if first:
            out[s] = (pd.Timestamp(first.day), first.link)
    for s, (day, _) in CASES.items():
        out.pop(s, None)
        if day:
            out[s] = (pd.Timestamp(day), None)
    return out


def stopped(p: tr.Prices, symbol: str) -> bool:
    """Whether the share left the exchange because of the exchange's own rules, not by a merger or a buyout."""
    gone = p.last_day[symbol] < p.total.index[-1] - pd.Timedelta(days=30)
    return bool(gone and (p.last_series[symbol] == "BZ" or symbol in REMOVED))


def trouble_day(symbol: str, opened: dict, p: tr.Prices) -> pd.Timestamp | None:
    """The day of its first official trouble, if it ever had any."""
    days = [opened[symbol][0]] if symbol in opened else []
    if stopped(p, symbol):
        days.append(p.last_day[symbol])
    return min(days) if days else None


def follow(seen: pd.DataFrame, p: tr.Prices, opened: dict, years: int = FIVE) -> pd.DataFrame:
    """`seen` with what came after each day: trouble within `years`, trouble ever, and what ₹1 became."""
    out = seen.copy()
    when = {s: trouble_day(s, opened, p) for s in set(seen["symbol"])}
    end = out["date"] + pd.DateOffset(years=years)
    day = pd.to_datetime(out["symbol"].map(when))
    out["trouble_day"] = day
    out["before"] = day <= out["date"]          # already in trouble on the day: not something to foresee
    out["trouble"] = (day > out["date"]) & (day <= end)
    out["ever"] = day > out["date"]
    out["became"] = np.nan
    broke = set(opened) | set(REMOVED)
    for d, g in out.groupby("date"):
        grid = tr.path(p, list(g["symbol"]), d, years, broke)
        out.loc[g.index, "became"] = grid.iloc[-1].reindex(g["symbol"]).to_numpy()
    return out


def rate(rows: pd.DataFrame) -> dict:
    return {"times": len(rows), "companies": int(rows["symbol"].nunique()), "trouble": int(rows["trouble"].sum()),
            "lost": int((rows["became"] <= LOST).sum()), "doubled": int((rows["became"] >= 2).sum()),
            "middle": round(float(rows["became"].median()), 3) if len(rows) else None}


def interval(rows: pd.DataFrame, has: pd.Series, seed: int = SEED) -> tuple[float, float]:
    """95% interval of (trouble rate with − without), resampling whole companies."""
    t = pd.DataFrame({"s": rows["symbol"], "a": has.astype(float), "at": (has & rows["trouble"]).astype(float),
                      "b": (~has).astype(float), "bt": (~has & rows["trouble"]).astype(float)}).groupby("s").sum().to_numpy()
    rng = np.random.default_rng(seed)
    out = []
    for _ in range(RESAMPLES):
        a, at, b, bt = t[rng.integers(0, len(t), len(t))].sum(axis=0)
        out.append(at / a - bt / b if a and b else np.nan)
    lo, hi = np.nanpercentile(out, [2.5, 97.5])
    return round(float(lo), 4), round(float(hi), 4)


def rates(followed: pd.DataFrame, which: tuple[str, ...] = SIGNS) -> dict:
    """How often each sign, and each number of signs, was followed by trouble."""
    f = followed[(followed["read"] == "yes") & ~followed["before"]]
    out = {"all": rate(f), "signs": [], "counts": []}
    for k in which:
        has = f["signs"].map(lambda s, k=k: k in s)
        low, high = interval(f, has)
        out["signs"].append({"id": k, "with": rate(f[has]), "without": rate(f[~has]), "low": low, "high": high, "goes_with_trouble": low > 0})
    n = f["signs"].map(lambda s: sum(k in which for k in s))
    out["counts"] = [{"signs": i, **rate(f[n == i if i < FRIGHTENING else n >= i])} for i in range(FRIGHTENING + 1)]
    late = followed[(followed["read"] == "no March result") & ~followed["before"]]
    out["no_march_result"] = rate(late)
    return out


# ── choosing the rounds ─────────────────────────────────────────────────────

def draw(symbol: str, day: pd.Timestamp) -> str:
    return hashlib.sha256(f"spot-the-trouble {symbol} {day.date().isoformat()}".encode()).hexdigest()


def group_of(row) -> str | None:
    if row.trouble and row.count >= FRIGHTENING:
        return "seen"
    if row.trouble and row.count == 0:
        return "unseen"
    if not row.ever and row.count >= FRIGHTENING and row.became >= 1:
        return "survived"
    if not row.ever and row.count <= 1:
        return "ordinary"
    return None


def round_rows(results: pd.DataFrame, symbol: str, day: pd.Timestamp) -> pd.DataFrame | None:
    """The twelve quarters a round shows, or None when one is missing, was corrected, or wasn't filed in this form by the day."""
    rows = known_on(results[results["symbol"] == symbol], day)
    r = in_a_row(rows, day, ROUND_QUARTERS)
    if r is None:
        return None
    sound = (r["version_filed"] <= day) & (r["corrections"].fillna("") == "") & (r["doubtful"].fillna("") == "") & (r["extraordinary"].fillna(0) == 0)
    # One-off items must be given for the two years the signs are worked out from.
    return r if sound.all() and r["exceptional_items"].iloc[-8:].notna().all() and r["pledged"].iloc[-1:].notna().all() else None


def table_signs(rows: pd.DataFrame) -> list[str]:
    """The signs in the figures a round shows, which may be on another basis than the eight quarters of the study."""
    return signs(twelve_months(rows.iloc[-4:]), twelve_months(rows.iloc[-8:-4]), float(rows["pledged"].iloc[-1]))


def candidates(followed: pd.DataFrame, p: tr.Prices) -> pd.DataFrame:
    """Company-days that fit a group and are large enough, in the order of the draw."""
    f = followed[(followed["read"] == "yes") & ~followed["before"]].copy()
    f["group"] = [group_of(r) for r in f.itertuples()]
    f = f[f["group"].notna() & (f["sales"] >= ROUND_SALES) & f["pledged"].notna()]
    middle = {d: p.turnover.loc[:d].iloc[-tr.WINDOW:].median() for d in f["date"].unique()}
    f = f[[middle[d].get(s, 0) >= ROUND_TURNOVER for s, d in zip(f["symbol"], f["date"])]]
    f["draw"] = [draw(s, d) for s, d in zip(f["symbol"], f["date"])]
    return f.sort_values("draw")


def choose(cands: pd.DataFrame, results: pd.DataFrame, passed_over: set[str] = frozenset()) -> pd.DataFrame:
    """The rounds: from the top of each group's draw, one a company, leaving out the ones without a full table or a sourced ending."""
    picked, used = [], set()
    for group, wanted in GROUPS.items():
        have = 0
        for r in cands[cands["group"] == group].itertuples():
            if have == wanted:
                break
            if r.symbol in used or r.symbol in passed_over:
                continue
            rows = round_rows(results, r.symbol, r.date)
            if rows is None or group_of(r._replace(count=len(table_signs(rows)))) != group:
                continue
            picked.append(r.Index)
            used.add(r.symbol)
            have += 1
    return cands.loc[picked].sort_values("draw", key=lambda d: d.str[::-1])


# ── the file the page reads ─────────────────────────────────────────────────

AMOUNT = 10_000
CHART_EVERY = 63   # trading days between points of the chart, about a quarter


def _day(d) -> str:
    return pd.Timestamp(d).date().isoformat()


def _crore(v) -> float | None:
    return None if v is None or pd.isna(v) else round(float(v), 1)


def table(rows: pd.DataFrame) -> dict:
    """What the reader sees: three years and eight quarters, in ₹ crore, exactly as filed."""
    years = []
    for i in range(0, len(rows), 4):
        part = rows.iloc[i:i + 4]
        year = {k: _crore(v) for k, v in twelve_months(part).items()}
        if part["exceptional_items"].isna().any():
            year["one_off"] = None  # not given for every quarter: said as such, never as none
        years.append({"to": _day(part["period_end"].iloc[-1]), **year, "pledged": _crore(part["pledged"].iloc[-1])})
    quarters = [{"to": _day(q.period_end), "sales": _crore(q.revenue), "net": _crore(q.net_profit)} for q in rows.iloc[-QUARTERS:].itertuples()]
    return {"basis": "group" if bool(rows["consolidated"].iloc[0]) else "company", "filed": _day(rows["filed"].iloc[-1]), "years": years, "quarters": quarters}


def years_after(results: pd.DataFrame, symbol: str, group: bool, day: pd.Timestamp, years: int = FIVE) -> list[dict]:
    """Sales and profit of the Marches that followed, on the same basis, where all four quarters were filed. For the reveal only."""
    rows = results[(results["symbol"] == symbol) & (results["consolidated"] == group)]
    out = []
    for k in range(1, years + 1):
        ends = pd.date_range(end=day - pd.offsets.MonthEnd(3) + pd.DateOffset(years=k), periods=4, freq="QE")
        part = rows[rows["period_end"].isin(ends)]
        if len(part) == 4 and part[["revenue", "net_profit"]].notna().all(axis=None):
            out.append({"to": _day(ends[-1]), "sales": _crore(part["revenue"].sum()), "net": _crore(part["net_profit"].sum())})
    return out


def money(p: tr.Prices, symbol: str, day: pd.Timestamp, broke: set[str], years: int = FIVE) -> dict:
    """What AMOUNT became, in the share and in the NIFTY 500, both with dividends put back in; never past `years`."""
    line = tr.path(p, [symbol], day, years, broke)[symbol]
    index = p.index.reindex(p.total.index).ffill().loc[line.index[0]:line.index[-1]]
    index = index / index.iloc[0]
    at = sorted({*range(0, len(line), CHART_EVERY), len(line) - 1})
    return {"from": _day(line.index[0]), "to": _day(line.index[-1]), "share": round(float(line.iloc[-1]) * AMOUNT), "index": round(float(index.iloc[-1]) * AMOUNT),
            "path": [[_day(line.index[i]), round(float(line.iloc[i]) * AMOUNT), round(float(index.iloc[i]) * AMOUNT)] for i in at]}


def build(results: pd.DataFrame, p: tr.Prices, opened: dict, endings: dict | None = None, days: tuple = DAYS, later: tuple = LATER) -> dict:
    endings = ENDINGS if endings is None else endings
    seen = pd.concat([observe(results, tr.tradable(p, d), d) for d in (*days, *later)], ignore_index=True)
    followed = follow(seen, p, opened)
    first, second = followed[followed["date"].isin(days)], followed[followed["date"].isin(later)]
    chosen = choose(candidates(first, p), results, set(PASSED_OVER))
    missing = [s for s in chosen["symbol"] if s not in endings]
    if missing:
        raise RuntimeError(f"no sourced ending for {', '.join(missing)}: add it to spot_endings.py, or pass the company over there and say why")
    broke, last, rounds = set(opened) | set(REMOVED), p.total.index[-1], []
    for i, r in enumerate(chosen.itertuples(), 1):
        rows, end = round_rows(results, r.symbol, r.date), endings[r.symbol]
        listed = p.last_day[r.symbol] >= last - pd.Timedelta(days=30)
        rounds.append({
            "id": f"c{i}", "date": _day(r.date), "does": end["does"], **table(rows), "signs": table_signs(rows),
            "reveal": {"group": r.group, "name": end["name"], "then": end["then"], "symbol": r.symbol if listed else None, "events": end["events"], "after": end["after"],
                       "money": money(p, r.symbol, r.date, broke), "years_after": years_after(results, r.symbol, bool(rows["consolidated"].iloc[0]), r.date)},
        })
    drawn = candidates(first, p)["group"].value_counts()
    return {"as_of": _day(last), "years": FIVE, "amount": AMOUNT, "days": [_day(d) for d in days], "later_days": [_day(d) for d in later],
            "drawn_from": {g: int(drawn.get(g, 0)) for g in GROUPS}, "rates": rates(first), "later": rates(second, SIGNS[:-1]), "rounds": rounds}


def write(lake: Lake, departed: Path, output: Path = OUTPUT) -> dict:
    doc = build(load_results(lake, departed, DAYS + LATER), tr.load_prices(lake), cases(lake))
    output.parent.mkdir(parents=True, exist_ok=True)
    write_atomic(output, json.dumps(doc, ensure_ascii=False, indent=1) + "\n")
    return doc
