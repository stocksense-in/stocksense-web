from datetime import date
from urllib.parse import parse_qs, urlparse

import httpx
import pandas as pd
import pytest

from stocksense.jobs import ingest_mf
from stocksense.lake import Lake
from stocksense.sources import amfi

HEADER = "Scheme Code;Scheme Name;Plan;Option;ISIN Div Payout/ISIN Growth;ISIN Div Reinvestment;Net Asset Value;Date"
NAVALL_HEADER = "Scheme Code;ISIN Div Payout/ ISIN Growth;ISIN Div Reinvestment;Scheme Name;Plan;Option;Net Asset Value;Date"
TODAY = date(2026, 12, 12)  # a Saturday


def _d(day: date) -> str:
    return day.strftime("%d-%b-%Y")


def history_file(day: date, equity: bool = True) -> str:
    """A day of the history report: a liquid fund always (it publishes every calendar day), an
    equity fund on trading days."""
    lines = [HEADER, "", "Open Ended Schemes ( Debt Scheme - Liquid Fund )", "", "Axis Mutual Fund",
             f"120389;Axis Liquid Fund;Direct Plan;Growth;INF846K01CH7;;{2900 + day.toordinal() % 100};{_d(day)}"]
    if equity:
        lines += ["", "Open Ended Schemes ( Equity Scheme - Flexi Cap Fund )", "", "PPFAS Mutual Fund",
                  f"122639;Parag Parikh Flexi Cap Fund;Direct Plan;Growth;INF879O01027;;{50 + day.toordinal() % 50};{_d(day)}"]
    return "\r\n".join(lines) + "\r\n"


def navall_file(day: date, late: date) -> str:
    """NAVAll on `day`: one fund still on the day before (it publishes late)."""
    return "\n".join([
        NAVALL_HEADER, " ", "Open Ended Schemes(Equity Scheme - Flexi Cap Fund)", " ", "PPFAS Mutual Fund", " ",
        f"122639;INF879O01027;-;Parag Parikh Flexi Cap Fund;Direct Plan;Growth;96.55;{_d(late)}",
        " ", "Open Ended Schemes(Equity Schemes - Large Cap Fund)", " ", "SBI Mutual Fund", " ",
        f"119598;INF200K01QX4;-;SBI Large Cap Fund;Direct Plan;Growth;110.76;{_d(day)}",
    ]) + "\n"


SCHEMES = ("AMC,Code,Scheme Name,Scheme Type,Scheme Category,Scheme NAV Name,Scheme Minimum Amount,Launch Date, Closure Date,"
           "ISIN Div Payout/ ISIN GrowthISIN Div Reinvestment\n"
           "SBI Funds Management Limited,119598,SBI Large Cap Fund,Open Ended,Equity Scheme - Large Cap Fund,"
           "SBI Large Cap Fund - Direct Plan - Growth,5000,23-Dec-2005,,INF200K01QX4\n")


class FakeAmfi:
    """AMFI's three files; holidays have only the liquid fund. Records every request."""

    def __init__(self, holidays=(), latest=date(2026, 12, 11)):
        self.holidays, self.latest, self.requests = set(holidays), latest, []

    def __call__(self, request: httpx.Request) -> httpx.Response:
        url = urlparse(str(request.url))
        self.requests.append(url.path)
        if url.path.endswith("NAVAll.txt"):
            return httpx.Response(200, text=navall_file(self.latest, date(2026, 12, 10)))
        if "DownloadSchemeData" in url.path:
            return httpx.Response(200, text=SCHEMES)
        day = pd.Timestamp(parse_qs(url.query)["frmdt"][0]).date()
        return httpx.Response(200, text=history_file(day, equity=day not in self.holidays and day.weekday() < 5))


@pytest.fixture
def setup(tmp_path, monkeypatch):
    monkeypatch.setattr(ingest_mf, "MIN_EQUITY_ROWS", 1)
    monkeypatch.setattr(ingest_mf, "RECENT_WEEKS", 3)
    monkeypatch.setattr(ingest_mf, "ANCHOR_YEARS", (1,))
    lake = Lake(tmp_path).ensure()
    fake = FakeAmfi(holidays={date(2026, 11, 27)})  # a Friday holiday: that week's day is Thursday
    client = httpx.Client(transport=httpx.MockTransport(fake))
    return lake, fake, client


