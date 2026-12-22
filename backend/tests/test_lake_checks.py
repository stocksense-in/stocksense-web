from datetime import date, timedelta

import pandas as pd

from stocksense import lake_checks
from stocksense.lake import Lake

TODAY = date(2026, 10, 16)


def index_day(lake, day, rows):
    lake.write_parquet(pd.DataFrame(rows, columns=["index", "name", "open", "high", "low", "close"]),
                       "index_prices", day=day)


def test_indices_healthy_and_problems(tmp_path):
    lake = Lake(tmp_path)
    for d in ("2026-10-13", "2026-10-14", "2026-10-15"):
        index_day(lake, d, [(i, i, 100, 101, 99, 100) for i in lake_checks.MAIN_INDICES])
    r = lake_checks.check_indices(lake, TODAY)
    assert r["problems"] == [] and r["days"] == 3 and r["indices"] == len(lake_checks.MAIN_INDICES)

    index_day(lake, "2026-10-15", [("NIFTY_50", "x", 100, 99, 101, -5)])  # replaces the day: bad row, others missing
    r = lake_checks.check_indices(lake, date(2026, 11, 30))
    text = " | ".join(r["problems"])
    assert "close <= 0 or low > high" in text and "more than 5 days old" in text


def test_macro_staleness_and_allowed_negatives(tmp_path):
    lake = Lake(tmp_path)
    lake.write_table(pd.DataFrame({
        "series": ["BRENT", "BRENT", "WTI", "GOLD"],
        "date": [date(2026, 10, 14), date(2026, 10, 15), date(2020, 4, 20), date(2026, 9, 1)],
        "close": [100.0, 101.0, -37.63, 2000.0],
    }), "macro_prices")
    r = lake_checks.check_macro(lake, TODAY)
    assert r["series"]["BRENT"]["days"] == 2
    assert any("GOLD latest value" in p for p in r["problems"])
    assert not any("non-positive" in p for p in r["problems"])  # WTI's -37.63 is real


def test_gdelt_missing_and_thin_days(tmp_path):
    lake = Lake(tmp_path)
    for i, d in enumerate(pd.date_range("2026-08-01", "2026-10-15")):
        if d.date() == date(2026, 9, 10):
            continue  # GDELT didn't publish this day
        events = 10 if d.date() == date(2026, 9, 20) else 1000
        lake.write_parquet(pd.DataFrame({"country": ["IN"], "root": ["19"], "quad": [4], "india": [True],
                                         "events": [events], "mentions": [events]}),
                           "gdelt_daily", day=d.date(), refresh=False)
    lake.refresh_catalog()
    r = lake_checks.check_gdelt(lake, TODAY)
    assert r["missing_days"] == ["2026-09-10"] and r["thin_days"] == ["2026-09-20"] and r["problems"] == []


def test_check_all_skips_absent_datasets(tmp_path):
    assert lake_checks.check_all(Lake(tmp_path), TODAY) == {}


def test_fno_checks(tmp_path):
    lake = Lake(tmp_path)
    for d, syms, pcr in (("2026-10-14", ["NIFTY", "BANKNIFTY", "TCS"], 1.1), ("2026-10-15", ["NIFTY", "TCS"], 9.0)):
        lake.write_parquet(pd.DataFrame({"symbol": syms, "pcr_oi": [pcr] * len(syms), "call_oi": [5_000_000] * len(syms)}),
                           "fno_summary", day=d)
    r = lake_checks.check_fno(lake, TODAY)
    assert r["days"] == 2 and r["days_missing_nifty_or_banknifty"] == ["2026-10-15"]
    text = " | ".join(r["problems"])
    assert "missing on 1 days" in text and "outside 0.1–5" in text
    # A thin options market (low call OI) isn't judged on its put/call ratio.
    lake.write_parquet(pd.DataFrame({"symbol": ["NIFTY", "BANKNIFTY"], "pcr_oi": [8.5, 8.5], "call_oi": [30_000, 30_000]}),
                       "fno_summary", day="2026-10-15")
    assert not any("outside" in p for p in lake_checks.check_fno(lake, TODAY)["problems"])


def test_filings_checks(tmp_path):
    lake = Lake(tmp_path)
    lake.write_parquet(pd.DataFrame({"seq_id": ["1", "2"], "symbol": ["TCS", "INFY"]}), "announcements", day="2026-10-15")
    lake.write_parquet(pd.DataFrame({"symbol": ["TCS"], "person": ["X"]}), "insider_trades", day="2026-10-10")
    r = lake_checks.check_filings(lake, TODAY)
    assert r["announcements"] == 2 and r["problems"] == []
    assert r["insider_trades"]["last"] == "2026-10-10"
    problems = lake_checks.check_filings(lake, date(2026, 12, 1))["problems"]
    assert problems[0] == "latest announcement 2026-10-15 is stale" and "insider trade 2026-10-10 is stale" in problems[1]


