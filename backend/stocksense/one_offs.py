"""
One-off gains: what a company's last four quarters would have made without them, and what that does to the words and
the score (docs/one-off-gains-2026-12.md, decision 78).

Selling land or being let off a debt lifts one year's profit, and with it the margin, the return on equity and the P/E.
The figures the company filed stay as they are. The word beside each, and the score, go by the profit without the gain:

  • a gain the company puts apart itself: "exceptional items", and the profit of a business it has sold or separated.
    Set against such costs in the same four quarters; what is left counts from a tenth of the rest of the profit.
    A gain it files every year isn't a one-off: the least it had in each of the three years before stays in.
  • the tax on it isn't filed, nor how much of it belonged to other owners of a subsidiary. So there are two ends, the
    whole gain taken off and as little of it as the filed tax and the filed share of others allow. If the word is the
    same at both, it stands, and the score takes the lower end. If not, there is no word.
  • a gain in another line (other income, tax given back, the profits of companies it partly owns): the filing doesn't
    say whether it comes again. If one or two quarters stand out from every other of the last four years, and the word
    would be another without what is above those, there is no word either. No figure is worked out from such a guess.
  • a P/E under SUSPICIOUS_PE, with no gain filed, on a profit over twice its best of the years before: a year's profit of more than a quarter of
    what the whole company is worth. Its margin and return are that same profit, so none of the three has a word (Setco: P/E 0.7, a return of 806%; decision 97).
  • a figure from Yahoo that can only be true if a quarter we don't have was better than any the company filed (partial.py): no word.
  • a strong word needs more than one quarter behind it: none when a single one, which isn't its season, made all of the year's profit
    (partial.py, `only`; decision 104). A fair or a weak word stays, so that nobody misses a warning.
  • a one-off cost changes nothing. The word goes by the profit as filed, and the text says what it was before the cost.
    A company chooses what it calls exceptional, and a cost taken out would let it look better than what it earned.

A figure without a word isn't in the score, unless leaving it out would raise that. So a one-off never earns a company points.

`export` (part of `python -m stocksense financials-export`) writes the `one_offs` of backend/data/earnings.json;
`lasting` turns an entry into what a stock carries, when MarketData reads the stocks.
"""

from __future__ import annotations

import json
import re
import xml.etree.ElementTree as ET
from dataclasses import dataclass
from datetime import date, timedelta

import pandas as pd

from . import exceptional, partial
from .exceptional import MATERIAL
from .filing_metrics import FOUR_QUARTERS_DAYS
from .scoring import NEWAGE_SECTORS, SUSPICIOUS_PE, word_for

MOST_TAX = 0.35      # the highest rate a company pays: 30%, with its surcharge and cess
PAST = 3             # years before, to know what is usual
ENOUGH_PAST = 10     # quarters known, of those and the last four
FAR = 2.0            # times the highest of all its other quarters: it stands out
YAHOO_DAYS = 400     # a quarter that ended longer ago has left Yahoo's last four by now
ALL_OF_SALES = 100   # % margin
USUAL_TIMES = 2.0    # a year's profit over its best of the years before: more isn't what it usually earns
SMALL_PART = 0.1     # of the gain: a quarter or a kind not worth naming
ADDS_UP = 0.02
LENDERS = ("bank", "insurance")  # file none of these lines, or give them another meaning

EXCEPTIONAL, LEFT, OTHER_INCOME, TAX, SHARED = "exceptional", "left", "other_income", "tax", "shared"
OF_PROFIT = ("margin", "roe", "pe")
_LEFT = re.compile(r":ProfitLossFromDiscontinuedOperationsAfterTax\s[^>]*>\s*-?0*\.?0*[1-9]")


# ── export, on the engine ───────────────────────────────────────────────────

def _file(lake, r) -> str:
    path = lake.raw / "nse_integrated" / r.period_end.isoformat() / f"{r.symbol}_{r.seq}.json"
    try:
        return json.loads(path.read_text(encoding="utf-8"))["xml"]
    except (OSError, ValueError, KeyError):
        return ""


