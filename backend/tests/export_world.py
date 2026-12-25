"""
A made-up market for tests/test_export_figures.py: six companies with everything that makes filings awkward (two bases, gaps,
blanks, a bank, a lender, an insurer, excise, exceptional items, a filing out of line, a half year filed as a quarter, a split,
a bonus, a demerger). Python's own random numbers, because those stay the same from version to version.

    python tests/export_world.py     writes tests/fixtures/export_figures.json from the code as it is

The file in the repository was written by the code before it was made faster (docs/decisions.md 70). Write it again only when a
figure is meant to change.
"""

import json
import random
from datetime import date, datetime, timedelta
from pathlib import Path

import pandas as pd

EXPECTED = Path(__file__).parent / "fixtures" / "export_figures.json"
TODAY = date(2026, 12, 1)
ENDS = [d.date() for d in pd.date_range("2016-06-30", "2026-09-30", freq="QE")]
DAYS = [d.date() for d in pd.bdate_range("2018-01-01", "2026-11-27")]
KINDS = {"ACME": "company", "BETA": "company", "CROWN": "bank", "DELTA": "finance", "EPSILON": "insurance", "FUMES": "company"}


def results() -> pd.DataFrame:
    r = random.Random(70)
    rows = []
    for n, (symbol, kind) in enumerate(KINDS.items()):
        size = 100.0 * (n + 1)
        for consolidated in (False, True):
            if symbol == "BETA" and not consolidated:
                continue
            for i, end in enumerate(ENDS):
                if r.random() < 0.03 or (symbol == "EPSILON" and i < 25):  # never filed, or listed late
                    continue
                new = end >= date(2025, 3, 31)
                revenue = size * (1 + i / 30) * r.uniform(0.9, 1.1) * (1.3 if consolidated else 1)
                item = round(r.uniform(-20, 10), 2) if r.random() < 0.15 else 0.0
                before_tax = revenue * r.uniform(-0.02, 0.2) + item
                tax, excise = max(before_tax, 0) * 0.25, revenue * 0.1 * (i - 30) if symbol == "FUMES" and new and i > 34 else 0.0
                profit, capital, face = before_tax - tax, 20.0 * (n + 1), 10.0 if end < date(2026, 7, 1) or symbol != "ACME" else 5.0
                filed = datetime.combine(end, datetime.min.time()) + timedelta(days=r.randint(15, 60), minutes=r.randint(0, 1439))
                rows.append({
                    "symbol": symbol, "period_end": pd.Timestamp(end), "consolidated": consolidated, "kind": kind, "bank": kind == "bank",
                    "source": "nse_integrated" if new else "nse_results", "seq": str(len(rows)),
                    "filed_at": None if r.random() < 0.04 else filed.strftime("%d-%b-%Y %H:%M:%S" if new else "%d-%b-%Y %H:%M"),
                    "revenue": revenue, "net_revenue": revenue * 0.4 if kind in ("bank", "finance") else revenue - max(excise, 0),
                    "excise_duty": max(excise, 0) or None, "total_expenses": revenue * 0.8, "depreciation": revenue * 0.04,
                    "profit_before_tax": before_tax, "tax": tax, "net_profit": None if r.random() < 0.02 else profit,
                    "eps": None if r.random() < 0.03 else round(profit / (capital / face), 2),
                    "paid_up_capital": None if i % 17 == 5 else capital, "face_value": None if kind == "insurance" or i % 17 == 5 else face,
                    "equity": size * 5 + 3 * i if new and end.month in (3, 9) and kind != "bank" else None,
                    "borrowings": size * 0.7 if new and end.month in (3, 9) else None,
                    "exceptional_items": None if kind in ("bank", "insurance") else item, "suspect": r.random() < 0.015,
                    "doubtful": r.choices(["", "eps", "net_profit", "eps;paid_up_capital"], [96, 2, 1, 1])[0]})
    df = pd.DataFrame(rows)
    # Six months filed as three
    at = df.index[(df["symbol"] == "BETA") & (df["period_end"] == pd.Timestamp("2022-09-30"))]
    df.loc[at, ["revenue", "net_revenue", "total_expenses", "depreciation"]] *= 2
    return df


