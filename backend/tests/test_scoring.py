import pytest

from stocksense.scoring import WEIGHTS, metric_score, score_stock
from stocksense.sectors import sector_code

INFOSYS = {"pe": 24.2, "roe": 31, "de": 0.08, "margin": 17.2, "promoter": 14.7, "cagr": 12.8}


def test_weights_sum_to_one():
    assert abs(sum(WEIGHTS.values()) - 1) < 1e-9


@pytest.fixture
def curves(monkeypatch):
    monkeypatch.setattr("stocksense.scoring.CUTOFFS", "curves")


def test_full_score_matches_hand_calculation():
    result = score_stock(INFOSYS, "it")
    parts = {
        "pe": 40 + 30 * (38 - 24.2) / (38 - 14),
        "roe": 100,                      # past 23%, as far beyond 15 as 15 is from 7
        "de": 100 - 30 * 0.08 / 0.5,
        "margin": 70 + 30 * (17.2 - 15) / (15 - 4),
        "promoter": 40 * 14.7 / 25,
        "cagr": 40 + 30 * (12.8 - 5) / (15 - 5),
    }
    assert result.composite == round(sum(parts[k] * WEIGHTS[k] for k in WEIGHTS))
    assert result.coverage == 6


def test_one_switch_brings_the_old_curves_back(curves):
    result = score_stock(INFOSYS, "it")
    parts = {
        "pe": 100 - (24.2 - 8) / 42 * 100,
        "roe": 31 / 50 * 100,
        "de": 100 - 0.08 / 3.5 * 100,
        "margin": 17.2 / 38 * 100,
        "promoter": 14.7 / 80 * 100,
        "cagr": 12.8 / 55 * 100,
    }
    expected = sum(parts[k] * WEIGHTS[k] for k in WEIGHTS)
    assert result.composite == round(expected)
    assert result.coverage == 6


def test_missing_metrics_renormalise_weights():
    partial = {**INFOSYS, "promoter": None, "cagr": None}
    result = score_stock(partial, "it")
    assert result.coverage == 4
    known = {k: metric_score(k, v, "it") for k, v in partial.items() if v is not None}
    expected = sum(known[k] * WEIGHTS[k] for k in known) / sum(WEIGHTS[k] for k in known)
    assert result.composite == round(expected)


def test_no_score_without_balance_sheet_data():
    # Profitable-looking numbers but no ROE or D/E (typical of negative equity).
    distressed = {"pe": 3.7, "roe": None, "de": None, "margin": 82, "promoter": 75, "cagr": 2}
    assert score_stock(distressed, "telecom").composite is None


def test_implausibly_low_pe_scores_neutral():
    assert metric_score("pe", 3.0, "it") == 50
    assert metric_score("pe", 6.0, "it") > 85


def test_too_few_metrics_gives_no_score():
    assert score_stock({"pe": 20, "roe": 15, "de": None}, "it").composite is None


def test_lenders_and_utilities_may_owe_more():
    assert metric_score("de", 8, "bank") == 50  # not judged: deposits are its business
    assert metric_score("de", 1.5, "nbfc") > 70 > metric_score("de", 1.5, "utilities") > 40 > metric_score("de", 1.5, "it")
    assert metric_score("de", 8, "it") == 0


def test_loss_making_pe_scores_zero_and_newage_is_flat():
    assert metric_score("pe", -12, "it") == 0
    assert metric_score("pe", 320, "newage") == 40


def test_scores_are_clamped():
    assert metric_score("pe", 500, "it") == 0
    assert metric_score("de", 0, "it") == 100
    assert metric_score("roe", 90, "it") == 100
    assert metric_score("margin", -5, "it") == 0


def test_sector_codes_use_industry_first():
    assert sector_code("Financial Services", "Banks - Regional") == "bank"
    assert sector_code("Financial Services", "Credit Services") == "nbfc"
    assert sector_code("Financial Services", "Insurance - Life") == "finance"
    assert sector_code("Technology", "Information Technology Services") == "it"
    assert sector_code(None, None) == "general"


# ── teaching layer ────────────────────────────────────────────────────────────
from stocksense import scoring as _scoring  # noqa: E402 — kept next to the tests that use it


@pytest.mark.parametrize("cutoffs", ["lines", "curves"])
def test_score_ranges_are_the_curves_read_backwards(cutoffs, monkeypatch):
    monkeypatch.setattr(_scoring, "CUTOFFS", cutoffs)
    for sector in ("it", "bank", "general", "nbfc", "utilities"):
        for metric in _scoring.WEIGHTS:
            bands = _scoring.healthy_range(metric, sector)
            if bands is None:
                continue
            assert _scoring.metric_score(metric, bands["strong_from"], sector) == pytest.approx(70, abs=0.5)
            assert _scoring.metric_score(metric, bands["fair_from"], sector) == pytest.approx(40, abs=0.5)


