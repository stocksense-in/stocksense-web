import pytest

from stocksense import headline_labels as hl
from stocksense.llm import Reply


@pytest.mark.parametrize("url,headline", [
    ("http://www.thehindu.com/news/national/nia-takes-over-italian-marines-case/article4569791.ece",
     "nia takes over italian marines case"),
    ("https://economictimes.indiatimes.com/news/rbi-hikes-repo-rate-by-50-bps-to-4-90/articleshow/92068519.cms",
     "rbi hikes repo rate by 50 bps to 4 90"),
    ("https://www.reuters.com/article/india-economy-idUSL3N0CO1AB20130401", None),  # too few words
    ("https://example.com/2013/04/01/", None),
    ("https://example.com/story.php?id=123", None),
    ("https://www.ndtv.com/india-news/sensex-falls-600-points-on-oil-worries-1234567", "sensex falls 600 points on oil worries"),
])
def test_headline_from_url(url, headline):
    assert hl.headline_from_url(url) == headline


def test_label_keeps_the_first_direction_and_the_model():
    class Fake:
        def ask(self, system, user, schema, max_tokens=0):
            assert user == "opec cuts output" and schema is hl.SCHEMA
            return Reply({"topic": "oil", "region": "Middle East", "sectors": [
                {"sector": "Aviation", "direction": "negative"}, {"sector": "Aviation", "direction": "unclear"}]}, "fake@1", 0.1)

    got = hl.label(Fake(), "opec cuts output")
    assert got == hl.Label("oil", "Middle East", {"Aviation": "negative"}, "fake@1", hl.VERSION)
    assert set(hl.SECTORS) >= {"Aviation", "Banking"} and all(name in hl.SYSTEM for name in hl.TOPICS)
