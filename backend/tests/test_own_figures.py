"""stocksense/own_figures.py: what the filings still say about a company whose usual figures fail. The numbers are made up, the slips are real."""
import json
from datetime import date, timedelta
from types import SimpleNamespace

import pandas as pd
import pytest

from stocksense import earnings, filed, own_data, own_figures as own
from stocksense.sources import nse_integrated

TODAY = date(2026, 12, 26)
CRORE = 10_000_000
START = {3: 2, 6: 5, 9: 8, 12: 11}
TAGS = {"sales": "RevenueFromOperations", "before": "ProfitBeforeTax", "tax": "TaxExpense", "whole": "ProfitLossForPeriod",
        "owners": "ProfitOrLossAttributableToOwnersOfParent", "minority": "ProfitOrLossAttributableToNonControllingInterests",
        "associates": "ShareOfProfitLossOfAssociatesAndJointVenturesAccountedForUsingEquityMethod",
        "gone": "ProfitLossFromDiscontinuedOperationsAfterTax"}
EPS = "BasicEarningsLossPerShareFromContinuingAndDiscontinuedOperations"
ENDS = [date(2025, 12, 31), date(2026, 3, 31), date(2026, 6, 30), date(2026, 9, 30)]
QUARTER, HALF, NINE, YEAR = 3, 6, 9, 12


def period(profit, sales=100.0, **over):
    return {"sales": sales, "before": profit / 0.75, "tax": profit / 3, "whole": profit, "eps": profit / 10, **over}  # ten crore shares


class Company:
    """A lake with one company's filings in it, and the rows ingest_results would make of them."""

    def __init__(self, folder, symbol="ABC"):
        self.lake, self.symbol, self.rows, self.seq = SimpleNamespace(raw=folder), symbol, [], 0

    def file(self, end, periods, equity=None, group=False, form="INDAS", row=True, **over):
        """`periods`: {months: figures}. The row has the quarter's, as the lake's has."""
        self.seq += 1
        contexts, facts = [], []
        for months, figures in periods.items():
            first = (pd.Timestamp(end) - pd.DateOffset(months=START[months])).replace(day=1).date()
            contexts.append(f'<x:context id="D{months}"><x:period><x:startDate>{first}</x:startDate><x:endDate>{end}</x:endDate></x:period></x:context>')
            for name, value in figures.items():
                tag, number = (EPS, value) if name == "eps" else (TAGS.get(name, name), value if value is None else round(value * CRORE))
                facts.append("" if value is None else f'<c:{tag} contextRef="D{months}">{number}</c:{tag}>')
            facts.append(f'<c:PaidUpValueOfEquityShareCapital contextRef="D{months}">{100 * CRORE}</c:PaidUpValueOfEquityShareCapital>'
                         f'<c:FaceValueOfEquityShareCapital contextRef="D{months}">10</c:FaceValueOfEquityShareCapital>')
        contexts.append(f'<x:context id="I"><x:period><x:instant>{end}</x:instant></x:period></x:context>')
        for name, value in (equity if isinstance(equity, dict) else {"Equity": equity} if equity else {}).items():
            facts.append(f'<c:{name} contextRef="I">{round(value * CRORE)}</c:{name}>')
        xml = f'<x:xbrl xmlns:x="http://www.xbrl.org/2003/instance" xmlns:c="http://example/c">{"".join(contexts + facts)}</x:xbrl>'
        filing = {"symbol": self.symbol, "qe_Date": f"{end:%d-%b-%Y}", "consolidated": "Consolidated" if group else "Standalone", "seq_Id": str(self.seq),
                  "xbrl": f"https://example/INTEGRATED_FILING_{form}_1_WEB.xml"}
        place = self.lake.raw / "nse_integrated" / end.isoformat()
        place.mkdir(parents=True, exist_ok=True)
        (place / f"{self.symbol}_{self.seq}.json").write_text(json.dumps({"filing": filing, "xml": xml}), encoding="utf-8")
        if row:
            self.rows.append({**nse_integrated.normalise(filing, xml), "source": "nse_integrated", "suspect": False, "why": None, "corrections": "", "doubtful": "", "unit_doubt": False, **over})
        return self

    def quarters(self, profits=(10, 11, 12, 13), group=False, **over):
        for end, profit in zip(ENDS, profits):
            self.file(end, {QUARTER: period(profit, **over)}, equity=400 if end.month in (3, 9) else None, group=group)
        return self

    def find(self, usual=None, group=False, acts=None):
        entry, _ = own.company(self.lake, self.symbol, pd.DataFrame(self.rows), usual, group, TODAY, acts)
        return entry


