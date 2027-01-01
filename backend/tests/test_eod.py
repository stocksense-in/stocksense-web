from datetime import date

import pandas as pd
import pytest

from stocksense import eod
from stocksense.lake import Lake
from stocksense.sources import nse_corporate as nc


@pytest.mark.parametrize("subject, expected", [
    ("Bonus 1:1", 2.0),
    ("Bonus 3:1", 4.0),
    ("Bonus 1:2", 1.5),
    ("Bonus Issue 2 : 5", 1.4),
    ("Bonus Shares In The Ratio Of 1:1", 2.0),
    ("Face Value Split (Sub-Division) - From Rs10/- Per Share To Re 1/- Per Share", 10.0),
    ("Face Value Split From Rs.10/- To Rs.2/-", 5.0),
    ("Face Value Split (Sub-Division) - From Rs 2 Per Share To Rs 1 Per Share", 2.0),
    ("Sub-Division From Rs 10/- Per Share To Rs 2/- Per Share", 5.0),
    ("Bonus 1:1 And Face Value Split From Rs.10/- To Rs.5/-", 4.0),
    ("Bonus 1:1 /Dividend- Rs 29 Per Share", 2.0),
    ("Annual General Meeting / Dividend - Rs 5/- Per Share / Face Value Split - From Rs 10/- Per Share To Rs 2/- Per Share", 5.0),
    ("Consolidation Of Equity Shares From Re 1 Per Share To Rs 10 Per Share", 0.1),
    ("Fv Splt Frm Rs 10 To Rs 2", 5.0),
    ("Fv Splt Frm Rs 10 To Re 1", 10.0),
    ("Bon 1:1/Fv Spl Rs.5tore.1", 10.0),
    ("Fv Spl-Rs10tors5/Bon-2:1", 6.0),
    ("Fv Spl-Rs10tore1/Div-1.50", 10.0),
    ("Sch Of Agmt- Bonus Deb1:1", None),
    ("Bonus 1 Dvr : 10 Eq Share", None),
    ("Bonus Debentures 1:1", None),
    ("Bonus Preference Shares 1:1", None),
    ("Interim Dividend - Rs 10 Per Share", None),
    ("Rights 1:5 @ Premium Rs 50/-", None),
])
def test_share_multiplier(subject, expected):
    assert nc.share_multiplier(subject) == (pytest.approx(expected) if expected else None)


@pytest.mark.parametrize("subject, kind", [
    ("Bonus 1:1", "bonus"),
    ("Bonus 1:1 And Face Value Split From Rs.10/- To Rs.5/-", "bonus_split"),
    ("Face Value Split From Rs.10/- To Rs.2/-", "split"),
    ("Consolidation Of Equity Shares From Re 1 To Rs 10", "consolidation"),
    ("Interim Dividend - Rs 10 Per Share", "dividend"),
    ("Rights 1:5 @ Premium Rs 50/-", "rights"),
    ("Demerger", "restructuring"),
    ("Fv Splt Frm Rs 10 To Rs 2", "split"),
    ("Bon 1:1/Fv Spl Rs.5tors.2", "bonus_split"),
    ("Agm/Div-Rs.3.70 Per Share", "dividend"),
    ("Spl Div-Rs.80/- Per Share", "dividend"),
    ("Interim Divdend", "dividend"),
    ("Annual General Meeting", "other"),
    ("Bonus Debentures 1:1", "other"),
])
def test_classify(subject, kind):
    assert nc.classify(subject) == kind


def test_dividend_per_share():
    assert nc.dividend_per_share("Interim Dividend - Rs 3.50 Per Share") == 3.5
    assert nc.dividend_per_share("Bonus 1:1") is None


@pytest.mark.parametrize("subject, amount", [
    ("Annual General Meeting/Dividend - Rs.0125 Per Share", 0.0125),  # GENESYS, 2019: was read as ₹125
    ("Agm/Div-Re.0.50 Per Share", 0.5),
    ("Int Div-Rs.1.80 Per Sharepurpose Revised", 1.8),
    ("Div-Fin Rs.5+Spl Rs.10 Purpose Revised", 15.0),
    ("Div - Fin Rs.3 + Spl Rs.5", 8.0),
    ("Agm/Div. Of Rs.8 Per Share + Spl. Div Of Rs.3/- Per Share", 11.0),
    ("Annual General Meeting/Div.@1.20 Per Share", 1.2),
    ("Agm/Spl Div- Rs.5/- Div-7.5/-", 12.5),
    ("Div-Int Re 2.5+Spl Re 2.5purpose Revised", 5.0),
])
def test_dividends_in_the_feeds_short_forms(subject, amount):
    assert nc.dividend_per_share(subject) == pytest.approx(amount)


