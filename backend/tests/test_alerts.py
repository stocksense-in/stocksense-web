from datetime import date

import pandas as pd

from stocksense import alerts

DAYS = pd.bdate_range("2023-01-02", "2023-01-27")


def prices(symbol="ADANIENT", last_close=2677.0, last_volume=14_764_368):
    rows = [{"date": d.date(), "symbol": symbol, "close": 3300.0, "volume": 1_500_000} for d in DAYS[:-1]]
    rows.append({"date": DAYS[-1].date(), "symbol": symbol, "close": last_close, "volume": last_volume})
    return pd.DataFrame(rows)


NIFTY = pd.Series(18000.0, index=DAYS)
NIFTY.iloc[-1] = 17604.0
DAY = date(2023, 1, 27)


def test_big_fall_on_heavy_volume():
    found = alerts.price_and_volume(prices(), NIFTY, DAY)
    kinds = {a["kind"]: a for a in found}
    assert kinds["price_move"]["value"] == round(100 * (2677 / 3300 - 1), 2)
    assert "fell 18.9% on 27 Jan (NIFTY 50 -2.2%)" in kinds["price_move"]["text"]
    assert kinds["unusual_volume"]["value"] > 9


def test_quiet_day_no_alerts():
    assert alerts.price_and_volume(prices(last_close=3320.0, last_volume=1_600_000), NIFTY, DAY) == []


def test_results_orders_stakes_pledges():
    results = pd.DataFrame([{"symbol": "TCS", "period_end": date(2026, 9, 30), "filed_at": "08-Oct-2026 22:07:30"},
                            {"symbol": "TCS", "period_end": date(2026, 9, 30), "filed_at": "08-Oct-2026 22:07:33"}])
    assert [a["kind"] for a in alerts.results_filed(results, date(2026, 10, 8))] == ["results_filed"]
    ann = pd.DataFrame([{"date": date(2026, 10, 8), "symbol": "LT", "category": "Bagging/Receiving of orders/contracts",
                         "summary": "Order worth Rs 5,000 crore"},
                        {"date": date(2026, 10, 8), "symbol": "LT", "category": "Press Release", "summary": "x"}])
    assert [a["symbol"] for a in alerts.large_orders(ann, date(2026, 10, 8))] == ["LT"]
    sh = pd.DataFrame([{"symbol": "X", "quarter_end": date(2026, 6, 30), "promoter_pct": 60.0, "submitted": date(2026, 7, 20)},
                       {"symbol": "X", "quarter_end": date(2026, 9, 30), "promoter_pct": 57.5, "submitted": date(2026, 10, 19)}])
    stake = alerts.promoter_stake(sh, date(2026, 10, 19))
    assert stake[0]["value"] == -2.5 and "cut their stake" in stake[0]["text"]
    pl = pd.DataFrame([{"symbol": "X", "fetched": date(2026, 11, 26), "pledged_pct_of_promoter": 12.0},
                       {"symbol": "X", "fetched": date(2026, 12, 3), "pledged_pct_of_promoter": 15.5}])
    assert alerts.pledge_change(pl, date(2026, 12, 3))[0]["value"] == 3.5


def test_pledge_change_from_a_pattern_filed_today():
    sh = pd.DataFrame([
        {"symbol": "PAKKA", "quarter_end": date(2026, 6, 30), "submitted": date(2026, 7, 15), "promoter_pct": 43.8,
         "promoter_encumbered_pct": 8.9},
        {"symbol": "PAKKA", "quarter_end": date(2026, 9, 30), "submitted": date(2026, 10, 17), "promoter_pct": 43.8,
         "promoter_encumbered_pct": 82.8},
        {"symbol": "STEADY", "quarter_end": date(2026, 6, 30), "submitted": date(2026, 7, 10), "promoter_pct": 50.0,
         "promoter_encumbered_pct": 10.0},
        {"symbol": "STEADY", "quarter_end": date(2026, 9, 30), "submitted": date(2026, 10, 17), "promoter_pct": 50.0,
         "promoter_encumbered_pct": 11.0},
    ])
    out = alerts.pattern_pledge_change(sh, date(2026, 10, 17))
    assert [a["symbol"] for a in out] == ["PAKKA"] and round(out[0]["value"], 1) == 73.9
    assert "82.8% of their stake at the end of Sep 2026" in out[0]["text"]
    assert out[0]["text"].endswith("(shareholding pattern filed on 17 Oct 2026).")
    assert alerts.pattern_pledge_change(sh, date(2026, 10, 18)) == []
    assert alerts.pattern_pledge_change(sh.drop(columns="promoter_encumbered_pct"), date(2026, 10, 17)) == []


