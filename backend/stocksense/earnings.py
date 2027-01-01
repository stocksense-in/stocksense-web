"""
The P/E the site shows and scores: market value ÷ the owners' profit over the last four
quarters, from the company's own filings. Yahoo's trailing P/E is the fallback.

Yahoo's figure goes wrong in ways nobody sees: it keeps last year's profit after a loss
(IndiGo at 55 times a profit it no longer makes), and an EPS from before a split or bonus
beside a price from after it. Market value over total profit has no such mismatch.

Filings aren't always right either. So the two are compared, and where they are far apart
the filing's figure is used only if other figures in the filings back it:

  • the profit    EPS × shares, quarter by quarter, makes about the same profit, and profit
                  before tax less tax is at least half of it (a loss: either of the two is one)
  • the business  no demerger since the four quarters began: their profit would be the old company's
  • the shares    price × the filed number of shares makes the market value we show

One case goes the other way. Hindustan Unilever's profit holds the gain from separating its ice
cream business, which made it look a third cheaper. Where the profit is well above profit before
tax less tax, and Yahoo's P/E is the one the smaller figure gives, that one is used. (Associates'
profits make the same gap, but there Yahoo agrees with the whole.)

Yahoo's market value can miss a split or bonus too: LIC stood at half its value for months after its
1:1 bonus. Where the filed share count shows exactly that, `true_value` puts it right first. It can also
count old shares (MSP Steel before it issued 18 crore new ones) or twice too many (Uniphos). That is put
right only when two separate filings, the results and the shareholding pattern, give the same number.

The market value itself is the exchange's price × the shares the company has filed, when two filings agree on them
(share_count.py) and Yahoo's value is within 5%, or the shareholding pattern is one of the two; otherwise Yahoo's.

If they don't, there is no P/E: a guess is worse than a gap. Four quarters that add up to
a loss have no P/E at all, and the score counts that as the lowest P/E standing, not as a gap.

`export` (part of `python -m stocksense financials-export`) writes backend/data/earnings.json
from the lake; `settle` applies it when MarketData reads the stocks. Supabase is never changed.
"""

from __future__ import annotations

import json
import math
from datetime import date, timedelta
from pathlib import Path

import pandas as pd

from . import balance
from . import exceptional
from . import one_offs
from . import share_count
from .config import DATA_DIR
from .filing_metrics import MAX_AGE_DAYS
from .files import write_atomic
from .scoring import NEWAGE_SECTORS

OUTPUT = DATA_DIR / "earnings.json"
FAR_APART = 1.5     # beyond this many times apart, the filing's figure must be backed up
CLOSE = 0.25        # how closely the figures backing it must agree: well inside FAR_APART, so they settle it
EPS_ROUNDING = 0.005

EXTRA = 1.15        # the owners' profit this many times profit before tax less tax: something else is in it
RECENT_DAYS = 400   # splits and bonuses this long before the quarter's end may still be missing from Yahoo's market value
SAME = 0.10         # Yahoo's P/E is "the same" as one of ours
COUNT_SAME = 0.02   # two filings give the same number of shares
COUNT_NEAR = 0.05   # what the EPS makes, which is on the quarter's average number of shares
MIN_PROMOTER = 5.0  # % held: below this, two decimals are too few to work out the total from
MAX_FACE = 1000     # ₹: no listed share has a larger face value
MIN_EPS = 0.2       # ₹: below this, rounding hides the number of shares

FILINGS, CONTINUING, YAHOO, LOSS, UNCLEAR = "filings", "continuing", "yahoo", "loss", "unclear"


# ── export, on the engine ───────────────────────────────────────────────────

