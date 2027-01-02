import json

import numpy as np
import pandas as pd
import pytest
from fastapi.testclient import TestClient

from stocksense import etf
from stocksense.api.app import create_app
from stocksense.market import MarketData

DAYS = pd.bdate_range("2023-01-02", "2026-12-31")
ISIN = {"NIFTYBEES": "INF1", "OTHERNIF": "INF2", "THIRDNIF": "INF3", "FARAWAY": "INF4"}
WAVE = pd.Series(100 * (1 + np.arange(len(DAYS)) / 2000 + 0.1 * np.sin(np.arange(len(DAYS)) / 90)), index=DAYS)


def _rows(symbol, close, *, days=DAYS, isin=None, factor=1.0, turnover=5e6, traded=None):
    close = pd.Series(close, index=days)
    factor = pd.Series(factor, index=days)
    return pd.DataFrame({"date": days, "symbol": symbol, "traded_symbol": traded or symbol, "isin": isin or ISIN[symbol], "close": close / factor, "close_traded": close, "adj_factor": factor, "turnover": turnover})


def _schemes(**names):
    return pd.DataFrame([{"isin": isin, "code": n, "name": name, "amc": "A Mutual Fund", "category": "Other ETF", "launched": "2022-12-01"} for n, (isin, name) in enumerate(names.values(), 1)])


SCHEMES = _schemes(a=("INF1", "Nippon India ETF Nifty 50 BeES"), b=("INF2", "HDFC NIFTY 50 ETF"), c=("INF3", "Other Nifty50 ETF - Growth"), d=("INF4", "Far Nasdaq 100 ETF"))


def _navs(**by_code):
    return pd.concat([pd.DataFrame({"date": s.index, "code": int(c[1:]), "nav": s.to_numpy()}) for c, s in by_code.items()])


def _weekly(s):
    return s[s.index.dayofweek == 4]


def _build(rows, navs, schemes=SCHEMES, sessions=DAYS):
    doc = etf.build(rows, schemes, navs, sessions)
    return doc, {e["symbol"]: e for e in doc["etfs"]}


@pytest.mark.parametrize("name,category,expected", [
    ("Nippon India ETF Nifty 50 BeES", "Other ETF", ("shares", "broad", "Nifty 50")),
    ("Nippon India ETF Nifty Next 50 Junior BeES", "Other ETF", ("shares", "broad", "Nifty Next 50")),
    ("HDFC NIFTY100 QUALITY 30 ETF", "Other ETF", ("shares", "rule", "Nifty 100 Quality 30")),
    ("ICICI Prudential Nifty Alpha Low- Volatility 30 ETF", "Other ETF", ("shares", "rule", "Nifty Alpha Low Volatility 30")),
    ("UTI Nifty Midcap 150 Exchange Traded Fund", "Equity ETF", ("shares", "smaller", "Nifty Midcap 150")),
    ("Nippon India Nifty India Defence ETF", "Equity ETF", ("shares", "theme", "Nifty India Defence")),
    ("Edelweiss BSE Top 10 Bank ETF", "Equity ETF", ("shares", "theme", "BSE Top 10 Banks")),
    ("CPSE ETF", "Other ETF", ("shares", "theme", "CPSE")),
    ("Aditya Birla Sun Life Gold ETF", "Equity ETF", ("gold", None, "Gold")),  # AMFI calls it an equity ETF
    ("Tata Silver Exchange Traded Fund", "Other ETF", ("silver", None, "Silver")),
    ("Nippon India ETF Nifty 8-13 yr G-Sec Long Term Gilt", "Other ETF", ("bonds", None, "Nifty 8-13 yr G-Sec")),
    ("BHARAT Bond ETF- April 2031", "Other ETF", ("bonds", None, "BHARAT Bond April 2031")),
    ("SBI NIFTY 1D Rate Liquid ETF - Growth", "Other ETF", ("cash", None, "Nifty 1D Rate")),
    ("Motilal Oswal Nasdaq 100 ETF", "Other ETF", ("foreign", None, "Nasdaq 100")),
    ("Nippon India ETF Hang Seng BeES", "Other ETF", ("foreign", None, "Hang Seng")),
    ("Mirae Asset Nifty200 Momentum 30 Plus 8-13 yr G-Sec 50:50 ETF", "Hybrid ETF", ("mixed", None, "Nifty 200 Momentum 30 Plus 8-13 yr G-Sec 50:50")),
])
def test_what_an_etf_follows_is_read_from_its_name(name, category, expected):
    assert etf.kind_of(name, category) == expected


