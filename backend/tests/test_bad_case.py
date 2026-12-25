import numpy as np
import pandas as pd
import pytest

from stocksense import bad_case as b


def flat(months: int, equity: float = 0.0, debt: float = 0.0, gold: float = 0.0) -> np.ndarray:
    return np.tile([1 + equity, 1 + debt, 1 + gold], (months, 1))


def test_a_steady_return_comes_back_as_itself():
    r = 1.09 ** (1 / 12) - 1
    got = b.sips(flat(60, equity=r), 1.0, 0.0, 3)
    assert len(got) == 25 and got == pytest.approx(0.09, abs=1e-6)
    assert b.yearly(24.0, 24) == pytest.approx(0, abs=1e-9)
    assert b.yearly(12.0, 24) < -0.4


def test_mixes_are_measured_as_mixes():
    # Shares and gold that move against each other: half of each stands still, whatever each does alone.
    m = np.tile([[1.1, 1.0, 0.9], [0.9, 1.0, 1.1]], (18, 1))
    assert b.sips(m, 0.5, 0.5, 1) == pytest.approx(0, abs=1e-9)


def test_dividends_only_where_known():
    at = pd.period_range("2020-01", periods=4, freq="M")
    price = pd.Series(100.0, index=at)
    got = b.with_dividends(price, pd.Series([1.2, 1.2], index=at[2:]))
    assert got.tolist() == pytest.approx([100, 100, 100, 100.1])


def test_a_split_is_not_a_loss():
    s = pd.Series([3000.0, 3010.0, 30.2, 30.0], index=pd.date_range("2020-01-01", periods=4))
    assert b.unsplit(s).tolist() == pytest.approx([30, 30.1, 30.2, 30.0])


def test_joining_keeps_every_month_and_its_moves():
    old = pd.Series([1.0, 2.0, 4.0], index=pd.period_range("2020-01", periods=3, freq="M"))
    new = pd.Series([50.0, 55.0], index=pd.period_range("2020-03", periods=2, freq="M"))
    got = b.joined(old, new)
    assert got.tolist() == [12.5, 25, 50, 55] and str(got.index[0]) == "2020-01"


def test_the_rate_that_was_set_is_the_one_earned():
    rate = pd.Series([6.0, 12.0], index=pd.to_datetime(["2019-05-01", "2020-01-20"]))
    got = b.from_rate(rate, pd.period_range("2020-01", periods=3, freq="M"))
    assert got.tolist() == pytest.approx([1, 1.06 ** (1 / 12), (1.06 * 1.12) ** (1 / 12)])


def test_the_rule():
    raw = pd.DataFrame({0.0: [1.0, 0.2, 0.4], 0.5: [6.1, 3.0, 4.2], 1.0: [5.0, 8.0, 1.0]}, index=[1, 2, 3])
    got = b.points(raw)
    # A longer stretch never has more points a year, more shares never fewer, never under the floor, up to the next half...
    assert got.to_numpy().tolist() == [[2.0, 6.5, 8.0], [2.0, 4.5, 8.0], [2.0, 4.5, 5.5]]


def test_a_longer_stretch_never_loses_less_in_all():
    raw = pd.DataFrame({1.0: [20.0, 4.0, 1.0, -3.0]}, index=[1, 2, 3, 4])
    assert b.points(raw)[1.0].tolist() == [20.0, 10.0, 7.0, 5.0]


def test_between_the_lines_and_past_them():
    t = pd.DataFrame({0.0: [2.0, 2.0], 1.0: [10.0, 4.0]}, index=[1, 3])
    assert b.points_for(t, 2, 1.0) == 7 and b.points_for(t, 2, 0.5) == 4.5
    assert b.points_for(t, 0.3, 1.0) == 10 and b.points_for(t, 30, 1.0) == 4


def test_the_risk_is_as_long_as_the_shares_are_held():
    t = pd.DataFrame({0.0: [2.0, 2.0], 1.0: [12.0, 2.0]}, index=[1, 5])
    five = np.array([[1.0, 0, 0]] * 12 + [[0.0, 1, 0]] * 48)   # a year in shares, then four in bonds
    g = b.ruled(t, five)
    assert g[12] == pytest.approx(1 + 0.11 - 0.12) and g[-1] == pytest.approx(0.99 * 1.05 ** 4)


def test_the_longest_stretch_fits_twice():
    assert b.longest(flat(230)) == 9 and b.longest(flat(240)) == 10


def test_spending_ends_at_nothing_when_returns_are_as_planned():
    pay, part = b.spending(None, 120, None)
    left = 1.0
    r = 1.07 ** (1 / 12)
    for k in range(120):
        left = (left - pay * 1.06 ** (k / 12)) * r
    assert left == pytest.approx(0, abs=1e-9) and part.sum() == pytest.approx(1)
    assert b.lasted(flat(130, debt=r - 1), pay, 120, None).tolist() == [120] * 11
    assert (b.lasted(flat(130, debt=0.0), pay, 120, None) < 120).all()


def test_the_mix_of_spending_follows_when_the_money_is_needed():
    assert b.spending_mix(36, 1) == pytest.approx([0, 1, 0])          # all of it within three years
    long = b.spending_mix(300, 1)
    assert 0.35 < long[0] < 0.7 and long.sum() == pytest.approx(1)
