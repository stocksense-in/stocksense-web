"""The investor calendar: which date each event gets, and what replaces what."""
import json
from datetime import date, datetime

import pandas as pd
import pytest

from stocksense import calendar_export as cal
from stocksense.lake import Lake
from stocksense.sources.nse_corporate import actions_frame

TODAY = date(2026, 12, 22)  # a Tuesday
CHRISTMAS = cal.TradingDays([date(2026, 12, 25)])


def meeting(symbol, day, filed, purpose="Financial Results", text=None, attachment="https://nse/letter.pdf", ixbrl=""):
    return {"symbol": symbol, "company": f"{symbol} Limited", "meeting_date": day, "purpose": purpose,
            "description": text or "To consider and approve the financial results for the period ended December 31, 2026",
            "filed_at": filed, "attachment": attachment, "ixbrl": ixbrl}


def notice(symbol, at, summary, category="Updates", attachment="https://nse/notice.pdf"):
    return {"symbol": symbol, "company": f"{symbol} Limited", "broadcast_at": at, "category": category,
            "summary": summary, "attachment": attachment}


def action(symbol, ex, record, subject, series="EQ", face="10"):
    return {"symbol": symbol, "series": series, "isin": "", "comp": f"{symbol} Limited", "exDate": f"{ex:%d-%b-%Y}",
            "recDate": f"{record:%d-%b-%Y}", "faceVal": face, "subject": subject}


def results(meetings, notices=()):
    return cal.results_events(pd.DataFrame(meetings), pd.DataFrame(list(notices)))


def actions(rows, filings=(), today=TODAY, days=CHRISTMAS):
    return cal.action_events(actions_frame(rows), pd.DataFrame(list(filings)), days, today)


# ── trading days ────────────────────────────────────────────────────────────

def test_ex_date_is_the_record_date_when_the_market_is_open():
    assert CHRISTMAS.ex_date(date(2026, 12, 28)) == date(2026, 12, 28)


@pytest.mark.parametrize("record, ex", [
    (date(2026, 12, 19), date(2026, 12, 18)),  # Saturday → Friday
    (date(2026, 12, 20), date(2026, 12, 18)),  # Sunday → Friday
    (date(2026, 12, 25), date(2026, 12, 24)),  # Christmas, a Friday → Thursday
    (date(2026, 12, 27), date(2026, 12, 24)),  # Sunday after a Friday holiday → Thursday
])
def test_a_record_date_on_a_closed_day_goes_ex_the_session_before(record, ex):
    assert CHRISTMAS.ex_date(record) == ex


def test_the_last_day_to_own_a_share_skips_weekends_and_holidays():
    assert CHRISTMAS.before(date(2026, 12, 21)) == date(2026, 12, 18)
    assert CHRISTMAS.before(date(2026, 12, 28)) == date(2026, 12, 24)


def test_fixed_holidays_count_in_a_year_nse_hasnt_published():
    assert not CHRISTMAS.is_open(date(2027, 1, 26))
    assert CHRISTMAS.is_open(date(2027, 1, 25))


def test_counting_sessions_forward():
    assert CHRISTMAS.after(date(2026, 12, 24), 3) == date(2026, 12, 30)  # Christmas and a weekend don't count


def test_a_day_banks_are_shut_but_shares_trade_pulls_the_ex_date_forward():
    # 26 Aug 2026: trading as usual, no settlement. A share bought on the 25th would arrive on the 27th, too late.
    days = cal.TradingDays([], settlement=[date(2026, 8, 26)])
    assert days.is_open(date(2026, 8, 26))
    assert days.ex_date(date(2026, 8, 26)) == date(2026, 8, 25)
    assert days.ex_date(date(2026, 8, 27)) == date(2026, 8, 27)


# ── results ─────────────────────────────────────────────────────────────────