@pytest.fixture
def abc(tmp_path):
    return Company(tmp_path)


def test_a_quarter_inside_a_half_year_is_the_half_less_the_other_quarter(abc):
    for end, profit in zip(ENDS[:3], (10, 11, 12)):
        abc.file(end, {QUARTER: period(profit)}, equity=400 if end.month == 3 else None)
    abc.file(ENDS[3], {HALF: period(25, 210)}, equity=420)
    found = abc.find()
    assert (found["to"], found["profit"], found["revenue"], found["sound"]) == ("2026-09-30", 46.0, 410.0, True)
    assert found["how"] == {"profit": ["worked_out"]}


def test_a_company_that_reports_by_the_half_year_has_a_year_of_two_halves(abc):
    abc.file(date(2025, 9, 30), {HALF: period(16, 180)}, equity=300, form="NONINDAS")
    abc.file(ENDS[1], {HALF: period(20, 220), YEAR: period(36, 400)}, equity=340, form="NONINDAS")
    abc.file(ENDS[3], {HALF: period(24, 260)}, equity={"ShareCapital": 100, "ReservesAndSurplus": 264}, form="NONINDAS")
    found = abc.find()
    assert (found["profit"], found["revenue"], found["how"]) == (44.0, 480.0, {"profit": ["halves"]})
    assert found["equity"] == 332.0  # the form before Ind-AS has no line for equity: capital and reserves, averaged with a year before


def test_half_a_half_year_is_never_used_alone(abc):
    abc.file(ENDS[1], {YEAR: period(36, 400)}, equity=340)
    abc.file(ENDS[2], {QUARTER: period(12)})
    abc.file(ENDS[3], {QUARTER: period(13)}, equity=360)
    assert abc.find() is None  # October 2025 to March 2026 can't be told from the half before it


def test_eighteen_months_filed_as_twelve_make_no_quarter(abc):
    """Siemens changed its year: what December 2025 would have sold is twice as much as any of its quarters."""
    for end in (date(2025, 3, 31), date(2025, 6, 30), date(2025, 9, 30)):
        abc.file(end, {QUARTER: period(10)})
    abc.file(ENDS[1], {QUARTER: period(10), YEAR: period(60, 600)}, equity=400)
    abc.file(ENDS[2], {QUARTER: period(10)})
    abc.file(ENDS[3], {QUARTER: period(10)}, equity=400)
    assert abc.find() is None


def test_a_quarter_out_of_line_stands_when_the_year_says_so(abc):
    """Godrej Properties: flats are sold when they are finished."""
    abc.file(date(2025, 6, 30), {QUARTER: period(2, 20)})
    abc.file(date(2025, 9, 30), {QUARTER: period(2, 20)}, equity=380)
    abc.file(ENDS[0], {QUARTER: period(3, 30)})
    abc.file(ENDS[1], {QUARTER: period(40, 400), YEAR: period(47, 470)}, equity=400, suspect=True, why="out_of_line")
    abc.file(ENDS[2], {QUARTER: period(4, 40)})
    abc.file(ENDS[3], {QUARTER: period(3, 30)}, equity=410)
    assert abc.find()["profit"] == 50.0


def test_without_the_year_it_stays_out(abc):
    abc.quarters()
    abc.rows[1].update(suspect=True, why="out_of_line")
    assert abc.find() is None


