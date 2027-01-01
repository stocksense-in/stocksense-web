"""
Is a company's profit over four quarters right, when its EPS and its tax lines don't simply confirm it? Asked only of the
companies `earnings._sound` can't confirm (about 110), from the statements themselves.

Each of the four quarters has to add up, line by line, as filed:

    profit before tax − tax + the lines filed after tax = the profit of the period = the owners' part + the other owners' part

The lines after tax are a business sold or separated, a share in other companies' profit, and a power company's regulatory
balances. They are why "profit before tax less tax" can be far from the profit: Axiscades lost money and sold a business for ₹95 crore.

And the EPS has to make that profit in at least three of the four quarters, on one of three readings that companies use:

    owners   EPS × shares is the owners' profit, as the standard asks. One quarter may differ: Atlanta Electricals typed the
             nine months' ₹24.17 for its December quarter, which made ₹5.64
    year     EPS × shares is four times the profit: each quarter's EPS is filed as a yearly rate (B&B Triplewall)
    whole    EPS × shares is the profit with the other owners' part still in it (Lloyds Enterprises)

Last, a longer period in the same filings (the half-year, nine months, the year) must not say something else than the quarters in
it: Asian Granito's quarters make ₹2 crore and its year doesn't agree. Profits that are all but cancelled by losses prove nothing,
because a small slip is then a large part of them.

Yahoo Finance adds up the filed EPS, so these slips are its whole difference from the filings (docs/data-faults-2027-01.md).
"""

from __future__ import annotations

import json
import xml.etree.ElementTree as ET
from datetime import date

import pandas as pd

ADDS_UP = 0.03       # of the largest line: how closely a statement must add up
LEAST = 0.05         # ₹ crore: below this it is rounding
EPS_FIT = 0.06       # an EPS is on the quarter's average number of shares
EPS_ROUNDING = 0.005
QUARTERS_BACKED = 3
LONGER_FIT = 0.10    # of the quarters' profits and losses together
LEFT_OVER = 0.10     # the year's profit is at least this part of them
OWNERS, YEAR, WHOLE = "owners", "year", "whole"
AFTER_TAX = ("ProfitLossFromDiscontinuedOperationsAfterTax", "ShareOfProfitLossOfAssociatesAndJointVenturesAccountedForUsingEquityMethod",
             "NetMovementInRegulatoryDeferralAccountBalancesRelatedToProfitOrLossAndTheRelatedDeferredTaxMovement")


def statement(f: dict, power: int = 0) -> dict | None:
    """₹ crore from one period's facts: the owners' profit and the whole, if the statement adds up; None if it doesn't or lacks a line."""
    crore = lambda name: f[name] / 1e7 / 10.0 ** power if name in f else None  # noqa: E731
    before, tax, whole = crore("ProfitBeforeTax"), crore("TaxExpense"), crore("ProfitLossForPeriod")
    if before is None or tax is None or whole is None:
        return None
    parts = [crore(name) or 0.0 for name in AFTER_TAX]
    near = max(ADDS_UP * max(abs(x) for x in (before, tax, whole, *parts)), LEAST)
    # Some leave the share in other companies out of the total, some file a line that is already inside another
    if not any(abs(before - tax + sum(p for p, used in zip(parts, use) if used) - whole) <= near
               for use in ((1, 1, 1), (1, 0, 1), (0, 1, 1), (1, 1, 0), (0, 0, 0))):
        return None
    owners, others = crore("ProfitOrLossAttributableToOwnersOfParent"), crore("ProfitOrLossAttributableToNonControllingInterests")
    if owners is None or (owners == 0 and not others):
        owners = whole
    elif abs(owners + (others or 0.0) - whole) > near:
        return None
    return {"owners": owners, "whole": whole}


def _makes(eps: float | None, shares: float | None, profit: float) -> bool:
    if eps is None or shares is None or pd.isna(eps) or pd.isna(shares) or eps == 0:
        return False
    return abs(eps * shares - profit) <= EPS_FIT * abs(profit) + EPS_ROUNDING * shares


def reading(quarters: list[dict]) -> str | None:
    """Which of the three readings the EPS of at least three quarters follow. `quarters`: owners, whole, eps, shares."""
    for name, of in ((OWNERS, lambda q: q["owners"]), (YEAR, lambda q: 4 * q["owners"]), (WHOLE, lambda q: q["whole"])):
        if sum(_makes(q["eps"], q["shares"], of(q)) for q in quarters) >= QUARTERS_BACKED:
            return name
    return None


def proved(quarters: list[dict], longer: list[tuple[float, float, float]] = ()) -> str | None:
    """The reading that proves four quarters' profit, or None. `longer`: (the filed profit of a longer period, its quarters' sum,
    those quarters' profits and losses together)."""
    if len(quarters) != 4:
        return None
    size = sum(abs(q["owners"]) for q in quarters)
    if sum(q["owners"] for q in quarters) < LEFT_OVER * size:
        return None
    if any(abs(filed - added) > max(LONGER_FIT * together, LEAST) for filed, added, together in longer):
        return None
    return reading(quarters)


def _facts(lake, symbol: str, seq: str, end: date) -> dict[int, dict]:
    from .sources import nse_integrated

    path = lake.raw / "nse_integrated" / end.isoformat() / f"{symbol}_{seq}.json"
    try:
        return nse_integrated.periods(json.loads(path.read_text(encoding="utf-8"))["xml"], end)[0]
    except (OSError, ValueError, KeyError, ET.ParseError):
        return {}


def ask(lake, symbol: str, quarters: pd.DataFrame, shares: pd.Series) -> str | None:
    """`proved` for one company. `quarters`: its rows on the chosen basis, oldest first, the last four being the year asked about;
    `shares`: crore shares at the end of each of those four, blanks allowed."""
    from . import exceptional

    q = quarters.drop_duplicates("period_end")
    last = q.tail(4)
    if len(last) != 4 or "seq" not in q or not (last["source"] == "nse_integrated").all():
        return None
    filled, found, longer = shares.ffill().bfill().tolist(), [], []
    profits = dict(zip(q["period_end"], q["net_profit"]))
    for row, n in zip(last.itertuples(), filled):
        flows = _facts(lake, symbol, str(row.seq), row.period_end)
        power = exceptional._power(getattr(row, "corrections", "") or "")
        said = statement(flows.get(3, {}), power)
        if said is None or abs(said["owners"] - row.net_profit) > max(ADDS_UP * abs(row.net_profit), LEAST):
            return None
        found.append({**said, "eps": row.eps, "shares": n})
        for months, f in flows.items():
            if months == 3 or (long := statement(f, power)) is None:
                continue
            first = pd.Timestamp(row.period_end) - pd.DateOffset(months=months)
            inside = [p for end, p in profits.items() if first < pd.Timestamp(end) <= pd.Timestamp(row.period_end) and pd.notna(p)]
            if len(inside) == months // 3:
                longer.append((long["owners"], sum(inside), sum(abs(p) for p in inside)))
    return proved(found, longer)
