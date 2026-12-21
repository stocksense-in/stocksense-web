from datetime import date

from stocksense.jobs import ingest_shareholding as job
from stocksense.lake import Lake
from stocksense.sources import nse_shareholding
from tests.test_nse_shareholding import MASTER, PLEDGE


class FakeClient:
    def __enter__(self):
        return self

    def __exit__(self, *a):
        return False


def test_a_split_that_does_not_add_up_is_left_out():
    import pandas as pd
    h = pd.DataFrame([
        # adds up: 50 + 20 + 10 + 18 + 2 (government) = 100
        {"symbol": "GOOD", "promoter_pct": 50.0, "fii_pct": 20.0, "dii_pct": 10.0, "non_institutions_pct": 18.0,
         "government_pct": 2.0, "employee_trusts_pct": None, "mutual_funds_pct": 6.0, "promoter_pledged_pct": 1.0},
        # rounding: 100.05 is within tolerance
        {"symbol": "ROUND", "promoter_pct": 50.03, "fii_pct": 20.01, "dii_pct": 10.01, "non_institutions_pct": 20.0,
         "government_pct": None, "employee_trusts_pct": 0.0, "mutual_funds_pct": 6.0, "promoter_pledged_pct": 0.0},
        # BSE-like: no promoters and the split covers 74% of the shares
        {"symbol": "BSE", "promoter_pct": 0.0, "fii_pct": 12.77, "dii_pct": 1.02, "non_institutions_pct": 59.73,
         "government_pct": 0.0, "employee_trusts_pct": 0.0, "mutual_funds_pct": 0.5, "promoter_pledged_pct": None},
        # a summary-only quarter (no split): nothing to check
        {"symbol": "OLD", "promoter_pct": 60.0, "fii_pct": None, "dii_pct": None, "non_institutions_pct": None,
         "government_pct": None, "employee_trusts_pct": None, "mutual_funds_pct": None, "promoter_pledged_pct": None},
    ])
    out = job.drop_inconsistent_splits(h).set_index("symbol")
    assert out.loc["GOOD", "fii_pct"] == 20.0 and out.loc["ROUND", "fii_pct"] == 20.01
    assert out.loc[["BSE"], [c for c in job.SPLIT_COLUMNS if c in out]].isna().all().all()
    assert out.loc["BSE", "promoter_pct"] == 0.0  # the summary figure stays
    assert out.loc["GOOD", "promoter_pledged_pct"] == 1.0
    assert pd.isna(out.loc["OLD", "fii_pct"]) and out.loc["OLD", "promoter_pct"] == 60.0


def test_fetch_once_a_day_and_build_both_tables(tmp_path, monkeypatch):
    lake = Lake(tmp_path)
    calls = []
    monkeypatch.setattr(nse_shareholding, "client", lambda: FakeClient())
    monkeypatch.setattr(nse_shareholding, "fetch_master", lambda c, s: calls.append(s) or MASTER)
    monkeypatch.setattr(nse_shareholding, "fetch_pledges", lambda c, s: PLEDGE)
    xbrl_calls = []
    monkeypatch.setattr(nse_shareholding, "fetch_xbrl", lambda c, url: xbrl_calls.append(url) or b"x")
    monkeypatch.setattr(nse_shareholding, "categories", lambda xml: {"fii_pct": 9.01, "dii_pct": 13.57})
    day1, day2 = date(2026, 11, 26), date(2026, 11, 27)
    assert job.fetch(lake, ["TCS"], today=day1, pause=0) == 1
    assert job.fetch(lake, ["TCS"], today=day1, pause=0) == 0 and calls == ["TCS"]  # already fetched today
    assert job.fetch(lake, ["TCS"], today=day2, pause=0) == 1
    holdings, pledges = job.build(lake)
    assert holdings["quarter_end"].tolist() == [date(2026, 6, 30), date(2026, 9, 30)]  # quarters not duplicated
    assert pledges["fetched"].tolist() == [day1, day2]  # one snapshot per day: pledge history
    assert lake.query("select max(promoter_pct) from shareholding").iloc[0, 0] == 71.78
    assert len(xbrl_calls) == 1  # the latest quarter's pattern, once — not again on day 2
    assert holdings.set_index("quarter_end").at[date(2026, 9, 30), "fii_pct"] == 9.01
    assert holdings.set_index("quarter_end")["dii_pct"].isna().tolist() == [True, False]


def test_a_failed_request_keeps_the_other(tmp_path, monkeypatch):
    lake = Lake(tmp_path)
    monkeypatch.setattr(nse_shareholding, "client", lambda: FakeClient())
    monkeypatch.setattr(nse_shareholding, "fetch_master", lambda c, s: MASTER)

    def down(c, s):
        raise TimeoutError("timed out")

    monkeypatch.setattr(nse_shareholding, "fetch_pledges", down)
    assert job.fetch(lake, ["TCS"], today=date(2026, 11, 26), pause=0) == 1
    holdings, pledges = job.build(lake)
    assert len(holdings) == 2 and pledges.empty