def test_an_eps_for_the_whole_year_does_not_undo_a_profit_the_year_confirms(abc):
    """Ahluwalia: the quarter to March gives the year's EPS."""
    usual = {"to": "2026-09-30", "profit": 46.0, "shares": [10.0], "sound": False, "revenue": 400.0, "equity": 400.0}
    for end, profit, sofar in zip(ENDS, (10, 41, 12, 13), (NINE, YEAR, None, HALF)):
        total = {NINE: period(30, 300), YEAR: period(71, 400), HALF: period(25, 200)}.get(sofar)
        abc.file(end, {QUARTER: period(profit, eps=71 if end == ENDS[1] else profit / 10), **({sofar: total} if total else {})}, equity=400 if end.month in (3, 9) else None)
    found = abc.find(usual)
    assert found["sound"] and found["profit"] == 76.0


def test_a_profit_on_the_wrong_line_is_read_from_the_statement(abc):
    """Glenmark, March 2026: a loss of ₹9.5 lakh where the lines above it and the EPS say ₹301 crore."""
    abc.quarters(profits=(10, 11, 12, 13))
    abc.rows.pop(1)
    abc.file(ENDS[1], {QUARTER: {**period(30), "owners": -0.1, "whole": -0.1}}, equity=400, doubtful="net_profit", net_profit=float("nan"))
    assert abc.find()["profit"] == 65.0


def test_a_profit_typed_as_nothing_is_read_from_the_lines_above(abc):
    """TCPL Packaging, June 2026: ₹0 for the owners where the statement and the EPS say ₹40 crore."""
    abc.quarters(profits=(10, 11))
    abc.file(ENDS[2], {QUARTER: {**period(40), "owners": 0, "whole": 40}})
    abc.file(ENDS[3], {QUARTER: period(13)}, equity=420)
    abc.rows[2]["net_profit"] = 0.0
    assert abc.find()["profit"] == 74.0


def test_profit_from_joint_ventures_is_on_its_own_line(abc):
    """Hindustan Petroleum: most of it isn't from its own sales, and the filing says where it is from."""
    usual = {"to": "2026-09-30", "profit": 40.0, "shares": [10.0], "sound": False, "revenue": 400.0, "equity": 400.0}
    abc.quarters(profits=(10, 10, 10, 10), before=4, tax=1, associates=7)
    found = abc.find(usual)
    assert found["sound"] and found["profit"] == 40.0


def test_a_profit_no_line_explains_stays_out(abc):
    abc.quarters(profits=(10, 10, 10, 10), before=4, tax=1)
    assert abc.find() is None


ACTS = pd.DataFrame([{"symbol": "ABC", "ex_date": date(2026, 6, 10), "kind": "restructuring", "multiplier": float("nan"), "face_value": float("nan")}])


def test_a_business_that_left_is_taken_out_where_its_profit_is_filed(abc):
    """Hindustan Unilever and its ice cream."""
    abc.quarters(profits=(12, 12, 12, 12), before=12, tax=3, gone=3)
    found = abc.find(acts=ACTS)
    assert found["profit"] == 36.0 and found["how"] == {"profit": ["continuing"]} and "demerged" not in found


def test_a_business_that_left_without_a_line_of_its_own_leaves_no_figure(abc):
    abc.quarters()
    assert abc.find(acts=ACTS) is None


def test_nor_when_an_earlier_quarter_still_counts_it(abc):
    """Aurum: what it decided to sell in March is still part of December's sales."""
    for i, end in enumerate(ENDS):
        apart = {"before": 5, "tax": 1, "gone": 8} if i in (1, 2) else {}
        abc.file(end, {QUARTER: period(12, **apart)}, equity=400 if end.month in (3, 9) else None)
    assert abc.find() is None