def test_a_results_meeting_filed_twice_is_one_event_linking_the_letter():
    xbrl = meeting("TCS", date(2027, 1, 12), datetime(2026, 12, 20, 12), purpose="Board Meeting Intimation",
                   text="TCS has informed the Exchange about Board Meeting to be held on 12-Jan-2027 to consider and approve the "
                        "Quarterly Unaudited Financial results of the Company for the period ended December 2026 and Dividend.",
                   attachment="https://nse/form.xml", ixbrl="https://nse/form.html")
    [e] = results([meeting("TCS", date(2027, 1, 12), datetime(2026, 12, 20, 11)), xbrl])
    assert (e["date"], e["kind"], e["symbol"], e["confirmed"]) == ("2027-01-12", "results", "TCS", True)
    assert e["source_url"] == "https://nse/letter.pdf"
    assert "quarter to December 2026" in e["detail"] and "dividend" in e["detail"]


def test_the_readable_form_is_linked_when_there_is_no_letter():
    [e] = results([meeting("TCS", date(2027, 1, 12), datetime(2026, 12, 20), attachment="https://nse/f.xml", ixbrl="https://nse/f.html")])
    assert e["source_url"] == "https://nse/f.html"


def test_meetings_about_other_things_are_left_out():
    assert results([meeting("AEROFLEX", date(2026, 12, 23), datetime(2026, 12, 18), "Fund Raising", "To consider Fund Raising")]) == []


def test_a_creditors_meeting_filed_as_results_is_left_out():
    """Companies in insolvency file their creditors' committee meetings under "Financial Results"."""
    day = date(2026, 12, 23)
    letter = meeting("OSIAHYPER", day, datetime(2026, 12, 14, 21), text="Intimation of the 10th CoC Meeting on the practical difficulties in "
                     "submission of financial results under the Insolvency and Bankruptcy Code, 2016")
    form = meeting("OSIAHYPER", day, datetime(2026, 12, 14, 18), "Board Meeting Intimation")
    assert results([form, letter]) == []


def test_a_later_notice_for_the_same_quarter_replaces_the_date():
    [e] = results([meeting("ACME", date(2027, 1, 20), datetime(2027, 1, 5)), meeting("ACME", date(2027, 1, 27), datetime(2027, 1, 18))])
    assert e["date"] == "2027-01-27"


def test_a_meeting_can_be_moved_earlier():
    [e] = results([meeting("ACME", date(2027, 1, 27), datetime(2027, 1, 5)), meeting("ACME", date(2027, 1, 20), datetime(2027, 1, 12))])
    assert e["date"] == "2027-01-20"


def test_a_notice_after_the_meeting_was_held_doesnt_erase_it():
    out = results([meeting("ACME", date(2026, 12, 16), datetime(2026, 12, 10)), meeting("ACME", date(2026, 12, 28), datetime(2026, 12, 18))])
    assert [e["date"] for e in out] == ["2026-12-16", "2026-12-28"]


def test_a_letter_that_mentions_the_trading_window_still_means_the_same_quarter():
    window = ("To approve the unaudited results. The trading window for the quarter ended 01st October, 2026 to 13th November, 2026 stays closed.")
    [e] = results([meeting("GRSE", date(2026, 12, 28), datetime(2026, 12, 10), text="To approve the financial results for the period ended September 30, 2026"),
                   meeting("GRSE", date(2026, 12, 30), datetime(2026, 12, 20), text=window)])
    assert e["date"] == "2026-12-30"


def test_a_letter_announcing_the_new_date_isnt_a_cancellation_of_it():
    letter = ("the meeting of the Board of Directors, which is scheduled to be held on Monday, 28 Dec 2026, has been rescheduled and now will be "
              "held on Wednesday, 30 Dec 2026, to approve Unaudited Financial Results for the quarter ended 30th September, 2026")
    out = results([meeting("GRSE", date(2026, 12, 28), datetime(2026, 12, 10), text="To approve the financial results for the period ended September 30, 2026"),
                   meeting("GRSE", date(2026, 12, 30), datetime(2026, 12, 20), text=letter)])
    assert [e["date"] for e in out] == ["2026-12-30"]


