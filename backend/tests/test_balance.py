"""Debt, leases and equity from a filed half-year balance sheet (balance.py)."""

import json
from datetime import date
from types import SimpleNamespace

import pandas as pd

from stocksense import balance

END = date(2026, 9, 30)
CRORE = 10_000_000


def xml(facts, lines=(), flows=()):
    """`facts` {name: ₹ crore} on the sheet; `lines` [(which line, its words, ₹ crore)]; `flows` {name: ₹ crore} for the half year."""
    out = ['<x:xbrl xmlns:x="http://www.xbrl.org/2003/instance" xmlns:i="urn:i" xmlns:d="http://xbrl.org/2006/xbrldi">',
           '<x:context id="S"><x:period><x:instant>2026-09-30</x:instant></x:period></x:context>',
           '<x:context id="Y"><x:period><x:startDate>2026-04-01</x:startDate><x:endDate>2026-09-30</x:endDate></x:period></x:context>']
    out += [f'<i:{k} contextRef="S">{int(v * CRORE)}</i:{k}>' for k, v in facts.items()]
    out += [f'<i:{k} contextRef="Y">{int(v * CRORE)}</i:{k}>' for k, v in dict(flows).items()]
    for n, (which, words, amount) in enumerate(lines):
        out.append(f'<x:context id="L{n}"><x:entity><x:segment><d:typedMember><i:a>{n}</i:a></d:typedMember></x:segment></x:entity>'
                   f'<x:period><x:instant>2026-09-30</x:instant></x:period></x:context>'
                   f'<i:DescriptionOf{which} contextRef="L{n}">{words}</i:DescriptionOf{which}><i:{which} contextRef="L{n}">{int(amount * CRORE)}</i:{which}>')
    return "".join(out) + "</x:xbrl>"


SHEET = {"BorrowingsNoncurrent": 30, "BorrowingsCurrent": 20, "Equity": 200, "NonControllingInterest": 10, "Assets": 400, "Liabilities": 200}
OTHER = "OtherNoncurrentFinancialLiabilities"


def read(lines=(), flows=(), kind="company", **over):
    return balance.read(xml({**SHEET, **over}, lines, flows), END, kind)


def test_leases_are_found_in_the_lines_companies_name_themselves():
    s = read([(OTHER, "Lease Liabilities", 50), ("OtherCurrentFinancialLiabilities", "Lease liablities, current", 10), (OTHER, "Security deposits", 5)])
    assert (s["debt"], s["lease"], s["equity"], s["owners"]) == (50, 60, 200, 190) and balance.doubts(s) == []
    assert balance.ratio(s) == 0.55  # against everyone's part of the equity


def test_loans_under_another_name_count_and_what_becomes_shares_does_not():
    assert read([(OTHER, "Gold on loan", 40)])["debt"] == 90 or read([(OTHER, "Gold loan", 40)])["debt"] == 90
    assert read([(OTHER, "Deferred payment liabilities", 40)])["debt"] == 90
    for words in ("Interest accrued on borrowings", "Compulsorily convertible debentures", "Unclaimed debentures"):
        assert read([(OTHER, words, 40)])["debt"] == 50, words


def test_a_lenders_debt_includes_its_deposits():
    s = read(kind="finance", Borrowings=100, DebtSecurities=50, Deposits=30, SubordinatedLiabilities=20)
    assert s["debt"] == 200


def test_what_speaks_against_a_sheet():
    assert balance.doubts(read(Assets=500)) == ["sum"]
    assert balance.doubts(read(flows={"FinanceCosts": 30})) == ["interest"]  # ₹60 crore a year on ₹50 crore of debt
    assert balance.doubts(read(flows={"PaymentsOfLeaseLiabilitiesClassifiedAsFinancingActivities": 10})) == ["leases"]  # JUBLFOOD
    assert balance.doubts(read([(OTHER, "Lease liabilities and others", 60)])) == ["leases"]
    before = read(BorrowingsNoncurrent=130)
    assert balance.doubts(read(), before) == ["vanished"]
    assert balance.doubts(read(flows={"RepaymentsOfBorrowingsClassifiedAsFinancingActivities": 100}), before) == []  # NECLIFE paid it back


