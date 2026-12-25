"""How many shares a company has, from filings that agree (share_count.py), and the market value made of them (earnings.py)."""

from datetime import date

import pandas as pd

from stocksense import earnings, share_count

END = date(2026, 9, 30)
TODAY = date(2026, 12, 25)


def quarters(capital=100.0, face=10.0, eps=2.5, profit=25.0, n=3):
    ends = [d.date() for d in pd.date_range(end=END, periods=n, freq="QE")]
    return pd.DataFrame({"symbol": "ACME", "period_end": ends, "consolidated": False, "paid_up_capital": capital, "face_value": face, "eps": eps, "net_profit": profit})


def notes(*texts, day="2026-11-04"):
    return pd.DataFrame({"symbol": "ACME", "date": [date.fromisoformat(day)] * len(texts), "summary": list(texts)})


def test_two_filings_have_to_agree():
    assert share_count.count(quarters(), (END, 10.05))[1:] == (10.0, "pattern")
    assert share_count.count(quarters(), None)[1:] == (10.0, "eps")
    assert share_count.count(quarters(eps=0.01), None)[1:] == (10.0, "steady")
    assert share_count.count(quarters(eps=0.01, n=2), None) is None
    assert share_count.count(quarters(eps=1.0), None) is None  # the profit makes 25 crore shares


def test_a_capital_in_the_wrong_unit_is_overruled():
    assert share_count.count(quarters(capital=3094.5, face=1.0, eps=-0.5, profit=-119.5), (END, 239.0))[1:] == (239.0, "pattern")  # BAJAJHIND
    assert share_count.count(quarters(capital=3094.5, face=1.0, eps=-0.5, profit=-119.5), None) is None


def test_an_insurer_gives_no_face_value():
    assert share_count.count(quarters(face=None), (END, 10.0))[1:] == (10.0, "pattern")


def test_splits_since_then_count_once():
    split = pd.DataFrame({"ex_date": ["2026-11-02"], "kind": ["bonus"], "multiplier": [2.0]})
    assert share_count.later(split, END, 10.0, 10.0) == 20.0
    assert share_count.later(split, END, 20.0, 10.0) == 20.0  # the filing was made after it
    assert share_count.later(split, END, 15.0, 10.0) is None


def test_shares_allotted_since_are_added_once():
    qip = "ACME has informed the Exchange regarding allotment of 57142857 securities pursuant to Preferential Issue at its meeting held on November 04, 2026"
    new, unsure = share_count.issued(notes(qip, qip), END)
    assert (new, unsure) == (5.7142857, False)
    assert share_count.issued(notes("allotment of 50000 securities pursuant to Non Convertible Securities at its meeting"), END) == (0, False)
    assert share_count.issued(notes(qip, "Allotment of convertible warrants on a preferential basis"), END)[1]  # KIRIINDUS: they may be the warrants


def test_a_count_is_open_when_shares_may_have_come_or_gone():
    for text in ("ACME has informed the Exchange about qualified Institutional Placement - Allotment", "ACME has informed the Exchange about post Buyback Public Announcement"):
        assert share_count.issued(notes(text), END) == (0, True), text
    df = quarters()
    assert share_count.export(df, {}, None, None, {"ACME": date(2026, 10, 20)})["ACME"]["open"]  # listed since: its new shares aren't in the results
    assert "open" not in share_count.export(df, {}, None, None, {"ACME": date(2020, 1, 1)})["ACME"]


def value(count, cap=2000.0, filed=None):
    got, (source, _) = earnings.market_value({"price": 200.0, "market_cap": cap}, filed, count, TODAY)
    return got, source


def test_the_filed_count_makes_the_market_value():
    c = {"to": "2026-09-30", "n": 10.1, "by": "eps"}
    assert value(c) == (2020.0, "filings") and value(c, None) == (2020.0, "filings")
    assert value(None) == (2000.0, "yahoo") and value(None, None) == (None, None)
    assert value({**c, "to": "2026-03-31"}) == (2000.0, "yahoo")


def test_far_from_yahoo_the_shareholding_pattern_has_to_be_one_of_the_two():
    assert value({"to": "2026-09-30", "n": 5.0, "by": "pattern"}) == (1000.0, "filings")  # UNIENTER
    assert value({"to": "2026-09-30", "n": 5.0, "by": "eps"}) == (2000.0, "yahoo")
    assert value({"to": "2026-09-30", "n": 5.0, "by": "pattern", "open": True}) == (2000.0, "yahoo")
    assert value({"to": "2026-09-30", "n": 5.0, "by": "pattern", "open": True}, None) == (None, None)
