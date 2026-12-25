# Would the StockSense score have helped? (25 December 2026, first run 23 December)

**We still can't show that it would.** The first run had results only for companies that are still listed. This one adds 260 that
have since left the exchange, which fills about half of the gap. The answer is the same: companies marked Strong did not clearly do better than
those marked Weak, over one year or three. And the companies we still can't score could still turn the answer round, so the bar
we set beforehand for a fair test is **not met**. There is still no page about this on the site.

| | 1 year | 3 years |
|---|---|---|
| Strong minus Weak, average return | +1.0 points (−2.7 to +4.8) | −1.6 points (−14.4 to +11.1) |
| Dates Strong was ahead | 59% of 27 | 52% of 23 |
| If every departed share we can't score had been Strong | −7.0 points | −29.1 points |
| If every one had been Weak | +4.7 points | +11.6 points |

Points are percentage points of total return over the whole period, not a year. Brackets are 95% intervals.

- **Fewer Strong companies than Weak ones lost half their value** (4.7% against 7.0% after a year, 10.1% against 15.2% after three). It looks real among the companies
  we could score, but it fails the same fairness test, and Fair companies did at least as well as Strong. So it is a lead, not a finding, and it stays off the site. See [below](#fewer-lost-half-a-lead-not-a-finding).
- **Don't quote the "beat the NIFTY 500" or "beat the middle share" figures** as a success. Strong, Fair **and** Weak all did. See [below](#beating-the-index-says-nothing-about-the-score).

## What was tested

- **The score:** the published one, `blend.py` on `scoring.py`, run on past dates from what had been filed by then.
- **Dates:** each 30 June and 31 December from 2012, bought at the next trading day's close in equal amounts, held one
  or three years, with dividends. 27 dates for one year and 23 for three. None had to be left out this time for having under 300 scored companies.
- **Shares:** main-board shares that traded on 80% of the last 60 days with a middle daily turnover of ₹10 lakh.
  On average 789 scored companies a date (one year), out of 1,239 that could be traded; 1,716 different ones in all.
- **Fixed first:** the rules, the words "helped" and "hurt" and the two tests of fairness were committed (`91fc594`) before any return was computed,
  and how the departed companies are brought in (`4aee4e2`) before any of them had been scored. Nothing in the score was changed or tuned.

Code: `backend/stocksense/track_record.py`. `python -m stocksense track-record --departed E:/stocksense/departed` prints every table here; without `--departed` it
counts listed companies only. Data: the lake as of 24 December 2026. Resampling uses seed 7.

### What changed since the first run

- **Companies that left the exchange:** their results and shareholding patterns were fetched from NSE under their old symbols and kept apart from the lake. The site has no sector for them, so it
  comes from the kind of results they file (bank, lender, insurer, or general).
- **Results that were filed again** now count from their first filing. The first run had only the later date for most 2016 quarters, which is why it scored 65 companies on 31 December 2016 and this one 740.
- **Prices:** the three mistakes that the first run put right by hand are now right in the lake itself (decision 38).

## Can it be tested fairly?

**1. The missing figures: good enough.** Return on equity and debt to equity (35% of the score) need a balance sheet.
The lake has them from March 2025 only, and the published score refuses a company without one of them. The study uses
the other four figures, with the weights scaled up as the score does for any missing figure. Promoter holding starts
with the December 2015 quarter. Where both scores can be worked out they agree well, against a bar of 0.80 and two in three:

| Date | Companies | Rank correlation | Same band | Middle gap |
|---|---|---|---|---|
| 2025-06-30 | 1134 | 0.93 | 82% | 4 |
| 2025-12-31 | 974 | 0.93 | 82% | 4 |
| 2026-06-30 | 1008 | 0.93 | 81% | 4 |
| 2026-12-24 | 1200 | 0.92 | 81% | 4 |

In the first run the rebuilt full score also agreed with the one live on the site on 22 December: rank correlation 0.95, same band for 89%
(1,204 companies); the stand-in 0.89 and 80%. This says the stand-in is close today. It can't say so for 2013.

**2. The missing companies: still not good enough.** Over the 27 dates, 3,251 times a share could be traded that has since left the exchange. 1,619 of those can now be scored; in the first run it
was none. That leaves about 60 a date without a score, about one tradable share in twenty (68 a date, or one in sixteen, on the three-year dates). Seven in ten of them have recent results
but with gaps: under three years of them, or a quarter or the number of shares missing. The rest have nothing recent or nothing at all.

They matter: they returned 0% over a year on average, against 22% for everything that could be traded, and 20% of them lost half. The rule set beforehand was that the sign of the average difference must
hold with every one of them counted as Strong, then as Weak. It doesn't, at either horizon, in any version:

| Strong − Weak, with the unscored departed shares | 1 year, as Strong | as Weak | 3 years, as Strong | as Weak |
|---|---|---|---|---|
| all dates | -7.0 | +4.7 | -29.1 | +11.6 |
| ₹1 crore a day or more | -3.1 | +1.5 | -16.1 | +3.6 |
| from June 2019 | -6.8 | +0.6 | -35.8 | +2.7 |
| if they had ended worth nothing | -10.2 | +5.2 | -40.2 | +14.5 |
| *first run, all dates* | *-11.2* | *+8.1* | *-50.8* | *+23.9* |

The range is a little over half as wide as it was. All of them being Strong isn't likely: of the departed shares we could score, 14% were Strong, 43% Fair and 42% Weak, almost the
same as among companies still listed (14%, 45%, 41%). But the rule was made strict on purpose, before we knew what it would say, and it stands.

| Date | Could be traded | Scored | Left the exchange since | …of those, scored | With the full score |
|---|---|---|---|---|---|
| 2012-06-30 | 664 | 377 | 179 | 99 | 0 |
| 2012-12-31 | 808 | 446 | 213 | 104 | 0 |
| 2013-06-30 | 641 | 362 | 146 | 73 | 0 |
| 2013-12-31 | 706 | 418 | 150 | 83 | 0 |
| 2014-06-30 | 914 | 540 | 199 | 106 | 0 |
| 2014-12-31 | 983 | 590 | 199 | 112 | 0 |
| 2015-06-30 | 932 | 719 | 170 | 130 | 0 |
| 2015-12-31 | 1025 | 694 | 176 | 69 | 0 |
| 2016-06-30 | 1052 | 741 | 177 | 67 | 0 |
| 2016-12-31 | 1163 | 740 | 188 | 25 | 0 |
| 2017-06-30 | 1236 | 847 | 182 | 74 | 0 |
| 2017-12-31 | 1301 | 871 | 180 | 70 | 0 |
| 2018-06-30 | 1166 | 788 | 127 | 77 | 0 |
| 2018-12-31 | 1054 | 711 | 100 | 64 | 0 |
| 2019-06-30 | 1027 | 757 | 94 | 65 | 0 |
| 2019-12-31 | 993 | 693 | 74 | 43 | 0 |
| 2020-06-30 | 997 | 727 | 73 | 41 | 0 |
| 2020-12-31 | 1199 | 841 | 83 | 50 | 0 |
| 2021-06-30 | 1427 | 957 | 98 | 56 | 0 |
| 2021-12-31 | 1544 | 1036 | 103 | 56 | 0 |
| 2022-06-30 | 1572 | 1060 | 82 | 45 | 0 |
| 2022-12-31 | 1623 | 827 | 72 | 31 | 0 |
| 2023-06-30 | 1645 | 871 | 59 | 19 | 0 |
| 2023-12-31 | 1825 | 1090 | 47 | 21 | 0 |
| 2024-06-30 | 1923 | 1105 | 36 | 17 | 0 |
| 2024-12-31 | 2009 | 1234 | 26 | 11 | 0 |
| 2025-06-30 | 2013 | 1261 | 18 | 11 | 1134 |
| 2025-12-31 | 2066 | 1011 | 9 | 3 | 974 |
| 2026-06-30 | 2181 | 1048 | 8 | 1 | 1008 |
| 2026-12-24 | 2220 | 1259 | 0 | 0 | 1200 |

The rest of the gap between "could be traded" and "scored" is companies without three years of results behind them (new
listings), funds that trade like shares, and quarters missing from the lake.

## What the companies did

Averages are over dates; "middle share" is the company in the middle; "worst fall" is the deepest drop of the whole group from a high while held.

### One year (27 dates)

| Group | Dates | Companies a date | Average | Middle share | Lost money | Lost half | Usual worst fall | Deepest fall |
|---|---|---|---|---|---|---|---|---|
| Strong | 27 | 108 | 23 | 11 | 44 | 5 | -22 | -47 |
| Fair | 27 | 356 | 27 | 15 | 40 | 4 | -20 | -44 |
| Weak | 27 | 325 | 22 | 9 | 46 | 7 | -24 | -48 |
| every scored company | 27 | 789 | 24 | 12 | 43 | 5 | -22 | -46 |
| left the exchange since, not scored | 27 | 60 | 0 | -4 | 55 | 20 | -26 | -54 |
| everything that could be traded | 27 | 1239 | 22 | 10 | 44 | 6 | -22 | -44 |
| Capital first | 19 | 10 | 11 | 10 | 40 | 0 | -15 | -39 |
| Capital first: the 12 shown | 19 | 9 | 11 | 10 | 40 | 0 | -16 | -39 |
| Capital first: its size only | 27 | 32 | 15 | 12 | 32 | 0 | -14 | -36 |
| Balanced growth | 27 | 30 | 17 | 14 | 37 | 1 | -15 | -39 |
| Balanced growth: the 12 shown | 27 | 12 | 18 | 14 | 35 | 2 | -16 | -38 |
| Balanced growth: its size only | 27 | 91 | 16 | 12 | 36 | 1 | -15 | -35 |
| Growth seeker | 27 | 125 | 19 | 13 | 38 | 2 | -16 | -37 |
| Growth seeker: the 12 shown | 27 | 12 | 22 | 14 | 40 | 2 | -18 | -44 |
| Growth seeker: its size only | 27 | 272 | 19 | 13 | 39 | 2 | -17 | -37 |

### Three years (23 dates)

| Group | Dates | Companies a date | Average | Middle share | Lost money | Lost half | Usual worst fall | Deepest fall |
|---|---|---|---|---|---|---|---|---|
| Strong | 23 | 101 | 84 | 47 | 32 | 10 | -34 | -63 |
| Fair | 23 | 328 | 97 | 54 | 28 | 9 | -32 | -58 |
| Weak | 23 | 294 | 86 | 37 | 37 | 15 | -38 | -69 |
| every scored company | 23 | 722 | 91 | 47 | 32 | 12 | -34 | -62 |
| left the exchange since, not scored | 23 | 68 | 4 | -18 | 56 | 40 | -41 | -79 |
| everything that could be traded | 23 | 1116 | 84 | 40 | 34 | 14 | -34 | -64 |
| Capital first | 15 | 8 | 52 | 45 | 28 | 0 | -28 | -47 |
| Capital first: the 12 shown | 15 | 8 | 52 | 45 | 28 | 0 | -28 | -47 |
| Capital first: its size only | 23 | 23 | 50 | 41 | 18 | 1 | -23 | -37 |
| Balanced growth | 23 | 25 | 55 | 46 | 24 | 3 | -26 | -48 |
| Balanced growth: the 12 shown | 23 | 12 | 58 | 53 | 24 | 4 | -28 | -53 |
| Balanced growth: its size only | 23 | 72 | 55 | 42 | 22 | 2 | -24 | -40 |
| Growth seeker | 23 | 106 | 66 | 44 | 26 | 6 | -27 | -44 |
| Growth seeker: the 12 shown | 23 | 12 | 86 | 66 | 24 | 4 | -29 | -55 |
| Growth seeker: its size only | 23 | 230 | 69 | 46 | 26 | 6 | -26 | -46 |

The NIFTY 500 with dividends averaged +15% over one year and +54% over three; its usual worst fall was 14% and 23%.

### Strong against Weak

| Strong − Weak | 1 year | 95% interval | Ahead | 3 years | 95% interval | Ahead |
|---|---|---|---|---|---|---|
| average | +1.0 | -2.7 to +4.8 | 59% of 27 | -1.6 | -14.4 to +11.1 | 52% of 23 |
| middle share | +2.4 | -1.3 to +6.1 | 70% of 27 | +9.9 | -2.3 to +22.2 | 70% of 23 |
| share that lost money | -2.1 | -5.1 to +1.3 | 26% of 27 | -5.0 | -8.7 to -1.7 | 26% of 23 |
| share that lost half | -2.3 | -3.3 to -1.3 | 15% of 27 | -5.1 | -7.5 to -3.0 | 13% of 23 |
| largest 100, average | +1.4 | -4.9 to +9.8 | 41% of 27 | +4.1 | -12.8 to +25.1 | 48% of 23 |
| 101st to 250th | +7.7 | -0.1 to +17.1 | 59% of 27 | +12.5 | -18.5 to +44.9 | 61% of 23 |
| 251st to 500th | -0.2 | -7.6 to +7.0 | 56% of 27 | +6.6 | -17.8 to +30.1 | 57% of 23 |
| smaller | -1.1 | -6.4 to +4.2 | 45% of 22 | -9.3 | -26.5 to +9.8 | 39% of 18 |
| ₹1 crore a day or more | +0.0 | -3.9 to +4.0 | 52% of 23 | -2.6 | -16.4 to +10.4 | 47% of 19 |
| from June 2019 | -1.7 | -6.1 to +2.3 | 54% of 13 | -8.5 over 9 dates | too few dates |  |
| fixed curves alone | -4.4 | -12.3 to +2.8 | 44% of 27 | -13.5 | -33.5 to +7.4 | 35% of 23 |
| next year's score (a check) | +10.9 | +6.8 to +15.2 | 93% of 27 | +15.4 | +0.4 to +32.3 | 74% of 23 |

- **On average, no clear difference.** That holds at both horizons, and for every check named beforehand that had enough dates.
- **The split by size is gone.** The first run had Strong ahead among the 250 largest and well behind among the smallest (−28.5 points over three years). None of the eight
  comparisons by size is clear now. That was the missing companies and chance, as the first report suspected.
- **It isn't steady.** Over one year Strong trailed on all six dates from June 2019 to December 2021, and led on all six from June 2022 to December 2024.
- **The test can see a link when there is one.** With each company's score from a year *later*, Strong beat Weak by 10.9 points over
  the year (+6.8 to +15.2). That is not a result anyone could have had; it shows the method isn't blind.

### The order carries very little

The rank correlation of score with return was +0.068 over one year (+0.042 to +0.096) and +0.078 over three (+0.036 to +0.119). 1 would mean that the score puts every company in the right
order, and 0 that it says nothing. The intervals are above zero, so by the study's own word this "helped". In plain terms:

- Pick any two scored companies. The one with the higher score did better 52 times in 100 after a year, and 53 times after three. A coin gives 50.
- The order of the scores accounts for about half of one percent of the differences in the order of returns. The rest is everything else.
- It is weaker among shares trading ₹1 crore a day or more: +0.044 over one year and +0.041 over three, the second not clear of zero (worked out after the run).
- It counts scored companies only, so the missing ones can't be put to the same test.

It says something about hundreds of companies at once, and nothing useful about the ten somebody owns.

### Fewer lost half: a lead, not a finding

| Share of companies | Strong | Fair | Weak | Strong − Weak | 95% interval | Missing as Strong | as Weak |
|---|---|---|---|---|---|---|---|
| lost half, 1 year | 4.7% | 3.6% | 7.0% | -2.3 | -3.3 to -1.3 | **+2.8** | -4.5 |
| lost half, 3 years | 10.1% | 8.7% | 15.2% | -5.1 | -7.5 to -3.0 | **+6.4** | -9.9 |
| lost money, 1 year | 44.2% | 40.1% | 46.3% | -2.1 | -5.1 to +1.3 | **+2.7** | -4.0 |
| lost money, 3 years | 31.6% | 27.9% | 36.5% | -5.0 | -8.7 to -1.7 | **+4.4** | -8.7 |

The last two columns are the fairness test above, asked of these counts with the study's own `bounds`. They were added after the run had been read. (The study's tables call a clear difference below zero "hurt". Here
below zero is the good side: fewer companies lost.)