def test_different_quarters_are_different_events():
    sep = "To consider and approve the financial results for the period ended September 30, 2026"
    out = results([meeting("LATE", date(2026, 12, 28), datetime(2026, 12, 20), text=sep), meeting("LATE", date(2027, 2, 10), datetime(2026, 12, 21))])
    assert len(out) == 2


def test_nses_rescheduled_row_cancels_the_old_date():
    gone = meeting("TITAGARH", date(2026, 12, 29), datetime(2026, 12, 21), "Board meeting Rescheduled",
                   "the meeting of the Board of Directors scheduled to be held on December 29, 2026 To consider and approve the "
                   "financial results for the period ended September 30, 2026 has been cancelled/postponed")
    assert results([meeting("TITAGARH", date(2026, 12, 29), datetime(2026, 12, 15)), gone]) == []


def test_a_cancellation_filing_cancels_and_a_fresh_notice_restores():
    first = meeting("ANSALAPI", date(2026, 12, 18), datetime(2026, 12, 15, 16, 47))
    off = notice("ANSALAPI", datetime(2026, 12, 17, 17, 26), "informed the Exchange regarding the meeting of the Board of Directors "
                 "to approve the results scheduled to be held on Friday, 18th December, 2026, pursuant to our earlier intimation dated "
                 "the 15th December, 2026, stands cancelled due to certain unavoidable circumstances.")
    assert results([first], [off]) == []
    again = meeting("ANSALAPI", date(2026, 12, 18), datetime(2026, 12, 17, 18, 0))
    assert [e["date"] for e in results([first, again], [off])] == ["2026-12-18"]


def test_the_form_refiled_after_a_postponement_doesnt_bring_the_date_back():
    """Companies file the XBRL form again to report the postponement itself; only a new letter restores a date."""
    day = date(2027, 1, 29)
    gone = meeting("TITAGARH", day, datetime(2027, 1, 26, 16, 39), "Board meeting Rescheduled", "the meeting scheduled to be held on January 29, 2027 has been postponed")
    form = meeting("TITAGARH", day, datetime(2027, 1, 26, 16, 45), "Board Meeting Intimation", attachment="https://nse/f.xml")
    assert results([meeting("TITAGARH", day, datetime(2027, 1, 23)), gone, form]) == []


def test_a_form_filed_after_the_day_has_passed_is_ignored():
    assert results([meeting("GRADIENTE", date(2026, 12, 16), datetime(2026, 12, 18), "Board Meeting Intimation")]) == []


def test_a_quarter_that_hasnt_ended_is_a_typo():
    typo = "to consider and approve the Half Yearly Unaudited Financial results of the Company for the period ended September 2027"
    letter = "To consider and approve the financial results for the period ended September 30, 2026"
    [e] = results([meeting("G", date(2026, 12, 28), datetime(2026, 12, 20), text=letter), meeting("G", date(2026, 12, 28), datetime(2026, 12, 21), text=typo)])
    assert "quarter to September 2026" in e["detail"]
    [e] = results([meeting("G", date(2026, 12, 28), datetime(2026, 12, 20), text=typo)])
    assert "quarterly results" in e["detail"]


def test_postponed_from_one_date_to_another_keeps_the_new_one():
    off = notice("ACME", datetime(2027, 1, 18, 12), "Board Meeting scheduled on January 20, 2027 is postponed to January 27, 2027")
    out = results([meeting("ACME", date(2027, 1, 20), datetime(2027, 1, 5)), meeting("ACME", date(2027, 1, 27), datetime(2027, 1, 18, 11))], [off])
    assert [e["date"] for e in out] == ["2027-01-27"]