def test_dividend_with_several_amounts():
    tcs = "Interim Dividend Rs 11 Per Share/ Special Dividend Rs 46 Per Share"
    assert nc.dividend_per_share(tcs) == 57.0  # was 11: the special dividend went missing
    assert nc.dividend_per_share("Annual General Meeting And Dividend - Final - Rs.23/- And Special - Rs.28/- Per Share") == 51.0
    total_then_parts = ("Annual General Meeting And Dividend Rs.50/- Per Share (Special Dividend Rs.25/- Per Share "
                        "And Final Dividend Rs.25/- Per Share)")
    assert nc.dividend_per_share(total_then_parts) == 50.0
    assert nc.dividend_per_share("Annual General Meeting/Dividend Rs.10/- Per Share/Election Of Directors") == 10.0


def test_actions_frame_types_and_dedupe():
    rows = [
        {"symbol": "tcs", "series": "EQ", "isin": "INE467B01029", "comp": "TCS", "exDate": "31-May-2018",
         "recDate": "01-Jun-2018", "faceVal": "1", "subject": "Bonus 1:1 /Dividend- Rs 29 Per Share"},
        {"symbol": "TCS", "series": "EQ", "isin": "INE467B01029", "comp": "TCS", "exDate": "31-May-2018",
         "recDate": "01-Jun-2018", "faceVal": "1", "subject": "Bonus 1:1 /Dividend- Rs 29 Per Share"},
        {"symbol": "X", "series": "EQ", "exDate": "-", "subject": "Bonus 1:1"},  # no ex-date: dropped
    ]
    df = nc.actions_frame(rows)
    assert len(df) == 1
    r = df.iloc[0]
    assert (r.symbol, r.ex_date, r.kind, r.multiplier, r.dividend) == ("TCS", date(2018, 5, 31), "bonus", 2.0, 29.0)


def changes(*rows):
    return pd.DataFrame(rows, columns=["old_symbol", "new_symbol", "effective_date"])


def test_symbol_map_follows_chains_and_respects_reuse():
    m = eod.resolve_symbol_map(changes(
        ("ZOMATO", "ETERNAL", date(2025, 4, 9)),
        ("A", "B", date(2012, 1, 1)), ("B", "C", date(2018, 1, 1)),
        ("A", "Z", date(2020, 1, 1)),  # "A" reused by another company, renamed again
    ))
    syms = pd.Series(["ZOMATO", "ZOMATO", "A", "B", "B", "A", "A"])
    days = pd.Series([date(2024, 1, 1), date(2025, 5, 1), date(2011, 6, 1), date(2015, 1, 1),
                      date(2019, 1, 1), date(2015, 1, 1), date(2021, 1, 1)])
    assert eod.map_symbols(syms, days, m).tolist() == ["ETERNAL", "ZOMATO", "C", "C", "B", "Z", "A"]


def prices(symbol, rows):
    """rows: (date, open, close)."""
    return pd.DataFrame([{"date": pd.Timestamp(d), "symbol": symbol, "open": o, "close": c} for d, o, c in rows])


def test_observed_ratio_is_the_overnight_jump():
    # Real bhavcopy rows: prev_close on the ex-date is NOT adjusted (27,116.40), so the
    # check uses last close before / open on the ex-date.
    acts = pd.DataFrame({"symbol": ["NESTLEIND"], "ex_date": [date(2024, 1, 5)]})
    px = prices("NESTLEIND", [("2024-01-04", 26851.05, 27116.40), ("2024-01-05", 2754.00, 2666.40)])
    assert eod.observed_ratios(acts, px).iloc[0] == pytest.approx(27116.40 / 2754.00)
    # No price around the ex-date → unknown.
    far = prices("NESTLEIND", [("2023-01-02", 1, 1)])
    assert pd.isna(eod.observed_ratios(acts, far).iloc[0])


def test_a_first_trade_at_the_old_price_is_not_taken_for_the_new_one():
    acts = pd.DataFrame({"symbol": ["ADANIENT"], "ex_date": [date(2015, 6, 3)], "parsed": [float("nan")],
                         "subject": ["Scheme Of Arrangement"], "price_only": [True]})
    px = pd.DataFrame({"date": pd.to_datetime(["2015-06-02", "2015-06-03"]), "symbol": "ADANIENT",
                       "open": [638.0, 573.3], "close": [637.0, 109.75]})
    acts["observed"] = eod.observed_ratios(acts, px)
    out = eod.choose_multipliers(acts).iloc[0]
    assert out["status"] == "demerger" and out["multiplier"] == pytest.approx(637 / 109.75)


