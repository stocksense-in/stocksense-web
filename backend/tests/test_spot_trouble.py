"""Could you have seen it coming? (/spot-the-trouble): what was known on the day, the signs, the draw and the file the page reads."""
import json
import re
from types import SimpleNamespace

import pandas as pd
import pytest

from stocksense import spot_endings as se
from stocksense import spot_trouble as st
from stocksense import track_record as tr

DAY = pd.Timestamp("2015-06-30")
ENDS = pd.date_range(end="2015-03-31", periods=12, freq="QE")


def filings(symbol="AAA", ends=ENDS, group=False, **more) -> pd.DataFrame:
    """Twelve plain quarters, each filed 45 days after its end."""
    row = {"revenue": 100.0, "other_income": 1.0, "depreciation": 5.0, "finance_cost": 4.0, "profit_before_tax": 12.0, "net_profit": 8.0,
           "exceptional_items": 0.0, "pledged": 0.0, "extraordinary": 0.0, "corrections": "", "doubtful": "", "kind": "company", "company": "Plain Works Limited"} | more
    filed = ends + pd.Timedelta(days=45)
    return pd.DataFrame([{"symbol": symbol, "consolidated": group, "period_end": e, "filed": f, "version_filed": f, **row} for e, f in zip(ends, filed)])


def year(**more) -> dict:
    return {"sales": 400.0, "other": 4.0, "one_off": 0.0, "interest": 16.0, "depreciation": 20.0, "before_tax": 48.0, "net": 32.0} | more


# ── only what was known ─────────────────────────────────────────────────────

def test_a_result_counts_from_the_day_it_was_first_filed():
    rows = filings()
    rows.loc[rows.index[-1], ["filed", "version_filed"]] = pd.Timestamp("2015-07-01")  # a day too late
    assert len(st.known_on(rows, DAY)) == 11
    assert st.in_a_row(st.known_on(rows, DAY), DAY, 8) is None
    assert st.observe(rows, ["AAA"], DAY)["read"].tolist() == ["no March result"]
    rows.loc[rows.index[-1], ["filed", "version_filed"]] = DAY
    assert st.observe(rows, ["AAA"], DAY)["read"].tolist() == ["yes"]


def test_a_round_never_shows_figures_corrected_after_the_day():
    rows = filings()
    assert st.round_rows(rows, "AAA", DAY) is not None
    late = rows.copy()
    late.loc[late.index[3], "version_filed"] = pd.Timestamp("2016-01-05")  # first filed in time, but this version came later
    assert st.round_rows(late, "AAA", DAY) is None


def test_a_round_needs_a_full_table_that_adds_up():
    for column, value in (("corrections", "net_profit:3"), ("doubtful", "eps"), ("extraordinary", 2.0), ("exceptional_items", None), ("pledged", None)):
        rows = filings()
        rows[column] = rows[column].astype(object)
        rows.loc[rows.index[-1], column] = value
        assert st.round_rows(rows, "AAA", DAY) is None, column
    old = filings()
    old.loc[old.index[0], "exceptional_items"] = None  # three years back it may be missing, and the table says so
    assert st.round_rows(old, "AAA", DAY) is not None
    assert [y["one_off"] for y in st.table(old)["years"]] == [None, 0.0, 0.0]


def test_the_group_is_read_where_it_was_filed_for_every_quarter():
    both = pd.concat([filings(), filings(group=True, revenue=150.0)], ignore_index=True)
    assert st.in_a_row(both, DAY, 8)["revenue"].unique().tolist() == [150.0]
    short = both.drop(both.index[both["consolidated"]][-1])  # the group's last quarter is missing: the company alone, not a mix
    assert st.in_a_row(short, DAY, 8)["revenue"].unique().tolist() == [100.0]