**What speaks for it.** Three of the four intervals exclude zero. A run makes 58 comparisons, so about three would do that by luck alone, but for "lost half" the difference is more than twice what its interval allows for chance, and
that isn't easily luck. It showed in the first run too, at both horizons, and shows among shares trading ₹1 crore a day or more.

**What speaks against it.**

- **It doesn't survive the fairness test.** Count the missing companies as Strong and *more* Strong companies lost half: 9.8% against 7.0% after a year, 21.6% against 15.2% after three. After three years,
  40% of the missing lost half, so where they belonged matters more here than for the average.
  That is the extreme case. If they had all fared alike, at least three in ten of them would have to be Strong for the difference to vanish, and among the departed we could score it was one in seven.
  So it is probably true. "Probably" is less than what we asked of the average, and we don't lower the bar for the one result that looks good.
- **A higher score isn't a safer one.** Fair companies lost half slightly less often than Strong ones, at both horizons. What stands out is Weak being worse, not Strong being good.
- **It isn't there among the 100 largest companies** (0.0 points over one year and +1.8 over three, also worked out afterwards), the ones most beginners know.
- **The dates overlap.** 23 dates of three years each hold only four or five separate three-year stretches, so those intervals are rough, and probably too narrow.
- **It wasn't the question.** The rule for "helped" was written for the average return. This is one of several other things the study counts.

