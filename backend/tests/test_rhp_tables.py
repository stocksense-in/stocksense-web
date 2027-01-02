"""The prospectus's own tables and cover, and what the check says from them. Every layout here is one real prospectuses use;
the names and figures are made up."""

import time

import pytest

from stocksense import rhp
from stocksense import rhp_tables as tables


def outcome(pages, rule):
    """(severity, summary) of one rule, or ("clear" | "unread", note)."""
    result = rhp.scan_pages(pages)
    for f in result.findings:
        if f.id == rule:
            return f.severity, f.summary
    for name in ("clear", "unread"):
        for c in getattr(result, name):
            if c["id"] == rule:
                return name, c.get("note")
    raise AssertionError(rule)


# ── who gets the money ──

BOTH = ("INITIAL PUBLIC OFFER OF UP TO [●] EQUITY SHARES OF ACME LIMITED COMPRISING A FRESH ISSUE OF {new} BY OUR COMPANY AND AN OFFER FOR SALE OF {old} "
        "BY THE SELLING SHAREHOLDERS.")
NO_MONEY = ["Objects of the Offer. Our Company will not receive any proceeds from the Offer, which is paid to the Selling Shareholders."]


def test_a_sale_by_owners_is_read_from_the_cover():
    known = [BOTH.format(new="UP TO [●] EQUITY SHARES AGGREGATING UP TO ₹2,000 MILLION", old="UP TO [●] EQUITY SHARES AGGREGATING UP TO ₹6,000 MILLION")]
    level, text = outcome(known, "offer-for-sale")
    assert level == rhp.MEDIUM and "About 75% of the issue (₹600 crore)" in text
    shares = [BOTH.format(new="UP TO 9,000,000 EQUITY SHARES", old="UP TO 1,000,000 EQUITY SHARES")]
    level, text = outcome(shares, "offer-for-sale")
    assert level == rhp.LOW and "About 10% of the issue (1,000,000 shares)" in text


def test_when_the_split_waits_for_the_price_the_sale_is_still_told():
    pages = [BOTH.format(new="UP TO [●] EQUITY SHARES AGGREGATING UP TO ₹4,250 MILLION", old="UP TO 71,225,000 EQUITY SHARES")]
    level, text = outcome(pages, "offer-for-sale")
    assert level == rhp.LOW and "selling up to 71,225,000 shares, beside ₹425 crore for the company" in text and "depends on the price" in text


def test_all_of_it_to_the_owners_only_when_the_objects_say_so():
    cover = "INITIAL PUBLIC OFFER OF UP TO 86,000,000 EQUITY SHARES OF ACME LIMITED THROUGH AN OFFER FOR SALE OF UP TO 86,000,000 EQUITY SHARES BY THE PROMOTER SELLING SHAREHOLDER."
    assert outcome([cover] + [""] * 90 + NO_MONEY, "offer-for-sale")[0] == rhp.HIGH
    assert outcome([cover] + [""] * 90, "offer-for-sale")[0] == "unread"  # never "no sale by owners"


def test_all_new_shares_is_said_and_a_strange_cover_is_unread():
    level, text = outcome(["INITIAL PUBLIC ISSUE OF UP TO 15,000,000 EQUITY SHARES COMPRISING A FRESH ISSUE OF UP TO 15,000,000 EQUITY SHARES BY ACME LIMITED."], "offer-for-sale")
    assert level == "clear" and "the money goes to the company" in text
    assert outcome(["A prospectus with nothing we know on its cover."], "offer-for-sale")[0] == "unread"


def test_the_first_page_table_gives_each_part_its_own_figures():
    cover = ("DETAILS OF THE OFFER Type Fresh Issue size Offer for Sale size Total Fresh Issue and Offer for Sale Up to 21,200,000 Equity Shares aggregating up to ₹ [●] million "
             "Up to 5,300,000 Equity Shares aggregating up to ₹ [●] million Up to 26,500,000 Equity Shares aggregating up to ₹ [●] million")
    offer = tables.offer([cover])
    assert (offer.new_shares, offer.old_shares) == (21_200_000, 5_300_000) and offer.owners_part == pytest.approx(0.2)


