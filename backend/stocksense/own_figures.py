"""
Figures for the companies that have none once nothing may come from Yahoo Finance (own_data.py): what else their filings say.

The usual way (filing_metrics, earnings, filed, balance, share_count) wants four quarters in a row, each on its own line, and lets
Yahoo's figure settle a doubt. A quarter of the companies fail that for reasons the filings themselves can answer:

  the half-year instead of the quarter   Ahluwalia's September 2025 gives April to September. Less April to June, that is the quarter.
                                         Companies that report twice a year give two halves, and those make a year
  a quarter "out of line"                Godrej Properties sells flats when they are finished. The year it filed is what its four
                                         quarters add up to, so the quarter is no slip
  an EPS that doesn't fit                filed for the year in the quarter's line, or rounded to a paisa. The year so far, filed three
                                         months later, still says the same profit
  a capital typed in the wrong box       Bajaj Finserv has a capital of ₹1 crore and a face value of ₹160 since June 2026
  a profit that isn't from its own sales Hindustan Petroleum's comes partly from joint ventures, on a line of its own
  an insurer's or an older form          the profit, EPS and equity are there, under other names
  a group that has only begun to report  Ather's results are its parent's before that. They are used if the two are nearly the same, and the page says so

Nothing is guessed: a period is only ever a filed period, or one less another; the group's and the parent's figures are never added
together; and a profit needs a second witness, its EPS or a later filing, as everywhere else.

`export` gives the parts of earnings.json that hold only what is new (`more_companies`, `more_counts`, `more_sheets`, `more_one_offs`).
own_data.fill puts them in, and only with STOCKSENSE_NO_YAHOO on: with the switch off nobody reads them. Rules and checks: docs/yahoo-figures-2026-12.md, decision 76.
"""

from __future__ import annotations

import json
import xml.etree.ElementTree as ET
from datetime import date, timedelta

import pandas as pd

from . import balance, earnings, filed, filing_faults, filing_metrics, filing_units, one_offs, share_count
from .log import get_logger
from .own_data import PARTS
from .sources import nse_integrated
from .sources.nse_results import net_revenue

log = get_logger(__name__)

SAME = 0.02              # a year so far and the quarters in it are the same, of the larger
SAME_CRORE = 0.05        # ₹ crore: what rounding may do to a small company's sum
PLAUSIBLE = 1.5          # a quarter worked out from others has at most this many times the sales of the company's largest, and at least that part of its smallest.
                         # Siemens filed 18 months as 12 when it changed its year: December 2025 would have sold twice as much as any quarter
UNBACKED = 0.25          # of the four quarters' profits: how much may lack a second witness
ALIKE = 0.10             # the parent alone and the group are nearly the same
MOSTLY = 0.75            # of the group's sales: what the parent must have had itself to stand for a group that no longer files
RECENT_QUARTERS = 20     # five years: what a margin, a return and a growth need
FACES = (1, 2, 5, 10)
FLOWS = ("revenue", "other_income", "finance_cost", "profit_before_tax", "tax", "net_profit", "associates", "discontinued", "minority", "excise_duty", "net_revenue")
FILED = ("revenue", "net_revenue", "other_income", "finance_cost", "profit_before_tax", "tax", "net_profit", "eps", "paid_up_capital", "face_value")
_WHOLE = ("ProfitLossForPeriod", "ProfitLossForThePeriod")
_DISCONTINUED = "ProfitLossFromDiscontinuedOperationsAfterTax"
_REGULATORY = "NetMovementInRegulatoryDeferralAccountBalancesRelatedToProfitOrLossAndTheRelatedDeferredTaxMovement"  # power companies
_ASSOCIATES = ("ShareOfProfitLossOfAssociatesAndJointVenturesAccountedForUsingEquityMethod", "ShareOfProfitLossOfAssociates")


# ── what one filing says ─────────────────────────────────────────────────────