So the site doesn't mention it. It would be read as "Strong companies are safe", when one in ten of them lost half in three years.

### Beating the index says nothing about the score

Strong, Fair **and** Weak all came out ahead of the NIFTY 500 on average (+7.1, +11.4 and +6.1 points over one year; +30.5, +43.2 and +32.1 over three), and all three "helped" against the middle share. A
yardstick that the Weak companies pass too can't tell us that the score works. The first report put it down mostly to the companies that were missing. Half of them are back now and it is still there: everything that could be traded
averaged 22% a year against the index's 15%. So most of it comes from equal amounts in hundreds of mostly small companies, before costs, where a few very large winners lift the average. The middle share
returned 10%. Some of it is still the missing companies.

### Year by year (one year held)

| Bought | Strong | Fair | Weak | NIFTY 500 | Middle share | Strong / Weak companies |
|---|---|---|---|---|---|---|
| 2012-06-30 | -17 | 1 | -14 | 10 | -13 | 65 / 122 |
| 2012-12-31 | -2 | 2 | -14 | 4 | -13 | 80 / 146 |
| 2013-06-30 | 83 | 74 | 87 | 38 | 57 | 57 / 118 |
| 2013-12-31 | 87 | 78 | 63 | 40 | 48 | 62 / 142 |
| 2014-06-30 | 24 | 23 | 7 | 14 | 5 | 99 / 201 |
| 2014-12-31 | 14 | 20 | 11 | 1 | 7 | 91 / 231 |
| 2015-06-30 | 15 | 21 | 13 | 2 | 6 | 119 / 303 |
| 2015-12-31 | 8 | 9 | 2 | 5 | -2 | 114 / 329 |
| 2016-06-30 | 25 | 36 | 27 | 20 | 19 | 96 / 304 |
| 2016-12-31 | 53 | 66 | 71 | 36 | 40 | 90 / 286 |
| 2017-06-30 | -2 | 6 | -2 | 10 | -10 | 112 / 346 |
| 2017-12-31 | -29 | -22 | -31 | -1 | -32 | 108 / 414 |
| 2018-06-30 | -11 | -12 | -18 | 8 | -18 | 99 / 318 |
| 2018-12-31 | -15 | -16 | -18 | 9 | -18 | 97 / 265 |
| 2019-06-30 | -24 | -15 | -19 | -11 | -23 | 97 / 295 |
| 2019-12-31 | 19 | 35 | 37 | 19 | 17 | 85 / 274 |
| 2020-06-30 | 112 | 120 | 118 | 59 | 81 | 98 / 263 |
| 2020-12-31 | 68 | 75 | 77 | 31 | 44 | 107 / 356 |
| 2021-06-30 | 4 | 3 | 7 | 1 | -6 | 119 / 430 |
| 2021-12-31 | 5 | 13 | 7 | 4 | -1 | 138 / 464 |
| 2022-06-30 | 35 | 41 | 32 | 24 | 22 | 141 / 441 |
| 2022-12-31 | 52 | 66 | 50 | 27 | 35 | 114 / 348 |
| 2023-06-30 | 81 | 76 | 76 | 40 | 44 | 128 / 365 |
| 2023-12-31 | 31 | 27 | 28 | 17 | 16 | 159 / 454 |
| 2024-06-30 | 2 | 4 | -2 | 5 | -5 | 139 / 475 |
| 2024-12-31 | -9 | -7 | -13 | 8 | -15 | 150 / 539 |
| 2025-06-30 | -1 | -2 | -1 | -1 | -7 | 161 / 544 |