def test_a_filled_profit_has_its_own_one_off_gains(abc):
    """Hindustan Unilever's usual entry takes the ice cream off a profit that holds it; the filled profit doesn't any more."""
    abc.quarters(profits=(12, 12, 12, 12), before=12, tax=3, gone=3)
    assert abc.find(acts=ACTS)["one_offs"] == {}
    abc.rows.clear()
    abc.quarters(profits=(12, 12, 12, 12))
    abc.rows[1]["exceptional_items"] = 20.0
    assert abc.find()["one_offs"]["by"] == [["2026-03-31", "exceptional", 20.0]]


def test_a_growth_that_stood_is_kept_when_the_profit_is_filled(abc):
    usual = {"to": "2026-09-30", "profit": 46.0, "shares": [10.0], "sound": False, "revenue": 400.0, "equity": 400.0, "growth": {"pct": 12.4, "to": "2026-03-31"}}
    found = abc.quarters().find(usual)
    assert found["sound"] and found["growth"] == usual["growth"]


def test_the_parent_stands_for_a_group_that_has_only_begun_to_file(abc):
    abc.quarters()
    abc.file(ENDS[3], {QUARTER: period(13.2, 102)}, equity=402, group=True)
    found = abc.find(group=True)
    assert found["profit"] == 46.0 and found["how"]["profit"] == ["parent"]


def test_not_when_the_two_differ(abc):
    """Welspun Investments: the group's first quarter is twice the parent's."""
    abc.quarters()
    abc.file(ENDS[3], {QUARTER: period(26, 200)}, equity=402, group=True)
    assert abc.find(group=True) is None


@pytest.mark.parametrize("group_sales, stands", [(110, True), (900, False)])
def test_a_group_that_stopped_filing(abc, group_sales, stands):
    """Hatsun's subsidiary is part of it now. BF Utilities' group was nearly all of it, and is only late."""
    abc.quarters()
    for end in (date(2025, 9, 30), ENDS[0]):
        abc.file(end, {QUARTER: period(20, group_sales)}, equity=500, group=True)
    found = abc.find(group=True)
    assert (found is not None) == stands
    if stands:
        assert found["how"]["profit"] == ["alone"]


def test_an_empty_filing_does_not_replace_the_one_before_it(abc):
    """J&K Bank, September 2026."""
    abc.quarters()
    last = abc.rows.pop()
    abc.file(ENDS[3], {}, form="INDAS")
    assert pd.isna(abc.rows[-1]["net_profit"]) or abc.rows[-1]["net_profit"] is None
    assert abc.find()["profit"] == 46.0 and last["net_profit"] == 13.0


def test_an_insurers_lines(tmp_path):
    filing = {"symbol": "LIFE", "qe_Date": "30-Sep-2026", "consolidated": "Standalone", "seq_Id": "1", "xbrl": "https://x/IF_LI_1.xml"}
    c = Company(tmp_path, "LIFE")
    c.file(ENDS[3], {QUARTER: {"Income": 2000, "ProfitLossBeforeTax": 12, "ProvisionsForTaxes": 2, "ProfitLossAfterTaxAndExtraordinaryItems": 10}},
           equity={"ShareCapital": 100, "ReservesAndSurplus": 1.7, "ShareholdersFunds": 520, "CreditDebitFairValueChangeAccount": 20})
    xml = json.loads(next((tmp_path / "nse_integrated" / "2026-09-30").glob("*.json")).read_text(encoding="utf-8"))["xml"]
    said = own.read(filing, xml, ENDS[3])
    row = said["spans"][3]
    assert (row["revenue"], row["net_profit"], row["tax"], row["paid_up_capital"]) == (2000, 10, 2, 100)
    assert said["equity"] == 500  # not the reserves as typed


def test_capital_and_face_value_in_each_others_box():
    """Bajaj Finserv since June 2026."""
    rows = pd.DataFrame({"period_end": ENDS, "paid_up_capital": [160.0, 160.0, 1.0, 1.0], "face_value": [1.0, 1.0, 160.0, 160.0], "net_profit": [10.0] * 4, "eps": [0.06] * 4})
    right = own.put_capital_right(rows)
    assert list(right["paid_up_capital"]) == [160.0] * 4 and list(right["face_value"]) == [1.0] * 4