def test_lenders_are_left_out():
    assert st.is_lender("bank", "X") and st.is_lender("company", "Example Finance Limited") and st.is_lender("company", "EXAMPLE HOUSING FINCORP LTD")
    assert not st.is_lender("company", "Plain Works Limited") and not st.is_lender("company", None)


# ── the signs ───────────────────────────────────────────────────────────────

@pytest.mark.parametrize("now, before, pledged, found", [
    ({}, {}, 0.0, []),
    ({"net": -0.1}, {}, 0.0, ["loss"]),
    ({"interest": 96.0}, {}, 0.0, []),                       # (48 + 96) / 96 is exactly 1.5
    ({"interest": 97.0}, {}, 0.0, ["interest"]),
    ({"before_tax": -21.0, "net": -21.0}, {}, 0.0, ["loss", "interest", "cash"]),
    ({"before_tax": -19.0, "interest": 0.0}, {}, 0.0, []),   # depreciation isn't paid in cash, and no interest is no sign
    ({"sales": 360.0}, {}, 0.0, ["sales"]),
    ({"sales": 361.0}, {}, 0.0, []),
    ({"other": 24.0}, {}, 0.0, ["oneoff"]),
    ({"one_off": 40.0}, {}, 0.0, ["interest", "oneoff"][1:]),
    ({"one_off": -200.0, "before_tax": -152.0, "net": -152.0}, {}, 0.0, ["loss"]),  # one bad write-off isn't weak interest cover
    ({}, {}, 49.9, []),
    ({}, {}, 50.0, ["pledge"]),
    ({}, {}, None, []),
])
def test_each_sign_at_its_line(now, before, pledged, found):
    assert st.signs(year(**now), year(**before), pledged) == found


def test_one_off_items_are_read_from_the_filing_only_when_they_add_up():
    doc = lambda **f: {"filing": {"companyName": "X"}, "detail": {"resultsData2": f}}  # noqa: E731
    good = st.extras(doc(re_pro_aft_int_bef_excep="1000", re_excepn_items_new="-300", re_pro_loss_bef_tax="700", re_per_encumber_shhd="60", re_per_unencumber_shhd="40"))
    assert (good["exceptional_items"], good["pledged"]) == (-3.0, 60.0)  # filed in lakh, held in crore
    assert st.extras(doc(re_pro_aft_int_bef_excep="1000", re_excepn_items_new="-300", re_pro_loss_bef_tax="900"))["exceptional_items"] is None
    assert st.extras(doc(re_pro_aft_int_bef_excep="1000", re_pro_loss_bef_tax="1000"))["exceptional_items"] == 0.0
    assert st.extras(doc(re_per_encumber_shhd="60", re_per_unencumber_shhd="60"))["pledged"] is None


# ── what followed ───────────────────────────────────────────────────────────

def prices(**ends: tuple[str, str]) -> tr.Prices:
    """₹10 a share from June 2015, each share trading until its day in the series named."""
    days = pd.bdate_range("2015-06-01", "2022-06-30")
    wide = pd.DataFrame({s: 10.0 for s in ends}, index=days)
    return tr.Prices(total=wide / 10, traded=wide, turnover=wide * 1e7, last_day=pd.Series({s: pd.Timestamp(d) for s, (d, _) in ends.items()}),
                     last_series=pd.Series({s: series for s, (_, series) in ends.items()}), index=pd.Series(1.0, index=days))


def test_trouble_is_an_official_event_never_a_merger_or_a_price():
    p = prices(CASE=("2022-06-30", "EQ"), GONE=("2018-01-05", "BZ"), MERGED=("2018-01-05", "EQ"), LATE=("2022-06-30", "EQ"), OLD=("2022-06-30", "EQ"))
    opened = {"CASE": (pd.Timestamp("2017-07-01"), None), "LATE": (pd.Timestamp("2020-07-01"), None), "OLD": (pd.Timestamp("2015-06-30"), None)}
    seen = pd.DataFrame({"symbol": ["CASE", "GONE", "MERGED", "LATE", "OLD"], "date": DAY})
    f = st.follow(seen, p, opened).set_index("symbol")
    assert f["trouble"].to_dict() == {"CASE": True, "GONE": True, "MERGED": False, "LATE": False, "OLD": False}
    assert f.at["LATE", "ever"] and f.at["OLD", "before"]
    assert (f.at["GONE", "became"], f.at["MERGED", "became"]) == (0.0, 1.0)