def _insurer(form: str, f: dict, b: dict) -> dict:
    """An insurer's lines under our names (₹ crore). `form`: life, general, or the one for both since June 2026, which counts sales another way."""
    def cr(where: dict, *names: str) -> float | None:
        found = [where[n] for n in names if n in where]
        return sum(found) / nse_integrated.RUPEES_PER_CRORE if found else None

    eps = next((v for n, v in f.items() if n.startswith("BasicAndDilutedEPSAfterExtraordinaryItems")), f.get("BasicEarningsLossPerShareFromContinuingAndDiscontinuedOperations"))
    out = {"eps": eps, "face_value": None, "other_income": None, "finance_cost": None}
    if form == "life":
        # Capital and reserves by way of their sum with the change in fair value: ICICI Prudential's reserves were typed as ₹1.7 crore once
        funds, change = cr(b, "ShareholdersFunds"), cr(b, "CreditDebitFairValueChangeAccount") or 0.0
        return {**out, "revenue": cr(f, "Income"), "profit_before_tax": cr(f, "ProfitLossBeforeTax"), "tax": cr(f, "ProvisionsForTaxes"),
                "net_profit": cr(f, "ProfitLossAfterTaxAndExtraordinaryItems"), "paid_up_capital": cr(b, "ShareCapital"), "equity": None if funds is None else funds - change}
    if form == "general":
        return {**out, "revenue": cr(f, "OperatingIncome", "ShareholdersAccountIncomeFromInvestments", "ShareholdersAccountOtherIncome"),
                "profit_before_tax": cr(f, "ProfitOrLossBeforeTax"), "tax": cr(f, "ProvisionForTax"), "net_profit": cr(f, "ProfitLossAfterTax"),
                "paid_up_capital": cr(b, "ShareCapital"), "equity": cr(b, "ShareCapital", "ReservesAndSurplus") if "ReservesAndSurplus" in b else None}
    return {**out, "revenue": cr(f, "InsuranceRevenue", "InvestmentIncome", "RevenueFromInvestmentManagementServices", "OtherIncome"),
            "profit_before_tax": cr(f, "ProfitLossBeforeTax"), "tax": cr(f, "CurrentTax", "DeferredTax"), "net_profit": cr(f, "ProfitLossForPeriod"),
            "paid_up_capital": cr(b, "ShareCapital"), "equity": cr(b, "Equity")}


def _insurers_form(filing: dict) -> str:
    name = str(filing.get("xbrl") or "").upper()
    return "life" if "_LI_" in name else "general" if "_GI_" in name else "new"


def read(filing: dict, xml: str, end: date) -> dict:
    """{"spans": {months: row}, "equity": ₹ crore or None, "form"}: every period a filing gives, in the columns of the lake's table."""
    flows, b = nse_integrated.periods(xml, end)
    kind, spans = nse_integrated.kind(filing), {}
    equity = nse_integrated._cr(b, "EquityAttributableToOwnersOfParent", "Equity")
    if equity is None and "ReservesAndSurplus" in b and "ShareCapital" in b:  # the form before Ind-AS, which small companies still use
        equity = nse_integrated._cr(b, "ReservesAndSurplus") + nse_integrated._cr(b, "ShareCapital")
    form = _insurers_form(filing) if kind == "insurance" else kind
    for months, f in flows.items():
        excise = nse_integrated.excise_duty(xml, end, months) if kind == "company" else None
        row = nse_integrated.row(filing, f, b, excise)
        row["whole"], row["associates"] = nse_integrated._cr(f, *_WHOLE), (nse_integrated._cr(f, *_ASSOCIATES) or 0.0) + (nse_integrated._cr(f, _REGULATORY) or 0.0)
        row["discontinued"] = nse_integrated._cr(f, _DISCONTINUED) or 0.0
        minority = nse_integrated._cr(f, "ProfitOrLossAttributableToNonControllingInterests", "ProfitLossOfMinorityInterest")
        row["minority"] = minority or 0.0
        if row["whole"] is not None:
            row["whole"] -= row["minority"]
        if kind == "insurance":
            row.update(_insurer(form, f, b))
            row["net_revenue"], equity = row["revenue"], row["equity"]
        if row["net_profit"] is not None or row["revenue"] is not None:
            spans[months] = row
    return {"spans": spans, "equity": equity, "form": form}


def _load(lake, symbol: str, end: date, seq: str) -> dict | None:
    path = lake.raw / "nse_integrated" / end.isoformat() / f"{symbol}_{seq}.json"
    try:
        doc = json.loads(path.read_text(encoding="utf-8"))
        return read(doc["filing"], doc["xml"], end)
    except (OSError, ValueError, KeyError, ET.ParseError):
        return None


# ── one company on one basis ─────────────────────────────────────────────────

def _month(day) -> int:
    day = pd.Timestamp(day)
    return day.year * 12 + day.month


def _powers(corrections) -> dict[str, int]:
    return {f: int(k) for f, k in (part.split(":") for part in str(corrections or "").split(";") if ":" in part)}


def usual_face(rows: pd.DataFrame) -> float | None:
    """The face value the company files most often of late. A split changes it, so only the last six filings count."""
    face = pd.to_numeric(rows.sort_values("period_end")["face_value"], errors="coerce")
    face = face[face.isin(filing_units.FACE_VALUES)].tail(6)
    return float(face.mode().iloc[-1]) if len(face) else None


