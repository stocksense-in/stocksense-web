"""
NSE integrated filings — quarterly results from Mar 2025 on, when SEBI's "Integrated
Filing" replaced the old results feed (nse_results.py, which stops at Dec 2024).

  • GET /api/integrated-filing-results?index=equities&symbol=<S>&type=Integrated Filing- Financials
    lists the filings (quarter end, standalone/consolidated, links).
  • Each filing's `xbrl` link is the XBRL instance on nsearchives: the quarter's P&L,
    and at half-year ends the balance sheet too.

XBRL amounts are in rupees; `normalise` returns the same ₹-crore columns as
nse_results.normalise, plus equity / borrowings / total assets when the filing has a
balance sheet. Four taxonomies: Ind-AS companies, NBFCs (same P&L tags), banks
(InterestEarned, InterestExpended, …) and insurers (_LI_ / _GI_: total income and
shareholders' profit) — the file name says which.
"""

from __future__ import annotations

import re
import xml.etree.ElementTree as ET
from datetime import date, datetime

import httpx

from .. import exceptional
from .nse_results import BASE, HEADERS, net_revenue

RUPEES_PER_CRORE = 1e7
FILING_TYPE = "Integrated Filing- Financials"
_HAS_ITEM = re.compile(r":ExceptionalItemsBeforeTax\s[^>]*>\s*-?0*\.?0*[1-9]")
SPANS = {3: (80, 100), 6: (170, 190), 9: (260, 285), 12: (350, 375)}  # months → days
_NUMBER = re.compile(r"^-?\d+(\.\d+)?$")


def client() -> httpx.Client:
    return httpx.Client(headers=HEADERS, timeout=60, follow_redirects=True)


def fetch_filings(c: httpx.Client, symbol: str) -> list[dict]:
    resp = c.get(f"{BASE}/integrated-filing-results",
                 params={"index": "equities", "symbol": symbol, "type": FILING_TYPE})
    resp.raise_for_status()
    data = resp.json()
    return data.get("data", []) if isinstance(data, dict) else data


class EmptyReply(ValueError):
    """NSE answered with an empty file (Softtech's Sep 2026 XBRL is empty on NSE's archive)."""


def fetch_xbrl(c: httpx.Client, filing: dict) -> str:
    """The filing's XBRL text. An empty reply is an error, not a filing: saved, it would never be
    fetched again; raised, it's skipped now and asked for once more on the next run."""
    resp = c.get(filing["xbrl"])
    resp.raise_for_status()
    if not resp.text.strip():
        raise EmptyReply("empty XBRL reply")
    return resp.text


def _d(value: str | None) -> date | None:
    try:
        return datetime.strptime(value.strip().title(), "%d-%b-%Y").date()
    except (AttributeError, ValueError):
        return None


def kind(filing: dict) -> str:
    name = (filing.get("xbrl") or "").upper()
    if "BANKING" in name:
        return "bank"
    if "NBFC" in name:
        return "finance"
    if "INSURANCE" in name or "_LI_" in name or "_GI_" in name or "IF_INS_" in name:  # the last from June 2026 on
        return "insurance"
    return "company"


def facts(xml: str, quarter_end: date) -> tuple[dict, dict]:
    """(quarter figures, balance-sheet figures at quarter end) — plain contexts only, no dimensions."""
    flows, stock = periods(xml, quarter_end)
    return flows.get(3, {}), stock


