"""The same data gives the same files whatever order its rows come in: the lake returns ties in no fixed order, and a page that
changes with no reason hides the changes that have one."""

import functools
import itertools
import json
import operator
from datetime import date
from fractions import Fraction

import pandas as pd
import pytest
import test_delayed as world

from stocksense import alerts, concall_summary, concalls, delayed, dividends, earnings, events, ipo_record, mf_peers, themes
from stocksense.exact import exact, half_up, total
from stocksense.jobs import event_study
from stocksense.lake import Lake

TODAY = date(2026, 12, 1)


def shuffles(df: pd.DataFrame, times: int = 12):
    """The rows as they are, backwards, and in other orders."""
    yield df
    yield df.iloc[::-1].reset_index(drop=True)
    for seed in range(times):
        yield df.sample(frac=1, random_state=seed).reset_index(drop=True)


def one_answer(found) -> dict:
    answers = {json.dumps(f, ensure_ascii=False) for f in found}  # text, so that the order of keys counts too
    assert len(answers) == 1, answers
    return json.loads(answers.pop())


# ── sums and rounding ───────────────────────────────────────────────────────

def test_a_sum_is_the_same_in_any_order_and_a_half_goes_up():
    paid = [0.05, 0.05, 0.05, 0.035]  # IRB, 2026
    assert {round(functools.reduce(operator.add, p), 2) for p in itertools.permutations(paid)} == {0.18, 0.19}
    assert {half_up(total(p)) for p in itertools.permutations(paid)} == {0.19}
    assert total([0.1, None, float("nan"), 0.2]) == Fraction(3, 10) and total([]) == 0


def test_figures_are_rounded_as_they_are_written():
    assert [half_up(v) for v in (0.125, 2.675, 1.005, -0.125, 0.1249, 7.0, 1e-7)] == [0.13, 2.68, 1.01, -0.13, 0.12, 7.0, 0.0]
    assert half_up(None) is None and half_up(float("nan")) is None and half_up(0.12345, 4) == 0.1235
    assert exact(0.07) == Fraction(7, 100)


# ── a company's events ──────────────────────────────────────────────────────

def trade(person, value, day=date(2026, 11, 30), mode="Market Sale", pct=1.0, role="Promoters"):
    return {"symbol": "ACME", "person": person, "person_category": role, "mode": mode, "value": value, "pct_after": pct, "date": day}


def test_the_largest_trades_of_a_day_are_the_ones_listed():
    rows = [trade(f"Holder {n}", 1e7 * n) for n in range(1, 9)] + [trade("Twin", 8e7, mode="Market Purchase"), trade("Twin", 8e7, pct=2.0), trade("Twin", 8e7),
                                                                 trade("No Value", None), trade("Older", 9e9, date(2026, 11, 2))]
    acme = one_answer(events.insider_trades(df)[0] for df in shuffles(pd.DataFrame(rows)))["ACME"]
    assert [(t["person"], t["side"], t["value_cr"], t["pct_after"]) for t in acme["trades"]] == [
        ("Twin", "buy", 8.0, 1.0), ("Holder 8", "sell", 8.0, 1.0), ("Twin", "sell", 8.0, 2.0), ("Twin", "sell", 8.0, 1.0), ("Holder 7", "sell", 7.0, 1.0), ("Holder 6", "sell", 6.0, 1.0)]
    only = one_answer(events.insider_trades(df)[0] for df in shuffles(pd.DataFrame([trade("No Value", None), trade("Older", 9e9, date(2026, 11, 2))])))
    assert [t["person"] for t in only["ACME"]["trades"]] == ["No Value", "Older"]  # the day still comes first


def test_what_insiders_traded_adds_up_the_same():
    rows = [trade("A", v) for v in (700_000.1, 500_000.2, 500_000.3, 149_999.4)]
    assert one_answer(events.insider_trades(df)[0] for df in shuffles(pd.DataFrame(rows)))["ACME"]["sold_cr"] == 0.19  # ₹18.5 lakh


def test_announcements_of_the_same_minute_have_one_order():
    def notice(category, summary, link, at="2026-11-20 16:18"):
        return {"symbol": "ACME", "category": category, "summary": summary, "broadcast_at": pd.Timestamp(at), "attachment": link}

    rows = [notice("Dividend", "Interim dividend of Rs 7.5", "a.pdf"), notice("Outcome of Board Meeting", "Results approved", "b.pdf"), notice("Outcome of Board Meeting", "Results approved", "c.pdf"),
            notice("Resignation of Statutory Auditor", "The auditor resigned", "d.pdf"), notice("Press Release", "One filing in two categories", "e.pdf"),
            notice("Credit Rating", "One filing in two categories", "f.pdf"), notice("Credit Rating", "Rating kept", None)]
    rows += [notice("Press Release", f"Release {n:02d}", f"{n}.pdf", "2026-11-19 09:00") for n in range(30)]  # more than a page lists
    acme = one_answer(events.announcements(df, TODAY) for df in shuffles(pd.DataFrame(rows)))["ACME"]
    assert [(a["group"], a["link"]) for a in acme["items"][:5]] == [("warning", "d.pdf"), ("results", "b.pdf"), ("capital", "a.pdf"), ("rating", "f.pdf"), ("rating", None)]
    assert acme["items"][5]["title"] == "Release 00"