def test_a_cancelled_analyst_meeting_changes_nothing():
    off = notice("ACME", datetime(2027, 1, 6), "Cancellation of Analyst meeting scheduled on January 20, 2027",
                 category="Analysts/Institutional Investor Meet/Con. Call Updates")
    assert len(results([meeting("ACME", date(2027, 1, 20), datetime(2027, 1, 5))], [off])) == 1


# ── dividends, splits, bonuses, rights ──────────────────────────────────────

def test_a_dividend_says_who_gets_it():
    [e] = actions([action("GAIL", date(2026, 12, 28), date(2026, 12, 28), "Interim Dividend - Rs 5 Per Share")])
    assert (e["kind"], e["date"], e["amount"], e["confirmed"]) == ("dividend", "2026-12-28", 5.0, True)
    assert e["detail"] == "Dividend of ₹5 a share: own it before this date to get it (last trading day: Thu 24 Dec)."
    assert e["last_day"] == "2026-12-24"


def test_two_dividends_on_one_day_are_added_up_and_other_series_dont_double():
    d = date(2026, 12, 28)
    [e] = actions([action("X", d, d, "Interim Dividend - Rs 5 Per Share"), action("X", d, d, "Special Dividend - Rs 2.50 Per Share"),
                   action("X", d, d, "Interim Dividend - Rs 5 Per Share", series="BE")])
    assert e["amount"] == 7.5


def test_split_bonus_and_rights_in_plain_english():
    d = date(2026, 12, 23)
    by = {e["kind"]: e for e in actions([
        action("BOSCHLTD", d, d, "Face Value Split (Sub-Division) - From Rs 10/- Per Share To Rs 2/- Per Share"),
        action("BOSCHLTD", d, d, "Bonus 3:1"), action("CAMLINFINE", d, d, "Rights 51:290 @ Premium Rs 73/-", face="1")])}
    assert "Each share becomes 5" in by["split"]["detail"] and by["split"]["amount"] is None
    assert "3 free shares for every 1 held" in by["bonus"]["detail"]
    assert "51 new shares for every 290 held at ₹74 each" in by["rights"]["detail"] and by["rights"]["amount"] == 74


def test_a_bonus_and_split_in_one_line_gives_both_events():
    d = date(2026, 12, 23)
    out = actions([action("X", d, d, "Bonus 1:1 / Face Value Split From Rs 10/- To Rs 5/- Per Share")])
    assert [e["kind"] for e in out] == ["bonus", "split"]


def test_bond_interest_and_buybacks_are_not_events():
    d = date(2026, 12, 23)
    assert actions([action("773GS2034", d, d, "Interest Payment", series="GS"), action("X", d, d, "Buy Back")]) == []


def test_a_filed_record_date_shows_before_nse_lists_it_as_unconfirmed():
    filing = notice("MONARCH", datetime(2026, 12, 11), "Monarch Networth Capital Limited has informed the Exchange that Record date "
                    "for the purpose of Split/Subdivision  is 16-Jan-2027.", "Record Date")
    [e] = actions([], [filing])
    assert (e["kind"], e["date"], e["confirmed"]) == ("split", "2027-01-15", False)  # the 16th is a Saturday
    assert e["source_url"] == "https://nse/notice.pdf"


def test_a_dividend_still_to_be_approved_says_so():
    filing = notice("IRCTC", datetime(2026, 12, 21), "IRCTC has informed the Exchange that Record date for the purpose of Interim Dividend "
                    "for FY 2026-27  is 01-Jan-2027 for determining eligibility, if declared by the Board of Directors in its meeting "
                    "scheduled to be held on 28.12.2026.", "Record Date")
    [e] = actions([], [filing])
    assert e["kind"] == "dividend" and e["amount"] is None and "if it is approved" in e["detail"]


def test_nses_listing_wins_over_the_filing_and_links_it():
    d = date(2026, 12, 24)
    filing = notice("SBCL", datetime(2026, 12, 18), "Shivalik Limited has informed the Exchange that Record date for the purpose of Bonus  is 24-Dec-2026.", "Record Date")
    [e] = actions([action("SBCL", d, d, "Bonus 2:1")], [filing])
    assert e["confirmed"] and e["source_url"] == "https://nse/notice.pdf"