def put_capital_right(rows: pd.DataFrame) -> pd.DataFrame:
    """Capital and face value where they were typed into each other's box, into a third one or not at all, by the company's own
    other filings. An insurer files no face value: it is the usual one that makes the shares its EPS makes."""
    rows = rows.sort_values("period_end").copy()
    numbers = ["paid_up_capital", "face_value", "net_profit", "eps"]
    rows[numbers] = rows[numbers].apply(pd.to_numeric, errors="coerce").astype("float64")
    face = usual_face(rows)
    made = (rows["net_profit"] / rows["eps"].where(rows["eps"].abs() >= share_count.MIN_EPS)).astype("float64")
    if face is None:
        for f in FACES:
            fits = ((rows["paid_up_capital"] / f / made - 1).abs() <= share_count.NEAR)
            if fits.sum() >= 2:
                face = float(f)
        if face is None:
            return rows
    before = None
    for i in rows.index:
        capital, value = rows.at[i, "paid_up_capital"], rows.at[i, "face_value"]
        if "paid_up_capital:" in str(rows.at[i, "corrections"] if "corrections" in rows else "") and value not in filing_units.FACE_VALUES:
            capital *= 10.0 ** _powers(rows.at[i, "corrections"])["paid_up_capital"]  # it was moved to look like the others: undone, then swapped
        if value not in filing_units.FACE_VALUES:
            if before and value > 0 and abs(value / before - 1) <= ALIKE and abs(capital / before - 1) > ALIKE:
                capital = value
            value = face
        elif before and capital == value and abs(capital / before - 1) > ALIKE:
            capital = float("nan")  # the face value in both boxes
        if not capital > 0:
            capital = float("nan")
        rows.at[i, "paid_up_capital"], rows.at[i, "face_value"] = capital, value
        before = capital if capital == capital else before
    return rows


def _lines(row: dict) -> float:
    """The profit of the period as the lines above it make it, the minority's part included."""
    return row["profit_before_tax"] - row["tax"] + row["associates"] + row["discontinued"]


