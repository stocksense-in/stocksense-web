"""
The files the engine makes for delayed prices (stocksense/delayed.py): the second half of the proof that starts in
tests/test_delayed_api.py. Two lakes that differ in every price since the cut-off have to give the same files.
"""

import json
import zipfile
from datetime import datetime, timedelta
from io import BytesIO

import numpy as np
import pandas as pd
import pytest

from stocksense import delayed, published
from stocksense.jobs import engine_daily
from stocksense.lake import Lake

NOW = datetime(2026, 12, 25, 21, 0, tzinfo=delayed.IST)
LIMIT = delayed.last_day(NOW)  # Tuesday 24 November
TODAY = NOW.date()


def _lake(root, k: float) -> Lake:
    """Every price after LIMIT is `k` times what it might have been. ACME splits 1:2 on 1 December."""
    lake = Lake(root).ensure()
    days = pd.bdate_range("2011-06-01", TODAY)
    new = days.date > LIMIT
    wave = 1 + 0.2 * np.sin(np.arange(len(days)) / 60) + np.arange(len(days)) / 4000
    shares, frames = [("ACME", 50.0, 0.5), ("BETA", 300.0, 1.0)], []
    for symbol, base, factor in shares:
        close = base * wave * np.where(new, k, 1)
        before = np.where(days.date < pd.Timestamp("2026-12-01").date(), 1 / factor, 1.0)
        frames.append(pd.DataFrame({"date": days.date, "symbol": symbol, "traded_symbol": symbol, "series": "EQ", "isin": "INE1", "open": close, "high": close * 1.01,
                                    "low": close * 0.99, "close": close, "volume": 1000.0 * np.where(new, k, 1), "turnover": 1000 * close, "trades": 10, "close_traded": close * before, "prev_close": np.roll(close * before, 1),
                                    "adj_factor": before}))
    prices = pd.concat(frames)
    # NEWCO listed in June 2026, at ₹40
    newco = prices[(prices["symbol"] == "BETA") & (prices["date"] >= pd.Timestamp("2026-06-10").date())].assign(symbol="NEWCO", traded_symbol="NEWCO", isin="INE2")
    # an ETF, with a NAV every day: what it holds moves as its price does
    fund = prices[prices["symbol"] == "BETA"].assign(symbol="FUNDBEES", traded_symbol="FUNDBEES", isin="INF1")
    navs = pd.DataFrame({"date": fund["date"], "code": 1, "nav": fund["close"] * 0.99})
    prices = pd.concat([prices, newco, fund])
    index = pd.concat([pd.DataFrame({"date": days.date, "index": name, "close": base * wave * np.where(new, k, 1), "pe": 20 * wave * np.where(new, k, 1), "div_yield": 1.2})
                       for name, base in (("NIFTY_50", 10_000), ("NIFTY_500", 9_000), ("INDIA_VIX", 15), ("NIFTY_IT", 20_000), ("NIFTY_SMALLCAP_250", 5_000), ("NIFTY_PSU_BANK", 3_000))])
    macro = pd.concat([pd.DataFrame({"date": days.date, "series": s, "close": base * wave[::-1] * np.where(new, k, 1)}) for s, base in (("GOLD", 1500), ("USDINR", 70), ("BRENT", 80), ("CRUDE", 75))])
    late, early = TODAY - timedelta(days=5), LIMIT - timedelta(days=5)
    ends = pd.date_range("2022-06-30", "2026-09-30", freq="QE").date
    results = pd.DataFrame([{"symbol": s, "period_end": e, "consolidated": True, "kind": "company", "source": "nse_results", "revenue": 100.0, "net_revenue": 100.0, "net_profit": 10.0 + n, "eps": 1.0,
                             "profit_before_tax": 13.0 + n, "tax": 3.0, "paid_up_capital": 10.0, "face_value": 1.0, "suspect": False,
                             # BETA files its newest quarter after the cut-off
                             "filed_at": (late if s == "BETA" and e == ends[-1] else e + timedelta(days=20)).strftime("%d-%b-%Y 17:00:00")}
                            for s in ("ACME", "BETA") for n, e in enumerate(ends)])
    tables = {
        "eod_adjusted": prices, "eod_prices": prices, "index_prices": index, "macro_prices": macro, "financial_results": results,
        "corporate_actions": pd.DataFrame([
            {"symbol": "ACME", "ex_date": pd.Timestamp("2026-08-03").date(), "kind": "dividend", "dividend": 8.0, "multiplier": None, "face_value": None, "series": "EQ", "subject": "Dividend"},
            {"symbol": "ACME", "ex_date": pd.Timestamp("2026-12-10").date(), "kind": "dividend", "dividend": 9.0, "multiplier": None, "face_value": None, "series": "EQ", "subject": "Dividend"},
            {"symbol": "ACME", "ex_date": pd.Timestamp("2026-12-01").date(), "kind": "split", "dividend": None, "multiplier": 2.0, "face_value": None, "series": "EQ", "subject": "Split"}]),
        "ipo_issues": pd.DataFrame([{"symbol": "NEWCO", "company": "Newco Limited", "board": "mainboard", "opens": pd.Timestamp("2026-06-02"), "closes": pd.Timestamp("2026-06-04"),
                                     "listing": pd.Timestamp("2026-06-10"), "price_low": 38.0, "price_high": 40.0, "issue_price": 40.0}]),
        "deals": pd.DataFrame([{"date": d, "kind": "bulk", "symbol": "ACME", "client": "A FUND", "side": "buy", "quantity": 1000.0, "price": 50.0 * m, "value_cr": 20.0 * m}
                               for d, m in ((early, 1), (late, k))]),
        "insider_trades": pd.DataFrame([{"date": d, "symbol": "ACME", "person": "P", "person_category": "Director", "security_type": "Equity", "mode": "Market Purchase",
                                         "value": 1e7 * m, "pct_after": 1.0} for d, m in ((early, 1), (late, k))]),
        "announcements": pd.DataFrame([{"date": late, "symbol": "ACME", "company": "Acme Limited", "category": "Outcome of Board Meeting", "summary": "ACME approved its results", "attachment": None,
                                        "broadcast_at": pd.Timestamp(late)}]),
        "price_breaks": pd.DataFrame([{"symbol": "BETA", "date": late, "move_pct": -80.0}]),
    }
    tables["mf_schemes"] = pd.DataFrame([{"code": 1, "isin_growth": "INF1", "isin_reinvest": None, "fund": "A Nifty 50 ETF", "name": "A Nifty 50 ETF", "amc": "A Mutual Fund",
                                          "category": "Other ETF", "launched": "2011-06-01"}])
    lake.write_parquet(navs, "mf_nav", date_col="date")
    for name, df in tables.items():
        lake.write_table(df, name, refresh=False)
    lake.refresh_catalog()
    return lake