def test_deals_and_the_alert_about_the_largest():
    rows = [{"date": TODAY, "kind": kind, "symbol": "ACME", "client": client, "side": side, "quantity": quantity, "price": 100.0, "value_cr": 20.0}
            for client in ("B FUND", "A FUND") for side in ("sell", "buy") for kind in ("bulk", "block") for quantity in (2e6, 2.1e6)]
    acme = one_answer(events.deals_by_company(df)[0] for df in shuffles(pd.DataFrame(rows)))["ACME"]
    assert [(d["client"], d["side"], d["kind"], d["quantity"]) for d in acme[:3]] == [("A Fund", "buy", "block", 2_000_000), ("A Fund", "buy", "block", 2_100_000), ("B Fund", "buy", "block", 2_000_000)]
    [alert] = one_answer(alerts.big_deals(df, TODAY) for df in shuffles(pd.DataFrame(rows)))
    assert alert["text"].startswith("A Fund bought")


def test_orders_are_told_in_the_order_they_came():
    rows = [{"date": TODAY, "symbol": "ACME", "category": "Bagging/Receiving of orders/contracts", "summary": s, "broadcast_at": pd.Timestamp(f"2026-12-01 {at}")}
            for s, at in (("Third", "17:00"), ("Second", "12:00"), ("First", "12:00"))]
    got = one_answer(alerts.large_orders(df, TODAY) for df in shuffles(pd.DataFrame(rows)))
    assert [a["text"].split(": ")[1] for a in got] == ["First", "Second", "Third"]


# ── dividends ───────────────────────────────────────────────────────────────

def action(kind, day, subject, dividend=None, multiplier=None, symbol="ACME"):
    return {"symbol": symbol, "series": "EQ", "ex_date": day, "kind": kind, "dividend": dividend, "multiplier": multiplier, "subject": subject}


def test_a_years_dividends_are_the_same_in_any_order():
    irb = [action("dividend", date(2026, m, 5), f"Dividend {v}", v) for m, v in ((2, 0.07), (5, 0.05), (8, 0.05), (11, 0.05))]
    irb.append(action("bonus", date(2026, 4, 1), "Bonus 1:1", multiplier=2.0))
    acme = one_answer(dividends.build(df, TODAY) for df in shuffles(pd.DataFrame(irb)))["companies"]["ACME"]
    assert acme["ttm_per_share"] == 0.19  # 0.07 / 2 + 3 × 0.05 = ₹0.185


def test_two_things_on_one_ex_date():
    rows = [action("dividend", date(2026, 7, 10), "Dividend - Rs 5 Per Share", 5.0), action("dividend", date(2026, 7, 10), "Special Dividend - Rs 2 Per Share", 2.0),
            action("bonus", date(2023, 3, 2), "Bonus 1:1", multiplier=2.0), action("split", date(2023, 3, 2), "Split", multiplier=2.0)]
    acme = one_answer(dividends.build(df, TODAY) for df in shuffles(pd.DataFrame(rows)))["companies"]["ACME"]
    assert acme["last_dividend"] == {"ex_date": "2026-07-10", "per_share": 7.0}  # NESTLEIND, July 2026: both were paid
    assert [a["kind"] for a in acme["capital_actions"]] == ["split", "bonus"]


def test_a_split_and_a_bonus_of_one_day_can_each_be_the_one_missed():
    acts = pd.DataFrame([("bonus", date(2026, 7, 1), 4.0), ("split", date(2026, 7, 1), 5.0), ("bonus", date(2026, 10, 1), 2.0)], columns=["kind", "when", "multiplier"])
    assert one_answer(earnings._missed(df) for df in shuffles(acts)) == [2.0, 8.0, 10.0, 40.0]
    assert earnings._missed(acts[2:]) == [2.0]


def test_new_listings_of_one_day_have_one_order():
    issues = pd.DataFrame([{"symbol": s, "company": f"{s} Limited", "board": "mainboard", "opens": pd.Timestamp("2026-06-02"), "closes": pd.Timestamp("2026-06-04"),
                            "listing": pd.Timestamp("2026-06-10"), "price_low": 38.0, "price_high": 40.0, "issue_price": 40.0} for s in ("CC", "AA", "BB")])
    spans = pd.DataFrame([{"traded_symbol": s, "symbol": s, "isin": isin, "first": pd.Timestamp("2026-06-10"), "last": pd.Timestamp("2026-11-27"), "series": "EQ"}
                          for s in ("BB", "AA", "CC") for isin in ("INE1", "INE2")])
    found = one_answer(ipo_record.first_trades(a, b)[0].to_dict("list")["listed_as"] for a, b in zip(shuffles(issues), shuffles(spans)))
    assert found == ["AA", "BB", "CC"]


