"""NSE's extra-watch lists: reading its files and circulars, the export, and what the API does with them."""

import json
from datetime import date
from pathlib import Path

import pandas as pd
import pytest
from fastapi.testclient import TestClient
from conftest import PRICES, ROWS

from stocksense import extra_watch as ew
from stocksense import lake_checks
from stocksense.api import create_app
from stocksense.jobs import ingest_watch
from stocksense.lake import Lake
from stocksense.market import MarketData
from stocksense.sources import nse_surveillance as nse

FILES = Path(__file__).parent / "fixtures" / "extra_watch"
DAY = date(2026, 12, 24)
TODAY = date(2026, 12, 25)


def _file(name: str) -> bytes:
    return (FILES / name).read_bytes()


def _lists(day: str = "241226") -> pd.DataFrame:
    return nse.parse_indicators(_file(f"REG1_IND{day}.csv"), min_rows=1)


def _notice(name: str, known: set[str]) -> dict:
    return nse.read_notice((FILES / f"{name}.txt").read_text(encoding="utf-8"), known)


# ── reading ─────────────────────────────────────────────────────────────────

def test_a_share_has_its_stage_on_each_list_and_nothing_where_the_file_says_100():
    rows = _lists().set_index("symbol")
    assert rows.loc["BLUECHIP", "gsm"] == 2 and rows.loc["BLUECHIP", "series"] == "BE"
    assert rows.loc["MODISONLTD", "asm_long"] == 2 and rows.loc["SJVN", "asm_short"] == 1 and rows.loc["21STCENMGM", "esm"] == 1
    assert rows.loc["AGSTRA", "ibc"] == 0 and rows.loc["AGSTRA", "gsm"] == 0
    assert rows.loc["INFY", list(nse.LISTS)].isna().all() and not rows.loc["INFY", "suspended"]
    assert rows.loc["AURIGROW", "suspended"]


def test_a_file_that_changed_is_refused_instead_of_misread():
    good = _file("REG1_IND241226.csv")
    with pytest.raises(nse.SurveillanceFormatError, match="columns"):
        nse.parse_indicators(good.replace(b",ESM,", b",Something,", 1), min_rows=1)
    with pytest.raises(nse.SurveillanceFormatError, match="only"):
        nse.parse_indicators(good)
    header, first, *rest = good.decode("latin-1").splitlines()  # git may change the line ends
    cells = first.split(",")
    cells[3] = "X"
    with pytest.raises(nse.SurveillanceFormatError, match="status"):
        nse.parse_indicators("\r\n".join([header, ",".join(cells), *rest]).encode("latin-1"), min_rows=1)


def test_price_bands():
    bands = nse.parse_bands(_file("sec_list_24122026.csv"))
    assert bands["BLUECHIP"] == 2 and bands["21STCENMGM"] == 5
    assert "INFY" not in bands  # no fixed band: it has futures


def test_only_circulars_about_shares_are_opened():
    def row(no, sub):
        return {"sub": sub, "circDisplayNo": no, "cirDate": "20261208", "circFilelink": f"https://nsearchives.nseindia.in/{no}.pdf"}
    found = nse.notices_in([row("A", "Suspension of trading in securities"), row("B", "Cancellation of suspension of trading in securities"),
                            row("C", "Shifting of trading in Securities to Z Category"), row("D", "Cancellation of shifting of securities to Z Category"),
                            row("E", "Suspension of trading in Non-Convertible Securities (Privately Placed)"), row("F", "Trade for Trade - Some Limited (IPO)"),
                            row("G", "Suspension of trading in units-on account of redemption"), row("H", "Suspension of trading in equity shares - Some Limited")])
    assert [(n["ref"], n["kind"], n["undo"]) for n in found] == [("A", "suspension", False), ("B", "suspension", True), ("C", "z", False), ("D", "z", True), ("H", "suspension", False)]


def test_what_a_circular_says():
    known = {"HAMPTON", "HEADSUP", "LASA", "PRECISION", "SELMC", "AGSTRA", "SKIL", "HINDWAREAP", "BSE"}
    assert _notice("CML77365", known) == {"symbols": ["HAMPTON"], "effective": date(2026, 12, 10), "comply_by": date(2026, 12, 7)}
    assert _notice("CML77820", known) == {"symbols": ["HINDWAREAP"], "effective": date(2026, 12, 11), "comply_by": None}
    # The second table holds companies that are in the Z category already.
    assert _notice("CML78083", known) == {"symbols": ["HEADSUP", "LASA", "PRECISION", "SELMC"], "effective": date(2027, 1, 1), "comply_by": date(2026, 12, 29)}


def test_a_cancelled_notice_is_gone_and_a_past_one_isnt_ahead():
    known = {"HAMPTON"}
    told = {"kind": "suspension", "undo": False, "link": "a", **_notice("CML77365", known)}
    undone = {"kind": "suspension", "undo": True, "link": "b", **_notice("CML77840", known)}
    assert undone["symbols"] == ["HAMPTON"]
    before = date(2026, 12, 1)
    assert nse.pending([told], before)["HAMPTON"]["comply_by"] == date(2026, 12, 7)
    assert nse.pending([told, undone], before) == {}
    assert nse.pending([told], date(2026, 12, 10)) == {}