def _live(folder, k: float):
    """What the evening's own exports left beside them."""
    folder.mkdir()
    new = (TODAY - timedelta(days=1)).isoformat()
    docs = {"alerts.json": {"generated_at": "2026-12-24", "days": [new, "2026-11-20"], "alerts": [
                {"date": new, "symbol": "ACME", "kind": "price_move", "value": 5 * k, "text": f"rose {5 * k}%"}, {"date": new, "symbol": "ACME", "kind": "results_filed", "value": None, "text": "filed"},
                {"date": new, "symbol": "ACME", "kind": "something_new", "value": k, "text": "?"}, {"date": "2026-11-20", "symbol": "ACME", "kind": "big_deal", "value": 20.0, "text": "bought 2% today"}]},
            "rhp_evidence.json": {"as_of": "2026-11-29", "rules": {"losses": k}},
            "ipo_pipeline.json": {"generated": new, "issues": [{"company": "A", "flags": [{"id": "losses", "track_record": f"{k}"}]}]}}
    for name, doc in docs.items():
        (folder / name).write_text(json.dumps(doc), encoding="utf-8")
    return folder


@pytest.fixture(scope="module")
def worlds(tmp_path_factory):
    out = []
    for k in (1.0, 1.4):
        root = tmp_path_factory.mktemp("world")
        lake = _lake(root / "lake", k)
        delayed.write(lake, root / "out", _live(root / "live", k), now=NOW)
        out.append((lake, {p.name: json.loads(p.read_text(encoding="utf-8")) for p in (root / "out").iterdir()}, root / "out"))
    return out