def test_of_two_plans_that_grew_alike_the_longer_record_stands_for_a_closed_fund():
    weeks = pd.DataFrame({c: [10.0 + n / 10 for n in range(80)] for c in (1, 2, 3)}, index=pd.date_range("2022-01-07", periods=80, freq="W-FRI"))
    weeks.loc[weeks.index[:10], [1, 3]] = None  # the same NAVs, but these two began later
    family = pd.DataFrame({"code": [1, 2, 3], "isin_reinvest": None})
    assert one_answer(mf_peers.direct_growth(df, weeks[df["code"]]) for df in shuffles(family)) == 2


def test_of_one_days_filings_on_a_theme_the_last_one_is_quoted():
    order = "Bharat Electronics Limited has received an order for supply of defence radars worth Rs {} crore from the Ministry of Defence"
    rows = [{"symbol": "BEL", "company": "Bharat Electronics Limited", "category": "Press Release", "summary": order.format(n), "attachment": f"{n}.pdf", "date": pd.Timestamp("2026-10-29"),
             "broadcast_at": pd.Timestamp(f"2026-10-29 {at}")} for n, at in ((830, "13:24"), (589, "21:16"), (212, "21:16"))]
    stocks = {"BEL": {"name": "Bharat Electronics Limited", "industry": "Aerospace & Defense"}}
    found = one_answer([[e.quote for e in themes.from_announcements(df, stocks)[("defence", "BEL")].evidence] for df in shuffles(pd.DataFrame(rows))])
    assert len(found) == 1 and "212" in found[0]


# ── from the lake ───────────────────────────────────────────────────────────

def test_the_news_under_a_past_event(tmp_path):
    rows = pd.DataFrame([{"event_id": n, "date": date(2026, 3, 2 + n % 3), "actor1": "IRAN", "actor2": "ISRAEL", "actor1_country": "IRN", "actor2_country": "ISR", "place": f"Place {n}",
                          "country": "IR", "root": "19", "quad": 4, "articles": 10, "mentions": 20 if n % 4 else 30, "url": f"https://news.example/{n // 2}"} for n in range(80)])
    rows.loc[rows["event_id"] == 0, "actor2"] = ""
    found = []
    for n, df in enumerate(shuffles(rows, 4)):
        lake = Lake(tmp_path / str(n)).ensure()
        lake.write_table(df, "gdelt_events")
        found.append(event_study.evidence(lake, "conflict", ["2026-03-02"]))
    [news] = one_answer(found)
    assert [e["url"][-2:] for e in news] == ["/6", "12", "18"]  # the most mentioned that name both sides, from the first day


def test_of_two_transcripts_of_one_day_the_fuller_is_read(tmp_path, monkeypatch):
    rows = pd.DataFrame([{"symbol": "ACME", "filed": day, "file": f"{day}/ACME_{n}.pages.json.gz", "seq_id": str(n), "words": words, "is_call": True, "attachment": f"{n}.pdf"}
                         for day, n, words in ((date(2026, 4, 28), 1, 8556), (date(2026, 4, 28), 2, 1742), (date(2026, 1, 20), 3, 9000))])
    monkeypatch.setattr("stocksense.jobs.ingest_transcripts.load_pages", lambda path: ["A page of the call."])
    found = []
    for n, df in enumerate(shuffles(rows, 3)):
        lake = Lake(tmp_path / str(n)).ensure()
        lake.write_table(df, "transcripts")
        found.append([concall_summary.latest_calls(lake), {k: v for k, v in concalls.call(lake, "ACME").items() if k in ("source", "previous_filed")}])
    assert one_answer(found) == [[["ACME", "2026-04-28/ACME_1.pages.json.gz"]], {"source": "1.pdf", "previous_filed": "2026-01-20"}]


@pytest.fixture(scope="module")
def two_worlds(tmp_path_factory):
    """tests/test_delayed.py's market, and the same with the rows of every table mixed."""
    root = tmp_path_factory.mktemp("steady")
    for name in ("one", "two"):
        lake = world._lake(root / name / "lake", 1.0)
        if name == "two":
            for n, file in enumerate(sorted(lake.clean.rglob("*.parquet"))):
                pd.read_parquet(file).sample(frac=1, random_state=n).to_parquet(file, index=False)
        delayed.write(lake, root / name / "out", world._live(root / name / "live", 1.0), now=world.NOW)
    return root


def test_every_file_with_prices_is_the_same_from_mixed_rows(two_worlds):
    one, two = two_worlds / "one" / "out", two_worlds / "two" / "out"
    names = sorted(p.name for p in one.iterdir())
    assert names == sorted(p.name for p in two.iterdir()) and len(names) > 10
    for name in names:
        a, b = (json.loads((folder / name).read_text(encoding="utf-8")) for folder in (one, two))
        for doc in (a, b):
            doc.pop("generated_at", None)
        assert json.dumps(a) == json.dumps(b), name