def _lines(xml: str, end: date, power: int) -> dict[str, float]:
    """₹ crore for one quarter: `left`, the profit of businesses sold or separated, when the statement adds up with it,
    and `others`, the profit that belongs to the other owners of its subsidiaries."""
    from .sources import nse_integrated

    try:
        f = nse_integrated.facts(xml, end)[0]
    except ET.ParseError:
        return {}
    crore = lambda name: f.get(name, 0.0) / nse_integrated.RUPEES_PER_CRORE / 10.0 ** power  # noqa: E731
    left, whole = crore("ProfitLossFromDiscontinuedOperationsAfterTax"), crore("ProfitLossForPeriod")
    owners, others = crore("ProfitOrLossAttributableToOwnersOfParent"), crore("ProfitOrLossAttributableToNonControllingInterests")
    rest = whole - left - crore("ProfitLossForPeriodFromContinuingOperations")
    near = max(ADDS_UP * abs(left), 0.02)
    share = crore("ShareOfProfitLossOfAssociatesAndJointVenturesAccountedForUsingEquityMethod")
    return {"left": left if min(abs(rest), abs(rest - share)) <= near else 0.0,
            "others": others if abs(owners + others - whole) <= max(ADDS_UP * abs(whole), 0.02) else 0.0}


def _years(q: pd.DataFrame) -> list[pd.DataFrame | None]:
    """The four quarters to the last one, and the same for each of the years before; None where one is missing."""
    ends, last = pd.to_datetime(q["period_end"]), pd.Timestamp(q["period_end"].iloc[-1])
    out = []
    for k in range(PAST + 1):
        to = last - pd.DateOffset(years=k) + timedelta(days=5)
        y = q[(ends <= to) & (ends > to - pd.DateOffset(years=1))]
        out.append(y if len(y) == 4 else None)
    return out


def _total(y: pd.DataFrame | None, column: str) -> float | None:
    return None if y is None or column not in y or y[column].isna().any() else float(y[column].sum())


def _stands_out(values: list[float | None]) -> tuple[list[int], float]:
    """The one or two of the last four quarters that are far above every other quarter given (oldest first), as places in
    `values`, and the highest of the others. The last two together may be a new level (Gabriel's new joint ventures), so they don't count."""
    best, known = ([], 0.0), [v for v in values if v is not None]
    if len(known) < ENOUGH_PAST or None in values[-4:]:
        return best
    order = sorted(range(len(values) - 4, len(values)), key=lambda i: -values[i])
    gained = 0.0
    for k in (1, 2):
        top = order[:k]
        if set(top) == {len(values) - 1, len(values) - 2}:
            continue
        usual = max(0.0, *(v for i, v in enumerate(values) if i not in top and v is not None))
        more = sum(values[i] - usual for i in top)
        if values[top[-1]] >= FAR * usual and values[top[-1]] > 0 and more > gained:
            best, gained = (sorted(top), usual), more
    return best


def entry(q: pd.DataFrame) -> dict | None:
    """One company's last four quarters, from one basis's rows in order of quarter, with `left` and `others` filled in.
    None when there is nothing to say."""
    q = q.drop_duplicates("period_end")
    years = _years(q)
    y = years[0]
    if y is None or not FOUR_QUARTERS_DAYS[0] <= (y["period_end"].iloc[-1] - y["period_end"].iloc[0]).days <= FOUR_QUARTERS_DAYS[1]:
        return None
    profit = _total(y, "net_profit")
    if profit is None or profit <= 0:  # a loss is weak, with or without a gain in it
        return None
    items = y["exceptional_items"].fillna(0.0) if "exceptional_items" in y else pd.Series(0.0, index=y.index)
    left = y["left"].fillna(0.0)
    earlier = [_total(p, "exceptional_items") for p in years[1:]]
    gain = float(items.sum() + left.sum())
    usual = min(earlier) if all(e is not None for e in earlier) and min(earlier) > 0 and gain > 0 else 0.0
    usual = min(usual, max(gain, 0.0))
    gain -= usual
    out = {"to": y["period_end"].iloc[-1].isoformat(), "profit": round(profit, 3)}
    tax = _total(y, "tax")
    if gain > 0 and gain >= MATERIAL * abs(profit - gain):
        taxed = max(min(float(items.sum()) - usual, gain), 0.0)
        most = min(MOST_TAX * taxed, max(tax if tax is not None else MOST_TAX * taxed, 0.0)) + max(float(y["others"].fillna(0.0).sum()), 0.0)
        by = [[r.period_end.isoformat(), what, round(amount, 3)] for r, x, d in zip(y.itertuples(), items, left)
              for what, amount in ((EXCEPTIONAL, float(x)), (LEFT, float(d))) if amount]
        out |= {"gain": round(gain, 3), "keep": round(min(most, gain), 3), "by": by, **({"usual": round(usual, 3)} if usual else {})}
    else:
        gain = 0.0
    if y["kind"].iloc[-1] not in LENDERS and (above := _elsewhere(q[q["period_end"] > y["period_end"].iloc[-1] - timedelta(days=370 * (PAST + 1))])):
        if sum(a[2] - a[3] for a in above) >= MATERIAL * abs(profit - gain):
            most = max(a[2] - a[3] for a in above)
            out["above"] = [a for a in above if a[2] - a[3] >= MATERIAL * most]
    return out if "gain" in out or "above" in out else None


