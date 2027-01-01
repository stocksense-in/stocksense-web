"""What NIFTY 50 did on past Budget days: the count behind the fold under the lesson on taxes."""
import json
from datetime import date

import pandas as pd
import pytest

from stocksense import budget_days as bd


def closes(*values, start="2026-01-26") -> pd.DataFrame:
    return pd.DataFrame({"date": pd.bdate_range(start, periods=len(values)), "close": values})


def test_a_budget_day_is_held_against_the_session_before():
    doc = bd.build(closes(100, 102, 102, 101, 104), date(2026, 3, 1), (date(2026, 1, 29),))
    assert doc["days"] == [{"day": "2026-01-29", "change": -1.0}]
    assert doc["budget"] == {"days": 1, "up": 0, "typical": 1.0, "big": 0}
    assert doc["other"] == {"days": 3, "up": 2, "typical": 2.0, "big": 2}  # +2, 0 and +2.97


def test_a_day_that_is_too_young_is_left_out_with_all_that_follows():
    doc = bd.build(closes(100, 101, 102, 103, 110), date(2026, 1, 28), (date(2026, 1, 28), date(2026, 1, 30)))
    assert [d["day"] for d in doc["days"]] == ["2026-01-28"] and doc["to"] == "2026-01-28"


def test_the_order_of_the_rows_and_doubles_change_nothing():
    c = closes(100, 101, 102, 99, 110)
    assert bd.build(pd.concat([c, c]).sample(frac=1, random_state=1), date(2026, 3, 1), (date(2026, 1, 29),)) == bd.build(c, date(2026, 3, 1), (date(2026, 1, 29),))


def test_a_budget_without_a_price_stops_the_count():
    with pytest.raises(ValueError, match="2026, 1, 31"):
        bd.build(closes(100, 101, 102, 99, 110, 111), date(2026, 3, 1), (date(2026, 1, 31),))  # a Saturday


def test_the_file_the_page_reads_covers_the_budgets_listed():
    doc = json.loads(bd.OUTPUT.read_text(encoding="utf-8"))
    assert [d["day"] for d in doc["days"]] == [d.isoformat() for d in bd.BUDGETS if d.isoformat() <= doc["to"]]
    assert doc["budget"]["days"] == len(doc["days"]) and doc["budget"]["up"] == sum(d["change"] > 0 for d in doc["days"])