def test_a_scheme_listed_with_a_dividend_is_still_a_scheme():
    actions = nc.actions_frame([{"symbol": s, "series": "EQ", "exDate": "08-Dec-2010", "subject": t} for s, t in (
        ("WEIZMANIND", "Dividend Re.0.50 Per Share And Scheme Of Arrangement"), ("PLAIN", "Dividend Re.0.50 Per Share"))])
    out = eod.share_actions(actions)
    assert out["symbol"].tolist() == ["WEIZMANIND"] and bool(out["price_only"].iloc[0])


def test_choose_multipliers():
    acts = pd.DataFrame({
        "symbol": list("ABCDEFGHI"),
        "parsed": [2.0, 230.0, None, 5.0, None, 11.0, 1.5, None, None],
        "observed": [2.01, 23.0, 1.5, None, 1.001, 9.39, 0.99, 1.10, 1.10],
        "price_only": [False] * 7 + [True, True],
        "subject": ["Bonus 1:1"] * 7 + ["Demerger", "Scheme Of Arrangement"],
    })
    out = eod.choose_multipliers(acts)
    assert out["status"].tolist() == [
        "confirmed",  # matches the jump
        "exchange",   # misread ratio, the jump is clear
        "exchange",   # nothing parsed, clear jump
        "parsed",     # no prices to check against
        "skipped",    # nothing parsed, no jump
        "likely",     # VSTIND-style: right direction, the stock also rallied 17%
        "no_jump",    # parsed but the price didn't move: not applied
        "demerger",   # named demerger, 10% overnight drop
        "skipped",    # vague scheme, small move: probably a merger
    ]
    m = out["multiplier"].tolist()
    assert m[:4] == [2.0, 23.0, 1.5, 5.0] and m[5] == 11.0 and m[7] == pytest.approx(1.10)
    assert pd.isna(m[4]) and pd.isna(m[6]) and pd.isna(m[8])


def test_factor_ranges_compound_later_actions():
    adj = pd.DataFrame({"symbol": ["INFY", "INFY", "INFY"],
                        "ex_date": [date(2014, 12, 2), date(2015, 6, 15), date(2018, 9, 4)],
                        "multiplier": [2.0, 2.0, 2.0]})
    f = eod.factor_ranges(adj)
    assert f["factor"].tolist() == [8.0, 4.0, 2.0]
    assert f["volume_factor"].tolist() == [8.0, 4.0, 2.0]
    assert f["valid_to"].tolist() == [date(2014, 12, 2), date(2015, 6, 15), date(2018, 9, 4)]
    assert f["valid_from"].iloc[0] == eod.BEGINNING and f["valid_from"].iloc[1] == date(2014, 12, 2)


def test_demergers_adjust_price_but_not_volume():
    adj = pd.DataFrame({"symbol": ["RELIANCE", "RELIANCE"], "ex_date": [date(2023, 7, 20), date(2024, 10, 28)],
                        "multiplier": [1.1, 2.0], "price_only": [True, False]})
    f = eod.factor_ranges(adj)
    assert f["factor"].tolist() == [pytest.approx(2.2), 2.0]
    assert f["volume_factor"].tolist() == [2.0, 2.0]


def test_infer_splits_only_round_ratios_without_a_recorded_action():
    jumps = pd.DataFrame({
        "symbol": ["JSWSTEEL", "CRASHCO", "TCS"],
        "ex_date": [date(2017, 1, 4), date(2018, 9, 21), date(2018, 5, 31)],
        "observed": [9.86, 1.74, 1.99],
    })
    known = pd.DataFrame({"symbol": ["TCS"], "ex_date": [date(2018, 5, 31)]})
    out = eod.infer_splits(jumps, known)
    assert out["symbol"].tolist() == ["JSWSTEEL"] and out["multiplier"].tolist() == [10]
    assert out["status"].tolist() == ["inferred"]


