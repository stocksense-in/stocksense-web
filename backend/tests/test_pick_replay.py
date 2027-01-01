"""Past evenings of the suggestions (stocksense/pick_replay.py): what is put back to the day, and what isn't."""
from stocksense.pick_replay import as_of, filed_by


def test_a_company_is_priced_and_scored_as_it_was(market):
    stocks = market.stocks()
    s = next(x for x in stocks if x.price and x.pe and x.market_cap)
    now = {x.symbol: x.price for x in stocks if x.price}
    then = {x.symbol: x for x in as_of(stocks, {**now, s.symbol: s.price / 2}, now)}
    half = then[s.symbol]
    assert (half.price, half.pe, half.market_cap) == (s.price / 2, round(s.pe / 2, 2), round(s.market_cap / 2, 1))
    assert half.roe == s.roe  # from filings, not from the price


def test_one_without_a_close_that_day_was_not_there(market):
    stocks = market.stocks()
    now = {x.symbol: x.price for x in stocks if x.price}
    gone = next(iter(now))
    assert next(x for x in as_of(stocks, {k: v for k, v in now.items() if k != gone}, now) if x.symbol == gone).price is None


def test_a_red_flag_filed_later_was_not_there_yet():
    events = {"companies": {"A": {"counts": {"warning": 2}, "announcements": [
        {"group": "warning", "at": "2026-12-20T10:00"}, {"group": "warning", "at": "2026-12-29T10:00"}, {"group": "results", "at": "2026-12-30T10:00"}]}}}
    assert filed_by(events, "2026-12-24")["companies"]["A"]["counts"]["warning"] == 1
    assert events["companies"]["A"]["counts"]["warning"] == 2  # the evening's copy, not the original