def quarterly(first: str, count: int, sales):
    ends = pd.date_range(first, periods=count, freq="QE")
    return [{"symbol": "ABC", "consolidated": False, "kind": "company", "source": "nse_results", "period_end": e.date(), "revenue": sales(i), "net_revenue": sales(i),
             "net_profit": 1.0, "eps": 0.1, "paid_up_capital": 100.0, "face_value": 10.0, "profit_before_tax": 1.3, "tax": 0.3, "suspect": False, "why": None,
             "corrections": "", "doubtful": "", "unit_doubt": False, "seq": None, "form": "company", "equity": None} for i, e in enumerate(ends)]


def test_growth_to_september_when_a_quarter_three_years_ago_is_missing(abc):
    abc.rows = [r for r in quarterly("2022-06-30", 18, lambda i: 100 * 1.1 ** (i // 4)) if r["period_end"] != date(2022, 9, 30)]
    usual = {"to": "2026-09-30", "profit": 4.0, "shares": [10.0], "sound": True, "revenue": 400.0, "equity": 400.0}
    growth = abc.find(usual)["growth"]
    assert growth["to"] == "2026-09-30" and growth["pct"] == pytest.approx(10, abs=0.3)
    abc.rows = [r for r in abc.rows if r["period_end"] != date(2023, 3, 31)]
    assert abc.find(usual) is None


ROW = {"symbol": "ABC", "sector": "industrial", "price": 100.0, "market_cap": 1000.0, "pe_ratio": 20.0, "roe": 10.0, "net_margin": 9.0, "revenue_cagr_3yr": 5.0, "debt_equity": 0.1}
DOC = {"companies": {"XYZ": {"to": "2026-09-30", "profit": 1.0, "shares": [1.0], "sound": True}},
       "counts": {}, "sheets": {}, "listed": {},
       "more_companies": {"ABC": {"to": "2026-09-30", "profit": 40.0, "shares": [10.0], "sound": True, "revenue": 400.0, "equity": 400.0, "how": {"profit": ["halves"]}}},
       "more_counts": {"ABC": {"to": "2026-09-30", "n": 10.0, "by": "eps"}}, "more_sheets": {}}


def test_nobody_reads_them_with_the_switch_off():
    got = earnings.settle([dict(ROW)], DOC, TODAY, rescore=False)[0]
    without = earnings.settle([dict(ROW)], {k: v for k, v in DOC.items() if not k.startswith("more_")}, TODAY, rescore=False)[0]
    assert got == without and got["pe_from"] == "yahoo" and got["how"] is None


def test_with_it_on_they_fill_the_gap_and_the_note_says_what_they_rest_on():
    doc = own_data.fill(DOC)
    assert set(doc["companies"]) == {"ABC", "XYZ"} and not any(k.startswith("more_") for k in doc)
    row = {**dict.fromkeys(ROW), "symbol": "ABC", "sector": "industrial", "price": 100.0, "market_cap": 1000.0, "no_yahoo": True}
    got = earnings.settle([row], doc, TODAY, rescore=False)[0]
    assert (got["pe_ratio"], got["roe"], got["net_margin"]) == (25.0, 10.0, 10.0)
    stock = SimpleNamespace(pe_from=got["pe_from"], pe_to=got["pe_to"], one_off=None, how=got["how"], sources=got["sources"], sector="industrial")
    assert "half-year totals" in earnings.note(stock, True) and "half-year totals" in filed.note("roe", stock, True)
    assert own_data.fill(None) is None


def test_the_note_names_the_two_years_a_growth_compares():
    stock = SimpleNamespace(sources={"cagr": ["filings", "2026-09-30"]}, one_off=None, how={"cagr": ["parent"]}, sector="it")
    note = filed.note("cagr", stock, True)
    assert "the year to September 2026 against the year to September 2023" in note and "parent company" in note
    assert (TODAY - date.fromisoformat("2026-09-30")) < timedelta(days=filed.YEAR_AGE_DAYS)