def _elsewhere(q: pd.DataFrame) -> list[list]:
    """[quarter, line, its amount, the highest in any other quarter], for quarters in which a line the filing doesn't call
    one-off stands out from all the others of about four years."""
    number = lambda v: None if pd.isna(v) else float(v)  # noqa: E731
    income, back, shared = [], [], []
    for r in q.itertuples():
        profit, before, tax = number(r.net_profit), number(r.profit_before_tax), number(r.tax)
        item, left = number(r.exceptional_items) or 0.0, number(r.left) or 0.0
        income.append(number(r.other_income))
        whole = None not in (profit, before, tax)
        # What comes after tax: a share in other companies' profits, less other owners' share in its own
        after = profit - (before - tax) - left if whole else None
        shared.append(after)
        # Tax given back in a quarter of profit. A power company's goes on to its customers in the lines after tax (NTPC)
        back.append((max(min(-tax, -tax + after), 0.0) if before - item > 0 else 0.0) if whole else None)
    out = []
    for name, values in ((OTHER_INCOME, income), (TAX, back), (SHARED, shared)):
        places, usual = _stands_out(values)
        out += [[q["period_end"].iloc[i].isoformat(), name, round(values[i], 3), round(usual, 3)] for i in places]
    return out


def export(lake, results: pd.DataFrame, latest: dict[str, dict]) -> dict[str, dict]:
    """symbol → entry, on the basis and to the date filing_metrics.latest chose (`latest`), from the filings that can be used."""
    r = results.assign(period_end=pd.to_datetime(results["period_end"]).dt.date)
    basis, to = ({s: v[k] for s, v in latest.items()} for k in ("consolidated", "as_of"))
    r = r[r["symbol"].isin(latest)]
    r = r[(r["consolidated"].astype(bool) == r["symbol"].map(basis).astype(bool)) & (r["period_end"] <= r["symbol"].map(to))]
    r = r[r["period_end"] > r["symbol"].map(to).map(lambda d: d - timedelta(days=370 * (PAST + 1)))].sort_values(["symbol", "period_end"])
    r = r.drop_duplicates(["symbol", "period_end"]).assign(left=0.0, others=0.0)
    new = r[(r["source"] == "nse_integrated") & r.groupby("symbol").cumcount(ascending=False).lt(4)]
    total = lambda column: new[column].fillna(0.0).groupby(new["symbol"]).sum()  # noqa: E731
    items, profit = total("exceptional_items"), total("net_profit")
    # A company without subsidiaries has nothing between its profit after tax and its net profit but a business it left
    below = profit - total("profit_before_tax") + total("tax")
    for row in new.itertuples():
        if row.kind in LENDERS or profit[row.symbol] <= 0 or (items[row.symbol] <= 0 and not row.consolidated and below[row.symbol] <= 0):
            continue
        xml = _file(lake, row)
        if (_LEFT.search(xml) if items[row.symbol] <= 0 else xml):
            for name, value in _lines(xml, row.period_end, exceptional._power(getattr(row, "corrections", ""))).items():
                r.loc[row.Index, name] = value
    found = {symbol: entry(q) for symbol, q in r.groupby("symbol")}
    return {s: e for s, e in found.items() if e}


