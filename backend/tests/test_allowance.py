"""So much at once, then as fast as it is given back, with a bounded memory."""
from stocksense.allowance import Allowance


class Clock:
    now = 100.0

    def __call__(self):
        return self.now


def test_so_much_at_once_and_then_as_fast_as_it_is_given_back():
    clock = Clock()
    a = Allowance(burst=3, per_second=2, clock=clock)
    assert [a.take("x") for _ in range(3)] == [0, 0, 0]
    assert a.take("x") == 0.5 and a.take("x") == 0.5  # asking again costs nothing
    assert a.take("y") == 0
    clock.now += 0.5
    assert a.take("x") == 0 and a.take("x") > 0
    clock.now += 60  # it never saves up more than the burst
    assert [a.take("x") > 0 for _ in range(4)] == [False, False, False, True]


def test_what_was_used_can_be_told_afterwards():
    clock = Clock()
    a = Allowance(burst=10, per_second=1, clock=clock)
    a.charge("x", 25)
    assert a.take("x", 0) == 15
    clock.now += 15
    assert a.take("x", 0) == 0 and a.take("x") == 1


def test_the_memory_is_bounded_and_empties_itself():
    clock = Clock()
    a = Allowance(burst=10, per_second=1, max_names=50, clock=clock)
    for i in range(1000):
        a.take(f"v{i}")
    assert len(a) == 50
    clock.now += 60
    for _ in range(30):
        a.take("somebody")
    assert len(a) == 1


def test_a_name_that_keeps_asking_is_not_forgotten_for_newer_ones():
    a = Allowance(burst=2, per_second=0.001, max_names=5, clock=Clock())
    a.take("busy"), a.take("busy")
    for i in range(20):
        a.take(f"v{i}")
        assert a.take("busy") > 0