def periods(xml: str, quarter_end: date) -> tuple[dict[int, dict], dict]:
    """The same for every length a filing gives: ({months: figures}, balance sheet). Most give the year so far beside the quarter,
    and companies that report by the half-year give six months and twelve."""
    root = ET.fromstring(xml)
    months, instant = {}, set()
    for ctx in root.iter():
        if not ctx.tag.endswith("}context") or any(m.tag.endswith("explicitMember") for m in ctx.iter()):
            continue
        period = {p.tag.split("}")[1]: p.text for p in ctx.iter() if p.tag.split("}")[-1] in ("startDate", "endDate", "instant")}
        try:
            if "instant" in period and date.fromisoformat(period["instant"]) == quarter_end:
                instant.add(ctx.get("id"))
            elif "endDate" in period and date.fromisoformat(period["endDate"]) == quarter_end:
                days = (quarter_end - date.fromisoformat(period["startDate"])).days
                if span := next((m for m, (low, high) in SPANS.items() if low <= days <= high), None):
                    months[ctx.get("id")] = span
        except (KeyError, TypeError, ValueError):
            continue
    flows, stock = {}, {}
    for el in root:
        ref, text = el.get("contextRef"), (el.text or "").strip()
        if ref is None or not _NUMBER.match(text):
            continue
        name = el.tag.split("}")[-1]
        if ref in months:
            flows.setdefault(months[ref], {}).setdefault(name, float(text))
        elif ref in instant:
            stock.setdefault(name, float(text))
    return flows, stock


def excise_duty(xml: str, quarter_end: date, months: int = 3) -> float | None:
    """Excise duty in the quarter, ₹ crore. Companies list it among "other expenses" with a
    description (IOC: OtherExpenses1Member = "Excise duty"); revenue from operations
    includes it, and published net revenue figures take it out. Only excise: it is a tax
    passed through in the price. ONGC's "statutory levies" (royalty, cess) are costs of
    producing oil; netting them overshot published revenue (-4%) and would inflate margins."""
    if "excise" not in xml.lower():  # most filings: no need to read the statement again
        return None
    root = ET.fromstring(xml)
    quarter_members, (low, high) = {}, SPANS[months]
    for ctx in root.iter():
        if not ctx.tag.endswith("}context"):
            continue
        members = [m.text.split(":")[-1] for m in ctx.iter() if m.tag.endswith("explicitMember")]
        period = {x.tag.split("}")[-1]: x.text for x in ctx.iter() if x.tag.split("}")[-1] in ("startDate", "endDate")}
        try:
            end, start = date.fromisoformat(period["endDate"]), date.fromisoformat(period["startDate"])
        except (KeyError, TypeError, ValueError):
            continue
        if len(members) == 1 and end == quarter_end and low <= (end - start).days <= high:
            quarter_members[ctx.get("id")] = members[0]
    excise_members, amounts = set(), {}
    for el in root:
        member = quarter_members.get(el.get("contextRef"))
        if member is None:
            continue
        name, text = el.tag.split("}")[-1], (el.text or "").strip()
        if name == "DescriptionOfOtherExpenses" and "excise" in text.lower():
            excise_members.add(member)
        elif name == "OtherExpenses" and _NUMBER.match(text):
            amounts.setdefault(member, float(text))
    total = sum(amounts[m] for m in excise_members if m in amounts)
    return round(total / RUPEES_PER_CRORE, 2) if excise_members & amounts.keys() else None


def _exceptional(f: dict) -> float | None:
    """₹ crore, minus for a cost, from the quarter's facts; None where the filing hasn't got the lines (banks) or they don't add up."""
    if "ProfitBeforeExceptionalItemsAndTax" not in f:
        return None
    return exceptional.signed(_cr(f, "ProfitBeforeExceptionalItemsAndTax"), _cr(f, "ExceptionalItemsBeforeTax") or 0.0, _cr(f, "ProfitBeforeTax"))


def exceptional_items(xml: str, quarter_end: date) -> float | None:
    """The quarter's exceptional items, read on their own (stocksense/exceptional.py)."""
    if not _HAS_ITEM.search(xml):  # most filings: no need to read the whole statement
        return 0.0 if "ProfitBeforeExceptionalItemsAndTax" in xml else None
    return _exceptional(facts(xml, quarter_end)[0])


def _cr(fields: dict, *names: str) -> float | None:
    for name in names:
        if name in fields:
            return fields[name] / RUPEES_PER_CRORE
    return None


def _first(fields: dict, *names: str) -> float | None:
    for name in names:
        if name in fields:
            return fields[name]
    return None