def _shares(q: pd.DataFrame, acts: pd.DataFrame | None = None) -> pd.Series:
    """Crore shares at each quarter's end: paid-up capital ÷ face value. Insurers file no face value,
    so theirs is the one NSE gives with a bonus (a bonus doesn't change it)."""
    face = pd.to_numeric(q["face_value"], errors="coerce").astype("float64")
    face = face.where((face > 0) & (face <= MAX_FACE) & (face % 1 == 0)).ffill().bfill()  # whole rupees: GUJTHEM typed its EPS there
    if face.isna().all() and acts is not None and "face_value" in acts:
        bonus = acts[(acts["kind"] == "bonus") & (acts["face_value"] > 0)].sort_values("when")
        if len(bonus) and not ((acts["kind"] == "split") & (acts["when"] > bonus["when"].iloc[-1])).any():
            face = face.fillna(float(bonus["face_value"].iloc[-1]))
    return (q["paid_up_capital"] / face).where(lambda s: s > 0)


def _by_eps(q: pd.DataFrame) -> float | None:
    """The number of shares every quarter's own EPS makes, if they agree with each other."""
    eps = pd.to_numeric(q["eps"], errors="coerce")
    n = (q["net_profit"] / eps.where(eps.abs() >= MIN_EPS)).astype("float64").dropna()
    if len(n) < 3 or not (n > 0).all() or n.max() > (1 + SAME) * n.min():
        return None
    return float(n.iloc[-1])


def eps_range(q: pd.DataFrame) -> tuple[float, float] | None:
    """The lowest and highest number of shares (crore) that every quarter's profit and its EPS, rounded to the paisa, allow. For small
    EPS, where one quarter alone says little and four together say enough (VAISHALI: ₹0.03 to ₹0.16, so 12.6 to 13.3 crore)."""
    eps, profit = pd.to_numeric(q["eps"], errors="coerce").abs(), q["net_profit"].abs()
    same_sign = (pd.to_numeric(q["eps"], errors="coerce") * q["net_profit"]) > 0
    use = same_sign & (eps > 2 * EPS_ROUNDING)
    if use.sum() < 3:
        return None
    low, high = float((profit[use] / (eps[use] + EPS_ROUNDING)).max()), float((profit[use] / (eps[use] - EPS_ROUNDING)).min())
    return (low, high) if low <= high <= low * (1 + CLOSE) else None


def typed_count(capital: float | None, now: float, made: tuple[float, float] | None) -> float | None:
    """The number of shares when a company typed it where its capital belongs, as the EPS shows; else None."""
    if not capital or made is None or made[0] * (1 - COUNT_NEAR) <= now <= made[1] * (1 + COUNT_NEAR):
        return None
    return float(capital) if made[0] * (1 - COUNT_SAME) <= capital <= made[1] * (1 + COUNT_SAME) else None


def _counted(q: pd.DataFrame, shares: pd.Series, pattern: float | None) -> tuple[pd.Series, bool]:
    """The share counts, and whether the shareholding pattern (`pattern`, crore shares) gives the same number.

    A capital that every quarter's EPS contradicts isn't one: Radhika Jeweltech files its 11.8 crore shares of ₹2 as a
    capital of ₹11.8 crore. The EPS's count is used when that slip or the pattern explains it."""
    now = shares.iloc[-1]
    if pd.isna(now):
        return shares, False
    made = _by_eps(q)
    if made is not None and abs(now / made - 1) > CLOSE:
        for other in (float(q["paid_up_capital"].iloc[-1]), pattern):
            if other and abs(made / other - 1) <= COUNT_NEAR:
                shares, now = shares * (other / now), other
                break
    elif made is None and (typed := typed_count(q["paid_up_capital"].iloc[-1], now, eps_range(q))):
        # Of the four quarters some can hold the capital itself (VAISHALI, December 2025)
        shares, now = pd.Series(typed, index=shares.index), typed
    return shares, bool(pattern and abs(now / pattern - 1) <= COUNT_SAME)