### Year by year (three years held)

| Bought | Strong | Fair | Weak | NIFTY 500 | Middle share | Strong / Weak companies |
|---|---|---|---|---|---|---|
| 2012-06-30 | 57 | 121 | 79 | 74 | 32 | 65 / 122 |
| 2012-12-31 | 84 | 121 | 77 | 47 | 33 | 80 / 146 |
| 2013-06-30 | 122 | 136 | 122 | 60 | 65 | 57 / 118 |
| 2013-12-31 | 121 | 117 | 89 | 48 | 61 | 62 / 142 |
| 2014-06-30 | 80 | 88 | 59 | 40 | 44 | 99 / 201 |
| 2014-12-31 | 94 | 105 | 84 | 44 | 57 | 91 / 231 |
| 2015-06-30 | 61 | 84 | 47 | 36 | 25 | 119 / 303 |
| 2015-12-31 | 54 | 41 | 21 | 41 | 4 | 114 / 329 |
| 2016-06-30 | 5 | 35 | 10 | 43 | -4 | 96 / 304 |
| 2016-12-31 | 10 | 17 | 0 | 47 | -16 | 90 / 286 |
| 2017-06-30 | -22 | -18 | -32 | 7 | -44 | 112 / 346 |
| 2017-12-31 | -24 | -0 | -22 | 27 | -37 | 108 / 414 |
| 2018-06-30 | 43 | 55 | 62 | 54 | 17 | 99 / 318 |
| 2018-12-31 | 73 | 82 | 123 | 69 | 43 | 97 / 265 |
| 2019-06-30 | 58 | 86 | 81 | 43 | 37 | 97 / 295 |
| 2019-12-31 | 107 | 129 | 153 | 62 | 72 | 85 / 274 |
| 2020-06-30 | 232 | 219 | 199 | 99 | 128 | 98 / 263 |
| 2020-12-31 | 186 | 188 | 201 | 74 | 113 | 107 / 356 |
| 2021-06-30 | 147 | 138 | 178 | 75 | 77 | 119 / 430 |
| 2021-12-31 | 114 | 131 | 133 | 55 | 57 | 138 / 464 |
| 2022-06-30 | 159 | 151 | 147 | 83 | 75 | 141 / 441 |
| 2022-12-31 | 84 | 97 | 87 | 61 | 42 | 114 / 348 |
| 2023-06-30 | 90 | 106 | 76 | 46 | 31 | 128 / 365 |