def normalise(filing: dict, xml: str) -> dict:
    """One integrated filing → the same row shape as nse_results.normalise (₹ crore)."""
    end, k = _d(filing.get("qe_Date")), kind(filing)
    f, b = facts(xml, end) if end else ({}, {})
    return row(filing, f, b, excise_duty(xml, end) if end and k == "company" else None)


def row(filing: dict, f: dict, b: dict, excise: float | None = None) -> dict:
    """The row for one period's figures `f` and the balance sheet `b`."""
    end, k = _d(filing.get("qe_Date")), kind(filing)
    if k == "insurance":  # no "revenue from operations": premiums + investment income = total income
        f = {**f, "RevenueFromOperations": f["Income"]} if "Income" in f and "RevenueFromOperations" not in f else f
    out = {
        "symbol": (filing.get("symbol") or "").upper(),
        "period_from": None,
        "period_end": end,
        "consolidated": filing.get("consolidated") == "Consolidated",
        "audited": filing.get("audited") == "Audited",
        "ind_as": k != "bank",
        "kind": k,
        "bank": k == "bank",
        "filed_at": filing.get("broadcast_Date"),
        "seq": str(filing.get("seq_Id") or ""),
        "revenue": _cr(f, "RevenueFromOperations", "InterestEarned"),
        "other_income": _cr(f, "OtherIncome"),
        "total_income": _cr(f, "Income"),
        "total_expenses": _cr(f, "Expenses", "ExpenditureExcludingProvisionsAndContingencies"),
        "depreciation": _cr(f, "DepreciationDepletionAndAmortisationExpense"),
        "finance_cost": _cr(f, "FinanceCosts", "InterestExpended"),
        "profit_before_tax": _cr(f, "ProfitBeforeTax", "ProfitLossFromOrdinaryActivitiesBeforeTax", "ProfitLossBeforeTax"),
        "tax": _cr(f, "TaxExpense"),
        # Owners' share where the filing splits it out (consolidated), else the period's profit.
        "net_profit": _cr(f, "ProfitOrLossAttributableToOwnersOfParent",
                          "ProfitLossAfterTaxesMinorityInterestAndShareOfProfitLossOfAssociates",
                          "ProfitLossForPeriod", "ProfitLossForThePeriod", "ProfitLossAfterTaxAndExtraordinaryItems"),
        "eps": _first(f, "BasicEarningsLossPerShareFromContinuingAndDiscontinuedOperations",
                      "BasicEarningsLossPerShareFromContinuingOperations",
                      "BasicEarningsPerShareBeforeExtraordinaryItems"),
        "paid_up_capital": _cr(b if k == "insurance" else f, "PaidUpValueOfEquityShareCapital", "PaidUpEquityShareCapital"),
        "face_value": _first(f, "FaceValueOfEquityShareCapital"),
        # Balance sheet: half-year and year ends only.
        "equity": _cr(b, "EquityAttributableToOwnersOfParent", "Equity"),
        "borrowings": (None if not {"BorrowingsNoncurrent", "BorrowingsCurrent"} & b.keys() else
                       ((b.get("BorrowingsNoncurrent") or 0) + (b.get("BorrowingsCurrent") or 0)) / RUPEES_PER_CRORE),
        "total_assets": _cr(b, "Assets"),
    }
    out["net_profit"] = _owners_profit(f, out["net_profit"])
    out["exceptional_items"] = _exceptional(f)
    out["excise_duty"] = excise
    out["net_revenue"] = net_revenue(out)
    return out


def _owners_profit(f: dict, owners: float | None) -> float | None:
    """Owners' + minority share must add up to the period's profit. When they don't, the
    split was mis-tagged (Adani Ports, Jun 2025: its OCI split, ₹53 + ₹48 crore, filed as
    the profit split) and the period's total profit is the better figure."""
    total = _cr(f, "ProfitLossForPeriod")
    minority = _cr(f, "ProfitOrLossAttributableToNonControllingInterests")
    if owners is None or total is None or minority is None or "ProfitOrLossAttributableToOwnersOfParent" not in f:
        return owners
    if abs(owners + minority - total) > 0.05 * max(abs(total), 1):
        return total
    return owners