def actions() -> pd.DataFrame:
    rows = [("ACME", "2026-07-15", "split", 2.0, None, None), ("BETA", "2023-02-10", "bonus", 1.5, 10.0, None), ("BETA", "2026-10-20", "bonus", 2.0, 10.0, None),
            ("DELTA", "2026-02-11", "restructuring", None, None, None), ("FUMES", "2026-10-25", "rights", None, None, None)]
    rows += [(s, f"{y}-{m:02d}-1{n}", "dividend", None, None, round(1.15 * (n + 1) + (y - 2015) / 7, 3))
             for n, s in enumerate(KINDS) for y in range(2017, 2027) for m in (2, 8) if (y + n) % 5]
    return pd.DataFrame(rows, columns=["symbol", "ex_date", "kind", "multiplier", "face_value", "dividend"]).assign(
        ex_date=lambda d: pd.to_datetime(d["ex_date"]), series="EQ", subject=lambda d: d["kind"] + " " + d.index.astype(str))


def prices() -> pd.DataFrame:
    r, frames = random.Random(71), []
    for n, symbol in enumerate(KINDS):
        price, out = 50.0 * (n + 1), []
        for i, day in enumerate(DAYS[n * 90:]):
            price *= 1 + r.gauss(0.0004, 0.02)
            if symbol == "DELTA" and i == 900:
                price *= 2.5  # further than the exchange lets it move: the history is cut there
            if r.random() > 0.01 * n and not (symbol == "EPSILON" and i > 1500):
                out.append((day, symbol, price, price * 1.01, price if i % 40 == 3 else price * 0.99, "EQ", price * r.uniform(1e3, 1e5)))
        frames.append(pd.DataFrame(out, columns=["date", "symbol", "close", "high", "low", "series", "traded"]))
    return pd.concat(frames, ignore_index=True).assign(date=lambda d: pd.to_datetime(d["date"]))


def index() -> pd.DataFrame:
    r, level, out = random.Random(72), 10_000.0, []
    for day in DAYS:
        level *= 1 + r.gauss(0.0003, 0.01)
        out.append((pd.Timestamp(day), level))
    return pd.DataFrame(out, columns=["date", "close"])


def notices() -> pd.DataFrame:
    r = random.Random(73)
    kinds = [("Outcome of Board Meeting", "X Limited has informed the Exchange regarding 'Results approved'"), ("Suspension of Trading", "of its debentures"),
             ("Suspension of Trading", "of its shares"), ("Credit Rating", "Credit rating raised"), ("Bagging/Receiving of orders/contracts", "An order of ? 120 crore"),
             ("Change in Management", "A new director"), ("Trading Window", "closed"), ("Dividend", "allotment of 1200000 equity shares pursuant to Preferential Issue")]
    rows = []
    for i in range(240):
        category, summary = r.choice(kinds)
        rows.append({"symbol": r.choice(list(KINDS)), "category": category, "summary": f"{summary} {i if i % 9 else ''}",
                     "attachment": None if i % 5 == 0 else f"https://nsearchives.nseindia.com/corporate/{i}.pdf", "broadcast_at": pd.Timestamp("2026-01-02") + timedelta(hours=33 * i)})
    return pd.DataFrame(rows).assign(date=lambda d: d["broadcast_at"])


def figures() -> dict:
    """What the exports make of it, as it reads back from their files."""
    from stocksense import dividends, events, filing_faults, filing_metrics, financials, results_reaction, share_count, trading

    df, acts, px, nifty = results(), actions(), prices(), index()
    capital = acts[acts["kind"] != "dividend"]
    patterns = {"ACME": (date(2026, 9, 30), 4.0), "FUMES": (date(2026, 9, 30), 12.0), "EPSILON": (date(2026, 9, 30), 10.0)}
    reactions = results_reaction.reactions(df, px, nifty)
    market = pd.Series(nifty["close"].to_numpy(), index=pd.DatetimeIndex(nifty["date"]))
    doc = {
        "metrics": filing_metrics.latest(filing_faults.readable(df)[0]).to_dict("records"),
        "financials": financials.build(df, today=TODAY, reactions=reactions),
        "earnings": financials.build_earnings(df, capital[capital["kind"] != "rights"], patterns),
        "counts": share_count.export(df, patterns, capital, notices(), {"DELTA": date(2026, 10, 5)}),
        "dividends": dividends.build(acts, TODAY),
        "trading": trading.build(px, market, {s: g["date"].min() for s, g in px.groupby("symbol")}, since=date(2018, 6, 1),
                                 known={"ACME": [pd.Timestamp("2022-03-15")], "CROWN": [pd.Timestamp("2025-06-10")]}),
        "events": events.announcements(notices(), TODAY),
    }
    return json.loads(json.dumps(doc, default=str, ensure_ascii=False), parse_constant=lambda _: None)


if __name__ == "__main__":
    EXPECTED.write_text(json.dumps(figures(), ensure_ascii=False, indent=0) + "\n", encoding="utf-8", newline="\n")