# ── profit or loss ──

STATEMENT = ("Restated Consolidated Statement of Profit and Loss (₹ in million) Particulars For the six months ended September 30, 2026 For the year ended March 31, 2026 March 31, 2025 "
             "Revenue from operations 9,636.10 12,938.20 9,595.40 Total expenses 9,500.00 12,000.00 9,000.00 Profit before tax 200.00 250.00 (100.00) "
             "{row} Other comprehensive income for the year 1.00 2.00 3.00 Total comprehensive income for the year 9.00 9.00 9.00")


def test_losses_come_from_the_statement():
    pages = [STATEMENT.format(row="Profit / (loss) for the period / year 159.00 (1,489.00) (1,174.50)")]
    level, text = outcome(pages, "losses")
    assert level == rhp.MEDIUM and "a loss in 2 of the 3 periods" in text
    assert "₹16 crore, a loss of ₹149 crore, a loss of ₹117 crore" in text


def test_a_subsidiarys_loss_is_not_the_companys():
    profit = STATEMENT.format(row="Profit for the year 306.40 534.50 437.90")
    assert outcome([profit], "losses") == ("clear", "The company made a profit in all 3 periods shown (page 1). Profit after tax, the latest first: ₹31 crore, ₹53 crore, ₹44 crore.")
    level, text = outcome([profit, "Certain of our Subsidiaries have incurred losses in the past and may do so again."], "losses")
    assert level == rhp.LOW and "The company itself made a profit" in text
    assert outcome([profit, "None of our Group Companies have incurred losses in the past."], "losses")[0] == "clear"


def test_losses_without_a_statement():
    assert outcome(["We make biscuits."], "losses")[0] == "unread"
    assert outcome(["Our subsidiary has incurred losses."], "losses")[0] == "unread"
    assert outcome(["If we have incurred losses, no dividend may be paid."], "losses")[0] == "unread"
    assert outcome(["Our Company has incurred net losses in the past."], "losses")[0] == rhp.MEDIUM


@pytest.mark.parametrize("row", ["Profit before tax for the year 1.00 2.00 3.00", "Profit for the year attributable to non-controlling interest 1.00 2.00 3.00",
                                 "Profit for the year from discontinued operations 1.00 2.00 3.00", "Basic, computed on the basis of profit for the year 1.00 2.00 3.00"])
def test_rows_that_are_not_the_result(row):
    assert tables.results([STATEMENT.format(row=row)]) is None


def test_figures_without_a_unit_give_only_their_signs():
    page = STATEMENT.replace("(₹ in million) ", "").format(row="Profit for the year 30.00 (20.00) 10.00")
    assert outcome([page], "losses")[1] == "The company made a loss in 1 of the 3 periods shown (page 1)."


# ── cases ──

def entity_table(heading, *rows):
    return f"Summary of outstanding litigation (₹ in million) Name of entity {heading} Aggregate amount involved* " + " ".join(rows)


def test_columns_are_read_in_the_order_they_are_printed():
    page = entity_table("Criminal proceedings Material civil litigation Tax proceedings Statutory or regulatory proceedings", "Against our Company 5 2 40 13 3,080.00", "Against our Promoters 3 - - - -")
    rows = tables.cases([page])["rows"]
    assert (rows["company"]["criminal"], rows["company"]["civil"], rows["company"]["tax"], rows["company"]["regulatory"]) == (5, 2, 40, 13)
    assert outcome([page], "criminal-proceedings") == (rhp.HIGH, "Criminal cases pending: 5 against the company and 3 against its promoters (litigation summary, page 1).")


def test_labour_cases_are_counted_beside_the_civil_ones():
    page = entity_table("Criminal proceedings Civil proceedings Tax proceedings Labour proceedings Regulatory proceedings", "Against our Company 1 2 3 4 5 60.00")
    row = tables.cases([page])["rows"]["company"]
    assert (row["criminal"], row["civil"], row["tax"], row["regulatory"]) == (1, 6, 3, 5)


