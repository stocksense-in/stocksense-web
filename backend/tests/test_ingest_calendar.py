"""Fetching what the investor calendar needs: board meetings, trading holidays, IPO dates."""
import json
from datetime import date, datetime

import pytest

from stocksense.jobs import ingest_calendar
from stocksense.lake import Lake
from stocksense.sources import nse_calendar

TODAY = date(2026, 12, 22)
MEETINGS = [
    {"bm_symbol": "BOSCHLTD", "bm_date": "03-Feb-2027", "bm_purpose": "Financial Results/Other business matters",
     "bm_desc": "To consider and approve the financial results for the period ended December 31, 2026",
     "bm_timestamp": "16-Dec-2026 11:43:52", "sm_name": "Bosch Limited", "sm_isin": "INE323A01026",
     "attachment": "https://nsearchives.nseindia.in/corporate/letter.pdf", "ixbrl": None},
    {"bm_symbol": "BOSCHLTD", "bm_date": "-", "bm_timestamp": "16-Dec-2026 11:43:52"},  # no date: dropped
]
MEETINGS.append(dict(MEETINGS[0]))  # NSE repeats rows
HOLIDAYS = {"CM": [{"tradingDate": "25-Dec-2026", "description": "Christmas"}],
            "CD": [{"tradingDate": "28-Dec-2026", "description": "Currency only"}]}
SETTLEMENT = {"CM": [{"tradingDate": "25-Dec-2026", "description": "Christmas"},
                     {"tradingDate": "26-Aug-2026", "description": "Id-E-Milad"}]}
UPCOMING = [{"symbol": "NEWCO", "companyName": "Newco Limited", "series": "EQ", "issueStartDate": "28-Dec-2026",
             "issueEndDate": "30-Dec-2026", "issuePrice": "Rs.100 to Rs.110", "status": "Forthcoming"}]
PAST = [{"company": "Carlsberg India Limited", "symbol": "CARLINDIA", "securityType": "Equity", "ipoStartDate": "17-DEC-2026",
         "ipoEndDate": "21-DEC-2026", "listingDate": "-", "issuePrice": "-", "priceRange": "Rs.404 to Rs.425"},
        {"company": "Alps Digital Devices Limited", "symbol": "ADD", "securityType": "SME", "ipoStartDate": "15-DEC-2026",
         "ipoEndDate": "17-DEC-2026", "listingDate": "22-DEC-2026", "issuePrice": "118", "priceRange": "Rs.112 to Rs.118"},
        {"company": "Some NCD", "symbol": "123NCD", "securityType": "Debt", "ipoStartDate": "15-DEC-2026",
         "ipoEndDate": "17-DEC-2026", "listingDate": "-", "issuePrice": "-", "priceRange": "Rs.1000"}]


class FakeSource:
    def __init__(self, **failing):
        self.failing = failing
        self.window = None

    def _give(self, name, value):
        if name in self.failing:
            raise self.failing[name]
        return value

    def fetch_board_meetings(self, c, start, end):
        self.window = (start, end)
        return self._give("meetings", MEETINGS)

    def fetch_holidays(self, c):
        return self._give("holidays", {"trading": HOLIDAYS, "settlement": SETTLEMENT})

    def fetch_ipo_issues(self, c):
        return self._give("ipos", {"upcoming": UPCOMING, "past": PAST})


def test_board_meetings_frame_types_and_deduplicates():
    [m] = nse_calendar.board_meetings_frame(MEETINGS).to_dict("records")
    assert m["symbol"] == "BOSCHLTD" and m["meeting_date"] == date(2027, 2, 3)
    assert m["filed_at"] == datetime(2026, 12, 16, 11, 43, 52) and m["attachment"].endswith("letter.pdf")


def test_holidays_are_the_share_markets_only():
    df = nse_calendar.holidays_frame({"trading": HOLIDAYS, "settlement": SETTLEMENT})
    assert df.to_dict("records") == [{"date": date(2026, 8, 26), "name": "Id-E-Milad", "trading": True},
                                     {"date": date(2026, 12, 25), "name": "Christmas", "trading": False}]


def test_ipo_frame_merges_both_lists_and_skips_debt():
    df = nse_calendar.ipo_frame({"upcoming": UPCOMING, "past": PAST}).set_index("symbol")
    assert set(df.index) == {"NEWCO", "CARLINDIA", "ADD"}
    assert df.at["NEWCO", "opens"] == date(2026, 12, 28) and df.at["NEWCO", "price_high"] == 110
    assert df.at["CARLINDIA", "closes"] == date(2026, 12, 21) and df.at["CARLINDIA", "listing"] is None
    assert df.at["ADD", "listing"] == date(2026, 12, 22) and df.at["ADD", "board"] == "sme"


def test_run_saves_raw_and_clean(tmp_path):
    lake = Lake(tmp_path).ensure()
    source = FakeSource()
    ingest_calendar.run(lake=lake, today=TODAY, source=source, pause=0)
    assert source.window[0] < TODAY and (source.window[1] - TODAY).days >= 60
    assert json.loads((lake.raw_dir("nse_calendar", TODAY) / "board_meetings.json").read_text(encoding="utf-8")) == MEETINGS
    assert lake.query("select count(*) n from board_meetings")["n"][0] == 1
    assert {"market_holidays", "ipo_issues"} <= set(lake.datasets())


def test_one_feed_failing_keeps_the_others_and_then_reports(tmp_path):
    lake = Lake(tmp_path).ensure()
    ingest_calendar.run(lake=lake, today=TODAY, source=FakeSource(), pause=0)
    with pytest.raises(RuntimeError, match="board_meetings"):
        ingest_calendar.run(lake=lake, today=TODAY, source=FakeSource(meetings=OSError("403")), pause=0)
    assert lake.query("select count(*) n from board_meetings")["n"][0] == 1  # yesterday's copy survives
    assert lake.query("select count(*) n from ipo_issues")["n"][0] == 3


def test_an_empty_answer_doesnt_wipe_what_we_have(tmp_path):
    lake = Lake(tmp_path).ensure()
    ingest_calendar.run(lake=lake, today=TODAY, source=FakeSource(), pause=0)
    source = FakeSource()
    source.fetch_board_meetings = lambda c, start, end: []
    with pytest.raises(RuntimeError, match="board_meetings"):
        ingest_calendar.run(lake=lake, today=TODAY, source=source, pause=0)
    assert lake.query("select count(*) n from board_meetings")["n"][0] == 1


def test_a_new_years_holidays_keep_the_old_years(tmp_path):
    lake = Lake(tmp_path).ensure()
    ingest_calendar.run(lake=lake, today=TODAY, source=FakeSource(), pause=0)
    source = FakeSource()
    source.fetch_holidays = lambda c: {"trading": {"CM": [{"tradingDate": "26-Jan-2027", "description": "Republic Day"}]}, "settlement": {"CM": []}}
    for _ in range(2):  # and a second night changes nothing
        ingest_calendar.run(lake=lake, today=date(2027, 1, 2), source=source, pause=0)
        days = lake.query("select date, trading from market_holidays order by date")
        assert [str(d)[:10] for d in days["date"]] == ["2026-08-26", "2026-12-25", "2027-01-26"]