def test_fund_units_split_without_a_record_are_read_from_the_close():
    jumps = pd.DataFrame({
        "symbol": ["GOLD1", "GOLDBEES", "CRASHCO"], "ex_date": [date(2015, 4, 13), date(2019, 12, 19), date(2018, 9, 21)],
        "isin": ["INF174K01597", "INF204KB17I5", "INE123A01016"],
        "observed": [8.2, 90.0, 8.6], "observed_close": [9.54, 100.1, 9.54],
    })
    out = eod.infer_splits(jumps, pd.DataFrame({"symbol": [], "ex_date": []}))
    assert dict(zip(out["symbol"], out["multiplier"])) == {"GOLD1": 10, "GOLDBEES": 100}  # a share isn't a basket


def test_a_consolidation_missing_from_the_feed_is_read_from_the_restated_previous_close():
    steps = pd.DataFrame([
        ("CCAVENUE", date(2026, 10, 19), 13.83, 138.30, 136.0),   # ten into one, after a week without trading
        ("GLFL", date(2013, 4, 12), 1.85, 78.0, 1.85),            # not a whole number: a mistake in the file
        ("RASOYPR", date(2018, 3, 5), 0.5, 10.0, 0.5),            # restated, but it went on trading at the old price
        ("KNOWN", date(2020, 1, 10), 5.0, 50.0, 50.0),            # NSE listed it
    ], columns=["symbol", "ex_date", "last_close", "prev_close", "open"])
    got = eod.infer_consolidations(steps, pd.DataFrame({"symbol": ["KNOWN"], "ex_date": [date(2020, 1, 8)]}))
    assert list(got["symbol"]) == ["CCAVENUE"] and got["multiplier"].iloc[0] == pytest.approx(0.1)
    ranges = eod.factor_ranges(got)
    assert 13.83 / ranges["factor"].iloc[0] == pytest.approx(138.3)  # old prices rise to today's shares
    assert eod.infer_consolidations(steps.iloc[:0], steps.iloc[:0]).empty


def test_adjusted_view_end_to_end(tmp_path):
    lake = Lake(tmp_path)
    # TCS 1:1 bonus, ex 31 May 2018; traded under an old name until 2018-01-01.
    days = [("2017-12-29", "OLDTCS", 2600.0, 2590.0), ("2018-05-30", "TCS", 3500.0, 3480.0),
            ("2018-05-31", "TCS", 1760.0, 1750.0)]
    for d, sym, close, prev in days:
        df = pd.DataFrame({"symbol": [sym], "series": ["EQ"], "isin": ["INE467B01029"], "open": [close],
                           "high": [close], "low": [close], "close": [close], "last": [close],
                           "prev_close": [prev], "volume": [100], "turnover": [close * 100], "trades": [10]})
        df["volume"] = df["volume"].astype("Int64")
        lake.write_parquet(df, "eod_prices", day=d)
    actions = nc.actions_frame([
        {"symbol": "TCS", "series": "EQ", "exDate": "31-May-2018", "subject": "Bonus 1:1 /Dividend- Rs 29 Per Share"},
        {"symbol": "TCS", "series": "EQ", "exDate": "15-Jun-2018", "subject": "Bonus 1:1"},  # not yet in the data
    ])
    eod.build_adjustments(lake, actions, changes(("OLDTCS", "TCS", date(2018, 1, 1))))

    adj = lake.query("select status, observed from price_adjustments order by ex_date")
    assert adj["status"].tolist() == ["confirmed", "upcoming"]
    assert adj["observed"].iloc[0] == pytest.approx(3500 / 1760)
    out = eod.adjusted_history(lake, ["TCS"])
    assert out["traded_symbol"].tolist() == ["OLDTCS", "TCS", "TCS"]
    assert out["close"].tolist() == [1300.0, 1750.0, 1760.0]
    assert out["volume"].tolist() == [200, 200, 100]

    report = eod.check(lake)
    assert report["trading_days"] == 3 and report["duplicates"] == 0
    assert report["adjustments"] == {"confirmed": 1, "upcoming": 1}
    assert report["unexplained_moves_over_40pct"] == 0


def test_a_cut_short_answer_from_nse_doesnt_replace_the_action_history(tmp_path, monkeypatch):
    from stocksense.jobs import ingest_corporate_actions as job

    lake = Lake(tmp_path).ensure()
    row = {"series": "EQ", "comp": "X", "recDate": "02-Dec-2026", "faceVal": "10", "subject": "Dividend - Rs 5 Per Share"}
    full = [{**row, "symbol": f"S{i}", "exDate": "02-Dec-2026"} for i in range(20)]
    lake.write_table(nc.actions_frame(full), "corporate_actions")
    monkeypatch.setattr(nc, "fetch_actions", lambda start, end, board: full[:3] if board == "equities" else [])
    with pytest.raises(ValueError, match="3 corporate actions"):
        job.run(lake=lake, today=date(2026, 12, 2))
    assert lake.query("select count(*) n from corporate_actions")["n"][0] == 20