def patterns(pledges: pd.DataFrame | None, shareholding: pd.DataFrame | None) -> dict[str, tuple[date, float]]:
    """symbol → (quarter end, crore shares) from the latest shareholding pattern: the promoters' shares over the part of the
    company they are. Left out if a later pattern exists, as after new shares (GUJTHEM, December 2026)."""
    if pledges is None or not len(pledges) or shareholding is None or not len(shareholding):
        return {}
    last = pd.to_datetime(shareholding["quarter_end"]).groupby(shareholding["symbol"]).max()
    p = pledges.sort_values("fetched").groupby("symbol").last()
    p = p[(p["promoter_pct"] >= MIN_PROMOTER) & (p["promoter_shares"] > 0)]
    ends = pd.to_datetime(p["shp_quarter_end"])
    p = p[ends == last.reindex(p.index)]
    return {s: (ends[s].date(), 100 * r.promoter_shares / r.promoter_pct / 1e7) for s, r in zip(p.index, p.itertuples())}


def _sound(q: pd.DataFrame, shares: pd.Series) -> bool:
    profit, eps = q["net_profit"], q["eps"]
    total, after_tax = profit.sum(), (q["profit_before_tax"] - q["tax"]).sum(min_count=len(q))
    if total <= 0:  # contradicted only when everything else in the filings is a profit (MAHAPEXLTD's one odd figure)
        return not (after_tax > 0 and eps.sum(min_count=1) > 0)
    if shares.isna().any() or eps.isna().any():
        return False
    gap = ((eps * shares - profit).abs() - EPS_ROUNDING * shares).clip(lower=0).sum()
    return bool(gap <= CLOSE * profit.abs().sum() and (pd.isna(after_tax) or after_tax >= total / 2))


def dated(actions: pd.DataFrame) -> pd.DataFrame:
    """The actions with `when`, their ex-date as a date. Worked out once for the whole market, not again for each company."""
    return actions if "when" in actions else actions.assign(when=pd.to_datetime(actions["ex_date"]).dt.date)


def _missed(acts: pd.DataFrame) -> list[float]:
    """How many times too small a share count is that leaves out the last split or bonus, the last two… Of two on one day either
    can be the one left out (BOSCHLTD: a split into 5 and a bonus of 3 for 1)."""
    out, since = [], 1.0
    for _, day in sorted(acts.groupby("when")["multiplier"], reverse=True):
        steps = sorted(float(m) for m in day)
        out += [since * m for m in dict.fromkeys(steps)] if len(steps) > 1 else []
        since *= math.prod(steps)
        out.append(since)
    return [round(m, 6) for m in out]