def test_rates_count_every_company_and_a_sign_must_clear_its_interval():
    rows = [{"symbol": f"S{i}", "date": DAY, "read": "yes", "signs": ["loss"] if i < 40 else [], "before": False, "trouble": i < 20, "became": 0.1 if i < 20 else 1.0}
            for i in range(200)]
    out = st.rates(pd.DataFrame(rows), ("loss", "sales"))
    loss, sales = out["signs"]
    assert (loss["with"]["times"], loss["with"]["trouble"], loss["without"]["trouble"], loss["goes_with_trouble"]) == (40, 20, 0, True)
    assert sales["with"]["times"] == 0
    assert out["all"] == {"times": 200, "companies": 200, "trouble": 20, "lost": 20, "doubled": 0, "middle": 1.0}
    assert sum(c["times"] for c in out["counts"]) == 200


# ── the draw ────────────────────────────────────────────────────────────────

def test_the_groups():
    row = lambda **k: SimpleNamespace(**({"trouble": False, "ever": False, "count": 0, "became": 1.0} | k))  # noqa: E731
    assert st.group_of(row(trouble=True, ever=True, count=3)) == "seen"
    assert st.group_of(row(trouble=True, ever=True)) == "unseen"
    assert st.group_of(row(trouble=True, ever=True, count=2)) is None
    assert st.group_of(row(count=3)) == "survived"
    assert st.group_of(row(count=3, became=0.9)) is None
    assert st.group_of(row(count=1, became=0.1)) == "ordinary"  # whatever the price did
    assert st.group_of(row(ever=True)) is None                  # trouble after the five years


def test_the_draw_is_the_hash_and_a_company_is_used_once(monkeypatch):
    symbols = [f"S{i}" for i in range(30)]
    kinds = {"seen": (True, 3), "survived": (False, 3), "ordinary": (False, 0)}
    c = pd.DataFrame([{"symbol": s, "date": d, "group": g, "trouble": kinds[g][0], "ever": kinds[g][0], "count": kinds[g][1], "became": 1.0} for s, g in zip(symbols, ["seen", "ordinary", "survived"] * 10) for d in st.DAYS])
    c["draw"] = [st.draw(s, d) for s, d in zip(c["symbol"], c["date"])]
    c = c.sort_values("draw")
    monkeypatch.setattr(st, "round_rows", lambda results, symbol, day: None if symbol == "S0" else symbol)
    monkeypatch.setattr(st, "table_signs", lambda symbol: ["loss"] * int(c.loc[c["symbol"] == symbol, "count"].iloc[0]))
    first = c[(c["group"] == "seen") & (c["symbol"] != "S0")]["symbol"].drop_duplicates().tolist()
    out = st.choose(c, None)
    assert out["group"].value_counts().to_dict() == {"seen": 4, "ordinary": 3, "survived": 3}  # "unseen" has none: it isn't filled from elsewhere
    assert sorted(out[out["group"] == "seen"]["symbol"]) == sorted(first[:4]) and out["symbol"].is_unique
    again = st.choose(c, None, {first[0]})
    assert sorted(again[again["group"] == "seen"]["symbol"]) == sorted(first[1:5])
    assert list(out["draw"].str[::-1]) == sorted(out["draw"].str[::-1])