# ── reading, in the API ─────────────────────────────────────────────────────

def lasting(found: dict | None, row: dict, filed: dict | None, today: date, rest: dict | None = None) -> dict | None:
    """`rest`: this company's entry of partial.py. What a stock carries: the entry, and in `of` what part of each figure worked out from profit (`row`, settled) is left without
    the one-offs, [at least, for the score, at most], or None when that can't be told. None when no figure shown can hold one."""
    sources = {"pe": [row.get("pe_from"), row.get("pe_to")], **(row.get("sources") or {})}
    found = found or {}
    of = {}
    for metric in OF_PROFIT:
        source, to = sources.get(metric) or (None, None)
        part = _part(found, source, to, filed or {}, today)
        if part is not None and part[0] < 1 / (1 + MATERIAL):
            of[metric] = [round(x, 4) for x in part]
        elif part is None and source is not None and _in_it(found, source, to, today):
            of[metric] = None
    # More profit than sales can't come from the sales, and without a recent filing nothing says what it came from
    margin, to = sources.get("margin") or (None, None)
    above = (margin == "yahoo" and (row.get("net_margin") or 0) >= ALL_OF_SALES) or (margin == "not_from_sales" and to is None)  # Yahoo's has no date
    if not of and above and not (
            filed and _recent(filed["to"], YAHOO_DAYS, today)):
        return {"unfiled": True, "of": {m: None for m in OF_PROFIT if (sources.get(m) or [None])[0] == "yahoo"}}
    if not of and (odd := _unfounded(row, sources, rest, today)):
        return odd
    # A gain is known, but even without it the P/E is one nobody pays for a lasting profit (Setco sold its clutch business: 0.7, then 2.5)
    if (of.get("pe") or [0])[0] > 0 and (odd := _too_low(row, sources, rest, of["pe"][0])):
        return odd
    pe = sources["pe"]
    if found.get("gain") and pe[0] == "continuing" and pe[1] == found["to"] and (filed or {}).get("continuing"):
        # The P/E shown leaves the gain out already (earnings.py): what it is times this holds the gain, as filed
        return {**found, "of": of, "pe_as_filed": round(filed["continuing"] / found["profit"], 4)}
    return {**found, "of": of} if of else None


def _unfounded(row: dict, sources: dict, rest: dict | None, today: date) -> dict | None:
    """When nothing filed says what the gain is, but the figures themselves say there is one."""
    shown = {"margin": row.get("net_margin"), "roe": row.get("roe"), "pe": row.get("pe_ratio")}
    if partial.rests_on_the_missing(rest, shown["margin"] if (sources.get("margin") or [None])[0] == "yahoo" else None, today):
        return {"missing": {"to": rest["to"], "have": rest["have"], "profit": rest["profit"]},
                "of": {m: None for m, v in shown.items() if v is not None and (sources.get(m) or [None])[0] == "yahoo"}}
    return _too_low(row, sources, rest) or _one_quarter(row, sources, rest)


def _one_quarter(row: dict, sources: dict, rest: dict | None) -> dict | None:
    """The figures that would be called strong on a year whose profit all came from one quarter."""
    only = (rest or {}).get("only")
    if not only or row.get("sector") in NEWAGE_SECTORS:
        return None
    shown = {"margin": row.get("net_margin"), "roe": row.get("roe"), "pe": row.get("pe_ratio")}
    of = {m: None for m, v in shown.items() if v is not None and v > 0 and (sources.get(m) or [None])[-1] == only["to"] and _word(m, v, row.get("sector")) == "strong"}
    return {"only": only, "of": of} if of else None