def test_range_text_reads_naturally():
    assert _scoring.healthy_range("roe", "it")["text"] == "Strong: 15% or more · Fair: 7–15% · Weak: below 7%"
    assert _scoring.healthy_range("pe", "it")["text"] == "Strong: 14 or less · Fair: 14–38 · Weak: above 38"
    assert _scoring.healthy_range("de", "it")["text"] == "Strong: 0.5 or less · Fair: 0.5–1.0 · Weak: above 1.0"
    assert _scoring.healthy_range("pe", "newage") is None and _scoring.healthy_range("de", "bank") is None


def test_the_old_ranges_read_as_they_did(curves):
    assert _scoring.healthy_range("roe", "it")["text"] == "Strong: 35% or more · Fair: 20–35% · Weak: below 20%"
    assert _scoring.healthy_range("pe", "it")["text"] == "Strong: 21 or less · Fair: 21–33 · Weak: above 33"
    assert _scoring.healthy_range("pe", "newage") is None


SECTORS = [*_scoring.SECTOR_LABELS, "unheard of"]


def test_the_word_is_the_range_read_out():
    """Whatever the figure, the word is the one the range beside it gives for the figure as shown."""
    for sector in SECTORS:
        for metric in _scoring.WEIGHTS:
            bands = _scoring.healthy_range(metric, sector)
            if bands is None:
                assert _scoring.explain(metric, 10, sector)["verdict"] == "not judged"
                continue
            sign = 1 if bands["higher_is_better"] else -1
            for v in (x / 4 for x in range(-20, 400)):
                if metric == "pe" and v < 4:
                    continue
                word = "strong" if sign * v >= sign * bands["strong_from"] else "fair" if sign * v >= sign * bands["fair_from"] else "weak"
                assert _scoring.explain(metric, round(v, 1), sector)["verdict"] == word or abs(v - round(v, 1)) > 0
    assert _scoring.word_for("roe", 14.96, "it") == "strong"  # the page shows 15.0%
    assert _scoring.word_for("roe", 14.94, "it") == "fair"
    assert _scoring.word_for("de", 0.504, "it") == "strong" and _scoring.word_for("de", 0.506, "it") == "fair"


def test_the_least_bad_of_a_poor_group_is_never_strong():
    for sector in SECTORS:
        assert _scoring.word_for("margin", 1.9, sector) == "weak" == _scoring.word_for("margin", -3, sector)
        assert _scoring.word_for("roe", 6.9, sector) == "weak"
        assert _scoring.word_for("cagr", 4.9, sector) == "weak"
        if sector != "newage":
            assert _scoring.word_for("pe", 50.1, sector) == "weak"
        weak, strong = _scoring.lines("margin", sector)
        assert 2 <= weak < strong


def test_a_figure_says_what_it_is_compared_with():
    assert "IT Services companies over ten years, 2017 to 2026" in _scoring.explain("pe", 20, "it")["yardstick"]
    assert "all companies" in _scoring.yardstick("margin", "general") and "too few" not in _scoring.yardstick("margin", "general")
    assert "too few of its own kind" in _scoring.yardstick("margin", "defence")
    assert "bank deposit" in _scoring.yardstick("roe", "bank")
    assert "RBI" in _scoring.yardstick("de", "nbfc") and "twice" in _scoring.yardstick("de", "utilities")
    assert _scoring.yardstick("de", "bank") is None and _scoring.yardstick("pe", "newage") is None


def test_a_figure_beside_a_line_says_so():
    assert _scoring.explain("roe", 15.6, "consumer")["note"] == ("It is right beside the line between fair and strong (15%), so a small change can change the word.")
    assert "weak and fair (38)" in _scoring.explain("pe", 39, "it")["note"]
    assert _scoring.explain("roe", 31, "it")["note"] is None
    assert _scoring.explain("de", 3.1, "nbfc")["note"].startswith("Banks and NBFCs lend") and "(3.0)" in _scoring.explain("de", 3.1, "nbfc")["note"]
    assert "beside" not in (_scoring.explain("pe", -5, "it")["note"] + _scoring.explain("pe", 2.5, "it")["note"])


def test_explain_special_cases():
    assert _scoring.explain("roe", 31, "it")["verdict"] == "strong"
    assert _scoring.explain("pe", -5, "it")["verdict"] == "weak"
    assert _scoring.explain("pe", 2.5, "it")["verdict"] == "unclear"
    assert _scoring.explain("pe", 80, "newage")["verdict"] == "not judged"
    assert "lend borrowed money" in _scoring.explain("de", 8, "bank")["note"]


@pytest.mark.parametrize(("sector", "industry", "code"), [
    ("Consumer Defensive", "Education & Training Services", "consumer"), ("Consumer Defensive", "Discount Stores", "consumer"), ("Consumer Defensive", "Packaged Foods", "fmcg"),
    ("Technology", "Consumer Electronics", "electronics"), ("Technology", "Computer Hardware", "electronics"), ("Technology", "Information Technology Services", "it"),
    ("Consumer Cyclical", "Packaging & Containers", "materials"), ("Consumer Cyclical", "Apparel Retail", "consumer"),
])
def test_an_industry_yahoo_files_too_broadly_gets_the_label_that_fits(sector, industry, code):
    assert sector_code(sector, industry) == code