def test_a_rounds_signs_are_those_of_the_table_it_shows():
    """The group filed eight good quarters, the company alone twelve bad ones: the study reads the first, the reader sees the second."""
    both = pd.concat([filings(ends=ENDS[-8:], group=True), filings(profit_before_tax=-9.0, net_profit=-9.0)], ignore_index=True)
    seen = st.observe(both, ["AAA"], DAY)
    assert seen["signs"].tolist() == [[]]
    assert st.table_signs(st.round_rows(both, "AAA", DAY)) == ["loss", "interest", "cash"]
    c = seen.assign(group="ordinary", draw="1", trouble=False, ever=False, became=1.0)
    assert st.choose(c, both).empty  # not an ordinary company in the figures shown, so not a round
    assert len(st.choose(c, filings())) == 1


# ── the endings, and the file as it is published ────────────────────────────

DOC = json.loads(st.OUTPUT.read_text(encoding="utf-8"))
ROUNDS = DOC["rounds"]


def test_every_event_is_dated_and_sourced():
    assert set(se.ENDINGS) == {s for s in se.ENDINGS if se.ENDINGS[s]["name"] and se.ENDINGS[s]["does"] and se.ENDINGS[s]["after"]}
    for s, end in se.ENDINGS.items():
        assert [e["date"] for e in end["events"]] == sorted(e["date"] for e in end["events"]), s
        for e in end["events"]:
            assert re.fullmatch(r"20\d\d-\d\d-\d\d", e["date"]) and e["source"] and (e["url"] is None or e["url"].startswith("https://")), s


def test_nothing_accuses_anyone_or_tips_a_share():
    words = " ".join(json.dumps(e, ensure_ascii=False) for e in se.ENDINGS.values()).lower()
    for bad in ("fraud", "scam", "siphon", "cheat", "wilful", "mr.", "ms.", "crook", "fake", "you should buy", "recommend"):
        assert bad not in words, bad


def test_the_file_is_what_the_rule_gives():
    groups = pd.Series([r["reveal"]["group"] for r in ROUNDS]).value_counts().to_dict()
    assert groups == st.GROUPS
    assert len({r["reveal"]["name"] for r in ROUNDS}) == len(ROUNDS) == 13
    for r in ROUNDS:
        assert r["filed"] <= r["date"] and r["years"][-1]["to"] < r["date"]
        assert all(y["to"] > r["date"] for y in r["reveal"]["years_after"])
        now, before = r["years"][-1], r["years"][-2]
        assert st.signs(now, before, now["pledged"]) == r["signs"], r["reveal"]["name"]
        n = len(r["signs"])
        assert {"seen": n >= 3, "unseen": n == 0, "survived": n >= 3, "ordinary": n <= 1}[r["reveal"]["group"]]
        if r["reveal"]["group"] in ("seen", "unseen"):
            assert r["reveal"]["events"] and r["reveal"]["symbol"] is None


def test_the_file_has_the_endings_as_they_are_written():
    by_name = {e["name"]: e for e in se.ENDINGS.values()}
    for r in ROUNDS:
        end, shown = by_name[r["reveal"]["name"]], r["reveal"]
        assert (r["does"], shown["then"], shown["events"], shown["after"]) == (end["does"], end["then"], end["events"], end["after"]), "run spot-export again"


def test_the_reader_is_told_nothing_that_gives_the_company_away():
    for r in ROUNDS:
        shown = json.dumps({k: v for k, v in r.items() if k != "reveal"}, ensure_ascii=False).lower()
        for word in re.findall(r"[a-z]{4,}", f"{r['reveal']['name']} {r['reveal']['then'] or ''}".lower()):
            assert word not in shown, (r["reveal"]["name"], word)


def test_no_price_is_newer_than_five_years_after_the_day():
    """Decision 47's 30-day switch leaves this file alone because of this."""
    for r in ROUNDS:
        m = r["reveal"]["money"]
        end = pd.Timestamp(r["date"]) + pd.DateOffset(years=5, days=7)
        assert pd.Timestamp(m["to"]) <= end and max(d for d, _, _ in m["path"]) == m["to"] <= "2020-07-07"