def test_fetches_each_weeks_last_trading_day_and_builds(setup):
    lake, fake, client = setup
    stats = ingest_mf.run(lake=lake, today=TODAY, client=client, pause=0, sleep=lambda s: None)
    assert stats["latest"] == "2026-12-11" and stats["weeks"] == 3 and stats["anchors"] == 2

    def state(d):
        return ingest_mf.day_state(lake, date.fromisoformat(d))
    assert state("2026-12-11") == "trading"  # NAVAll, filed under the day its NAVs are for
    assert state("2026-12-04") == "trading"
    assert state("2026-11-27") == "holiday" and state("2026-11-26") == "trading"
    assert state("2025-12-11") == "trading" and state("2025-12-10") == "trading"  # 1 year before latest, and before the day before
    days = lake.query("select distinct date from mf_nav order by 1")["date"].dt.date.astype(str).tolist()
    assert days == ["2025-12-10", "2025-12-11", "2026-11-26", "2026-12-04", "2026-12-10", "2026-12-11"]
    # the late publisher's NAV lands on its own day, not on the NAVAll's
    late = lake.query("select date, nav from mf_nav where code = 122639 and date >= '2026-12-10'")
    assert late["date"].dt.date.astype(str).tolist() == ["2026-12-10"] and late["nav"].iloc[0] == 96.55

    master = lake.query("select * from mf_schemes order by code").set_index("code")
    sbi = master.loc[119598]
    assert (sbi["group"], sbi["category"], sbi["plan"], sbi["option"], sbi["structure"]) == \
        ("Equity", "Large Cap", "direct", "growth", "open")
    assert sbi["min_investment"] == 5000 and pd.Timestamp(sbi["launched"]).date() == date(2005, 12, 23)
    assert master.loc[120389, "category"] == "Liquid" and master.loc[122639, "category"] == "Flexi Cap"
    assert not master["special"].any()


def test_rerun_asks_only_for_todays_file(setup):
    lake, fake, client = setup
    ingest_mf.run(lake=lake, today=TODAY, client=client, pause=0, sleep=lambda s: None)
    fake.requests.clear()
    stats = ingest_mf.run(lake=lake, today=TODAY, client=client, pause=0, sleep=lambda s: None)
    assert fake.requests == ["/spages/NAVAll.txt"]  # history days and the weekly scheme master are on disk
    assert stats["built"] == 1  # NAVAll was saved again, so its day is rebuilt; nothing else


def test_a_recent_day_without_equity_navs_is_pending_not_a_holiday(tmp_path, monkeypatch):
    monkeypatch.setattr(ingest_mf, "MIN_EQUITY_ROWS", 1)
    lake = Lake(tmp_path).ensure()
    client = httpx.Client(transport=httpx.MockTransport(FakeAmfi(holidays={date(2026, 12, 10)})))
    args = dict(today=date(2026, 12, 11), pause=0, sleep=lambda s: None)
    assert ingest_mf.fetch_day(client, lake, date(2026, 12, 10), **args) == "pending"
    assert ingest_mf.day_state(lake, date(2026, 12, 10)) is None  # asked again next time
    assert ingest_mf.fetch_day(client, lake, date(2026, 12, 6), **args) == "holiday"  # a Sunday, settled
    assert ingest_mf.day_state(lake, date(2026, 12, 6)) == "holiday"


def test_network_errors_are_retried_then_raised():
    calls = []

    def flaky(request):
        calls.append(1)
        if len(calls) < 3:
            raise httpx.ConnectError("down")
        return httpx.Response(200, text="ok")

    client = httpx.Client(transport=httpx.MockTransport(flaky))
    assert ingest_mf._fetch(client, amfi.NAV_ALL, 0, lambda s: None) == b"ok"
    calls.clear()
    always = httpx.Client(transport=httpx.MockTransport(lambda r: httpx.Response(503)))
    with pytest.raises(httpx.HTTPStatusError):
        ingest_mf._fetch(always, amfi.NAV_ALL, 0, lambda s: None)


def test_calendar_helpers():
    assert ingest_mf.fridays(date(2026, 12, 12), 2) == [date(2026, 12, 11), date(2026, 12, 4)]
    assert ingest_mf.fridays(date(2026, 12, 11), 1) == [date(2026, 12, 11)]
    assert ingest_mf.years_before(date(2028, 2, 29), 1) == date(2027, 2, 28)
    assert ingest_mf._clean_name("ICICI Prudential Balanced Advantage Fund - Direct Plan - Growth", None) == \
        "ICICI Prudential Balanced Advantage Fund"
    assert ingest_mf._clean_name("Axis Children's Fund", "Direct Plan") == "Axis Children's Fund"