def test_a_pattern_filed_between_quarters_gives_its_own_date():
    sh = pd.DataFrame([
        {"symbol": "PAKKA", "quarter_end": date(2026, 9, 30), "submitted": date(2026, 10, 17), "promoter_pct": 43.8,
         "promoter_encumbered_pct": 10.0},
        {"symbol": "PAKKA", "quarter_end": date(2026, 12, 4), "submitted": date(2026, 12, 9), "promoter_pct": 43.8,
         "promoter_encumbered_pct": 4.0},
    ])
    text = alerts.pattern_pledge_change(sh, date(2026, 12, 9))[0]["text"]
    assert "4.0% of their stake on 4 Dec 2026, 6.0 points less than in the filing before" in text


def test_export_covers_recent_sessions_newest_first(tmp_path, monkeypatch):
    import json
    days = [date(2026, 11, 24), date(2026, 11, 25), date(2026, 11, 26)]
    monkeypatch.setattr(alerts, "sessions", lambda lake, count, today=None: days[-count:])
    monkeypatch.setattr(alerts, "for_day", lambda lake, day, symbols=None, prices_too=True: [alerts._alert(day, "TCS", "price_move", 5.5, f"moved on {day}")])
    out = tmp_path / "alerts.json"
    doc = alerts.write(object(), output=out, count=2)
    assert doc["days"] == ["2026-11-26", "2026-11-25"]
    assert [a["date"] for a in doc["alerts"]] == ["2026-11-26", "2026-11-25"]
    assert json.loads(out.read_text(encoding="utf-8"))["alerts"][0]["text"] == "moved on 2026-11-26"


def test_export_leaves_price_alerts_out_of_older_sessions(tmp_path, monkeypatch):
    days = [date(2026, 11, d) for d in range(2, 2 + alerts.PRICE_SESSIONS + 3)]
    asked = {}
    monkeypatch.setattr(alerts, "sessions", lambda lake, count, today=None: days[-count:])
    monkeypatch.setattr(alerts, "for_day", lambda lake, day, symbols=None, prices_too=True: asked.update({day: prices_too}) or [])
    assert len(alerts.recent(object())["days"]) == len(days)
    assert [asked[d] for d in days] == [False] * 3 + [True] * alerts.PRICE_SESSIONS


def test_big_deals_one_line_per_company():
    day = date(2026, 11, 27)
    deals = pd.DataFrame([
        {"date": day, "kind": "bulk", "symbol": "IGIL", "client": "OLD BRIDGE MUTUAL FUND", "side": "buy",
         "quantity": 2400000.0, "price": 417.0, "value_cr": 100.08},
        {"date": day, "kind": "block", "symbol": "IGIL", "client": "OLD BRIDGE MUTUAL FUND", "side": "buy",
         "quantity": 2400000.0, "price": 417.0, "value_cr": 100.08},  # same trade, both files
        {"date": day, "kind": "block", "symbol": "IGIL", "client": "BCP ASIA II TOPCO PTE. LTD.", "side": "sell",
         "quantity": 3358000.0, "price": 417.0, "value_cr": 140.03},
        {"date": day, "kind": "bulk", "symbol": "AKG", "client": "SHRI MUKTA SHARES", "side": "buy",
         "quantity": 167495.0, "price": 8.3, "value_cr": 0.14},  # too small to alert
    ])
    got = alerts.big_deals(deals, day)
    assert len(got) == 1 and got[0]["symbol"] == "IGIL" and got[0]["value"] == -140.03
    assert got[0]["text"].startswith("BCP Asia II Topco Pte. Ltd. sold ₹140 cr of IGIL in a block deal (33.6 lakh shares at ₹417.00)")
    assert got[0]["text"].endswith("; 1 other deal that day.")
    assert alerts.big_deals(deals, date(2026, 11, 26)) == []


def test_client_names_and_share_counts_read_naturally():
    assert alerts.client_name("OLD BRIDGE MUTUAL FUND") == "Old Bridge Mutual Fund"
    assert alerts.client_name("THAKKAR NILESHKUMAR FARSHURAM HUF") == "Thakkar Nileshkumar Farshuram HUF"
    assert alerts.client_name("GOLDMAN SACHS (SINGAPORE) PTE") == "Goldman Sachs (Singapore) Pte"
    assert alerts.client_name("QE SECURITIES LLP") == "QE Securities LLP"
    assert alerts.client_name("BANK OF INDIA") == "Bank of India"
    assert alerts.shares(2400000) == "24 lakh" and alerts.shares(12_500_000) == "1.2 crore"
    assert alerts.shares(15000) == "15,000"