def _too_low(row: dict, sources: dict, rest: dict | None, part: float = 1.0) -> dict | None:
    """`part`: what is left of the profit behind the P/E without the gains we know of."""
    shown = {"margin": row.get("net_margin"), "roe": row.get("roe"), "pe": row.get("pe_ratio")}
    value, pe = row.get("market_cap"), (row.get("pe_ratio") or 0) / part
    if row.get("sector") in NEWAGE_SECTORS or not value or not 0 < pe < SUSPICIOUS_PE:
        return None
    # A lender or a refinery can be this cheap on what it earns every year (PFC). Then the P/E alone has no word, as before
    if value / pe > USUAL_TIMES * max((rest or {}).get("before") or 0.0, 0.0):
        return {"low_pe": shown["pe"], "before": (rest or {}).get("before"), "of": {m: None for m, v in shown.items() if v is not None and v > 0}}
    return None


def _recent(day: str, days: int, today: date) -> bool:
    return (today - date.fromisoformat(day)).days <= days


def _quarters(found: dict) -> list[str]:
    return [day for day, _, amount in found.get("by", ()) if amount > 0] + [a[0] for a in found.get("above", ())]


def _part(found: dict, source: str | None, to: str | None, filed: dict, today: date) -> list[float] | None:
    """[at least, for the score, at most] of a figure from this source; None when the entry isn't about the same profit."""
    if not found:
        return None
    profit, gain = found["profit"], found.get("gain", 0.0)
    least = profit - gain - sum(a[2] - a[3] for a in found.get("above", ()))
    ends = least, profit - gain, profit - gain + found.get("keep", 0.0)
    if source == "filings" and to == found["to"]:
        return [x / profit for x in ends]
    if source == "continuing" and to == found["to"] and filed.get("continuing"):  # that is without part of the gain already
        return [min(x / filed["continuing"], 1.0) for x in ends]
    if source == "yahoo" and any(_recent(day, YAHOO_DAYS, today) for day in _quarters(found)):  # Yahoo's figure may hold it, or not
        return [least / profit, 1.0, 1.0]
    return None


def _in_it(found: dict, source: str, to: str | None, today: date) -> bool:
    """A figure on four other quarters, as when prices are 30 days late, that hold the quarter of the gain."""
    if source not in ("filings", "continuing") or not to or not found or to == found["to"]:
        return False
    last = date.fromisoformat(to)
    return any(timedelta(0) <= last - date.fromisoformat(day) < timedelta(days=350) for day in _quarters(found))


@dataclass(frozen=True)
class Judged:
    """A figure as the word and the score take it. `word` None: a one-off leaves it open."""
    value: float | None                    # what the score takes; None without a word
    word: str | None
    ends: tuple[float, float] | None       # without the one-offs, at least and at most of its profit; 0 for a P/E when that is a loss
    before: str                            # the word the filed figure would have had


def _figure(metric: str, value: float, part: float) -> float:
    if metric != "pe":
        return round(value * part, 2)
    return round(value / part, 2) if part > 0 else 0.0


def _word(metric: str, value: float, sector: str) -> str:
    if metric == "pe" and value <= 0:
        return "weak"
    if metric == "pe" and value < SUSPICIOUS_PE:
        return "unclear"
    return word_for(metric, value, sector)


def judged(stock, metric: str) -> Judged | None:
    """None when no one-off gain touches this figure: it is judged as it stands."""
    value, of = getattr(stock, metric, None), (getattr(stock, "one_offs", None) or {}).get("of") or {}
    if metric not in of or value is None or value <= 0 or (metric == "pe" and stock.sector in NEWAGE_SECTORS):
        return None
    before = _word(metric, value, stock.sector)
    if of[metric] is None:
        return Judged(None, None, None, before)
    low, at, high = (_figure(metric, value, part) for part in of[metric])
    word = _word(metric, low, stock.sector)
    # A P/E under 4 has no word. What is left once the gain is out mustn't earn it a better one.
    if word != _word(metric, high, stock.sector) or (before == "unclear" and word == "strong"):
        return Judged(None, None, (low, high), before)
    return Judged(at, word, (low, high), before)


def value_range(j: Judged) -> list[float] | None:
    """The figure without the gain, [at least, at most] of its profit; 0 for a P/E when that is a loss."""
    return [*j.ends] if j.ends else None