def test_not_applicable_is_none():
    page = entity_table("Criminal proceedings Tax proceedings Statutory or regulatory proceedings Disciplinary actions by SEBI or stock exchanges Material civil litigation",
                        "Against our Company Nil 8 Nil N/A 1 3,948.00", "Against our Directors 2 - - N.A. - -")
    rows = tables.cases([page])["rows"]
    assert rows["company"]["tax"] == 8 and rows["company"]["amount_cr"] == pytest.approx(394.8) and rows["directors"]["criminal"] == 2


def test_the_layout_with_a_row_for_each_kind_of_case():
    page = ("Summary of outstanding litigation (₹ in million) Nature of cases Number of cases Amount involved Litigation involving our Company "
            "Criminal proceedings against our Company Nil Nil Civil proceedings against our Company 2 6.00 Actions by statutory or regulatory authorities Nil Nil Tax proceedings 142 100.00")
    row = tables.cases([page])["rows"]["company"]
    assert (row["criminal"], row["civil"], row["tax"]) == (0, 2, 142) and row["amount_cr"] == pytest.approx(10.6)


WORTH = "Summary of restated financial information (₹ in million) Particulars March 31, 2026 March 31, 2025 Net worth 1,000.00 900.00"


def test_a_directors_case_is_not_weighed_as_the_companys():
    page = entity_table("Criminal proceedings Tax proceedings Statutory or regulatory proceedings Disciplinary actions by SEBI or stock exchanges Material civil litigation",
                        "Against our Company - 1 - - - 1.00", "Against our Directors - - - - 1 1,600.00")
    level, text = outcome([page, WORTH], "litigation")
    assert level == rhp.MEDIUM  # not "160% of its net worth", which the company would owe
    assert text.startswith("1 case pending against the company and its subsidiaries, involving about ₹0.1 crore, 0.1% of its net worth")
    assert "1 case against its promoters or directors, about ₹160 crore" in text


def test_an_unread_table_is_not_a_clean_one():
    assert {c["id"] for c in rhp.scan_pages(["We make biscuits."]).unread} == {"criminal-proceedings", "litigation", "losses", "offer-for-sale"}


# ── customers and suppliers ──

def test_the_share_of_the_top_customers_over_the_periods():
    level, text = outcome(["Our top ten customers contributed ₹1,234.56 million, ₹1,100.00 million and ₹900.00 million, or 58.51%, 54.75% and 53.51% of our revenue from operations."], "customer-concentration")
    assert level == rhp.HIGH and text == "The top 10 customers bring 54% to 59% of revenue over the periods shown (we couldn't tell which is the latest)."


@pytest.mark.parametrize("text,said", [
    ("In Fiscal 2026 over 57% of our revenue from operations came from our top ten customers.", "The top 10 customers bring about 57% of revenue."),
    ("Revenue from our top customer represented 83.10%, 97.00% and 90.20% of our revenue from operations.", "The largest customer alone brings 83% to 97% of revenue over the periods shown (we couldn't tell which is the latest)."),
    ("% of revenue from operations Top 10 customers 1,422.74 42.61 1,074.96 36.87 875.56 48.01 Total", "The top 10 customers bring 37% to 48% of revenue over the periods shown (we couldn't tell which is the latest)."),
])
def test_other_ways_to_say_it(text, said):
    assert outcome([text], "customer-concentration")[1] == said


def test_the_largest_one_is_not_called_the_top_ten():
    page = "We depend on our top 10 customers, with our largest customer contributing 30.19% of our revenue from operations."
    level, text = outcome([page], "customer-concentration")
    assert level == rhp.HIGH and text == "The largest customer alone brings about 30.19% of revenue."


@pytest.mark.parametrize("text", [
    "Trade receivables from our top ten customers were 45% of total receivables against revenue.",
    "We lost two clients among our top 10 customers, which contributed 4.80% of our revenue.",
    "The top 10 customers of our Company do not contribute more than 50% of our revenue, so they are not named.",
    "73.16% Revenue from operations from our top ten customers (₹ in million) 3,110.34 4,258.31",
])
def test_a_share_of_something_else_is_not_taken_and_not_called_clear(text):
    assert outcome([text], "customer-concentration")[0] == "unread"


