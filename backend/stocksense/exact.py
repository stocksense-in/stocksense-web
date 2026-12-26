"""
Sums of money that come out the same in any order, and are rounded the way people round.

0.05 + 0.05 + 0.05 + 0.035 added one after another as floats is 0.185 or 0.18500000000000003 by the order of the rows, and round() takes
the first down and the other up (IRB's dividends of 2026). Here each figure counts as it is written, and a half goes up: ₹0.185 is ₹0.19.
"""

from __future__ import annotations

import math
from collections.abc import Iterable
from fractions import Fraction


def exact(value: float) -> Fraction:
    """The number as it is written: 0.07 is 7/100, not the float nearest to it."""
    return Fraction(str(float(value)))


def total(values: Iterable[float]) -> Fraction:
    """The sum of the values that are there."""
    return sum((exact(v) for v in values if v is not None and v == v), Fraction(0))


def half_up(value: Fraction | float | None, digits: int = 2) -> float | None:
    """Rounded with a half going away from zero; None when there is no value."""
    if value is None or value != value:
        return None
    scaled = abs(value if isinstance(value, Fraction) else exact(value)) * 10**digits
    whole = math.floor(scaled + Fraction(1, 2))
    return float(Fraction(whole if value >= 0 else -whole, 10**digits))