def careful(stock, metric: str) -> float | None:
    """The figure to sort and filter by: the least the ordinary business makes of it. None when that can't be told, or for a
    P/E when it is a loss."""
    if (j := judged(stock, metric)) is None:
        return getattr(stock, metric)
    return (j.ends[0] or (None if metric == "pe" else 0.0)) if j.ends else None


# ── in words ────────────────────────────────────────────────────────────────

NAMES = {"margin": "net margin", "roe": "return on equity", "pe": "P/E"}
LINES = {OTHER_INCOME: "Its other income", TAX: "The tax it was given back", SHARED: "What it added after tax, such as its share in other companies’ profits,"}


def _quarter(day: str) -> str:
    return f"the quarter to {date.fromisoformat(day):%B %Y}"


def _gain(found: dict) -> str:
    """The gain, how the company filed it, and when: "₹341 crore of gains the company files as exceptional, in the quarter to September 2026"."""
    amounts, kinds = {}, {EXCEPTIONAL: 0.0, LEFT: 0.0}
    for day, what, amount in found["by"]:
        amounts[day] = amounts.get(day, 0.0) + amount
        kinds[what] += amount
    day, most = max(amounts.items(), key=lambda x: x[1])
    held = [d for d, a in amounts.items() if abs(a) >= SMALL_PART * found["gain"]]
    when = "in" if held == [day] else "most of it in" if most > sum(amounts.values()) / 2 else "the most in"
    net = "net gains" if -sum(a for _, _, a in found["by"] if a < 0) >= 0.01 * found["gain"] else "gains"
    how = {(True, False): f"of {net} the company files as exceptional", (False, True): "from a business it sold or separated"}.get(
        (kinds[EXCEPTIONAL] > SMALL_PART * found["gain"], kinds[LEFT] > SMALL_PART * found["gain"]), "of gains, exceptional or from a business it sold or separated")
    usual = f", beyond the {exceptional._rupees(found['usual'])} or more it had in each of the three years before" if found.get("usual") else ""
    return f"{exceptional._rupees(found['gain'])} {how}{usual}, {when} {_quarter(day)}"


def left_out(stock) -> str | None:
    """For a P/E that leaves the gain out: the gain, and the P/E with it."""
    if not (found := getattr(stock, "one_offs", None)) or not found.get("pe_as_filed") or not stock.pe:
        return None
    return f"leaving out {_gain(found)}. With it the P/E would be {stock.pe * found['pe_as_filed']:.1f}."


def _line(found: dict) -> str:
    """The line that stands out most, and against what."""
    day, what, now, usual = max(found["above"], key=lambda a: a[2] - a[3])
    beside = f"never more than {exceptional._rupees(usual)}" if usual >= 0.01 else "nothing"
    return f"{LINES[what]} was {exceptional._rupees(now)} in {_quarter(day)}, and {beside} in any other quarter we have of the last four years"


def _shown(metric: str, value: float) -> str:
    return f"{value:.1f}{'' if metric == 'pe' else '%'}".replace("-", "−")


def _without(metric: str, ends: tuple[float, float]) -> str:
    low, high = (_shown(metric, v) for v in ends)
    if metric == "pe" and ends[0] <= 0:
        return "there would be no P/E, because the rest is a loss" if ends[1] <= 0 else f"the P/E would be {high} or more, or there would be none"
    if low == high:
        return f"the {NAMES[metric]} would be {low}"
    a, b = (_shown(metric, v) for v in sorted(ends))
    return f"the {NAMES[metric]} would be between {a} and {b}"