def test_price_and_nav_are_compared_on_the_same_day_only():
    """The newest price is of the 31st, the newest NAV of the 30th: the gap is the 30th's."""
    close = WAVE.copy()
    close.iloc[-1] *= 1.10
    close.iloc[-2] *= 1.02
    _, by = _build(_rows("NIFTYBEES", close), _navs(c1=pd.concat([_weekly(WAVE), WAVE.iloc[[-2]]]).sort_index()))
    e = by["NIFTYBEES"]
    assert e["price_date"] == "2026-12-31" and e["nav_date"] == "2026-12-30"
    assert e["gap"]["date"] == "2026-12-30" and e["gap"]["pct"] == pytest.approx(2.0, abs=0.01)
    year = e["gap"]["year"]
    assert year["days"] == 53 and year["wide"] == 1 and year["high_date"] == "2026-12-30" and year["typical"] == 0.0


def test_an_old_nav_gives_no_gap():
    _, by = _build(_rows("NIFTYBEES", WAVE), _navs(c1=WAVE[WAVE.index < "2026-12-10"]))
    e = by["NIFTYBEES"]
    assert e["gap"] is None and e["nav"] is None and e["returns"] is None and e["price"] > 0


@pytest.mark.parametrize("units,drop", [(10, 1.0), (100, 1.0), (5, 1.0), (10, 0.7)])
@pytest.mark.parametrize("late", [0, 4])
def test_a_split_of_units_is_no_loss_and_no_gap(units, drop, late):
    """Also when the market fell 30% in the week of the split, and when the NAV changed over some days after the price."""
    day = DAYS[700]
    worth = WAVE * np.where(WAVE.index >= day, drop, 1.0)
    close = worth * np.where(worth.index >= day, 1, units)
    nav = worth * np.where(worth.index >= DAYS[700 + late], 1, units)
    _, by = _build(_rows("NIFTYBEES", close, factor=np.where(DAYS < day, float(units), 1.0)), _navs(c1=_weekly(nav)))
    e = by["NIFTYBEES"]
    assert e["split"] == day.date().isoformat()
    assert max(abs(g) for g in e["gaps"] if g is not None) < 0.01 and e["gap"]["year"]["wide"] == 0
    assert e["returns"]["since"]["pct"] == pytest.approx((_weekly(worth).iloc[-1] / _weekly(worth).iloc[0] - 1) * 100, abs=0.02)
    assert e["fall"]["pct"] > -45


def test_a_symbol_that_changed_keeps_its_history_by_isin():
    """SETFGOLD became SBIGOLD in October 2026 and NSE's list of changed symbols doesn't say so."""
    cut = DAYS[900]
    old, new = WAVE[WAVE.index < cut], WAVE[WAVE.index >= cut]
    rows = pd.concat([_rows("OLDBEES", old, days=old.index, isin="INF1"), _rows("NIFTYBEES", new, days=new.index)])
    doc, by = _build(rows, _navs(c1=WAVE))
    assert list(by) == ["NIFTYBEES"] and by["NIFTYBEES"]["was"] == ["OLDBEES"] and doc["closed"] == []
    assert by["NIFTYBEES"]["listed"] is None and by["NIFTYBEES"]["gap"]["pct"] == 0.0


def test_an_etf_that_closed_is_named_apart_and_an_unknown_one_left_out():
    gone = WAVE[WAVE.index < "2026-04-28"]
    rows = pd.concat([_rows("NIFTYBEES", WAVE), _rows("OTHERNIF", gone, days=gone.index), _rows("NOSCHEME", WAVE, isin="INF9")])
    doc, by = _build(rows, _navs(c1=WAVE, c2=gone))
    assert list(by) == ["NIFTYBEES"]
    assert doc["closed"] == [{"symbol": "OTHERNIF", "last_day": "2026-04-27", "name": "HDFC NIFTY 50 ETF"}]