def test_suppliers_say_how_many():
    assert outcome(["Purchases from our top 5 suppliers were 71.00% and 69.00% of our total purchases."], "supplier-concentration") == (
        rhp.HIGH, "The top 5 suppliers provide 69% to 71% of purchases over the periods shown (we couldn't tell which is the latest).")


# ── the rest ──

def test_general_purposes_are_an_object_of_the_issue():
    objects = "Objects of the Issue. The Net Proceeds will be used for: 1. Repayment of borrowings 1,000.00 2. General corporate purposes(1) [●] (1) To be finalised on determination of the Issue Price. Out of ₹200 million"
    assert outcome([objects], "general-corporate-purposes") == (rhp.LOW, "Part of the money is for general corporate purposes. How much isn't stated yet.")
    loan = "Our working capital loan from the bank is sanctioned for general corporate purposes of ₹ 30 million."
    assert outcome([loan], "general-corporate-purposes")[0] == "clear"


def test_cash_flow_has_to_have_happened_and_from_the_business():
    assert outcome(["We have experienced negative cash flows from operating activities in Fiscal 2026."], "negative-cash-flow")[0] == rhp.MEDIUM
    assert outcome(["Negative cash flows from operating activities in future could harm us."], "negative-cash-flow")[0] == "clear"
    assert outcome(["We have had negative cash flows from investing activities."], "negative-cash-flow")[0] == "clear"
    level, text = outcome(["We have experienced negative cash flows from operating activities as our loan portfolio and disbursements grew."], "negative-cash-flow")
    assert level == rhp.LOW and "lender" in text


def test_pledged_shares():
    assert outcome(["The shares of one of our Promoters, constituting 100.00% of its capital, are pledged to a lender."], "promoter-pledge")[0] == rhp.HIGH
    assert outcome(["None of the Equity Shares held by our Promoters are pledged or encumbered."], "promoter-pledge")[0] == "clear"
    assert outcome(["N one of the Equity Shares held by our Promoters are pledged."], "promoter-pledge")[0] == "clear"  # as extraction can part it
    assert outcome(["Shares held by our Promoters had been pledged to a lender. The pledge on them has been released before this filing."], "promoter-pledge")[0] == rhp.LOW
    assert outcome(["Guarantees by our Promoters; the equity shares of a subsidiary are pledged."], "promoter-pledge")[0] == "clear"


def test_related_party_row_of_a_table():
    level, text = outcome(["Revenue from Operations 1,579.92 2,558.14 Total Related Party Transactions as a percentage of Revenue from Operations (%) 25.98 26.44 36.68 43.50 For further details"], "related-party")
    assert level == rhp.HIGH and "25.98%, 26.44%, 36.68%, 43.5%" in text


@pytest.mark.parametrize("amount,unit,worth", [("1,000", "million", 100), ("250", "lakhs", 2.5), ("5", "crore", 5), ("2", "billion", 200), ("10,000", "thousand", 1), ("10,000", "000", 1)])
def test_units(amount, unit, worth):
    assert tables.crore(amount, unit) == pytest.approx(worth)


@pytest.mark.parametrize("words", ["promoters ", "Against our Company 1 2 3 4 ", "profit for the year ", "(1,234.5) ", "- ", "1,234.56 12.3 ", "top ten customers ", "offer for sale of ",
                                   "fresh issue of up to ", "criminal proceedings against our Company ", "general corporate purposes ", "we have incurred losses ", "negative cash flows "])