def test_of_several_notices_the_soonest_still_ahead_counts():
    z = [{"kind": "z", "undo": False, "link": link, "symbols": ["SELMC"], "effective": day, "comply_by": None}
         for link, day in (("a", date(2026, 12, 28)), ("b", date(2027, 1, 1)))]
    assert nse.pending(z, date(2026, 12, 24))["SELMC"]["link"] == "a"
    assert nse.pending(z, date(2026, 12, 28))["SELMC"]["link"] == "b"


# ── the export ──────────────────────────────────────────────────────────────

@pytest.mark.parametrize(("marks", "expected"), [
    ("AAAAAAAAAA", None), ("SSSSSSSSSS", "suspended"), ("SSSASSSSAS", "weekly"),
    ("ASSSSASSSS", "weekly"),  # marked S on other days, tradable once a week
    ("SSSSASSSSA", "weekly"),  # tomorrow is its day
    ("SSSASSSSAA", None),      # two in a row: the suspension is over
    ("AAAAAAASSS", "suspended"), ("S", "suspended"), ("A", None),
])
def test_suspended_or_once_a_week(marks, expected):
    assert ew.trading_of([m == "S" for m in marks]) == expected


def _frame(**shares) -> pd.DataFrame:
    rows = [{"symbol": s, "series": "EQ", "suspended": False, **dict.fromkeys(ew.LISTS), **v} for s, v in shares.items()]
    df = pd.DataFrame(rows)
    return df.astype({name: "Int64" for name in ew.LISTS})


def test_since_is_the_start_of_the_unbroken_run():
    days = [date(2026, 12, d) for d in (1, 2, 3, 4)]
    frames = {
        days[0]: _frame(OLD={"esm": 1}, BACK={"esm": 1}, NEW={}, STAGE={}),
        days[1]: _frame(OLD={"esm": 1}, BACK={}, NEW={}, STAGE={"asm_long": 1}),
        days[2]: _frame(OLD={"esm": 1}, BACK={"esm": 1}, NEW={}, STAGE={"asm_long": 2}),
        days[3]: _frame(OLD={"esm": 1}, BACK={"esm": 1}, NEW={"gsm": 0}, STAGE={"asm_long": 3}, RENAMED={"esm": 1}),
    }
    doc = ew.build(frames)
    got = {s: (c["lists"][0]["since"], c["lists"][0]["at_least"]) for s, c in doc["companies"].items()}
    assert got == {"OLD": ("2026-12-01", True), "BACK": ("2026-12-03", False), "NEW": ("2026-12-04", False), "STAGE": ("2026-12-02", False),
                   "RENAMED": ("2026-12-04", True)}  # not in yesterday's file under this name
    # A hole in our own files: we can't say what happened in between.
    late = {**{d: frames[d] for d in days[:1]}, date(2026, 12, 30): _frame(OLD={"esm": 1})}
    assert ew.build(late)["companies"]["OLD"]["lists"][0] == {"list": "esm", "stage": 1, "since": "2026-12-30", "at_least": True}


def test_levels_and_who_is_left_out():
    doc = ew.build({DAY: _lists()})
    level = {s: c["level"] for s, c in doc["companies"].items()}
    assert level["AURIGROW"] == "stop" and level["BLUECHIP"] == level["LASA"] == "caution"
    assert doc["clear"] == ["AAREYDRUGS", "HEADSUP", "INFY", "MCLEODRUSS"]  # a stage 0 lenders' agreement has no published meaning
    assert "WINNY" not in level and "WINNY" not in doc["clear"]  # NSE's board for small firms isn't on the site
    assert doc["companies"]["LASA"]["delivery_only"] and doc["companies"]["LASA"]["lists"] == []


class _Nse:
    """Answers like NSE: the two saved days, one notice, and 404 for the rest."""
    closed = False

    def __init__(self, circulars=True):
        self.asked, self.circulars = [], circulars

    def get(self, url, params=None, headers=None):
        self.asked.append(url)
        name = url.rsplit("/", 1)[1]

        class R:
            status_code = 200
            content = b""

            def raise_for_status(self):
                if self.status_code >= 400:
                    raise RuntimeError(self.status_code)

            def json(self):
                return {"data": [{"sub": "Shifting of trading in Securities to Z Category", "circDisplayNo": "NSE/CML/78083", "cirDate": "20261221",
                                  "circFilelink": "https://nsearchives.nseindia.in/content/circulars/CML78083.pdf"}]}
        r = R()
        if name == "circulars":
            r.status_code = 200 if self.circulars else 503
        elif (FILES / name).exists():
            r.content = _file(name)
        else:
            r.status_code = 404
        return r


@pytest.fixture
def lake(tmp_path, monkeypatch):
    monkeypatch.setattr(nse, "fetch_circular_text", lambda c, link: (FILES / "CML78083.txt").read_text(encoding="utf-8"))
    return Lake(tmp_path / "lake").ensure()