def entry(quarters: pd.DataFrame, latest: dict, actions: pd.DataFrame | None = None, pattern: tuple[date, float] | None = None, prove=None) -> dict | None:
    """One company's last four quarters. `quarters`: filing_metrics.own_quarters, on the basis and to the date filing_metrics.latest chose.
    `prove(quarters, shares)`: asked from the whole statements when these columns don't confirm the profit (profit_proof.py)."""
    if latest.get("ttm_net_profit") is None or pd.isna(latest["ttm_net_profit"]):
        return None
    q = quarters.drop_duplicates("period_end").tail(4)
    # Summed again: the published total is rounded to ₹10 lakh, a large part of a small company's profit
    out = {"to": latest["as_of"].isoformat(), "profit": round(float(q["net_profit"].sum()), 3), "shares": [], "sound": False}
    if not {"eps", "face_value", "paid_up_capital", "profit_before_tax", "tax"} <= set(q.columns):
        return out
    acts = dated(actions) if actions is not None and len(actions) else None
    # A pattern of another date can hold another number of shares
    same_day = pattern[1] if pattern and pattern[0] == latest["as_of"] else None
    shares, counted = _counted(q, _shares(q, acts), same_day)
    if pd.notna(shares.iloc[-1]):
        # Splits and bonuses since the quarter ended
        later = float(acts.loc[acts["when"] > latest["as_of"], "multiplier"].dropna().prod()) if acts is not None else 1.0
        # Some filings already give the face value from after the split, so either count may be the right one
        out["shares"] = sorted({round(float(shares.iloc[-1]) * m, 4) for m in (1.0, later)})
        if acts is not None:  # what Yahoo would be out by if it missed the last one, the last two…
            recent = acts[(acts["when"] > latest["as_of"] - timedelta(days=RECENT_DAYS)) & acts["multiplier"].notna()]
            if len(recent):
                out["changes"] = _missed(recent)
        if counted and len(out["shares"]) == 1:
            out["counted"] = True
    out["sound"] = _sound(q, shares)
    if not out["sound"] and out["profit"] > 0 and prove is not None and (why := prove(quarters, shares)):
        out["sound"], out["proved"] = True, why
    # A demerger since the four quarters began: they hold the profit of a business the share no longer includes (VEDL)
    began = q["period_end"].iloc[0] - timedelta(days=91)
    if acts is not None and out["profit"] > 0 and ((acts["kind"] == "restructuring") & (acts["when"] > began)).any():
        out["sound"], out["demerged"] = False, True
    after_tax = (q["profit_before_tax"] - q["tax"]).sum(min_count=len(q))
    if after_tax > 0 and out["profit"] > EXTRA * after_tax:
        out["continuing"] = round(float(after_tax), 3)
    if (item := exceptional.of(q)):
        out["one_off"] = [item["exceptional"], item["before_exceptional"]]
    return out


def write(companies: dict[str, dict], today: date, output: Path = OUTPUT, extra: dict[str, dict] | None = None) -> dict:
    """`extra`: more parts keyed by symbol: `counts` (share_count.py), `sheets` (balance.py), `listed` (own_data.py), `one_offs` (one_offs.py), `partial` (partial.py)."""
    doc = {"generated": today.isoformat(), "unit": "₹ crore; shares in crore",
           "source": "Owners' profit over the last four quarters, from company filings with NSE", "companies": companies, **(extra or {})}
    output.parent.mkdir(parents=True, exist_ok=True)
    parts = {"companies": companies, **(extra or {})}
    head = json.dumps({k: v for k, v in doc.items() if k not in parts}, ensure_ascii=False)
    body = ",\n".join(f"{json.dumps(name)}: {{\n" + ",\n".join(
        f"{json.dumps(s)}:{json.dumps(e, separators=(',', ':'), ensure_ascii=False)}" for s, e in sorted(part.items())) + "\n}"
        for name, part in parts.items())  # a line each, so changes can be read
    write_atomic(output, f"{head[:-1]}, {body}}}\n")
    return doc


# ── reading, in the API ─────────────────────────────────────────────────────

def _positive(value) -> float | None:
    try:
        number = float(value)
    except (TypeError, ValueError):
        return None
    return number if number > 0 else None


def true_value(row: dict, filed: dict | None) -> float | None:
    """
    The market value (₹ crore) when Yahoo's can't be right, else None: no filed share count makes the value shown,
    and either it is out by exactly what a recent split or bonus would do, or two separate filings give the same
    count. Any other gap is left alone, because it is as likely to be a slip in the filing.
    """
    value, price = _positive(row.get("market_cap")), _positive(row.get("price"))
    if not filed or value is None or price is None:
        return None
    ratios = {n: price * n / value for n in filed["shares"]}
    if any(abs(r - 1) <= CLOSE for r in ratios.values()):
        return None
    for n, r in ratios.items():
        if filed.get("counted") or any(abs(r / m - 1) <= SAME for m in filed.get("changes", ())):
            return round(price * n)
    return None