def test_a_page_made_to_be_slow_costs_by_its_length_only(words):
    lead = "restated before tax comprehensive expenses for the year against our company criminal amount total equity total assets net proceeds top ten customers "

    def seconds(size):
        page, best = lead + words * (size // len(words)), 9e9
        for _ in range(2):
            began = time.process_time()
            rhp.scan_pages([page])
            best = min(best, time.process_time() - began)
        return best

    assert seconds(80_000) < 0.5 + 16 * seconds(10_000)  # eight times the length; were it squared, 64 times


def test_a_maker_of_cables_is_not_a_lender():
    cover = ["ACME CABLES LIMITED. " + "Our offer. " * 200 + "Book running lead managers: BIG BANK LIMITED"] + [""]
    page = "We have had negative cash flows from operating activities. The disbursement of the subsidy is delayed."
    assert outcome([*cover, page], "negative-cash-flow")[0] == rhp.MEDIUM
    assert outcome(["ACME SMALL FINANCE BANK LIMITED", page], "negative-cash-flow")[0] == rhp.LOW


# ── the latest period, not the first column ──

def summary_of(periods: str, row: str) -> str:
    return f"Summary of restated financial information (₹ in million) Particulars {periods} Equity share capital 10.00 {row} Revenue"


def test_net_worth_is_the_latest_whichever_way_the_columns_run():
    row = "Net worth 1,000.00 2,000.00 3,000.00"
    assert tables.net_worth([summary_of("March 31, 2022 March 31, 2023 March 31, 2024", row)]) == pytest.approx(300)
    assert tables.net_worth([summary_of("June 30, 2024 March 31, 2024 March 31, 2023", row)]) == pytest.approx(100)


def test_net_worth_under_a_scrambled_heading_is_left_to_another_page_or_not_told():
    scrambled = summary_of("June 30, 2023 June 30, 2024 March 31, 2022 March 31, 2023 March 31, 2024", "Net worth 4,273.51 18,254.13 40,748.37 27,047.93 44,717.10")
    assert tables.net_worth([scrambled]) is None
    clear = summary_of("Fiscal 2022 Fiscal 2023 Fiscal 2024 June 30, 2023 June 30, 2024", "Net worth 4,273.51 18,254.13 40,748.37 27,047.93 44,717.10")
    assert tables.net_worth([scrambled, clear]) == pytest.approx(4471.71)


def test_total_equity_is_the_latest_too():
    sheet = ("Restated balance sheet (₹ in million) Particulars As at March 31, 2022 As at March 31, 2023 Total assets 9.00 9.00 EQUITY AND LIABILITIES "
             "Other equity 1.00 1.00 Total equity 100.00 700.00 Liabilities")
    assert tables.net_worth([sheet]) == pytest.approx(70)


def test_related_party_is_judged_by_the_latest_period():
    row = "Related party transactions as a percentage of revenue from operations (%) 6.55% 2.32% 2.14% 0.93% 253.18% Our"
    level, said = outcome(["Particulars June 30, 2024 June 30, 2023 March 31, 2024 March 31, 2023 March 31, 2022 " + row], "related-party")
    assert level == "low" and "came to 6.55% of revenue in the latest period" in said and "253.18%" in said
    level, said = outcome(["Particulars " + row], "related-party")  # no periods: told, but never as high
    assert level == "medium" and "couldn't tell which is the latest" in said


def test_a_sentence_with_part_of_a_year_first_has_its_latest_first():
    level, said = outcome(["The percentage of related party transactions to our revenue from operations in the five-month period ended "
                           "August 31, 2024 and Fiscals 2022, 2023 and 2024 was 6.69%, 96.68%, 32.05% and 11.87% respectively."], "related-party")
    assert level == "low" and "came to 6.69% of revenue in the latest period" in said


def test_customers_are_judged_by_the_latest_period():
    level, said = outcome(["During Fiscals 2022, 2023 and 2024 our top 10 customers contributed 85.00%, 60.00% and 20.00%, respectively, of our revenue from operations."], "customer-concentration")
    assert level != "high" and "20% of revenue in the latest period (20% to 85% over all shown)" in said


def test_two_groups_of_customers_are_not_two_periods():
    _, said = outcome(["Our top five and top 10 customers contributed to 38.60% and 55.70% of our revenue from operations in the six-month period ended September 30, 2025."], "customer-concentration")
    assert "The top 10 customers bring about 55.7% of revenue" in said