def test_a_revised_record_date_replaces_the_first_even_if_nse_lists_the_old_one():
    first = notice("STYLAMIND", datetime(2026, 12, 19), "Stylam has informed the Exchange that Record date for the purpose of Split/Subdivision  is 28-Dec-2026.", "Record Date")
    revised = notice("STYLAMIND", datetime(2026, 12, 21), "Stylam has informed the Exchange that Revised Record date for the purpose of Split/Subdivision  is 08-Jan-2027.", "Revised Record date")
    assert [e["date"] for e in actions([], [first, revised])] == ["2027-01-08"]
    old = action("STYLAMIND", date(2026, 12, 28), date(2026, 12, 28), "Face Value Split From Rs 5/- To Re 1/- Per Share")
    [e] = actions([old], [first, revised])
    assert e["date"] == "2027-01-08" and not e["confirmed"]


def _record(symbol, at, text, category="Record Date"):
    return notice(symbol, at, text, category)


def test_a_second_filing_moves_the_date_even_when_not_labelled_revised():
    out = actions([], [_record("SAFARI", datetime(2026, 12, 20), "Safari has informed the Exchange that Record date for the purpose of Dividend  is 28-Dec-2026."),
                       _record("SAFARI", datetime(2026, 12, 21), "Safari has informed the Exchange that Record date for the purpose of DI  is 04-Jan-2027.")])
    assert [e["date"] for e in out] == ["2027-01-04"]


def test_two_dividends_months_apart_both_stay():
    out = actions([], [_record("X", datetime(2026, 12, 20), "X has informed the Exchange that Record date for the purpose of Dividend  is 28-Dec-2026."),
                       _record("X", datetime(2026, 12, 21), "X has informed the Exchange that Record date for the purpose of Dividend  is 15-Feb-2027.")])
    assert [e["date"] for e in out] == ["2026-12-28", "2027-02-15"]


@pytest.mark.parametrize("text", [
    "due to an inadvertent error in the aforesaid intimation, the Record Date was mentioned as January 7, 2027, instead of the correct "
    "Record Date, being January 6, 2027. Accordingly, the Record Date shall be read as January 6, 2027.",
    "had intimated in continuation with earlier Intimation Letter dated 07th December, 2026, we hereby informs about the revision in Record Date as Wednesday, 6th January, 2027"])
def test_a_free_form_revision_takes_its_purpose_from_the_first_filing(text):
    out = actions([], [_record("SALONA", datetime(2026, 12, 20), "Salona has informed the Exchange that Record date for the purpose of Dividend  is 07-Jan-2027."),
                       _record("SALONA", datetime(2026, 12, 21), text, "Revised Record date")])
    assert [(e["kind"], e["date"]) for e in out] == [("dividend", "2027-01-06")]


def test_the_board_meetings_own_date_isnt_the_record_date():
    out = actions([], [_record("BALRAMCHIN", datetime(2026, 12, 21), "Balrampur has informed the Exchange that Record date for the purpose of Interim "
                               "Dividend declared by the Board in its meeting held on 4th January, 2027 is 11th January, 2027.")])
    assert [e["date"] for e in out] == ["2027-01-11"]


def test_nses_revision_wording_with_purpose_codes():
    filing = notice("SBCL", datetime(2026, 12, 18), "Shivalik Limited had intimated the 24-Dec-2026 as the record date. The Company has now "
                    "informed the Exchange that the Record date has been revised to 29-Dec-2026 for the purpose of BO.", "Revised Record date")
    [e] = actions([action("SBCL", date(2026, 12, 24), date(2026, 12, 24), "Bonus 2:1")], [filing])
    assert e["date"] == "2026-12-29" and e["kind"] == "bonus"