def market_value(row: dict, filed: dict | None, count: dict | None, today: date) -> tuple[float | None, list]:
    """The market value (₹ crore) and [where it came from, the quarter its share count starts from]."""
    value, price = _positive(row.get("market_cap")), _positive(row.get("price"))
    if price and (c := share_count.fresh(count, today)):
        ours = price * c["n"]
        if (value and abs(ours / value - 1) <= COUNT_NEAR) or (not c.get("open") and (value is None or c["by"] == "pattern")):
            return round(ours, 1), [FILINGS, c["to"]]
    if (right := true_value(row, filed)) is not None:
        return right, [FILINGS, filed["to"]]
    return row.get("market_cap"), [YAHOO if value else None, None]


def choose(row: dict, filed: dict | None, today: date, count: dict | None = None) -> dict:
    """pe_ratio for one `stocks` row, where it came from, and the quarter its profit runs to."""
    yahoo, value, price = (_positive(row.get(k)) for k in ("pe_ratio", "market_cap", "price"))
    if not filed or (value is None and filed["profit"] > 0) or (today - date.fromisoformat(filed["to"])).days > MAX_AGE_DAYS:
        return {"pe_ratio": row.get("pe_ratio"), "pe_from": YAHOO if yahoo else None, "pe_to": None}
    profit = filed["profit"]
    if profit <= 0:  # known without a market value. Yahoo publishes no P/E for a loss, so its silence agrees
        return {"pe_ratio": None, "pe_from": LOSS if filed["sound"] or (yahoo is None and not row.get("no_yahoo")) else UNCLEAR, "pe_to": filed["to"]}
    pe = value / profit
    if filed.get("continuing") and yahoo is not None:
        without = value / filed["continuing"]
        if abs(without / yahoo - 1) <= SAME < abs(pe / yahoo - 1):
            return {"pe_ratio": round(without, 2), "pe_from": CONTINUING, "pe_to": filed["to"]}
    near = yahoo is not None and 1 / FAR_APART <= pe / yahoo <= FAR_APART
    counted = price is not None and any(abs(price * n / value - 1) <= CLOSE for n in (*filed["shares"], *((count["n"],) if count else ())))
    if near or (filed["sound"] and counted and not filed.get("own")):
        return {"pe_ratio": round(pe, 2), "pe_from": FILINGS, "pe_to": filed["to"]}
    if filed.get("own") and yahoo is not None:  # the parent's profit alone, set against the whole group's value (filed.py)
        return {"pe_ratio": row.get("pe_ratio"), "pe_from": YAHOO, "pe_to": None}
    return {"pe_ratio": None, "pe_from": UNCLEAR, "pe_to": filed["to"]}


def settle(rows: list[dict], doc: dict | None, today: date | None = None, rescore: bool = True, promoters: dict | None = None,
           dividends: dict | None = None) -> list[dict]:
    """
    Copies of the `stocks` rows with the P/E, margin, ROE, growth, promoter holding, debt to equity (filed.py; `promoters` is promoters.json, `dividends` dividends.json) and market
    value chosen, and the scores worked out again with them (each depends on its peers' figures too). `rescore=False` when `rows` isn't the whole market.
    """
    from . import filed as others
    from .blend import rescore_rows  # here, so the engine's export doesn't load the scoring

    companies = (doc or {}).get("companies")
    counts, sheets, listed, gains, parts = ((doc or {}).get(k) or {} for k in ("counts", "sheets", "listed", "one_offs", "partial"))
    if not companies:
        return rows
    today = today or date.today()
    # A row that says where its P/E came from is settled already (the offline snapshot's)
    out = []
    for row in rows:
        row = dict(row)
        if "pe_from" not in row:
            symbol = row.get("symbol")
            filed, count = companies.get(symbol), counts.get(symbol)
            if not row.get("no_yahoo"):  # there the sector is from the filings already (filed_sector.py)
                row["sector"] = balance.sector(row.get("sector"), sheets.get(symbol), (listed.get(symbol) or (None, None))[1], today)
            row["market_cap"], source = market_value(row, filed, count, today)
            row.update(choose(row, filed, today, count))
            row.update(others.choose(row, filed, (promoters or {}).get("companies"), today, sheets.get(symbol)))
            row["sources"]["market_cap"] = source
            if not row.get("no_yahoo"):  # own_data.py has worked these out the same way
                row.update(others.of_price(row, filed, sheets.get(symbol), dividends, today))
            row["one_off"] = (filed or {}).get("one_off")
            row["how"] = {**(filed or {}).get("how", {}), **({"de": how} if (how := (sheets.get(symbol) or {}).get("how")) else {})} or None
            row["one_offs"] = one_offs.lasting(gains.get(symbol), row, filed, today, parts.get(symbol))
            row = others.without_odd_margin(row)
            row = others.of_one_business(row, others.split_up(((dividends or {}).get("companies") or {}).get(symbol), today), today)
        out.append(row)
    if rescore:
        for row, score in zip(out, rescore_rows(out)):
            row["composite_score"], row["score_coverage"] = score.composite, score.coverage
    return out


