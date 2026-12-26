import io
import zipfile
from datetime import date, datetime

import pandas as pd
from fastapi.testclient import TestClient

from stocksense import extra_watch, share_names, sme
from stocksense.api.app import create_app
from stocksense.market import MarketData

DAYS = pd.bdate_range("2025-12-01", "2026-12-24")
HEAD = "TckrSymb,SctySrs,FinInstrmNm,NewBrdLotQty"


def _rows(symbol, close, traded, series="SM", days=DAYS):
    return pd.DataFrame({"date": days, "symbol": symbol, "close": close, "close_traded": close, "high": close + 1.0, "low": close, "series": series, "traded": traded})


def _doc(**watch):
    small, gone, both, rights = _rows("SMALL", 50.0, 400_000.0), _rows("GONE", 5.0, 1.0, days=DAYS[:100]), _rows("MOVED", 9.0, 1.0), _rows("SMALL-RE", 1.0, 1.0)
    small.loc[small.index[-1], ["close", "close_traded"]] = 60.0
    market = pd.Series(100.0, index=DAYS)
    return sme.build(pd.concat([small, gone, both, rights]), market, {}, DAYS[-1], {"MOVED"}, {"SMALL": 1200, "MOVED": 10, "NEWONE": 800}, watch or None)


def _zip(*lines):
    out = io.BytesIO()
    with zipfile.ZipFile(out, "w") as z:
        z.writestr("x.csv", "\n".join([HEAD, *lines]))
    return out.getvalue()


def test_only_shares_that_trade_on_the_sme_board_now_are_in():
    doc = _doc()
    assert list(doc["companies"]) == ["SMALL"], "not one that stopped trading, moved to the main board, or a rights entitlement"
    one = doc["companies"]["SMALL"]
    assert one["typical"] == 400_000 and one["price"] == 60.0 and one["moves"]["1m"] == {"pct": 20.0, "market_pct": 0.0}
    assert doc["lots"] == {"NEWONE": 800, "SMALL": 1200} and doc["as_of"] == "2026-12-24"


def test_no_sme_share_at_all_still_gives_a_file():
    empty = sme.build(_rows("A", 1.0, 1.0).iloc[:0], pd.Series(dtype=float), {}, DAYS[-1], set(), {}, None)
    assert empty["companies"] == {} and empty["as_of"] == "2026-12-24"


def test_the_lot_is_nses_own_and_the_newest_files():
    new, old = _zip("SMALL,SM,SMALL ONE LIMITED,600", "BIG,EQ,BIG LIMITED,1"), _zip("SMALL,SM,SMALL ONE LIMITED,1200", "QUIET,ST,QUIET LTD,2000", "ODD,SM,ODD LTD,")
    assert sme.read_lots([new, old]) == {"SMALL": (600, "SMALL ONE LIMITED"), "QUIET": (2000, "QUIET LTD")}


def test_names_from_the_price_file_lose_a_cut_off_ending():
    assert share_names.spelled("ADDICTIVE LEARNING TECH L") == "Addictive Learning Tech"
    assert share_names.spelled("SECURE CREDENTIALS LIMITE") == "Secure Credentials"
    assert share_names.spelled("QUADPRO ITES LIMITED") == "Quadpro Ites Limited"
    assert share_names.spelled("AVP INFRACON LIMITED") == "AVP Infracon Limited"
    assert share_names.spelled("") is None


def _frame(day_lists):
    base = {"suspended": False, "gsm": None, "asm_long": None, "asm_short": None, "esm": None, "ibc": None, "ica": None, "band": 5.0, "notices_read": True, "notice_kind": None}
    return pd.DataFrame([{"symbol": s, "series": series, **base, **on} for s, series, on in day_lists])


def test_nses_lists_are_read_for_the_sme_board_alone():
    frames = {date(2026, 12, 24): _frame([("SMALL", "SM", {}), ("SICK", "ST", {"ibc": 1}), ("SLOW", "ST", {}), ("BIG", "EQ", {})])}
    got = extra_watch.build(frames, share_names.SME, sme.DELIVERY_ONLY)
    assert got["clear"] == ["SMALL"] and set(got["companies"]) == {"SICK", "SLOW"}
    assert got["companies"]["SICK"]["lists"][0]["list"] == "ibc" and got["companies"]["SLOW"]["delivery_only"]
    assert extra_watch.build(frames)["clear"] == ["BIG"], "the main board's file is as before"


def _client(doc, delayed=False):
    names = {"as_of": "2026-12-24", "was": {}, "sme": [["SMALL", "Small One Limited"], ["NEWONE", None]]}
    rows = [{"symbol": "BIG", "name": "Big Limited", "sector": "it", "market_cap": 5, "price": 10.0}]
    return TestClient(create_app(market=MarketData(rows=rows), share_names=lambda: names, sme=lambda: doc, delayed=delayed))


def test_the_api_answers_for_sme_shares_only():
    today = datetime.now(extra_watch.IST).date().isoformat()
    watch = {"as_of": today, "notices_read": True, "companies": {}, "clear": ["SMALL"]}
    with _client(_doc(**watch)) as client:
        got = client.get("/stocks/sme/small").json()
        assert (got["symbol"], got["name"], got["lot"], got["price"]) == ("SMALL", "Small One Limited", 1200, 60.0)
        assert got["trading"]["typical"] == 400_000 and got["trading"]["alike"] is None and got["watch"]["level"] == "none"
        assert client.get("/stocks/sme/NEWONE").json() | {"lot": 0} == {"symbol": "NEWONE", "name": None, "price": None, "lot": 0, "trading": None, "watch": None}
        assert client.get("/stocks/sme/BIG").status_code == 404 and client.get("/stocks/sme/BSEONLY").status_code == 404


def test_old_lists_say_nothing_and_no_file_still_says_it_is_an_sme_share():
    with _client(_doc(as_of="2026-01-05", notices_read=True, companies={}, clear=["SMALL"])) as client:
        assert client.get("/stocks/sme/SMALL").json()["watch"] is None
    with _client(None) as client:
        got = client.get("/stocks/sme/SMALL").json()
        assert got["trading"] is None and got["price"] is None and got["name"] == "Small One Limited"