def test_ingest_then_export(lake, tmp_path):
    client = _Nse()
    done = ingest_watch.run(date(2026, 12, 22), lake=lake, today=TODAY, client=client, pause=0, min_rows=1)
    assert done == {"days": 2, "newest": "2026-12-24", "notices": 3}
    doc = ew.write(lake, tmp_path / "x.json")
    assert json.loads((tmp_path / "x.json").read_text(encoding="utf-8"))["as_of"] == "2026-12-24" and doc["notices_read"]
    heads = doc["companies"]["HEADSUP"]
    assert heads["notice"] == {"kind": "z", "effective": "2027-01-01", "comply_by": "2026-12-29", "link": "https://nsearchives.nseindia.in/content/circulars/CML78083.pdf"}
    assert heads["level"] == "caution" and doc["companies"]["21STCENMGM"]["band"] == 5
    # The next run asks only for the days it doesn't have.
    again = _Nse()
    ingest_watch.run(date(2026, 12, 22), lake=lake, today=TODAY, client=again, pause=0, min_rows=1)
    assert not any("REG1_IND24" in u for u in again.asked)
    assert lake_checks.check_extra_watch(lake, TODAY)["problems"] == []
    assert "stale" in lake_checks.check_extra_watch(lake, date(2027, 1, 2))["problems"][0]


def test_the_lists_still_go_out_when_the_notices_fail(lake, tmp_path):
    with pytest.raises(RuntimeError):
        ingest_watch.run(date(2026, 12, 22), lake=lake, today=TODAY, client=_Nse(circulars=False), pause=0, min_rows=1)
    doc = ew.write(lake, tmp_path / "x.json")
    assert doc["notices_read"] is False and "21STCENMGM" in doc["companies"]


def test_no_file_for_days_fails_loudly(lake):
    with pytest.raises(nse.SurveillanceFormatError, match="address"):
        ingest_watch.run(lake=lake, today=date(2027, 3, 1), client=_Nse(), pause=0, min_rows=1)


# ── the API ─────────────────────────────────────────────────────────────────

ESM = {"level": "caution", "lists": [{"list": "esm", "stage": 1, "since": "2026-10-05", "at_least": False}], "series": "BE", "delivery_only": True,
       "band": 5.0, "trading": None, "notice": None}


def _client(age_days: int = 0, companies=None, clear=("TCS",), monkeypatch=None):
    as_of = (pd.Timestamp.now(tz=ew.IST).date() - pd.Timedelta(days=age_days)).isoformat()
    doc = {"as_of": as_of, "notices_read": True, "companies": {"INFY": ESM} if companies is None else companies, "clear": list(clear)}
    return TestClient(create_app(market=MarketData(rows=ROWS, price_rows=PRICES), headlines=lambda: [], insolvency=lambda: None, extra_watch=lambda: doc))


def _symbols(rows):
    return [s["symbol"] for s in rows]


def test_every_company_says_whether_it_is_on_a_list():
    c = _client()
    assert c.get("/stocks/INFY").json()["stock"]["watch"]["lists"] == ESM["lists"]
    listed = {s["symbol"]: s["watch"] for s in c.get("/stocks", params={"page_size": 200}).json()["results"]}
    assert listed["TCS"]["level"] == "none" and listed["INFY"]["level"] == "caution"
    others = [w for s, w in listed.items() if s not in ("INFY", "TCS")]
    assert others and all(w is None for w in others)  # not in NSE's file: not known, rather than "on none"


def test_watched_shares_are_left_out_of_suggestions_and_named():
    page = _client().get("/stocks", params={"ideas": True, "page_size": 200}).json()
    assert "INFY" not in _symbols(page["results"]) and _symbols(page["left_out"]) == ["INFY"] and page["watch_as_of"]
    assert page["total"] == len(page["results"])
    filtered = _client().get("/stocks", params={"watch": "none", "page_size": 200}).json()
    assert "INFY" not in _symbols(filtered["results"]) and filtered["left_out"] == []
    asked = _client().get("/stocks", params={"ideas": True, "symbols": "INFY"}).json()
    assert _symbols(asked["results"]) == ["INFY"]


def test_an_old_list_says_nothing_at_all():
    c = _client(age_days=ew.MAX_AGE_DAYS + 1)
    assert c.get("/stocks/INFY").json()["stock"]["watch"] is None and c.get("/stocks/TCS").json()["stock"]["watch"] is None
    page = c.get("/stocks", params={"ideas": True, "page_size": 200}).json()
    assert page["watch_as_of"] is None and "INFY" in _symbols(page["results"])
    assert _client(age_days=ew.MAX_AGE_DAYS).get("/stocks/INFY").json()["stock"]["watch"] is not None


def test_without_the_file_nothing_is_said():
    c = TestClient(create_app(market=MarketData(rows=ROWS, price_rows=PRICES), headlines=lambda: [], extra_watch=lambda: None))
    assert c.get("/stocks/INFY").json()["stock"]["watch"] is None