def test_a_filing_nse_never_listed_is_dropped_once_its_date_passes():
    filing = notice("X", datetime(2026, 12, 10), "X has informed the Exchange that Record date for the purpose of Dividend  is 18-Dec-2026.", "Record Date")
    assert actions([], [filing]) == []


def test_a_record_date_named_before_the_words_links_its_filing():
    d = date(2026, 12, 28)
    filing = _record("CHOICEIN", datetime(2026, 12, 14), "Intimation regarding fixation of Monday, December 28, 2026, as the Record Date for "
                     "determining the entitlement of eligible equity shareholders to receive Bonus Equity Shares of the Company.")
    [e] = actions([action("CHOICEIN", d, d, "Bonus 1:1")], [filing])
    assert e["source_url"] == "https://nse/notice.pdf"
    assert [(e["date"], e["confirmed"]) for e in actions([], [filing])] == [("2026-12-28", False)]


def test_bonus_preference_shares_arent_a_bonus_issue():
    text = ("Record date for the purpose of determining eligible shareholders entitled to receive the 6% cumulative non-convertible redeemable "
            "preference shares by way of bonus has been fixed as 8th January 2027.")
    assert actions([], [_record("TVSHLTD", datetime(2026, 12, 10), text)]) == []


def test_agm_book_closures_are_not_dividends():
    filing = notice("X", datetime(2026, 12, 10), "X has informed the Exchange that Record date for the purpose of Annual General Meeting is 30-Dec-2026.", "Record Date")
    assert actions([], [filing]) == []


# ── IPOs and RBI ────────────────────────────────────────────────────────────

def issue(symbol, company, opens, closes, listing=None, low=404.0, high=425.0, board="mainboard"):
    return {"symbol": symbol, "company": company, "board": board, "opens": opens, "closes": closes, "listing": listing,
            "price_low": low, "price_high": high, "issue_price": None}


def test_an_ipo_gives_open_close_and_an_expected_listing():
    rows = pd.DataFrame([issue("CARLINDIA", "Carlsberg India Limited", date(2026, 12, 22), date(2026, 12, 24))])
    out = {e["kind"]: e for e in cal.ipo_events(rows, None, CHRISTMAS)}
    assert out["ipo_open"]["date"] == "2026-12-22" and "₹404 to ₹425" in out["ipo_open"]["detail"]
    assert out["ipo_close"]["date"] == "2026-12-24" and out["ipo_close"]["confirmed"]
    assert out["ipo_listing"]["date"] == "2026-12-30" and not out["ipo_listing"]["confirmed"]


def test_nses_listing_date_is_confirmed():
    rows = pd.DataFrame([issue("ADD", "Alps Limited", date(2026, 12, 15), date(2026, 12, 17), date(2026, 12, 22), board="sme")])
    listing = [e for e in cal.ipo_events(rows, None, CHRISTMAS) if e["kind"] == "ipo_listing"]
    assert [(e["date"], e["confirmed"]) for e in listing] == [("2026-12-22", True)]


def test_the_prospectus_adds_an_ipo_nse_hasnt_listed_and_links_one_it_has():
    doc = {"issues": [
        {"company": "Supreet Chemicals Limited", "url": "https://sebi/supreet", "opens": "2026-12-22", "closes": "2026-12-24"},
        {"company": "Carlsberg India Ltd", "url": "https://sebi/carlsberg", "opens": "2026-12-17", "closes": "2026-12-21"},
        {"company": "No Dates Limited", "url": "https://sebi/none", "opens": None, "closes": None}]}
    rows = pd.DataFrame([issue("CARLINDIA", "Carlsberg India Limited", date(2026, 12, 17), date(2026, 12, 21))])
    out = cal.ipo_events(rows, doc, CHRISTMAS)
    supreet = [e for e in out if e["company"].startswith("Supreet")]
    assert [e["kind"] for e in supreet] == ["ipo_open", "ipo_close", "ipo_listing"] and supreet[0]["symbol"] is None
    carlsberg = [e for e in out if e["symbol"] == "CARLINDIA"]
    assert len(carlsberg) == 3 and carlsberg[0]["source_url"] == "https://sebi/carlsberg"