# What a figure rests on when it isn't the group's four quarters, each filed by itself (own_figures.py)
HOW = {
    "halves": "Part of that year is filed only as half-year totals, so those are used.",
    "worked_out": "One of the quarters isn’t filed by itself: it is a longer period the company filed, less the other quarters in it.",
    "continuing": "The profit leaves out a business the company has sold or separated.",
    "parent": "These are the parent company’s own figures. Its group results don’t cover the whole time, and where both exist they are nearly the same.",
    "alone": "These are the company’s own figures: it no longer files results for a group.",
}


def how(stock, part: str) -> str:
    """What to add to a note about `part`: profit, cagr or de. Empty for the usual kind of figure."""
    return "".join(f" {HOW[code]}" for code in (getattr(stock, "how", None) or {}).get(part, ()))


def note(stock, alone: bool = False) -> str | None:
    """Where this P/E comes from, in a few words, for the page's explanation of it. `alone`: nothing is taken from Yahoo."""
    to = f"{date.fromisoformat(stock.pe_to):%B %Y}" if stock.pe_to else None
    # A one-off gain that touches the word has its own sentence beside it
    inside = f" {text}" if not one_offs.note(stock, "pe") and (text := exceptional.profit_note(stock.one_off)) else ""
    if stock.pe_from == FILINGS:
        return f"Worked out from the company's own filings: its market value divided by its profit over the four quarters to {to}.{how(stock, 'profit')}{inside}"
    if stock.pe_from == CONTINUING:
        return (f"Worked out from the company's own filings: its market value divided by its profit over the four quarters to {to}, "
                + (one_offs.left_out(stock) or "leaving out a gain that didn't come from its continuing business."))
    if stock.pe_from == LOSS:
        # A young internet company isn't judged on its P/E at all (blend.py)
        scored = "The score leaves it out." if getattr(stock, "sector", None) in NEWAGE_SECTORS else "The score gives it no points here."
        return f"The company's filings add up to a loss over the four quarters to {to}, so there is no P/E.{how(stock, 'profit')}{inside} {scored}"
    if stock.pe_from == UNCLEAR and alone:
        return (f"No P/E is shown: the figures in the company's filings to {to} don't agree with each other well enough. "
                "The score leaves it out.")
    if stock.pe_from is None and alone:
        return "No P/E is shown: we don't have four recent quarters of this company's filings, or its number of shares, to work it out."
    if stock.pe_from == UNCLEAR:
        return (f"No P/E is shown: the company's filings to {to} and Yahoo Finance are far apart, and we can't tell which is right. "
                "The score leaves it out.")
    if stock.pe_from == "undated":  # delayed prices are on (stocksense/delayed.py)
        return ("No P/E is shown: only Yahoo Finance has one for this company, and it doesn't say which results it uses, so it can't be set "
                "beside an earlier price. The score leaves it out.")
    if stock.pe_from == YAHOO:
        return "From Yahoo Finance: we don't have four recent quarters of this company's filings to work it out."
    return None