def test_a_day_without_a_trade_counts_as_a_quiet_one():
    days = DAYS.delete([len(DAYS) - 3, len(DAYS) - 10])
    turnover = np.where(days >= DAYS[-5], 40_000.0, 2_000_000.0)
    _, by = _build(_rows("NIFTYBEES", WAVE[days], days=days, turnover=turnover), _navs(c1=WAVE))
    assert by["NIFTYBEES"]["traded"] == {"typical": 2_000_000, "sessions": 60, "none": 2, "quiet": 6, "last_day": "2026-12-31"}


def test_those_on_one_index_are_compared_over_the_same_days():
    cheap, dear = WAVE * 1.0005 ** (np.arange(len(DAYS)) / 250), WAVE * 0.99 ** (np.arange(len(DAYS)) / 250)
    rows = pd.concat([_rows("NIFTYBEES", WAVE), _rows("OTHERNIF", cheap), _rows("THIRDNIF", dear), _rows("FARAWAY", WAVE)])
    _, by = _build(rows, _navs(c1=WAVE, c2=cheap, c3=dear, c4=WAVE))
    own = by["NIFTYBEES"]["alike"]["y1"]
    assert own["count"] == 3 and own["own"] == own["middle"] and by["THIRDNIF"]["alike"]["y1"]["own"] == own["low"]
    assert own["from"] == "2025-12-31" and own["to"] == "2026-12-31" and by["NIFTYBEES"]["alike"]["y3"]["count"] == 3
    assert by["FARAWAY"]["alike"] is None
    missing = cheap[cheap.index < DAYS[-1]]  # its NAV is a day behind: another end day, so it can't count
    _, by = _build(rows, _navs(c1=WAVE, c2=missing, c3=dear, c4=WAVE))
    assert by["NIFTYBEES"]["alike"] is None


def test_an_overnight_fund_that_pays_out_has_no_returns():
    flat, schemes = pd.Series(1000.0, index=DAYS), _schemes(a=("INF1", "Nippon India ETF Nifty 1D Rate Liquid BeES"), b=("INF2", "Other Nifty 1D Rate Liquid ETF - Growth"))
    grows = pd.Series(1000 * 1.05 ** (np.arange(len(DAYS)) / 260), index=DAYS)
    _, by = _build(pd.concat([_rows("NIFTYBEES", flat), _rows("OTHERNIF", grows)]), _navs(c1=flat, c2=grows), schemes)
    assert by["NIFTYBEES"]["pays_out"] is True and by["NIFTYBEES"]["returns"] is None and by["NIFTYBEES"]["gap"]["pct"] == 0.0
    assert by["OTHERNIF"]["pays_out"] is False and by["OTHERNIF"]["returns"]["y1"] == pytest.approx(5.0, abs=0.1)


def test_a_price_far_over_its_nav_moves_apart_from_it():
    close = WAVE * np.where(WAVE.index > "2026-01-31", 1.5, 1.0)
    _, by = _build(_rows("FARAWAY", close), _navs(c4=WAVE))
    e = by["FARAWAY"]
    assert e["gap"]["pct"] == pytest.approx(50.0, abs=0.01) and e["price_1y"] > e["returns"]["y1"] + 40


def test_the_same_file_in_any_row_order_and_with_no_nan_in_it():
    rows = pd.concat([_rows("NIFTYBEES", WAVE), _rows("OTHERNIF", WAVE[500:], days=DAYS[500:])])
    navs = _navs(c1=WAVE, c2=_weekly(WAVE[500:]))
    one = json.dumps(etf.build(rows, SCHEMES, navs, DAYS), allow_nan=False)
    assert one == json.dumps(etf.build(rows.sample(frac=1, random_state=1), SCHEMES, navs.sample(frac=1, random_state=2), DAYS), allow_nan=False)


def test_no_nav_newer_than_the_prices_is_used():
    past = DAYS[DAYS <= "2026-11-30"]
    doc, by = _build(_rows("NIFTYBEES", WAVE[past], days=past), _navs(c1=WAVE), sessions=past)
    assert doc["as_of"] == doc["nav_to"] == by["NIFTYBEES"]["nav_date"] == "2026-11-30"
    assert doc["weeks"][-1] <= "2026-11-30" and doc["days"][-1] <= "2026-11-30"