### The profile screens

These are partial. The debt limit (from March 2025) and the pledge check (complete from December 2025) can't be rebuilt, so
"Capital first" and "Balanced growth" are only size, score and no red flags. Red-flag filings begin in 2015 and are few before 2018.
"Same size" is every scored company above the screen's size, so that line shows what the score and red-flag checks added.

| Screen | 1 year | 95% interval | Ahead | 3 years | 95% interval | Ahead |
|---|---|---|---|---|---|---|
| Capital first − NIFTY 500 | +0.7 | -6.4 to +9.0 | 42% of 19 | +3.4 | -13.7 to +24.2 | 40% of 15 |
| Balanced growth − NIFTY 500 | +1.5 | -3.8 to +8.2 | 41% of 27 | +1.5 | -14.1 to +21.3 | 35% of 23 |
| Growth seeker − NIFTY 500 | +4.0 | -1.5 to +10.3 | 59% of 27 | +12.3 | -3.6 to +27.8 | 65% of 23 |
| Capital first − same size | -0.0 | -6.4 to +7.5 | 42% of 19 | +2.7 | -17.2 to +25.9 | 33% of 15 |
| Balanced growth − same size | +1.1 | -2.2 to +5.3 | 48% of 27 | +0.3 | -9.3 to +12.5 | 35% of 23 |
| Growth seeker − same size | +0.6 | -1.0 to +2.4 | 56% of 27 | -2.9 | -7.1 to +1.0 | 48% of 23 |

- None of the three did clearly better than simply taking every company of its size.
- "Capital first" had five or more companies on only 19 and 15 dates, and about ten when it did. ₹1 lakh crore was a rare size in 2013.

### The full score, once

One date has a balance sheet and a finished year. It is one year, so it proves nothing, but it is the score as published:

| Bought | Band | Companies | Average | Middle share | Lost money |
|---|---|---|---|---|---|
| 2025-06-30 | Strong | 169 | -1.1 | -7.5 | 59 |
| 2025-06-30 | Fair | 529 | -1.9 | -9.7 | 66 |
| 2025-06-30 | Weak | 436 | -1.1 | -9.6 | 64 |

## Checks before trusting it

- **Filings with faults (added on 25 December, after the rules were fixed and the run had been made):** the same study without the 2,639 filings that decision 49's rules leave out, such as another company's results or several quarters in one.
  Nothing that matters changes. Strong minus Weak is +0.9 (−2.9 to +4.8) and −1.6 (−14.6 to +11.2), the fairness test still turns the sign (−7.1 to +4.7 and −29.3 to +11.7), and the shares that lost
  half differ by the same −2.3 and by −5.0. The run above is the one that counts.
- **Look-ahead:** a test adds a filing dated the day after and nothing changes. A quarter that was filed again counts from its first filing, but with the figures of the last version, which is a small leak. Others:
  today's sector is used for past dates, and the lake's unit corrections and doubtful marks were made with later filings in view. The curves themselves were chosen in 2026 by people who knew the past.
- **Prices:** in the first run every one-day move beyond −40% or +45% in a scored company was read (11 of them), and every dividend above a fifth of the price (15).
  Three were mistakes: Adani Enterprises' 2015 demerger was skipped, Indo Count's November 2016 split was unread, and Genesys's dividend of Re 0.0125 was read as ₹125. Seven were real
  (63 Moons 2013, PNB 2017, RCom and Infibeam 2018, Yes Bank three times in March 2020). About 40 smaller demergers had no adjustment; each looks like a fall, most under 10% and one of a third. The moves of the departed
  companies weren't read one by one.
- **One change of method after seeing results, in the first run:** a dividend over a fifth of the price is kept as cash. Majesco (now Aurum) paid ₹974 with the share left at
  ₹12, and putting that back into the share turned a good year into 19 times the money. This and the fixes above moved Strong minus Weak from +1.1 to
  +1.5 points (one year) and −4.7 to −3.5 (three) in that run.
- **The biggest winners** (TTML and Brightcom 2021, Tanla and CG Power from 2018 to 2020, Cupid from 2023) agreed with prices and splits on record in the first run. Capping the top 1% of returns there didn't change the answer.
- **Departed shares:** one that stopped trading keeps its last price as cash, or is worth nothing if its filings showed insolvency or it last
  traded in the non-compliance series.
- **Overlap:** intervals resample runs of dates as long as the holding period.
- **Costs and tax** are left out for shares and index alike.

## What would make it a fair test

1. **The gaps in what departed companies filed.** About 60 shares a date still have no score, most for want of a quarter or two or the number of shares. NSE's results feed has been asked already. Annual
   reports and BSE's filings might fill them, company by company; neither has been tried. Seven in ten of the gaps are before 2018.
2. Balance sheets before 2025, from the annual reports, so the full score and the debt limits can be tested.
3. Then run the same command with the same rules. Each June also adds one date with the full score, and by then a few more companies will have left.

## On the site

- The stock page, the stocks list, "How it works" and the draft disclaimer say that we tested past scores and couldn't show that they tell how a share will do. After this run that is still the right sentence.
- "How it works" gives the figures of this run, and says how many departed companies are in it and how many are still missing.
- No page, advert or summary should say that the score or the screens beat the market, or that Strong companies are safer.