def test_no_new_price_changes_any_file(worlds):
    (_, one, _), (_, two, _) = worlds
    assert set(one) == {*delayed.TWINS, delayed.PRICES} - {"rhp_evidence.json"}  # the study is from after the cut-off
    for name in one:
        for doc in (one[name], two[name]):
            assert delayed.old_enough(doc, NOW) and doc.pop("prices_to") == LIMIT.isoformat()
            doc.pop("generated_at", None)
        assert one[name] == two[name], f"{name} follows prices after {LIMIT}"


def test_the_made_up_prices_do_reach_the_files_when_nothing_is_held_back(worlds, tmp_path):
    from stocksense import charts, ipo_record, trading, valuation

    for export in (charts, ipo_record, trading, valuation):
        one, two = (export.write(lake, tmp_path / "x.json") for lake, _, _ in worlds)
        assert {**one, "generated_at": 0} != {**two, "generated_at": 0}


def test_an_etfs_nav_ends_with_its_prices(worlds):
    """The NAV of a day all but says what the ETF traded at."""
    for _, docs, _ in worlds:
        doc = docs["etfs.json"]
        (e,) = doc["etfs"]
        assert doc["nav_to"] == e["nav_date"] == e["gap"]["date"] == LIMIT.isoformat() and doc["weeks"][-1] <= LIMIT.isoformat()


def test_a_fall_after_the_cut_off_takes_nothing_from_the_older_chart(worlds, tmp_path):
    from stocksense import charts

    late = str(TODAY - timedelta(days=5))
    assert charts.write(worlds[0][0], tmp_path / "x.json")["starts"] == {"BETA": late}
    old = worlds[0][1]["charts.json"]
    assert "starts" not in old and old["symbols"]["BETA"]["d"][-1]


def test_a_share_is_quoted_as_it_stood_in_todays_shares(worlds):
    doc = worlds[1][1][delayed.PRICES]
    lake = worlds[1][0]
    acme = doc["stocks"]["ACME"]
    day, before = lake.query("select close from eod_adjusted where symbol = 'ACME' and date <= ? order by date desc limit 2", [LIMIT])["close"]
    assert acme["day"] == doc["as_of"] == LIMIT.isoformat()
    assert acme["price"] == round(day, 2) and acme["change_pct"] == round((day / before - 1) * 100, 2)
    assert acme["dividends"] == 4.0  # ₹8 before the split is ₹4 a share now; the ₹9 came later
    assert set(doc["indices"]) == {"NIFTY50", "INDIAVIX"}
    assert doc["shares_as_of"] == TODAY.isoformat()  # the split of 1 December is in these prices


def test_the_profit_behind_a_pe_is_what_had_been_filed(worlds):
    profits = worlds[0][1][delayed.PRICES]["profits"]
    assert profits["ACME"]["to"] == "2026-09-30" and profits["BETA"]["to"] == "2026-06-30"
    assert 20.0 in profits["ACME"]["shares"]  # 10 crore, doubled by the split since


def test_results_without_a_time_count_late(worlds):
    rows = pd.DataFrame({"symbol": ["A", "A", "B"], "period_end": pd.to_datetime(["2026-09-30"] * 3)})
    filed = pd.Series([pd.Timestamp("2026-11-05"), None, None])
    assert delayed._filed_by(rows, filed, datetime(2026, 11, 24)).tolist() == [True, True, False]  # with its other filing; not known
    assert delayed._filed_by(rows, filed, datetime(2026, 12, 20)).tolist() == [True, True, True]