@pytest.fixture(scope="module")
def client():
    close = WAVE * 1.03
    rows = pd.concat([_rows("NIFTYBEES", close, traded="NIFTYOLD"), _rows("OTHERNIF", WAVE, turnover=9e6), _rows("THIRDNIF", WAVE), _rows("FARAWAY", WAVE)])
    rows.loc[(rows["symbol"] == "NIFTYBEES") & (rows["date"] > "2024-01-01"), "traded_symbol"] = "NIFTYBEES"
    doc = etf.build(rows, SCHEMES, _navs(c1=WAVE, c2=WAVE, c3=WAVE, c4=WAVE), DAYS)
    return TestClient(create_app(market=MarketData(rows=[]), etfs=lambda: doc))


def test_the_list_is_short_and_busiest_first(client):
    body = client.get("/etfs").json()
    assert [e["symbol"] for e in body["etfs"]] == ["OTHERNIF", "FARAWAY", "NIFTYBEES", "THIRDNIF"]
    assert "w" not in body["etfs"][0] and "gaps" not in body["etfs"][0] and body["nav_to"] == "2026-12-31"


@pytest.mark.parametrize("q,first", [("niftybees", "NIFTYBEES"), ("nifty bees", "NIFTYBEES"), ("NIFTYOLD", "NIFTYBEES"), ("nasdaq etf", "FARAWAY"), ("nifty 50", "OTHERNIF")])
def test_search(client, q, first):
    assert client.get("/etfs", params={"q": q}).json()["etfs"][0]["symbol"] == first


def test_search_finds_nothing_for_other_words(client):
    assert client.get("/etfs", params={"q": "infosys"}).json()["etfs"] == [] and client.get("/etfs", params={"q": "%%"}).json()["etfs"] == []


def test_one_etf(client):
    body = client.get("/etfs/niftybees").json()
    assert body["gap"]["pct"] == 3.0 and body["gap"]["year"]["from"] > "2025-12-30" and len(body["navs"]) > 200 and len(body["gaps"]) > 250
    assert [s["symbol"] for s in body["same"]] == ["OTHERNIF", "THIRDNIF"]
    assert client.get("/etfs/NIFTYOLD").json()["symbol"] == "NIFTYBEES" and client.get("/etfs/INFY").status_code == 404


def test_the_ones_somebody_owns_by_todays_symbol_or_an_earlier_one(client):
    body = client.get("/etfs", params={"symbols": "niftyold, OTHERNIF,NIFTYBEES,INFY,"}).json()
    assert [(e["symbol"], e["was"]) for e in body["etfs"]] == [("NIFTYBEES", ["NIFTYOLD"]), ("OTHERNIF", [])]  # one ETF under two names comes once
    assert client.get("/etfs", params={"symbols": ","}).json()["etfs"] == []


def test_one_that_stopped_trading_is_said_to_have(client):
    doc = {"etfs": [], "closed": [{"symbol": "GONE", "name": "Gone ETF", "last_day": "2026-02-03"}, {"symbol": "OTHER", "name": None, "last_day": "2026-02-03"}]}
    assert etf.owned(doc, "GONE") == ([], doc["closed"][:1]) and etf.owned(None, "GONE") == ([], [])


def test_the_lists_other_pages_use_name_them(client):
    assert client.get("/stocks/names").json()["etfs"][0] == ["FARAWAY", "Far Nasdaq 100 ETF", []]
    assert client.get("/directory").json()["etfs"][1] == {"symbol": "NIFTYBEES", "name": "Nippon India ETF Nifty 50 BeES", "isin": "INF1", "was": ["NIFTYOLD"]}
    assert client.get("/addresses").json()["etfs"][1] == {"symbol": "NIFTYBEES", "was": ["NIFTYOLD"], "enough": True}


def test_without_the_file_there_are_none():
    c = TestClient(create_app(market=MarketData(rows=[]), etfs=lambda: None))
    assert c.get("/etfs").json() == {"as_of": None, "nav_to": None, "etfs": [], "closed": []} and c.get("/etfs/NIFTYBEES").status_code == 404
    assert c.get("/directory").json()["etfs"] == []