def test_the_sme_list_is_fetched_too_and_a_short_one_is_refused(tmp_path, monkeypatch):
    from stocksense.jobs import ingest_corporate_actions as job

    lake = Lake(tmp_path).ensure()
    row = {"comp": "X", "recDate": "02-Dec-2026", "faceVal": "10", "subject": "Bonus 1:1", "exDate": "02-Dec-2026"}
    lists = {"equities": [{**row, "symbol": f"S{i}", "series": "EQ"} for i in range(20)],
             "sme": [{**row, "symbol": f"T{i}", "series": "SM", "isin": "46500"} for i in range(10)]}
    monkeypatch.setattr(nc, "fetch_actions", lambda start, end, board: lists[board])
    monkeypatch.setattr(nc, "fetch_symbol_changes", lambda: b"")
    monkeypatch.setattr(nc, "symbol_changes_frame", lambda raw: changes(), raising=False)
    monkeypatch.setattr(job.eod, "build_adjustments", lambda lake, actions, changes: None)
    job.run(lake=lake, today=date(2026, 12, 2))
    held = lake.query("select series, count(*) n, max(isin) isin from corporate_actions group by 1 order by 1")
    assert dict(zip(held["series"], held["n"])) == {"EQ": 20, "SM": 13}  # 3 of them read in the companies' own filings
    lists["sme"] = lists["sme"][:2]  # lost among the 20 others, if the two lists were counted together
    with pytest.raises(ValueError, match="sme"):
        job.run(lake=lake, today=date(2026, 12, 3))


def test_an_sme_bonus_is_adjusted_like_any_other():
    rows = nc.actions_frame([{"symbol": "ACCENT", "series": "SM", "exDate": "08-Jan-2021", "subject": "Bonus 1:1", "isin": "46500"},
                             {"symbol": "OLD", "series": "SZ", "exDate": "08-Jan-2021", "subject": "Bonus 1:1"},
                             {"symbol": "DEBT", "series": "N1", "exDate": "08-Jan-2021", "subject": "Bonus 1:1"}])
    assert rows["isin"].tolist()[0] == ""  # the SME list has a number where the ISIN belongs
    assert set(eod.share_actions(rows)["symbol"]) == {"ACCENT", "OLD"}


def test_splits_read_in_filings_are_added_until_nse_lists_them():
    empty = nc.actions_frame([])
    got = nc.add_filed(empty).set_index("symbol")["multiplier"].to_dict()
    assert got == {"GICL": 4.0, "KEERTI": pytest.approx(3.1), "NANDANI": 2.5}
    listed = nc.actions_frame([{"symbol": "KEERTI", "series": "SM", "exDate": "02-Jul-2020", "subject": "Bonus 21:10"}])
    assert (nc.add_filed(listed)["symbol"] == "KEERTI").sum() == 1


@pytest.mark.parametrize("subject, terms", [
    ("Rights 19:67 @ Premium Rs 215 Per Share", (19, 67, 215)),
    ("Rights 1:1 @ Prm Rs 40/-", (1, 1, 40)),       # was read as a premium of nothing
    ("Rights 2:7", (2, 7, None)),                    # JMCPROJECT, 2016: it was at a premium of ₹191
    ("Rights 1:4 At Par", (1, 4, 0)),
])
def test_a_rights_price_that_isnt_given_stays_unknown(subject, terms):
    assert nc.rights_terms(subject) == terms


def test_a_rights_issue_without_a_price_is_not_adjusted():
    acts = nc.actions_frame([{"symbol": s, "series": "EQ", "exDate": "11-Jan-2016", "faceVal": "10", "subject": t}
                             for s, t in (("SAID", "Rights 1:1 At Par"), ("UNSAID", "Rights 1:1"))]).assign(traded_symbol="X")
    px = pd.concat([prices(s, [("2016-01-08", 100, 100), ("2016-01-11", 56, 56)]) for s in ("SAID", "UNSAID")])
    got = eod.rights_adjustments(acts, px)
    assert got["symbol"].tolist() == ["SAID"] and got["multiplier"].iloc[0] == pytest.approx(100 / 55)


