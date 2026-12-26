"""
What a company owes and what its owners have in it, from the half-year balance sheets it files (March 2025 on).

Debt to equity = (borrowings + what is owed on leases) ÷ all of the equity, the minority's part included.

The results format has lines for borrowings, current and non-current, and none for leases. Companies with a balance
sheet that shows them name them in the lines for "other financial liabilities", in their own words:

    INDIGO, September 2026     borrowings ₹2,281 crore · "Lease Liabilities" ₹72,519 crore, current ₹12,503 crore
                               equity ₹5,021 crore, ₹26 crore of it the minority's            → 17.4

Some borrow in ways that have a line of their own there too: "Gold on loan" (Titan, ₹12,278 crore), "Deferred Payment
Liabilities" for spectrum (Jio, ₹1,01,876 crore), "Debt Securities". Those are added when the line names a loan. What must
turn into shares, and won't be paid back, isn't.

A lender's debt is its borrowings, debt securities, subordinated debt and deposits. Banks and insurers have no debt to
equity here: other people's money is what they work with.

A sheet is `sound` when nothing in the same filing speaks against it. The rules were fixed before any figure was set
beside Yahoo's (docs/decisions.md 62). Each one asks whether the slip would matter: MATERIAL of the equity.

Changed after the comparison: the lines that name a loan, which the rule had missed; equity of HARDLY_ANY counts as used up;
and LEASE_YEARS, from 3 to where the filed leases themselves put it.

  • it adds up     equity + liabilities = assets, and the debt isn't more than all liabilities
  • the interest   isn't more than debt of that size, then or half a year before, could cost
  • the leases     rent paid on leases in the cash flow, but no lease debt named anywhere; or named in one amount
                   together with other things ("lease liabilities and others")
  • no vanishing   debt that fell without having been paid back in the cash flow

`export` reads the raw filings the lake holds, because the lease lines aren't in clean/financial_results.
"""

from __future__ import annotations

import json
import re
import xml.etree.ElementTree as ET
from datetime import date, timedelta

import pandas as pd

from .sources.nse_integrated import RUPEES_PER_CRORE

MATERIAL = 0.15        # of the equity: what a slip must come to before the sheet isn't used
ADDS_UP = 0.01
DEAREST = 0.25         # a year's finance cost ÷ debt: hardly any listed company pays more
LEASE_YEARS = 5.5      # what is owed on a lease ÷ a year of paying it: three in four filed ones are below this (the middle is 3.5)
HARDLY_ANY = 0.01      # equity this small a part of the assets: a ratio to it says nothing (TIPSFILMS: ₹1 lakh)
LENDS, LENDS_NOT = 0.5, 0.02  # loans it has given ÷ all it owns: a lender from the first, none up to the second
MAX_AGE_DAYS = 245     # sheets come twice a year and a yearly one is due after 60 days

_NUMBER = re.compile(r"^-?\d+(\.\d+)?$")
# "Lease liablities", "Lesase liabilities", "ROU lease liability"; not the rent a landlord is owed or has taken early
_LEASE = re.compile(r"\b(l[aes]*se[sd]?|leaseliab\w*)\b|ind[ -]?as[ -]?116", re.I)
_NOT_LEASE = re.compile(r"\b(deferred|advance|unearned|income|rentals? received|security deposits?|transfer\w*|sale)\b", re.I)
_MIXED = re.compile(r"includ|\band\b|&|,(?!\s*(?:non|current|long|short))|\bothers\b", re.I)
# Money owed under another name. Not the interest on it, and not what will turn into shares instead of being paid back
_LOAN = re.compile(r"\b(loans?|borrowings?|debt securities|debentures?|deferred payment|overdraft|commercial papers?|preference shares?)\b", re.I)
_NOT_LOAN = re.compile(r"\b(interest|accrued|creditors?|charges|premium|unclaimed|unpaid|convertible|material|provision|advance|receivable)\b|unspent", re.I)
_LINES = re.compile(r"^DescriptionOf(Other\w*Liabilit\w*)$")