def test_results_checks(tmp_path):
    lake = Lake(tmp_path)
    rows = pd.DataFrame([
        {"symbol": "TCS", "period_end": date(2026, 9, 30), "consolidated": True, "revenue": 73188.0},
        {"symbol": "TCS", "period_end": date(2026, 9, 30), "consolidated": False, "revenue": 64000.0},
        {"symbol": "OLDCO", "period_end": date(2024, 12, 31), "consolidated": True, "revenue": -1.0},
    ])
    lake.write_table(rows, "financial_results")
    r = lake_checks.check_results(lake, date(2026, 11, 25))
    assert r["companies"] == 2 and r["duplicates"] == 0 and r["behind"] == ["OLDCO"]
    assert r["negative_revenue"] == ["OLDCO Dec 2024"]
    # in a two-company table one laggard is half the market and one negative quarter a third: our pipeline
    text = " | ".join(r["problems"])
    assert "negative revenue" in text and "OLDCO" in text and "TCS" not in text


def test_a_few_late_or_negative_companies_are_notes_not_problems(tmp_path):
    lake = Lake(tmp_path)
    rows = [{"symbol": f"CO{i:03d}", "period_end": date(2026, 9, 30) - timedelta(days=91 * q), "consolidated": True,
             "revenue": 100.0} for i in range(100) for q in range(6)]
    rows.append({"symbol": "LATE", "period_end": date(2025, 12, 31), "consolidated": True, "revenue": 50.0})
    rows.append({"symbol": "INVESTCO", "period_end": date(2026, 9, 30), "consolidated": True, "revenue": -7.2})
    lake.write_table(pd.DataFrame(rows), "financial_results")
    r = lake_checks.check_results(lake, date(2026, 11, 27))
    assert r["problems"] == [] and r["behind"] == ["LATE"]
    assert any("LATE" in n for n in r["notes"]) and any("INVESTCO Sep 2026" in n for n in r["notes"])


def test_shareholding_checks(tmp_path):
    lake = Lake(tmp_path)
    lake.write_table(pd.DataFrame([
        {"symbol": "TCS", "quarter_end": date(2026, 9, 30), "promoter_pct": 71.77, "public_pct": 28.23, "employee_trusts_pct": 0.0},
        {"symbol": "OLD", "quarter_end": date(2025, 12, 31), "promoter_pct": 50.0, "public_pct": 40.0, "employee_trusts_pct": 0.0},
    ]), "shareholding")
    r = lake_checks.check_shareholding(lake, date(2026, 11, 26))
    assert r["companies"] == 2 and r["not_100"] == 1 and r["behind"] == ["OLD"]
    assert any("not 100%" in p for p in r["problems"]) and not any("TCS" in p for p in r["problems"])


def test_shareholding_split_must_add_up(tmp_path):
    lake = Lake(tmp_path)
    base = {"quarter_end": date(2026, 9, 30), "public_pct": 28.23, "employee_trusts_pct": 0.0, "promoter_pct": 71.77,
            "fii_pct": 9.01, "dii_pct": 13.57, "government_pct": 0.0}
    lake.write_table(pd.DataFrame([{**base, "symbol": "TCS", "non_institutions_pct": 5.65},
                                   {**base, "symbol": "BAD", "non_institutions_pct": 1.0}]), "shareholding")
    r = lake_checks.check_shareholding(lake, date(2026, 11, 26))
    assert r["split_not_100"] == 1 and any("split" in p for p in r["problems"])


def test_shareholding_judges_latest_pattern_and_only_trading_laggards(tmp_path):
    lake = Lake(tmp_path)
    lake.write_table(pd.DataFrame([
        {"symbol": "BSE", "quarter_end": date(2024, 6, 30), "promoter_pct": 0.0, "public_pct": 77.24, "employee_trusts_pct": 0.0},
        {"symbol": "BSE", "quarter_end": date(2026, 9, 30), "promoter_pct": 0.0, "public_pct": 100.0, "employee_trusts_pct": 0.0},
        {"symbol": "SUSPENDED", "quarter_end": date(2024, 3, 31), "promoter_pct": 70.0, "public_pct": 30.0, "employee_trusts_pct": 0.0},
        {"symbol": "LATE", "quarter_end": date(2026, 3, 31), "promoter_pct": 50.0, "public_pct": 50.0, "employee_trusts_pct": 0.0},
    ]), "shareholding")
    lake.write_parquet(pd.DataFrame([{"date": date(2026, 11, 25), "symbol": s, "series": series, "close": 10.0,
                                      "open": 10.0, "high": 10.0, "low": 10.0, "volume": 1.0}
                                     for s, series in (("LATE", "EQ"), ("SUSPENDED", "BZ"))]),
                       "eod_prices", day="2026-11-25")
    lake.execute("create or replace view eod_adjusted as select * from eod_prices")
    r = lake_checks.check_shareholding(lake, date(2026, 11, 26))
    assert r["not_100"] == 0  # BSE's old row doesn't count; its latest adds up
    assert r["behind"] == ["LATE"]  # SUSPENDED trades only in BZ: a known non-filer, listed separately
    assert r["non_compliant_bz"] == ["SUSPENDED"]
