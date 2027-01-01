"""
Which companies may be suggested to someone at all, whatever their answers: the rules behind `/stocks?ideas=true`.

"Fits my profile" and the companies in a plan are read by people buying their first share. On top of insolvency and NSE's
extra-watch lists, a company is left out when:

    new       it has been on NSE for under LISTED_YEARS years: too few results and annual reports read by outsiders
    profit    it has no P/E: a loss over its last four quarters, or figures too far apart to say what it earned
    results   the last quarter behind its P/E ended over RESULTS_DAYS days ago, so results are overdue
    pledged   its promoters have pledged PLEDGE_HIGH % or more of their stake
    quiet     under TRADED_A_DAY rupees of it change hands on a typical day, so selling could take days

None of these says what a share will do. They are about what we can check and how easily someone can get out again. What
we don't know leaves nobody out: a missing file or a missing date isn't held against a company (`facts` says it is missing).
Counts before and after, and why these lines: docs/suggestions-audit-2027-01.md, decision 94.
"""

from __future__ import annotations

from datetime import date, timedelta

from . import holders

LISTED_YEARS = 2
RESULTS_DAYS = 160  # December's results are due by the end of May, 150 days after September ended
TRADED_A_DAY = 10_000_000


def _years_before(day: date, years: int) -> str:
    return (day.replace(year=day.year - years) if (day.month, day.day) != (2, 29) else day.replace(year=day.year - years, day=28)).isoformat()


def why_not(stock, trading: dict | None, owners: dict | None, today: date) -> str | None:
    """The first rule that leaves the company out, or None. `trading` and `owners`: trading.json and holders.json."""
    traded = ((trading or {}).get("companies") or {}).get(stock.symbol)
    if traded and (traded.get("first_day") or "") > _years_before(today, LISTED_YEARS):
        return "new"
    if stock.pe is None and stock.pe_from in ("loss", "unclear") or stock.pe is not None and stock.pe <= 0:
        return "profit"
    if stock.pe_to and stock.pe_to < (today - timedelta(days=RESULTS_DAYS)).isoformat():
        return "results"
    if (holders.pledged_now(((owners or {}).get("companies") or {}).get(stock.symbol)) or 0) >= holders.PLEDGE_HIGH:
        return "pledged"
    if traded and traded["typical"] < TRADED_A_DAY:
        return "quiet"
    return None


def facts(symbol: str, trading: dict | None, owners: dict | None) -> dict:
    """What the page needs to say what could go wrong with this one. Null where we don't know."""
    traded = ((trading or {}).get("companies") or {}).get(symbol) or {}
    return {"traded": traded.get("typical"), "fall": traded.get("fall"), "pledged": holders.pledged_now(((owners or {}).get("companies") or {}).get(symbol))}