COMPANY = ("BorrowingsNoncurrent", "BorrowingsCurrent", "LongTermBorrowings", "ShortTermBorrowings")
LENDER = ("Borrowings", "DebtSecurities", "SubordinatedLiabilities", "Deposits")
LENT = ("Loans", "LoansNoncurrent", "LoansCurrent")
PAID_BACK, TAKEN = "RepaymentsOfBorrowingsClassifiedAsFinancingActivities", "ProceedsFromBorrowingsClassifiedAsFinancingActivities"
LEASES_PAID = "PaymentsOfLeaseLiabilitiesClassifiedAsFinancingActivities"


def _contexts(root: ET.Element, end: date) -> tuple[set, dict, set]:
    """(contexts of the sheet itself, of the year so far with its days, of the sheet's detail lines)"""
    sheet, year, detail = set(), {}, set()
    for ctx in root.iter():
        if not ctx.tag.endswith("}context"):
            continue
        inside = [e.tag.split("}")[-1] for e in ctx.iter()]
        period = {e.tag.split("}")[-1]: (e.text or "").strip() for e in ctx.iter()}
        split = "explicitMember" in inside or "typedMember" in inside
        if period.get("instant") == end.isoformat():
            (detail if split else sheet).add(ctx.get("id"))
        elif not split and period.get("endDate") == end.isoformat():
            try:
                year[ctx.get("id")] = (end - date.fromisoformat(period["startDate"])).days
            except (KeyError, ValueError):
                continue
    return sheet, year, detail


def read(xml: str, end: date, kind: str = "company") -> dict | None:
    """₹ crore as filed: debt without leases (loans named in other lines included), the lease lines, equity and what the checks need. None without a balance sheet."""
    root = ET.fromstring(xml)
    sheet, year, detail = _contexts(root, end)
    at, flow, named, amounts = {}, {}, {}, {}
    for el in root:
        ref, text, name = el.get("contextRef"), (el.text or "").strip(), el.tag.split("}")[-1]
        if ref in detail and (line := _LINES.match(name)):
            named[(ref, line[1])] = text
        elif not _NUMBER.match(text):
            continue
        elif ref in sheet:
            at.setdefault(name, float(text) / RUPEES_PER_CRORE)
        elif ref in detail:
            amounts[(ref, name)] = float(text) / RUPEES_PER_CRORE
        elif ref in year and year[ref] >= flow.get(name, (0, 0))[0]:  # the longest: the year so far
            flow[name] = (year[ref], float(text) / RUPEES_PER_CRORE)
    equity = at.get("Equity")
    if equity is None and "ReservesAndSurplus" in at:
        equity = at["ReservesAndSurplus"] + at.get("ShareCapital", 0.0) + at.get("MinorityInterest", 0.0)
    parts = [at[n] for n in (LENDER if kind == "finance" else COMPANY) if n in at]
    if equity is None or not parts:
        return None
    lease = loans = mixed = 0.0
    for key, words in named.items():
        if key not in amounts:
            continue
        is_lease = _LEASE.search(words) and not _NOT_LEASE.search(words)
        if not is_lease and not (_LOAN.search(words) and not _NOT_LOAN.search(words)):
            continue
        if _MIXED.search(words):
            mixed += amounts[key]
        elif is_lease:
            lease += amounts[key]
        else:
            loans += amounts[key]

    def yearly(name: str) -> float:
        days, value = flow.get(name, (0, 0.0))
        return abs(value) * 365 / days if days >= 80 else 0.0

    minority = at.get("NonControllingInterest", at.get("MinorityInterest", 0.0))
    return {"lent": sum(at[n] for n in LENT if n in at), "debt": sum(parts) + loans, "lease": lease, "mixed": mixed, "equity": equity, "owners": at.get("EquityAttributableToOwnersOfParent") or equity - minority,
            "assets": at.get("Assets"), "liabilities": at.get("Liabilities"), "interest": yearly("FinanceCosts"), "rent": yearly(LEASES_PAID),
            "net_repaid": abs(flow.get(PAID_BACK, (0, 0.0))[1]) - abs(flow.get(TAKEN, (0, 0.0))[1])}