def test_the_rbi_decision_comes_on_the_last_day_of_the_meeting():
    [e] = [e for e in cal.rbi_events() if e["date"] == "2027-02-05"]
    assert e["kind"] == "rbi_policy" and e["symbol"] is None and e["source_url"].startswith("https://www.rbi.org.in/")


def test_holidays_are_weekdays_named_and_say_when_trading_resumes():
    named = {date(2026, 11, 8): "Diwali Laxmi Pujan*", date(2026, 11, 10): "Diwali-Balipratipada", date(2026, 12, 25): "Christmas"}
    days = cal.TradingDays(named)
    diwali, christmas = cal.holiday_events(named, days, date(2026, 11, 1), date(2026, 12, 31))  # 8 Nov is a Sunday
    assert (diwali["date"], diwali["company"]) == ("2026-11-10", "Diwali-Balipratipada")
    assert christmas["kind"] == "holiday" and christmas["symbol"] is None and christmas["confirmed"]
    assert "Monday 28 December" in christmas["detail"]


def test_laxmi_pujan_has_an_hour_in_the_evening():
    named = {date(2027, 10, 29): "Diwali Laxmi Pujan*", date(2027, 4, 14): "Dr. Baba Saheb Ambedkar Jayanti", date(2027, 4, 15): "Shri Ram Navami"}
    first, _, diwali = cal.holiday_events(named, cal.TradingDays(named), date(2027, 4, 1), date(2027, 10, 31))
    assert "shut all day" in first["detail"] and "Friday 16 April" in first["detail"]
    assert "Muhurat" in diwali["detail"] and "all day" not in diwali["detail"] and "Monday 1 November" in diwali["detail"]


def test_a_sunday_or_a_holiday_that_traded_counts_as_a_session():
    days = cal.TradingDays({date(2026, 11, 10)}, sessions={date(2026, 11, 8)})
    assert days.before(date(2026, 11, 9)) == date(2026, 11, 8) and not days.is_open(date(2026, 11, 7))


def test_a_year_nse_hasnt_listed_gets_the_fixed_holidays_as_expected():
    named = {date(2026, 12, 25): "Christmas"}
    events = cal.holiday_events(named, cal.TradingDays(named), date(2026, 12, 20), date(2027, 2, 20))
    assert [(e["date"], e["company"], e["confirmed"]) for e in events] == [
        ("2026-12-25", "Christmas", True), ("2027-01-26", "Republic Day", False)]


# ── the export ──────────────────────────────────────────────────────────────

def test_write_keeps_the_window_sorts_and_survives_missing_tables(tmp_path):
    lake = Lake(tmp_path).ensure()
    lake.write_table(pd.DataFrame([meeting("TCS", date(2027, 1, 12), datetime(2026, 12, 20)),
                                   meeting("OLD", date(2026, 12, 14), datetime(2026, 12, 5)),
                                   meeting("NEAR", date(2026, 12, 15), datetime(2026, 12, 5)),
                                   meeting("FAR", date(2027, 2, 21), datetime(2026, 12, 5))]), "board_meetings")
    out = tmp_path / "calendar.json"
    cal.write(lake, today=TODAY, output=out, pipeline=tmp_path / "missing.json")
    doc = json.loads(out.read_text(encoding="utf-8"))
    assert [(e["date"], e["symbol"]) for e in doc["events"]] == [
        ("2026-12-15", "NEAR"), ("2026-12-25", None), ("2027-01-12", "TCS"), ("2027-01-26", None), ("2027-02-05", None)]
    assert doc["start"] == "2026-12-15" and doc["end"] == "2027-02-20"
    assert set(doc["events"][0]) == {"date", "kind", "symbol", "company", "detail", "amount", "last_day", "confirmed", "source_url"}