---

# The first run (23 December 2026): companies still listed only

Its tables and what we read in them, as they were written; the method is the one above. It had no results for any company that had left the exchange (about one tradable share in eleven on those dates), so read it as "among companies that were still listed in December 2026". Its
answer was "we can't tell, and our data can't settle it yet". 24 dates for one year and 20 for three; 30 June 2012, 30 June 2013 and 31 December 2016 had fewer than 300 scored companies. On average 707 scored companies a date, 1,450 in all.

| | 1 year | 3 years |
|---|---|---|
| Strong minus Weak, average return | +1.5 points (−2.7 to +5.9) | −3.5 points (−18.6 to +11.6) |
| Dates Strong was ahead | 54% of 24 | 45% of 20 |
| If every departed share had been Strong | −11.2 points | −50.8 points |
| If every departed share had been Weak | +8.1 points | +23.9 points |

For shares trading ₹1 crore a day the range was −7.7 to +2.1 over one year, and for dates from June 2019 −9.4 to +1.4. With every departed share worth nothing it was −16.9 to +11.0.

| Date | Could be traded | Scored | Left the exchange since | …of those, scored | With the full score |
|---|---|---|---|---|---|
| 2012-06-30 | 664 | 278 | 179 | 0 | 0 |
| 2012-12-31 | 808 | 339 | 213 | 0 | 0 |
| 2013-06-30 | 641 | 287 | 146 | 0 | 0 |
| 2013-12-31 | 706 | 335 | 150 | 0 | 0 |
| 2014-06-30 | 914 | 434 | 199 | 0 | 0 |
| 2014-12-31 | 983 | 478 | 199 | 0 | 0 |
| 2015-06-30 | 932 | 589 | 170 | 0 | 0 |
| 2015-12-31 | 1025 | 301 | 176 | 0 | 0 |
| 2016-06-30 | 1052 | 301 | 177 | 0 | 0 |
| 2016-12-31 | 1163 | 65 | 188 | 0 | 0 |
| 2017-06-30 | 1236 | 436 | 182 | 0 | 0 |
| 2017-12-31 | 1301 | 437 | 180 | 0 | 0 |
| 2018-06-30 | 1166 | 689 | 127 | 0 | 0 |
| 2018-12-31 | 1054 | 640 | 100 | 0 | 0 |
| 2019-06-30 | 1027 | 691 | 94 | 0 | 0 |
| 2019-12-31 | 993 | 650 | 74 | 0 | 0 |
| 2020-06-30 | 997 | 686 | 73 | 0 | 0 |
| 2020-12-31 | 1199 | 791 | 83 | 0 | 0 |
| 2021-06-30 | 1427 | 901 | 98 | 0 | 0 |
| 2021-12-31 | 1544 | 980 | 103 | 0 | 0 |
| 2022-06-30 | 1572 | 1015 | 82 | 0 | 0 |
| 2022-12-31 | 1623 | 796 | 72 | 0 | 0 |
| 2023-06-30 | 1645 | 852 | 59 | 0 | 0 |
| 2023-12-31 | 1825 | 1069 | 47 | 0 | 0 |
| 2024-06-30 | 1923 | 1087 | 36 | 0 | 0 |
| 2024-12-31 | 2009 | 1223 | 26 | 0 | 0 |
| 2025-06-30 | 2013 | 1248 | 18 | 0 | 1121 |
| 2025-12-31 | 2066 | 1007 | 9 | 0 | 970 |
| 2026-06-30 | 2181 | 1047 | 8 | 0 | 1007 |
| 2026-12-22 | 2227 | 1265 | 0 | 0 | 1206 |

## One year (24 dates)

| Group | Dates | Companies a date | Average | Middle share | Lost money | Lost half | Usual worst fall | Deepest fall |
| --- |---|---|---|---|---|---|---|---|
| Strong | 24.0 | 95 | 23 | 10 | 45 | 4 | -23 | -47 |
| Fair | 24.0 | 319 | 26 | 14 | 41 | 3 | -20 | -43 |
| Weak | 24.0 | 293 | 21 | 8 | 46 | 5 | -24 | -46 |
| every scored company | 24.0 | 707 | 24 | 11 | 44 | 4 | -22 | -45 |
| left the exchange since | 24.0 | 114 | 1 | -4 | 56 | 19 | -27 | -54 |
| everything that could be traded | 24.0 | 1291 | 19 | 8 | 46 | 6 | -22 | -45 |
| Capital first | 17.0 | 10 | 12 | 11 | 40 | 0 | -17 | -39 |
| Capital first: the 12 shown | 17.0 | 8 | 12 | 11 | 39 | 0 | -17 | -39 |
| Capital first: its size only | 24.0 | 32 | 14 | 12 | 33 | 0 | -15 | -36 |
| Balanced growth | 24.0 | 29 | 17 | 13 | 38 | 1 | -17 | -40 |
| Balanced growth: the 12 shown | 24.0 | 11 | 17 | 13 | 38 | 2 | -18 | -38 |
| Balanced growth: its size only | 24.0 | 92 | 16 | 12 | 36 | 1 | -16 | -36 |
| Growth seeker | 24.0 | 117 | 19 | 13 | 39 | 2 | -17 | -37 |
| Growth seeker: the 12 shown | 24.0 | 12 | 23 | 15 | 42 | 3 | -19 | -45 |
| Growth seeker: its size only | 24.0 | 260 | 18 | 12 | 40 | 2 | -17 | -37 |

## Three years (20 dates)

