import numpy as np
import pandas as pd
import pytest

from stocksense import insider_record as ir

DAY = pd.Timestamp("2020-06-30")


def trades(*rows) -> pd.DataFrame:
    return pd.DataFrame([{"symbol": s, "day": pd.Timestamp(d), "side": side, "value": v} for s, d, side, v in rows])


def test_only_disclosures_known_on_the_day_and_a_year_old_or_less_count():
    t = trades(("A", "2020-06-30", "buy", 100), ("A", "2020-01-01", "sell", 30), ("A", "2020-07-01", "sell", 500),
               ("A", "2019-06-30", "sell", 500), ("B", "2020-05-01", "sell", 10))
    assert ir.net_bought(t, DAY).to_dict() == {"A": 70, "B": -10}


def test_a_bought_share_is_set_against_the_others_of_its_own_size():
    day = pd.DataFrame({"symbol": list("abcdefgh"), "fifth": [0, 0, 0, 0, 1, 1, 1, 1], "return": [0.3, 0.2, 0.1, 0.1, 0.9, 0.9, 0.9, 0.5]})
    picked = day["symbol"].isin(list("abefg"))
    gap, n = ir.gaps(day, picked, ["fifth"])
    assert n == 5 and gap == pytest.approx(np.mean([0.2, 0.1, 0.4, 0.4, 0.4]))


def test_too_few_bought_shares_give_no_answer():
    day = pd.DataFrame({"symbol": list("abc"), "fifth": 0, "return": [0.1, 0.2, 0.3]})
    gap, n = ir.gaps(day, day["symbol"] == "a", ["fifth"])
    assert np.isnan(gap) and n == 1