def test_no_ratio_when_the_equity_is_gone():
    assert balance.ratio({"debt": 5, "lease": 0, "equity": -1}) is None
    assert balance.ratio({"debt": 5, "lease": 0, "equity": 1, "used_up": True}) is None


def test_a_sheet_goes_out_of_date():
    assert balance.fresh({"to": "2026-03-31"}, date(2026, 11, 30)) and not balance.fresh({"to": "2026-03-31"}, date(2026, 12, 10))


def test_export_takes_the_groups_latest_sheet(tmp_path):
    def results(symbol, consolidated, kind="company", seq=1, equity=200.0):
        folder = tmp_path / "nse_integrated" / "2026-09-30"
        folder.mkdir(parents=True, exist_ok=True)
        (folder / f"{symbol}_{seq}.json").write_text(json.dumps({"xml": xml({**SHEET, "BorrowingsCurrent": 20 * seq})}), encoding="utf-8")
        return {"symbol": symbol, "period_end": END, "consolidated": consolidated, "kind": kind, "seq": seq, "equity": equity, "source": "nse_integrated"}

    df = pd.DataFrame([results("GROUP", False), results("GROUP", True, seq=2), results("ALONE", False), results("PARENT", False), results("BANK", False, "bank")])
    out = balance.export(SimpleNamespace(raw=tmp_path), df, {"GROUP", "PARENT"})
    assert out["GROUP"]["debt"] == 70 and "own" not in out["GROUP"] and "own" not in out["ALONE"]
    assert out["PARENT"]["own"] is True  # the group reports too, but its sheet isn't there
    assert out["BANK"] == {"to": "2026-09-30", "kind": "bank", "owners": 200.0}


def test_a_lender_is_known_by_its_balance_sheet():
    def shown(sector, form, today=END, filed="nbfc", **over):
        s = read(kind=form, **over)
        return balance.sector(sector, {"to": "2026-09-30", "lends": balance.lends(s, form)}, filed, today)

    lender = {"Borrowings": 100, "Loans": 380}
    assert shown("finance", "finance", **lender) == "nbfc"  # SG Finserve, which Yahoo calls a broker
    assert shown("auto", "finance", filed=None, **lender) == "auto"  # TVS Holdings
    assert shown("bank", "finance", **lender) == "bank" and shown("nbfc", "finance", **lender) == "nbfc"
    assert shown("nbfc", "company") == "finance" and shown("materials", "company") == "materials"  # Hexa Tradex has lent nothing
    assert shown("nbfc", "company", LoansCurrent=300) == "nbfc"  # lends through a subsidiary, but files on the ordinary form: left as it was
    assert shown("finance", "finance", Borrowings=100, Loans=100) == "finance" and shown("nbfc", "finance", Borrowings=100, Loans=100) == "nbfc"
    assert shown("nbfc", "company", date(2027, 12, 1)) == "nbfc" and balance.sector("nbfc", None, None, END) == "nbfc"  # no recent sheet


def test_a_banks_equity_is_its_capital_and_reserves(tmp_path):
    folder = tmp_path / "nse_integrated" / "2026-09-30"
    folder.mkdir(parents=True)
    (folder / "BANK_1.json").write_text(json.dumps({"xml": xml({"Capital": 100, "ReservesAndSurplus": 900, "Deposits": 9000})}), encoding="utf-8")
    df = pd.DataFrame([{"symbol": "BANK", "period_end": END, "kind": "bank", "seq": 1, "source": "nse_integrated", "equity": None, "paid_up_capital": 100.0},
                       {"symbol": "ACME", "period_end": END, "kind": "company", "seq": 1, "source": "nse_integrated", "equity": 50.0, "paid_up_capital": 10.0}])
    lake = SimpleNamespace(raw=tmp_path)
    assert balance.with_bank_equity(df, lake)["equity"].tolist() == [1000.0, 50.0]
    other = balance.with_bank_equity(df.assign(paid_up_capital=[1.0, 10.0]), lake)["equity"]
    assert pd.isna(other[0])  # another unit, or another bank's sheet
    assert pd.isna(balance.with_bank_equity(df.assign(paid_up_capital=[80.0, 10.0]), lake)["equity"][0])  # ₹20 crore of 1,000 is too much to pass over
    assert balance.with_bank_equity(df.assign(paid_up_capital=[92.0, 10.0]), lake)["equity"][0] == 1000.0  # staff options in the capital (ICICI Bank)