| Group | Dates | Companies a date | Average | Middle share | Lost money | Lost half | Usual worst fall | Deepest fall |
| --- |---|---|---|---|---|---|---|---|
| Strong | 20.0 | 84 | 96 | 56 | 28 | 7 | -34 | -59 |
| Fair | 20.0 | 281 | 105 | 57 | 25 | 6 | -32 | -53 |
| Weak | 20.0 | 252 | 99 | 48 | 31 | 10 | -37 | -62 |
| every scored company | 20.0 | 617 | 102 | 54 | 28 | 8 | -34 | -57 |
| left the exchange since | 20.0 | 131 | 12 | -11 | 54 | 38 | -38 | -76 |
| everything that could be traded | 20.0 | 1160 | 86 | 41 | 33 | 13 | -35 | -64 |
| Capital first | 13.0 | 7 | 55 | 50 | 26 | 0 | -31 | -46 |
| Capital first: the 12 shown | 13.0 | 7 | 55 | 50 | 26 | 0 | -31 | -46 |
| Capital first: its size only | 20.0 | 22 | 53 | 44 | 17 | 0 | -24 | -38 |
| Balanced growth | 20.0 | 22 | 62 | 52 | 23 | 3 | -28 | -46 |
| Balanced growth: the 12 shown | 20.0 | 11 | 66 | 61 | 22 | 3 | -29 | -53 |
| Balanced growth: its size only | 20.0 | 70 | 61 | 44 | 21 | 2 | -26 | -39 |
| Growth seeker | 20.0 | 94 | 71 | 47 | 24 | 5 | -27 | -44 |
| Growth seeker: the 12 shown | 20.0 | 12 | 103 | 78 | 22 | 5 | -30 | -51 |
| Growth seeker: its size only | 20.0 | 211 | 72 | 46 | 25 | 5 | -27 | -44 |

The NIFTY 500 with dividends averaged +14% over one year and +53% over three; its usual worst fall was 15% and 24%.

## Strong against Weak

| Strong − Weak | 1 year | 95% interval | Ahead | 3 years | 95% interval | Ahead |
|---|---|---|---|---|---|---|
| average | +1.5 | -2.7 to +5.9 | 54% of 24 | -3.5 | -18.6 to +11.6 | 45% of 20 |
| middle share | +2.4 | -2.3 to +7.3 | 54% of 24 | +7.9 | -4.7 to +21.3 | 55% of 20 |
| share that lost money | -0.9 | -5.2 to +3.4 | 38% of 24 | -3.0 | -7.4 to +1.0 | 40% of 20 |
| share that lost half | -1.1 | -2.0 to -0.4 | 25% of 24 | -2.8 | -5.5 to -0.7 | 25% of 20 |
| largest 100, average | +4.2 | -3.2 to +13.4 | 46% of 24 | +18.2 | +2.7 to +35.6 | 60% of 20 |
| 101st to 250th | +10.4 | +1.0 to +21.1 | 71% of 24 | +20.8 | -17.5 to +58.8 | 65% of 20 |
| 251st to 500th | +0.4 | -10.0 to +11.3 | 50% of 24 | -9.8 | -29.8 to +13.7 | 50% of 20 |
| smaller | -5.1 | -11.7 to +1.5 | 38% of 16 | -28.5 | -41.1 to -15.4 | 33% of 12 |
| ₹1 crore a day or more | -1.5 | -4.9 to +1.8 | 50% of 18 | -8.4 | -22.1 to +4.8 | 36% of 14 |
| from June 2019 | -2.4 | -6.9 to +2.1 | 38% of 13 | -12.2 over 9 dates |too few dates||
| fixed curves alone | -4.8 | -13.7 to +3.1 | 38% of 24 | -21.8 | -40.9 to -2.8 | 35% of 20 |
| next year's score (a check) | +9.2 | +5.1 to +13.7 | 95% of 19 | +6.0 | -8.9 to +22.2 | 53% of 15 |

- **On average, no clear difference.** That holds for every check named beforehand, though the fixed curves without the comparison
  with peers came close to "hurt" over three years (−21.8 points, −40.9 to −2.8). The peers part, 70% of the score, isn't what held it back.
- **By size it splits.** Strong was ahead among the 250 largest and behind among the smallest. Of these eight comparisons
  one counts as "helped" (101st to 250th, one year) and one as "hurt" (the smallest, three years). With this many looks, one or two
  would turn up by chance, and the smallest companies are where most of the departed belong.
- **The order carries a little.** The rank correlation of score with return was +0.058 over one year (+0.025 to +0.091) and
  +0.052 over three (+0.008 to +0.100). That is a faint tendency across hundreds of companies, not something a person holding ten shares would notice.
- **Fewer disasters, perhaps.** 3.6% of Strong companies lost half within a year against 4.7% of Weak, and 7.2% against 10.0% over
  three. The intervals are below zero, but this is the very thing the missing companies would change.
- **The test can see a link when there is one.** With each company's score from a year *later*, Strong beat Weak by 9.2 points over
  the year (+5.1 to +13.7). That is not a result anyone could have had; it shows the method isn't blind. (This check and the capped one
  below were added afterwards.)

## Year by year (one year held)