def doubts(now: dict, before: dict | None = None) -> list[str]:
    """What in the filing speaks against its own debt to equity; empty when it is sound. `before`: the sheet half a year earlier."""
    equity, owed, out = now["equity"], now["debt"] + now["lease"], []
    if equity <= 0:
        return []
    matters = MATERIAL * equity
    assets, liabilities = now["assets"], now["liabilities"]
    if assets and liabilities is not None and abs(equity + liabilities - assets) > max(ADDS_UP * abs(assets), 0.05):
        out.append("sum")
    if liabilities is not None and owed > liabilities + matters:
        out.append("sum")
    if now["interest"] / DEAREST - max(owed + now["mixed"], (before["debt"] + before["lease"] + before["mixed"]) if before else 0.0) > matters:
        out.append("interest")
    if now["mixed"] > matters or (not now["lease"] and not now["mixed"] and LEASE_YEARS * now["rent"] > matters):
        out.append("leases")
    if before and before["debt"] - now["debt"] > matters and now["net_repaid"] < (before["debt"] - now["debt"]) / 2:
        out.append("vanished")
    return list(dict.fromkeys(out))


def _scaled(sheet: dict, corrections) -> dict:
    """A sheet filed in the wrong unit, put right by the power of ten filing_units found for its equity."""
    for part in str(corrections or "").split(";"):
        if part.startswith("equity:"):
            by = 10.0 ** int(part.split(":")[1])
            return {k: v if v is None else v / by for k, v in sheet.items()}
    return sheet


def _read_row(lake, r) -> dict | None:
    path = lake.raw / "nse_integrated" / r.period_end.isoformat() / f"{r.symbol}_{r.seq}.json"
    try:
        found = read(json.loads(path.read_text(encoding="utf-8"))["xml"], r.period_end, getattr(r, "form", None) or r.kind)
    except (OSError, ValueError, KeyError, ET.ParseError):
        return None
    return _scaled(found, getattr(r, "corrections", "")) if found else None


def with_bank_equity(results: pd.DataFrame, lake) -> pd.DataFrame:
    """The results with each bank's equity, for its return on equity: capital + reserves on its half-year sheet. The bank's format
    has no line called equity, so the lake leaves it blank. Used only if its capital is the paid-up capital of the results,
    which also shows that the sheet is in the same unit. ICICI Bank's holds its staff's share options too: up to five times
    as much is let through (a slip of unit is a hundred) if the rest is next to nothing beside the equity."""
    ends = pd.to_datetime(results["period_end"])
    rows = results[(results["kind"] == "bank") & (results["source"] == "nse_integrated") & results["equity"].isna() & ends.dt.month.isin((3, 9))]
    found = {}
    for r in rows.itertuples():
        end = pd.Timestamp(r.period_end).date()
        try:
            text = json.loads((lake.raw / "nse_integrated" / end.isoformat() / f"{r.symbol}_{r.seq}.json").read_text(encoding="utf-8"))["xml"]
            root = ET.fromstring(text)
        except (OSError, ValueError, KeyError, ET.ParseError):
            continue
        sheet, _, _ = _contexts(root, end)
        at = {el.tag.split("}")[-1]: float(el.text) / RUPEES_PER_CRORE for el in root
              if el.get("contextRef") in sheet and _NUMBER.match((el.text or "").strip())}
        capital, reserves = at.get("Capital"), at.get("ReservesAndSurplus")
        if not capital or reserves is None or not r.paid_up_capital:
            continue
        more = capital / r.paid_up_capital
        if abs(more - 1) <= ADDS_UP or (1 < more <= 5 and capital - r.paid_up_capital <= ADDS_UP * (capital + reserves)):
            found[r.Index] = capital + reserves
    return results.assign(equity=results["equity"].fillna(pd.Series(found, dtype="float64")))


