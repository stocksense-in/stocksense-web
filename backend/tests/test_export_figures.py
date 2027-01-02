"""The exports were made faster (docs/decisions.md 70) without changing a figure. The file they are held to was written by the code before that; since then only its dividends changed, to one share of today (decision 97)."""

import json
from datetime import date

import export_world
import pandas as pd
import pytest

from stocksense.lake import Lake


def differences(now, then, at="") -> list[str]:
    if type(now) is not type(then):
        return [f"{at}: {now!r}, was {then!r}"]
    if isinstance(now, dict):
        order = [] if list(now) == list(then) else [f"{at}: keys {list(now)}, were {list(then)}"]
        return order + [d for k in now if k in then for d in differences(now[k], then[k], f"{at}.{k}")]
    if isinstance(now, list):
        size = [] if len(now) == len(then) else [f"{at}: {len(now)} long, was {len(then)}"]
        return size + [d for i, (a, b) in enumerate(zip(now, then)) for d in differences(a, b, f"{at}[{i}]")]
    return [] if now == then else [f"{at}: {now!r}, was {then!r}"]


@pytest.fixture(scope="module")
def then():
    return json.loads(export_world.EXPECTED.read_text(encoding="utf-8"))


def test_every_figure_is_what_it_was(then):
    assert differences(export_world.figures(), then)[:20] == []


def test_the_made_up_market_reaches_the_awkward_cases(then):
    companies, profits = then["financials"]["companies"], then["earnings"]
    notes = " ".join(n for c in companies.values() for view in c["notes"].values() for n in view)
    assert "the whole year up to then" in notes and "we can’t tell whether it is right" in notes and "files as exceptional" in notes
    assert any(c["margin_history"] for c in companies.values()) and any(c["margin_history"] is None for c in companies.values())
    assert any(r["excess_5d_pct"] is None for c in companies.values() for r in c["reactions"]) and any(r["excess_5d_pct"] for c in companies.values() for r in c["reactions"])
    assert any(e.get("demerged") for e in profits.values()) and any(e.get("growth", {}).get("fault") for e in profits.values())
    assert then["counts"] and then["trading"]["study"]["groups"][0]["periods"]["1y"]["cases"] > 100


@pytest.fixture
def lake(tmp_path):
    lake = Lake(tmp_path / "lake")
    days = [date(2026, 11, d) for d in (20, 24, 27)]
    lake.write_table(pd.DataFrame({"date": days, "symbol": "ACME", "close": [1.0, 2.0, 3.0]}), "eod_prices", refresh=False)
    lake.write_table(pd.DataFrame({"date": days, "close": [10.0, 20.0, 30.0]}), "index_prices", refresh=False)
    lake.write_table(pd.DataFrame({"symbol": ["ACME"], "kind": ["split"]}), "corporate_actions", refresh=False)
    lake.refresh_catalog()
    lake.execute("create view newest_close as select max(close) as close from eod_prices")
    lake.execute("create view twice_the_newest as select 2 * close as close from newest_close")
    return lake


def test_a_lake_seen_up_to_a_day_cuts_what_a_query_reads_by_any_name(lake):
    old = lake.up_to(date(2026, 11, 24))
    assert old.query("select max(close) as c from EOD_Prices")["c"][0] == 2.0
    assert old.query("select c.symbol, p.close from corporate_actions c join (select max(close) as close from index_prices) p on true")["close"][0] == 20.0
    # through views made of a price table, which are no price tables by name
    assert old.query("select close from newest_close")["close"][0] == 2.0
    assert old.query("select close from twice_the_newest")["close"][0] == 4.0
    with old.connect() as con:  # a connection for any statement cuts them all
        assert con.execute("select close from twice_the_newest").fetchone()[0] == 4.0
        assert con.execute("select max(close) from index_prices").fetchone()[0] == 20.0


def test_one_query_for_several_days_gives_each_its_own_answer(lake):
    sql = "select close from eod_prices where date >= ? order by date"
    days = [[date(2026, 11, 27)], [date(2026, 11, 20)], [date(2026, 12, 1)]]
    assert [f["close"].tolist() for f in lake.query_each(sql, days)] == [[3.0], [1.0, 2.0, 3.0], []]
    assert [f["close"].tolist() for f in lake.up_to(date(2026, 11, 24)).query_each(sql, days)] == [[], [1.0, 2.0], []]