def test_history_reads_past_quarters_from_the_saved_list(tmp_path, monkeypatch):
    lake = Lake(tmp_path)
    # every listed quarter has its full pattern on NSE (the shared fixture links only the latest)
    master = [{**r, "xbrl": r.get("xbrl") or f"https://nsearchives.nseindia.in/corporate/xbrl/SHP_{i}.xml"}
              for i, r in enumerate(MASTER)]
    monkeypatch.setattr(nse_shareholding, "client", lambda: FakeClient())
    monkeypatch.setattr(nse_shareholding, "fetch_master", lambda c, s: master)
    monkeypatch.setattr(nse_shareholding, "fetch_pledges", lambda c, s: PLEDGE)
    xbrl_calls = []
    monkeypatch.setattr(nse_shareholding, "fetch_xbrl", lambda c, url: xbrl_calls.append(url) or b"x")
    monkeypatch.setattr(nse_shareholding, "categories", lambda xml: {"fii_pct": 9.0, "dii_pct": 13.5})
    job.fetch(lake, ["TCS"], today=date(2026, 11, 26), pause=0)  # saves the list + the latest pattern
    assert len(xbrl_calls) == 1

    def no_lists(c, s):
        raise AssertionError("history must not request the list again")

    monkeypatch.setattr(nse_shareholding, "fetch_master", no_lists)
    assert job.fetch_history(lake, ["TCS", "NOLIST"], quarters=8, pause=0) == 1  # only the older quarter was missing
    assert job.fetch_history(lake, ["TCS"], quarters=8, pause=0) == 0  # nothing left to read
    holdings, _ = job.build(lake)
    assert holdings["fii_pct"].notna().all()  # both quarters now carry the split


def test_patterns_from_an_older_parser_are_read_again(tmp_path, monkeypatch):
    import json

    lake = Lake(tmp_path)
    old = lake.raw_dir(job.CATEGORIES, date(2022, 6, 30)) / "TCS.json"
    old.write_text(json.dumps({"symbol": "TCS", "quarter_end": "2022-06-30", "insurance_pct": 0.7}), encoding="utf-8")
    split = lake.raw_dir(job.CATEGORIES, date(2025, 9, 30)) / "TCS.json"  # has the split, not the pledges
    split.write_text(json.dumps({"symbol": "TCS", "quarter_end": "2025-09-30", "parser": 2, "fii_pct": 9.0,
                                 "mutual_funds_pct": 5.0}), encoding="utf-8")
    done = lake.raw_dir(job.CATEGORIES, date(2026, 9, 30)) / "TCS.json"
    done.write_text(json.dumps({"symbol": "TCS", "quarter_end": "2026-09-30", "parser": nse_shareholding.PARSER_VERSION,
                                "fii_pct": 9.0, "mutual_funds_pct": 5.0}), encoding="utf-8")
    assert not job._complete(old) and not job._complete(split) and job._complete(done)
    monkeypatch.setattr(nse_shareholding, "fetch_xbrl", lambda c, url: b"x")
    monkeypatch.setattr(nse_shareholding, "categories", lambda xml: {"fii_pct": 32.3, "dii_pct": 27.1})
    row = {"quarter_end": date(2022, 6, 30), "xbrl": "https://nsearchives.nseindia.in/corporate/xbrl/SHP_1.xml"}
    assert job._save_categories(None, lake, "TCS", row, 0, job.Breaker()) is True
    assert json.loads(old.read_text(encoding="utf-8"))["parser"] == nse_shareholding.PARSER_VERSION
    assert job._save_categories(None, lake, "TCS", row, 0, job.Breaker()) is False  # now complete


def test_a_pattern_without_a_file_isnt_requested(tmp_path, monkeypatch):
    """NSE links a missing XBRL file as ".../corporate/xbrl/-", which answered 404 every week."""
    lake = Lake(tmp_path)
    dash = "https://nsearchives.nseindia.in/corporate/xbrl/-"
    monkeypatch.setattr(nse_shareholding, "client", lambda: FakeClient())
    monkeypatch.setattr(nse_shareholding, "fetch_master", lambda c, s: [{**r, "xbrl": dash} for r in MASTER])
    monkeypatch.setattr(nse_shareholding, "fetch_pledges", lambda c, s: PLEDGE)
    asked = []
    monkeypatch.setattr(nse_shareholding, "fetch_xbrl", lambda c, url: asked.append(url) or b"x")
    job.fetch(lake, ["TCS"], today=date(2026, 11, 26), pause=0)
    assert asked == []