| Bought | Strong | Fair | Weak | NIFTY 500 | Middle share | Strong / Weak companies |
|---|---|---|---|---|---|---|
| 2012-12-31 | 4 | 9 | -7 | 4 | -13 | 63 / 101 |
| 2013-12-31 | 91 | 86 | 66 | 40 | 48 | 50 / 110 |
| 2014-06-30 | 25 | 28 | 18 | 14 | 5 | 76 / 154 |
| 2014-12-31 | 20 | 23 | 18 | 1 | 7 | 71 / 179 |
| 2015-06-30 | 13 | 24 | 17 | 2 | 6 | 94 / 243 |
| 2015-12-31 | 6 | 11 | 2 | 5 | -2 | 46 / 132 |
| 2016-06-30 | 57 | 36 | 31 | 20 | 19 | 31 / 131 |
| 2017-06-30 | -3 | 8 | 5 | 10 | -10 | 56 / 186 |
| 2017-12-31 | -26 | -16 | -26 | -1 | -32 | 58 / 207 |
| 2018-06-30 | -12 | -10 | -15 | 8 | -18 | 81 / 282 |
| 2018-12-31 | -14 | -15 | -14 | 9 | -18 | 83 / 237 |
| 2019-06-30 | -24 | -14 | -18 | -11 | -23 | 89 / 270 |
| 2019-12-31 | 20 | 35 | 38 | 19 | 17 | 80 / 263 |
| 2020-06-30 | 115 | 118 | 119 | 59 | 81 | 93 / 255 |
| 2020-12-31 | 69 | 77 | 80 | 31 | 44 | 102 / 337 |
| 2021-06-30 | 4 | 5 | 9 | 1 | -6 | 114 / 406 |
| 2021-12-31 | 5 | 13 | 10 | 4 | -1 | 129 / 439 |
| 2022-06-30 | 35 | 40 | 35 | 24 | 22 | 135 / 421 |
| 2022-12-31 | 53 | 64 | 54 | 27 | 35 | 108 / 335 |
| 2023-06-30 | 82 | 77 | 77 | 40 | 44 | 125 / 356 |
| 2023-12-31 | 32 | 28 | 29 | 17 | 16 | 155 / 447 |
| 2024-06-30 | 6 | 2 | -2 | 5 | -5 | 136 / 468 |
| 2024-12-31 | -9 | -8 | -13 | 8 | -15 | 145 / 534 |
| 2025-06-30 | -1 | -2 | -1 | -1 | -7 | 158 / 539 |

## Year by year (three years held)

| Bought | Strong | Fair | Weak | NIFTY 500 | Middle share | Strong / Weak companies |
|---|---|---|---|---|---|---|
| 2012-12-31 | 104 | 149 | 111 | 47 | 33 | 63 / 101 |
| 2013-12-31 | 138 | 137 | 102 | 48 | 61 | 50 / 110 |
| 2014-06-30 | 91 | 101 | 81 | 40 | 45 | 76 / 154 |
| 2014-12-31 | 111 | 117 | 111 | 44 | 57 | 71 / 179 |
| 2015-06-30 | 60 | 94 | 67 | 36 | 25 | 94 / 243 |
| 2015-12-31 | 69 | 47 | 17 | 41 | 3 | 46 / 132 |
| 2016-06-30 | 32 | 37 | 3 | 43 | -5 | 31 / 131 |
| 2017-06-30 | -21 | -12 | -22 | 7 | -44 | 56 / 186 |
| 2017-12-31 | -18 | 13 | -16 | 27 | -37 | 58 / 207 |
| 2018-06-30 | 48 | 60 | 71 | 54 | 16 | 81 / 282 |
| 2018-12-31 | 85 | 89 | 135 | 69 | 41 | 83 / 237 |
| 2019-06-30 | 62 | 93 | 88 | 43 | 35 | 89 / 270 |
| 2019-12-31 | 107 | 133 | 159 | 62 | 72 | 80 / 263 |
| 2020-06-30 | 242 | 222 | 204 | 99 | 128 | 93 / 255 |
| 2020-12-31 | 193 | 193 | 214 | 74 | 113 | 102 / 337 |
| 2021-06-30 | 152 | 142 | 189 | 75 | 77 | 114 / 406 |
| 2021-12-31 | 120 | 134 | 143 | 55 | 56 | 129 / 439 |
| 2022-06-30 | 160 | 151 | 156 | 83 | 75 | 135 / 421 |
| 2022-12-31 | 86 | 97 | 92 | 61 | 42 | 108 / 335 |
| 2023-06-30 | 92 | 107 | 78 | 46 | 31 | 125 / 356 |

Strong led at most dates up to 2016 and trailed at most from 2018 to 2021. It isn't stable. Twenty dates of three years each hold only
about four separate three-year stretches, so the three-year intervals are rough, and probably too narrow.

## The profile screens

These are partial. The debt limit (from March 2025) and the pledge check (complete from December 2025) can't be rebuilt, so
"Capital first" and "Balanced growth" are only size, score and no red flags. Red-flag filings begin in 2015 and are few before 2018.
"Same size" is every scored company above the screen's size, so that line shows what the score and red-flag checks added.

| Screen | 1 year | 95% interval | Ahead | 3 years | 95% interval | Ahead |
|---|---|---|---|---|---|---|
| Capital first − NIFTY 500 | +2.4 | -4.6 to +11.0 | 47% of 17 | +5.7 | -17.9 to +30.6 | 38% of 13 |
| Balanced growth − NIFTY 500 | +3.3 | -2.6 to +10.4 | 46% of 24 | +9.4 | -4.7 to +25.8 | 50% of 20 |
| Growth seeker − NIFTY 500 | +5.5 | -0.6 to +12.4 | 54% of 24 | +18.5 | +3.2 to +32.9 | 75% of 20 |
| Capital first − same size | +1.4 | -5.3 to +9.2 | 47% of 17 | +6.4 | -18.6 to +32.4 | 46% of 13 |
| Balanced growth − same size | +1.2 | -2.3 to +5.8 | 50% of 24 | +1.6 | -7.3 to +13.1 | 40% of 20 |
| Growth seeker − same size | +1.1 | -0.8 to +3.2 | 46% of 24 | -0.3 | -8.1 to +6.6 | 55% of 20 |

- None of the three did clearly better than simply taking every company of its size.
- "Capital first" had five or more companies on only 17 and 13 dates, and about ten when it did. ₹1 lakh crore was a rare size in 2013.
- "Growth seeker" beat the NIFTY 500 over three years, but so did companies of its size picked without the score.