def test_an_old_rights_issue_is_priced_with_the_face_value_of_its_day():
    # NARMADA: ₹10 when the rights were offered in Sep 2024, split in two since. NSE's list says 5 on both rows
    acts = nc.actions_frame([{"symbol": "NARMADA", "series": "EQ", "exDate": d, "faceVal": "5", "subject": t} for d, t in (
        ("05-Sep-2024", "Rights 1:1 @ Premium Rs 5/-"), ("05-Dec-2025", "Face Value Split (Sub-Division) - From Rs 10/- Per Share To Rs 5/- Per Share"))])
    assert eod.face_values_then(acts, acts).tolist() == [10.0, 5.0]


def test_a_bonus_on_the_day_of_a_demerger_changes_the_share_count_only_by_the_bonus():
    # AHLEAST, Oct 2022: 1:2 bonus, and the hotels left with the demerged company
    acts = pd.DataFrame({"symbol": ["AHLEAST"], "ex_date": [date(2022, 10, 20)], "parsed": [1.5], "observed": [2.6],
                         "subject": ["Demerger/Bonus 1:2"], "price_only": [False]})
    out = eod.choose_multipliers(acts)
    assert (out["status"].iloc[0], out["multiplier"].iloc[0], out["shares"].iloc[0]) == ("demerger", 2.6, 1.5)
    ranges = eod.factor_ranges(out)
    assert (ranges["factor"].iloc[0], ranges["volume_factor"].iloc[0]) == (2.6, 1.5)


def moves(*rows):
    return pd.DataFrame(rows, columns=["symbol", "date", "series", "close"]).assign(date=lambda d: pd.to_datetime(d["date"]), close_traded=lambda d: d["close"])


def test_only_a_fall_the_price_band_forbids_and_nothing_explains_is_a_break():
    rows = moves(("DESTINY", "2023-01-25", "SM", 40.0), ("DESTINY", "2023-01-27", "SM", 25.0),
                 ("IDLE", "2022-01-05", "ST", 100.0), ("IDLE", "2022-09-05", "ST", 50.0),      # the SME band holds however long it slept
                 ("HALTED", "2022-01-05", "BE", 100.0), ("HALTED", "2022-09-05", "BE", 50.0),  # the main board finds a new price after a halt
                 ("FALLS", "2022-01-05", "SM", 100.0), ("FALLS", "2022-01-06", "SM", 80.0),
                 ("YESBANK", "2020-03-05", "EQ", 37.0), ("YESBANK", "2020-03-06", "EQ", 16.0),
                 ("AURUM", "2020-12-10", "EQ", 986.0), ("AURUM", "2020-12-11", "EQ", 90.0),
                 ("PENNY", "2020-12-10", "SM", 1.0), ("PENNY", "2020-12-11", "SM", 0.5))
    futures = pd.DataFrame({"symbol": ["YESBANK"], "first": [pd.Timestamp("2010-01-01")], "last": [pd.Timestamp("2020-03-20")]})
    paid = pd.DataFrame({"symbol": ["AURUM"], "date": [pd.Timestamp("2020-12-11")], "dividend": [974.0]})
    got = eod.unexplained(rows, futures, paid)
    assert got["symbol"].tolist() == ["DESTINY", "IDLE"] and got["ratio"].tolist() == [0.625, 0.5]


def test_a_dividend_worded_twice_is_one_but_an_interim_and_a_final_are_two():
    row = lambda symbol, subject, record: {"symbol": symbol, "series": "EQ", "exDate": "04-Jul-2022", "recDate": record, "faceVal": "10", "subject": subject}  # noqa: E731
    df = nc.actions_frame([row("PIONEEREMB", "Annual General Meeting/Dividend - Rs 0.3 Per Share", "-"), row("PIONEEREMB", "Dividend - Rs 0.30 Per Share", "05-Jul-2022"),
                           row("LALPATHLAB", "Dividend - Rs 6 Per Share", "05-Jul-2022"), row("LALPATHLAB", "Interim Dividend - Rs 6 Per Share", "05-Jul-2022"),
                           row("MEETS", "Annual General Meeting", "-")])
    assert df.groupby("symbol")["dividend"].agg(["size", "sum"]).to_dict("index") == {
        "LALPATHLAB": {"size": 2, "sum": 12.0}, "MEETS": {"size": 1, "sum": 0.0}, "PIONEEREMB": {"size": 1, "sum": 0.3}}
    assert df.loc[df["symbol"] == "PIONEEREMB", "record_date"].notna().all()  # the fuller row is kept