class Books:
    """One company's quarters on one basis, completed from the longer periods it filed. `q`: {month index of the quarter's end: row}."""

    def __init__(self, rows: pd.DataFrame, filings: dict[int, dict]):
        self.q: dict[int, dict] = {}
        self.spans: dict[tuple[int, int], dict] = {}  # (end, months) → row
        self.groups = 0
        for r in rows.to_dict("records"):
            m = _month(r["period_end"])
            said = filings.get(m)
            self.q[m] = self._quarter(r, said)
            powers = _powers(r.get("corrections"))
            lines = {k for f, k in powers.items() if f in FLOWS}
            if said is None or r.get("unit_doubt") or len(lines) > 1 or (lines and "revenue" not in powers):
                continue  # a filing with one figure out of line doesn't say which of its longer periods has it too
            by = 10.0 ** (lines.pop() if lines else 0)
            for months, span in said["spans"].items():
                if months > 3 and span["net_profit"] is not None and span["net_revenue"] is not None:
                    self.spans[m, months] = {**span, **{f: None if span.get(f) is None else span[f] / by for f in FLOWS}, "form": said["form"], "end": m}
        self._reuse_revenue()
        self._mend_spans()
        self._subtract_spans()
        self.usual = self._usual()
        self.confirm()
        self.complete()

    @staticmethod
    def _quarter(r: dict, said: dict | None) -> dict:
        now = (said or {}).get("spans", {}).get(3) or {}
        r = {**r, "form": (said or {}).get("form", r.get("form")), "associates": now.get("associates") or 0.0, "discontinued": now.get("discontinued") or 0.0, "minority": now.get("minority") or 0.0, "witness": None, "group": None, "derived": False}
        if r["kind"] == "insurance" and now:
            r.update({k: now[k] for k in ("revenue", "net_revenue", "profit_before_tax", "tax", "net_profit", "eps")})
        r["ok"] = not (r.get("suspect") or isinstance(r.get("why"), str)) and pd.notna(r["net_profit"]) and pd.notna(r["net_revenue"])
        if now and not r.get("suspect") and not _powers(r.get("corrections")):
            shares = (r["paid_up_capital"] or 0) / r["face_value"] if r.get("face_value") else None
            wrong = pd.isna(r["net_profit"]) and "net_profit" in str(r.get("doubtful") or "")
            if not wrong and pd.notna(r["net_profit"]) and pd.notna(r["profit_before_tax"]) and pd.notna(r["tax"]):
                short = abs(_lines(r) - r["minority"] - r["net_profit"])  # the lines don't add up to it, and nor does the EPS
                wrong = short > max(SAME * abs(_lines(r)), SAME_CRORE) and not Books.backed(r, shares)
            if wrong and (right := Books.mended(now, shares)) is not None:
                r.update(net_profit=right, eps=now["eps"], minority=now["whole"] + now["minority"] - right if now.get("whole") is not None else 0.0, ok=pd.notna(r["net_revenue"]))
        return r

    @staticmethod
    def mended(said: dict, shares: float | None) -> float | None:
        """The owners' profit where another number was typed on its line. Glenmark's for March 2026 says a loss of ₹9.5 lakh; profit before
        tax less tax is ₹301 crore, and so is its EPS times its shares. None unless the EPS settles it."""
        eps = said.get("eps")
        if not shares or not eps or pd.isna(eps) or said.get("profit_before_tax") is None or said.get("tax") is None:
            return None
        lines = _lines(said)
        return next((v for v in (said.get("whole"), lines, lines - said["minority"]) if v and abs(eps * shares / v - 1) <= share_count.NEAR), None)

    def _reuse_revenue(self) -> None:
        """A longer period's sales measured the way the company's are: a lender's net of interest even on the ordinary form, and the reverse."""
        kind = next((r["kind"] for r in self.q.values()), None)
        for span in self.spans.values():
            if kind != "insurance":
                value = net_revenue({**span, "kind": kind})
                span["net_revenue"] = value if value is not None else span["net_revenue"]

    def _mend_spans(self) -> None:
        for (end, _), span in self.spans.items():
            shares = self.shares(end)
            if span.get("eps") and not self.backed(span, shares) and (right := self.mended(span, shares)) is not None:
                span["minority"] = (span["whole"] or 0.0) + span["minority"] - right
                span["net_profit"] = right
            span["proven"] = self.backed(span, shares)

    def _subtract_spans(self) -> None:
        """The year to March less the nine months to December is a quarter too, in the company's own totals."""
        for (end, months), span in list(self.spans.items()):
            for shorter in (3, 6, 9):
                before = self.spans.get((end - shorter, months - shorter))
                if months - shorter < 6 or before is None or (end, shorter) in self.spans or before["form"] != span["form"]:
                    continue
                self.spans[end, shorter] = {**span, "eps": None, "proven": span["proven"] and before["proven"],
                                            **{f: None if span.get(f) is None or before.get(f) is None else span[f] - before[f] for f in FLOWS}}

    def _usual(self) -> tuple[float, float] | None:
        """The least and the most sales a quarter of this company can have had."""
        sales = [r["net_revenue"] for r in self.q.values() if r["ok"] and r["net_revenue"] > 0]
        return (min(sales) / PLAUSIBLE, max(sales) * PLAUSIBLE) if len(sales) >= 4 else None

    def inside(self, end: int, months: int) -> list[int]:
        return [end - 3 * k for k in range(months // 3)]

    def _same(self, whole: float, parts: list[float]) -> bool:
        return abs(whole - sum(parts)) <= max(SAME * max(abs(whole), max(abs(p) for p in parts)), SAME_CRORE)

    def confirm(self) -> None:
        """Quarters that add up to a longer period filed with the last of them stand, whatever else looks odd about them."""
        for (end, months), span in self.spans.items():
            parts = [self.q.get(m) for m in self.inside(end, months)]
            if any(p is None or p.get("why") in (filing_faults.OTHER_COMPANY, filing_faults.YEAR_SO_FAR) or p.get("unit_doubt")
                   or pd.isna(p["net_profit"]) or pd.isna(p["net_revenue"]) for p in parts):
                continue
            if self._same(span["net_profit"], [p["net_profit"] for p in parts]) and self._same(span["net_revenue"], [p["net_revenue"] for p in parts]):
                for p in parts:
                    p["ok"], p["witness"] = True, p["witness"] or "year"

    def alike(self, other: "Books") -> bool:
        """The other's figures are nearly these: profit and sales, over every quarter both filed for in the last two years. One is enough
        when it is the group's first: until then the company had nothing to add to its own."""
        both = [m for m in sorted(self.q, reverse=True)[:8] if self.q[m]["ok"] and other.q.get(m, {}).get("ok") and not (self.q[m]["group"] or other.q[m]["group"])]
        return bool(both) and all(abs(sum(self.q[m][f] - other.q[m][f] for m in both)) <= ALIKE * abs(sum(self.q[m][f] for m in both)) for f in ("net_profit", "net_revenue"))

    def mostly(self, other: "Books") -> bool:
        """The other has most of these sales, over the last year both filed for."""
        both = [m for m in sorted(self.q, reverse=True) if self.q[m]["ok"] and other.q.get(m, {}).get("ok")][:4]
        return bool(both) and sum(other.q[m]["net_revenue"] for m in both) >= MOSTLY * sum(self.q[m]["net_revenue"] for m in both) > 0

    @staticmethod
    def backed(row: dict, shares: float | None) -> bool:
        """The profit is what the row's own EPS makes on this many crore shares."""
        eps = row.get("eps")
        if not shares or eps is None or pd.isna(eps):
            return False
        return abs(eps * shares - row["net_profit"]) - earnings.EPS_ROUNDING * shares <= earnings.CLOSE * abs(row["net_profit"])

    def shares(self, m: int) -> float | None:
        near = sorted((abs(k - m), r) for k, r in ((k, r["paid_up_capital"] / r["face_value"]) for k, r in self.q.items() if r.get("face_value") and r["paid_up_capital"] == r["paid_up_capital"] and r["paid_up_capital"]))
        return near[0][1] if near else None

    def complete(self) -> None:
        """Quarters a filing doesn't give, from a longer period less the other quarters in it. Two that can't be told apart share it, and
        count only together."""
        for _ in range(4):
            before = len(self.q), sum(r["ok"] for r in self.q.values())
            for (end, months), span in sorted(self.spans.items(), key=lambda x: (x[0][1], x[0][0])):
                inside = self.inside(end, months)
                missing = [m for m in inside if not (self.q.get(m) or {}).get("ok")]
                known = [self.q[m] for m in inside if m not in missing]
                if not missing or any(r["group"] and sum(1 for x in known if x["group"] == r["group"]) != sum(1 for x in self.q.values() if x["group"] == r["group"]) for r in known):
                    continue
                if span["form"] in ("life", "general", "new") and any(r["form"] != span["form"] for r in known):
                    continue
                rest = {f: None if span.get(f) is None or any(pd.isna(r.get(f)) for r in known) else span[f] - sum(r[f] for r in known) for f in FLOWS}
                if rest["net_profit"] is None or rest["net_revenue"] is None or rest["net_revenue"] < 0:
                    continue
                each = rest["net_revenue"] / len(missing)
                if self.usual and not self.usual[0] <= each <= self.usual[1]:
                    continue
                self.groups += 1
                proven = "eps" if span["proven"] else None
                for m in missing:
                    old = self.q.get(m) or {}
                    self.q[m] = {**{k: span.get(k) for k in ("symbol", "consolidated", "kind", "source")}, "paid_up_capital": float("nan"), "face_value": float("nan"),
                                 **{k: old[k] for k in ("paid_up_capital", "face_value", "equity", "seq", "source") if old.get(k) is not None},
                                 "eps": None, "period_end": (pd.Timestamp(year=(m - 1) // 12, month=(m - 1) % 12 + 1, day=1) + pd.offsets.MonthEnd(0)).date(),
                                 **{f: None if v is None else v / len(missing) for f, v in rest.items()}, "form": span["form"], "kind": next(iter(self.q.values()))["kind"],
                                 "ok": True, "derived": True, "witness": proven, "group": self.groups if len(missing) > 1 else None}
            if before == (len(self.q), sum(r["ok"] for r in self.q.values())):
                break

    def year(self, end: int) -> list[dict] | None:
        """The four quarters to `end`, or None when one isn't there or half of a pair would be cut off."""
        rows = [self.q.get(m) for m in reversed(self.inside(end, 12))]
        if any(r is None or not r["ok"] for r in rows) or len({r["form"] for r in rows if r["kind"] == "insurance"}) > 1:
            return None
        for g in {r["group"] for r in rows if r["group"]}:
            if sum(r["group"] == g for r in rows) != sum(r["group"] == g for r in self.q.values()):
                return None
        return rows

    def latest(self, today: date) -> int | None:
        for m in sorted(self.q, reverse=True):
            if (today - self.q[m]["period_end"]).days <= filing_metrics.MAX_AGE_DAYS and self.year(m):
                return m
        return None

    def sound(self, rows: list[dict], without: bool = False) -> bool:
        """The year's profit has a second witness, and what it is made of is on lines of its own (earnings._sound, which Yahoo backs up).
        `without`: the business that left is taken out, so the rest must stand by itself."""
        total = size = open_ = 0.0
        for r in rows:
            gone, m = r["discontinued"] if without else 0.0, _month(r["period_end"])
            shares = self.shares(m)
            total += r["net_profit"] - gone
            size += abs(r["net_profit"] - gone)
            apart = 0.0
            if (whole := self.spans.get((m, 3))) and not r["derived"]:  # what the year and the nine months before it leave for this quarter
                apart = abs(whole["net_profit"] - r["net_profit"])
            if not (r["witness"] or self.backed(r, shares)):  # a profit typed as 0 is as doubtful as what the EPS makes of it (TCPL Packaging)
                apart = max(apart, abs(r["net_profit"] - gone), abs(r["eps"] * shares) if shares and pd.notna(r.get("eps")) and r["eps"] else 0.0)
            open_ += apart
        if open_ > min(UNBACKED * size, abs(total)):  # Asian Granito: ₹2 crore by its quarters, ₹11 crore by its year
            return False
        lines = [_lines(r) - r["minority"] - (r["discontinued"] if without else 0.0) for r in rows if pd.notna(r["profit_before_tax"]) and pd.notna(r["tax"])]
        return total <= 0 or len(lines) < len(rows) or sum(lines) >= total / 2


# ── one company ──────────────────────────────────────────────────────────────

def _corrected(said: dict, row: dict) -> float | None:
    """The equity a filing gives, in the unit filing_units found for the row."""
    equity = said["equity"]
    return None if equity is None else equity / 10.0 ** _powers(row.get("corrections")).get("equity", 0)


def _filings(lake, symbol: str, rows: pd.DataFrame) -> dict[int, dict]:
    """{month index: what the filing says}, one basis. J&K Bank's results for September 2026 were followed by an empty filing, which
    the lake holds as the last word: the one before it is read."""
    out = {}
    for r in rows[rows["source"] == "nse_integrated"].itertuples():
        said = _load(lake, symbol, r.period_end, str(r.seq))
        if said and not said["spans"]:
            for path in sorted((lake.raw / "nse_integrated" / r.period_end.isoformat()).glob(f"{symbol}_*.json"), key=lambda p: p.stat().st_size, reverse=True):
                other = _load(lake, symbol, r.period_end, path.stem.rsplit("_", 1)[-1])
                if other and other["spans"] and next(iter(other["spans"].values()))["consolidated"] == bool(r.consolidated):
                    said = other
                    break
        if said:
            out[_month(r.period_end)] = said
    return out


def _open(lake, symbol: str, rows: pd.DataFrame) -> Books:
    """`rows`: one company's rows on one basis, with `why` from filing_faults. Without `lake`, only what the rows say."""
    rows = rows.sort_values("period_end").drop_duplicates("period_end", keep="last")
    filings = _filings(lake, symbol, rows) if lake else {}
    rows = rows.reset_index(drop=True)
    for i, r in rows.iterrows():
        said = filings.get(_month(r["period_end"]))
        if not said or not said["spans"]:
            continue
        now = said["spans"].get(3)
        if now is None:  # the half-year's filing gives the capital too
            for f in ("paid_up_capital", "face_value"):
                rows.at[i, f] = r[f] if pd.notna(r[f]) else said["spans"][min(said["spans"])].get(f)
        if pd.isna(r["net_profit"]) and pd.isna(r["revenue"]) or r["kind"] == "insurance":
            for f in FILED if 3 in said["spans"] else ():
                rows.at[i, f] = now[f]
        if pd.isna(r.get("equity")) and (equity := _corrected(said, r)) is not None:
            rows.at[i, "equity"] = equity
    return Books(put_capital_right(rows), filings)


def _frame(books: Books, end: int) -> pd.DataFrame:
    """The quarters that stand, as the rows the usual functions read."""
    rows = [{**r, "corrections": None, "doubtful": None, "unit_doubt": False, "suspect": False, "why": None}
            for m, r in sorted(books.q.items()) if r["ok"] and m <= end]
    frame = pd.DataFrame(rows)
    for f in ("eps", "face_value", "paid_up_capital", "profit_before_tax", "tax", "equity", "exceptional_items", "excise_duty"):
        frame[f] = pd.to_numeric(frame[f], errors="coerce").astype("float64") if f in frame else float("nan")
    frame[["face_value", "paid_up_capital"]] = frame[["face_value", "paid_up_capital"]].ffill()
    if "form" in frame:  # an insurer's equity on the form of June 2026 is measured another way than on the one before
        frame["equity"] = frame["equity"].where((frame["kind"] != "insurance") | (frame["form"] == frame["form"].iloc[-1]))
    return frame


def grown(frame: pd.DataFrame, end: int, acts: pd.DataFrame | None, moved: bool) -> dict | None:
    """Three years' sales growth: to the last fiscal year, or to the last quarter that has four behind it then and three years before."""
    q = filing_metrics._prepare(frame, net=False)
    for month in (3, *dict.fromkeys((m - 1) % 12 + 1 for m in (end, end - 3, end - 6))):
        found = filed.growth(q, acts, moved, month)
        if found and not found.get("fault") and (end - _month(found["to"])) < 12:
            return found
    return None


def _growth(books: Books | None, acts, moved: bool, today: date) -> dict | None:
    stands = [m for m, r in (books.q if books else {}).items() if r["ok"]]
    found = grown(_frame(books, max(stands)), max(stands), acts, moved) if stands else None
    return found if found and (today - date.fromisoformat(found["to"])).days <= filed.YEAR_AGE_DAYS else None


def _entry(books: Books, end: int, acts, pattern, moved: bool) -> dict | None:
    """What earnings.json carries for the year to `end`, and `how` it was made."""
    rows, frame = books.year(end), _frame(books, end)
    last = rows[-1]["period_end"]
    latest = {"as_of": last, "consolidated": bool(rows[-1]["consolidated"]), "ttm_net_profit": sum(r["net_profit"] for r in rows)}
    quarters = filing_metrics.own_quarters(frame.assign(reported=filing_metrics._prepare(frame, net=False)["revenue"]), latest)
    entry = earnings.entry(quarters, latest, acts, pattern)
    entry.update(filed.entry(quarters, latest, acts, False, moved))
    entry.pop("growth", None)
    entry.pop("continuing", None)
    entry["sound"], how = books.sound(rows), []
    if any(r["derived"] for r in rows):
        how.append("halves" if any(r["group"] for r in rows) else "worked_out")
    gone = sum(r["discontinued"] for r in rows)
    if entry.pop("demerged", False) or abs(gone) > (earnings.EXTRA - 1) * abs(entry["profit"]):
        # A business that has left, or is about to. The filings give its profit on a line of its own once that is decided
        when = pd.to_datetime(acts.loc[acts["kind"] == "restructuring", "ex_date"]) if acts is not None and len(acts) else pd.Series(dtype="datetime64[ns]")
        left = when.max() if len(when) else None
        # Until it left, every quarter must show it apart: Aurum's December 2025 still counts what it decided to sell in March. And its line
        # doesn't say what part was the outside owners', which matters where they own a good part of the rest (Vedanta)
        last_shown = max((i for i, r in enumerate(rows) if r["discontinued"]), default=-1)
        held = [r for i, r in enumerate(rows) if i <= last_shown or (left is not None and pd.Timestamp(r["period_end"]) - timedelta(days=91) < left)]
        if any(not r["discontinued"] for r in held) or sum(abs(r["minority"]) for r in rows) > ALIKE * sum(abs(_lines(r)) for r in rows):
            entry["sound"], entry["demerged"] = False, True
        elif gone:
            entry["profit"] = round(entry["profit"] - gone, 3)
            quarters = quarters.assign(net_profit=quarters["net_profit"] - quarters["discontinued"], discontinued=0.0)
            how.append("continuing")
            entry["sound"] = books.sound(rows, without=True)
    if how:
        entry["how"] = {"profit": how}
    entry["one_offs"] = one_offs.entry(quarters.assign(left=quarters["discontinued"], others=quarters["minority"])) or {}
    return entry


def usable(entry: dict | None, today: date) -> bool:
    """The usual figures for profit stand on their own."""
    return bool(entry and entry["sound"] and not entry.get("own") and entry.get("equity") is not None and (today - date.fromisoformat(entry["to"])).days <= filing_metrics.MAX_AGE_DAYS)


def _grows(entry: dict | None, today: date) -> bool:
    g = (entry or {}).get("growth")
    return bool(g and not g.get("fault") and not entry.get("own") and (today - date.fromisoformat(g["to"])).days <= filed.YEAR_AGE_DAYS)


def company(lake, symbol: str, rows: pd.DataFrame, usual: dict | None, group: bool, today: date, acts=None, pattern=None, moved=None) -> tuple[dict | None, dict[bool, Books]]:
    """The entry that takes the usual one's place when nothing comes from Yahoo, or None; and the books it was made from."""
    sound, grows = usable(usual, today), _grows(usual, today)
    if sound and grows:
        return None, {}
    moved = moved or {}
    if sound:  # only the growth is missing, and mostly because one quarter years ago is: that doesn't take the filings themselves
        b = _open(None, symbol, rows[rows["consolidated"].astype(bool) == group])
        if g := _growth(b, acts, abs(moved.get((symbol, group), 0.0)) > filing_metrics.EXCISE_SHIFT, today):
            return {**usual, "growth": g}, {}
    books = {basis: _open(lake, symbol, part) for basis, part in rows.groupby(rows["consolidated"].astype(bool))}
    first = books.get(group)
    others = books.get(False) if group else None
    new = None
    # No group results for half a year, while the parent files on: what the group was is gone, or part of the parent. BF Utilities' has only
    # stopped filing: nearly all its sales were its subsidiaries'
    ended = bool(first and others and first.q and others.q and max(others.q) - max(first.q) >= 6 and first.mostly(others))
    alike, how_alone = ended or bool(first and others and first.alike(others)), "alone" if ended else "parent"
    def shifted(basis: bool) -> bool:
        return abs(moved.get((symbol, basis), 0.0)) > filing_metrics.EXCISE_SHIFT

    if not sound:
        for basis, b, how in ((group, first, None), (False, others if alike else None, how_alone)):
            end = b.latest(today) if b else None
            made = _entry(b, end, acts, pattern, shifted(basis)) if end else None
            if made and made["sound"] and made.get("equity") is not None and (made["revenue"] > 0 or made["profit"] <= 0):
                new = made
                if how:
                    new["how"] = {"profit": [*new.get("how", {}).get("profit", ()), how]}
                break
            if made and (new is None or (made["sound"] and not new["sound"])):
                new = made  # may still be better than nothing: kept only if it is sound
        if new and not new["sound"]:
            new = None
    base = new or usual
    if base is None:
        return None, books
    out = {**base}
    if not grows or new:
        out.pop("growth", None)
        parent = new and {"parent", "alone"} & set(new.get("how", {}).get("profit", ()))
        if usual and usual.get("growth") and (not new or (grows and not parent)):  # what stood stays, unless there is a newer one
            out["growth"] = usual["growth"]
        for basis, b, how in ((group, first, None), (False, others if alike else None, how_alone)):
            if g := _growth(b, acts, shifted(basis), today):
                out["growth"] = g
                if how:
                    out["how"] = {**out.get("how", {}), "cagr": [how]}
                break
    return (out if out != usual else None), books


# ── the whole market ─────────────────────────────────────────────────────────

def _repaired(books: dict[str, dict[bool, Books]]) -> pd.DataFrame:
    """The filed quarters of these companies as they stand now, for the share count and the balance sheet."""
    rows = [{**r, "corrections": r.get("corrections"), "suspect": bool(r.get("suspect")) and not r["ok"]}
            for pair in books.values() for b in pair.values() for r in b.q.values() if r.get("seq") and r.get("source")]
    return pd.DataFrame(rows)


def export(lake, results: pd.DataFrame, parts: dict, today: date, actions=None, patterns=None, notices=None, listed=None) -> dict[str, dict]:
    """earnings.json's `more_companies`, `more_counts`, `more_sheets` and `more_one_offs`. `parts`: the usual four, as just made."""
    group, moved = filed.group_filers(results), filing_metrics.excise_shifts(results)
    df = filing_units.usable(results).reset_index(drop=True)
    df["period_end"] = pd.to_datetime(df["period_end"]).dt.date
    df["why"] = filing_faults.faults(df)
    floor = df["period_end"].max() - timedelta(days=RECENT_QUARTERS * 92)
    active = set(df.loc[df["period_end"] > today - timedelta(days=filing_metrics.MAX_AGE_DAYS), "symbol"])
    df = df[(df["period_end"] > floor) & df["symbol"].isin(active) & ~df["symbol"].str.endswith("DVR")]
    by_symbol = dict(list(actions[actions["kind"] != "rights"].groupby("symbol"))) if actions is not None and len(actions) else {}
    companies, counts, sheets = (parts.get(k) or {} for k in ("companies", "counts", "sheets"))
    usual_gains = parts.get("one_offs") or {}
    found, opened, more_gains = {}, {}, {}
    for symbol, rows in df.groupby("symbol"):
        entry, books = company(lake, symbol, rows, companies.get(symbol), symbol in group, today, by_symbol.get(symbol), (patterns or {}).get(symbol), moved)
        lacks = share_count.fresh(counts.get(symbol), today) is None or (sheets.get(symbol) is None or balance.fresh(sheets[symbol], today) is None or sheets[symbol].get("own"))
        if not books and lacks:
            books = {basis: _open(lake, symbol, part) for basis, part in rows.groupby(rows["consolidated"].astype(bool))}
        if entry:
            gains = entry.pop("one_offs", None)  # None where the usual profit stays
            if gains or (gains is not None and symbol in usual_gains):
                more_gains[symbol] = gains
            found[symbol] = entry
        if books:
            opened[symbol] = books
    out = {PARTS["companies"]: found, PARTS["counts"]: {}, PARTS["sheets"]: {}, PARTS["one_offs"]: more_gains}
    if not opened:
        return out
    frame = _repaired(opened)
    more = share_count.export(frame, patterns or {}, actions, notices, listed)
    out[PARTS["counts"]] = {s: c for s, c in more.items() if share_count.fresh(counts.get(s), today) is None and share_count.fresh(c, today)}
    alike = {s for s, b in opened.items() if s in group and True in b and False in b and b[True].alike(b[False])}
    now = balance.export(lake, frame, group - alike)
    for symbol, sheet in now.items():
        old = sheets.get(symbol)
        if balance.fresh(sheet, today) is None or (sheet.get("own") and old is not None):
            continue
        if old is None or balance.fresh(old, today) is None or (old.get("own") and not sheet.get("own")):
            # Whether this is the parent's alone can't be seen on the sheet itself
            grouped = True in opened[symbol] and any(r.get("seq") and r["ok"] and r["period_end"].isoformat() == sheet["to"] for r in opened[symbol][True].q.values())
            out[PARTS["sheets"]][symbol] = {**sheet, **({"how": ["parent"]} if symbol in alike and not grouped else {})}
    log.info(f"Own figures: {len(found)} companies, {len(out[PARTS['counts']])} share counts and {len(out[PARTS['sheets']])} balance sheets more without Yahoo")
    return out