def newest(results: pd.DataFrame, group: set[str]) -> pd.DataFrame:
    """Each company's latest balance sheet and the one before it (`rank` 0 and 1), the group's if it files one. `own` marks
    the parent's alone where the group files results too: its debt isn't the group's."""
    r = results[(results["source"] == "nse_integrated") & results["equity"].notna() & results["kind"].isin(["company", "finance"])]
    r = r.assign(period_end=pd.to_datetime(r["period_end"]).dt.date, consolidated=r["consolidated"].astype(bool))
    if "suspect" in r:
        r = r[~r["suspect"].fillna(False).astype(bool)]
    latest = r.groupby("symbol")["period_end"].transform("max")
    grouped = r.loc[(r["period_end"] == latest) & r["consolidated"], "symbol"].unique()
    r = r[r["consolidated"] == r["symbol"].isin(grouped)]
    r = r.sort_values(["symbol", "period_end"], ascending=[True, False]).drop_duplicates(["symbol", "period_end"])
    r = r.assign(rank=r.groupby("symbol").cumcount(), own=~r["consolidated"] & r["symbol"].isin(group))
    return r[r["rank"] < 2]


def export(lake, results: pd.DataFrame, group: set[str]) -> dict[str, dict]:
    """What earnings.json carries for each company: its latest sheet, ₹ crore, and whether it can stand on its own."""
    sheets: dict[str, list] = {}
    for r in newest(results, group).itertuples():
        sheets.setdefault(r.symbol, [None, None])[r.rank] = (r, _read_row(lake, r))
    out = {}
    lenders = results[results["kind"].isin(["bank", "insurance"])].sort_values(["period_end", "consolidated"])
    for r in lenders.dropna(subset=["equity"]).groupby("symbol").tail(1).itertuples():
        out[r.symbol] = {"to": pd.Timestamp(r.period_end).date().isoformat(), "kind": r.kind, "owners": round(float(r.equity), 2)}
    for symbol, (now, before) in sheets.items():
        if now is None or now[1] is None:
            continue
        r, s = now
        earlier = before[1] if before and (r.period_end - before[0].period_end) < timedelta(days=200) else None
        why = doubts(s, earlier)
        lender = lends(s, getattr(r, "form", None) or r.kind)
        out[symbol] = {"to": r.period_end.isoformat(), **({} if lender is None else {"lends": lender}), "debt": round(s["debt"], 2), "lease": round(s["lease"], 2), "equity": round(s["equity"], 2),
                       "owners": round(s["owners"], 2),
                       **({"used_up": True} if s["equity"] <= HARDLY_ANY * (s["assets"] or 0) else {}), **({"doubts": why} if why else {}), **({"own": True} if r.own else {})}
    return out


def lends(sheet: dict, form: str) -> bool | None:
    """Whether a company is a lender, by its own balance sheet: it files on the form for finance companies and most of what it owns
    are loans it has given. None in between, and for one that lends but files on the ordinary form."""
    share = sheet["lent"] / sheet["assets"] if sheet["assets"] else None
    return None if share is None else True if form == "finance" and share >= LENDS else False if share <= LENDS_NOT else None


def sector(shown: str | None, sheet: dict | None, filed: str | None, today: date) -> str | None:
    """The sector its debt and P/E are judged by. Yahoo calls SG Finserve a broker (95% of what it owns are loans) and Hexa
    Tradex, which has given none, a lender: where the balance sheet settles that, it goes before the name of the industry.
    `filed`: its sector by filed_sector.py, which knows that TVS Holdings lends, but sells far more motorcycles."""
    known = (fresh(sheet, today) or {}).get("lends")
    if known and filed == "nbfc" and shown not in ("bank", "nbfc"):
        return "nbfc"
    return "finance" if known is False and shown == "nbfc" else shown


def ratio(sheet: dict) -> float | None:
    """Debt to equity; None when losses have used up the equity, or all but."""
    return round((sheet["debt"] + sheet["lease"]) / sheet["equity"], 3) if sheet["equity"] > 0 and not sheet.get("used_up") else None


def fresh(sheet: dict | None, today: date) -> dict | None:
    return sheet if sheet and (today - date.fromisoformat(sheet["to"])).days <= MAX_AGE_DAYS else None