def _no_filing(found: dict) -> str | None:
    """Why its figures can't be taken at their word, when no filing we have names the gain. Without its full stop."""
    if m := found.get("missing"):
        made = f"{'a loss' if m['profit'] < 0 else 'a profit'} of {exceptional._rupees(abs(m['profit']))}"
        return (f"This is Yahoo Finance’s. The {('two', 'three')[m['have'] - 2]} quarters we have of the last four, to {date.fromisoformat(m['to']):%B %Y}, add up to {made}, "
                "and it can only be true if what is missing was far better than any quarter the company has filed. That is usually a one-off gain")
    if only := found.get("only"):
        rest = f"lost {exceptional._rupees(-only['others'])}" if only["others"] < 0 else "earned nothing"
        return (f"All of the profit in its last four quarters came from one, {exceptional._rupees(only['profit'])} in {date.fromisoformat(only['day']):%B %Y}. The other three together {rest}, "
                "and the same quarter of the years before earned far less. It may not come again")
    if found.get("low_pe"):
        return (f"In one year it earned more than a quarter of what the whole company is worth{', and far more than in any year before that we have' if found.get('before') is not None else ''}. That can be a one-off gain, such as land sold or a "
                "debt forgiven, or an unusually good spell in its business that may not last. The filings we have don’t settle which")
    return None


def note(stock, metric: str) -> str | None:
    """What a one-off gain does to this figure and its word, for the page. None when it changes nothing."""
    if (j := judged(stock, metric)) is None:
        return None
    found, name = stock.one_offs, NAMES[metric]
    if why := _no_filing(found):
        return f"{why}, so this is marked unclear."
    if found.get("unfiled"):
        return "Its profit over a year is at least as large as all of its sales, so it came from something else. No recent filing we have says what, so this is marked unclear."
    if j.ends is None:
        return f"Its filings hold a one-off gain in {_quarter(max(_quarters(found)))}. This figure is from other quarters around it, so it is marked unclear."
    loss = metric == "pe" and j.ends[0] <= 0
    could, would = (f"there {may} be no P/E, because the rest is a loss" if loss else f"the {name} {may} be {_shown(metric, j.ends[0])}" for may in ("could", "would"))
    if found.get("gain"):
        more = f" {_line(found)}. We can’t tell whether that will come again." if j.word is None and _matters(found) else ""
        if (stock.sources or {}).get(metric, [getattr(stock, "pe_from", None)])[0] == "yahoo":
            return (f"Yahoo Finance’s figure may hold {_gain(found)}. Without it {could}" +
                    (f", so it is marked unclear.{more}" if j.word is None else "; the word is the same."))
        if j.word is None:
            return f"Without {_gain(found)}, {_without(metric, j.ends)}, so it is marked unclear.{more}"
        one = _shown(metric, j.ends[0]) == _shown(metric, j.ends[1]) or loss
        return f"Without {_gain(found)}, {_without(metric, j.ends)}. The word and the score go by {'that' if one else 'the higher' if metric == 'pe' else 'the lower'}, not by the figure shown."
    if j.word is not None:
        return None
    return f"{_line(found)}. The filing doesn’t say whether that will come again. Without {'what is above that' if max(a[3] for a in found['above']) >= 0.01 else 'it'}, {would}, so it is marked unclear."


def _matters(found: dict) -> bool:
    return sum(a[2] - a[3] for a in found.get("above", ())) >= SMALL_PART * found["gain"]


def summary(stock) -> dict | None:
    """For lists, comparisons and the tip check: one sentence, and for each figure what it is without the gain and its word."""
    figures = {m: j for m in OF_PROFIT if (j := judged(stock, m)) and note(stock, m)}
    if not figures:
        return None
    names = " and ".join(NAMES[m] for m in figures) if len(figures) < 3 else "net margin, return on equity and P/E"
    found = stock.one_offs
    if why := _no_filing(found):
        text = f"{why}."
    elif found.get("unfiled"):
        text = "Its profit over a year is at least as large as all of its sales, so it came from something else. No recent filing we have says what."
    elif found.get("gain"):
        from_yahoo = all((stock.sources or {}).get(m, [getattr(stock, "pe_from", None)])[0] == "yahoo" for m in figures)
        text = f"Its profit over four quarters {'may hold' if from_yahoo else 'holds'} {_gain(found)}. That {'would make' if from_yahoo else 'makes'} its {names} look better than its ordinary business."
    else:
        text = f"{_line(found)}. That may make its {names} look better than its ordinary business."
    return {"text": text, "filed": bool(found.get("gain")), "figures": {m: {"without": value_range(j), "word": j.word} for m, j in figures.items()}}