def test_filings_stay_current(worlds):
    docs = worlds[0][1]
    events = docs["events.json"]["companies"]["ACME"]
    assert len(events["deals"]) == 1 and events["insiders"]["buys"] == 1 and events["announcements"][0]["at"] > LIMIT.isoformat()
    assert [a["kind"] for a in docs["alerts.json"]["alerts"]] == ["results_filed", "big_deal"]  # a kind nobody has classified waits
    assert docs["alerts.json"]["alerts"][1]["text"] == "bought 2% on 20 Nov"
    assert docs["ipo_pipeline.json"]["issues"][0]["flags"][0]["track_record"] is None


def test_a_dividends_share_of_the_price_ends_with_the_prices(worlds, tmp_path):
    from stocksense import dividends

    lake, docs, _ = worlds[0]
    acme = docs["dividends.json"]["companies"]["ACME"]
    assert acme["last_dividend"] == {"ex_date": "2026-12-10", "per_share": 9.0}  # rupees, as declared
    assert [d["ex_date"] for d in acme["large"]] == ["2026-08-03"]
    assert [d["ex_date"] for d in dividends.write(lake, tmp_path / "x.json")["companies"]["ACME"]["large"]] == ["2026-08-03", "2026-12-10"]


def test_a_lake_seen_up_to_a_day_is_read_only(worlds):
    old = worlds[0][0].up_to(LIMIT)
    assert str(old.query("select max(date) as d from eod_prices")["d"].iloc[0])[:10] == LIMIT.isoformat()
    for write in (lambda: old.write_table(pd.DataFrame({"a": [1]}), "x"), lambda: old.write_parquet(pd.DataFrame({"a": [1]}), "x", day=LIMIT),
                  old.refresh_catalog, lambda: old.execute("select 1")):
        with pytest.raises(PermissionError):
            write()


def test_the_published_bundle_holds_the_old_prices_only(worlds, tmp_path):
    folder = tmp_path / "data"
    folder.mkdir()
    for name in ("charts.json", "trading.json", "snapshot.json", "mf.json"):
        (folder / name).write_text('{"as_of": "2026-12-24"}', encoding="utf-8")
    (folder / "delayed").mkdir()
    for path in worlds[0][2].iterdir():
        (folder / "delayed" / path.name).write_bytes(path.read_bytes())
    data, manifest = published.pack(folder, delayed_prices=True)
    inside = set(zipfile.ZipFile(BytesIO(data)).namelist())
    assert "mf.json" in inside and "delayed/prices.json" in inside and not inside & set(delayed.PRICED)
    assert manifest["files"]["delayed/prices.json"] == LIMIT.isoformat()
    assert set(zipfile.ZipFile(BytesIO(published.pack(folder, delayed_prices=False)[0])).namelist()) == {"charts.json", "trading.json", "snapshot.json", "mf.json"}
    # a file under delayed/ whose prices are too new stops the upload
    (folder / "delayed" / "charts.json").write_text(json.dumps({"as_of": "2099-01-01", "prices_to": "2099-01-01"}), encoding="utf-8")
    with pytest.raises(ValueError, match="too new"):
        published.pack(folder, delayed_prices=True)


def test_the_daily_run_makes_them_only_when_switched_on(tmp_path, monkeypatch):
    from dataclasses import replace

    from stocksense.config import get_settings

    def names():
        return [s.name for s in engine_daily.default_steps(Lake(tmp_path), 10, TODAY)]

    assert "delayed_export" not in names()
    on = replace(get_settings(), delayed_prices=True, publish_data=True)
    monkeypatch.setattr(engine_daily, "get_settings", lambda: on)
    assert names()[-2:] == ["delayed_export", "data_publish"]
