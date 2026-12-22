# Would the StockSense score have helped? (23 December 2026)

**We can't tell, and our data can't settle it yet.** On the companies we could score, those marked Strong did not
clearly do better than those marked Weak, over one year or three. But the lake has results only for companies that
are still listed. About one tradable share in eleven on those dates has since left the exchange, and none of them can
be scored. Depending on where they belonged, the answer could go either way. So there is no page about this on the site.

| | 1 year | 3 years |
|---|---|---|
| Strong minus Weak, average return | +1.5 points (−2.7 to +5.9) | −3.5 points (−18.6 to +11.6) |
| Dates Strong was ahead | 54% of 24 | 45% of 20 |
| If every departed share had been Strong | −11.2 points | −50.8 points |
| If every departed share had been Weak | +8.1 points | +23.9 points |

Points are percentage points of total return over the whole period, not a year. Brackets are 95% intervals.

Do not quote the "beat the NIFTY 500" figures further down. Strong, Fair **and** Weak all beat it, which is mostly what
leaving out the companies that failed does.

## What was tested

- **The score:** the published one, `blend.py` on `scoring.py`, run on past dates from what had been filed by then.
- **Dates:** each 30 June and 31 December from 2012, bought at the next trading day's close in equal amounts, held one
  or three years, with dividends. 24 dates for one year and 20 for three; 30 June 2012, 30 June 2013 and 31 December
  2016 had fewer than 300 scored companies and were left out by rule.
- **Shares:** main-board shares that traded on 80% of the last 60 days with a middle daily turnover of ₹10 lakh.
  On average 707 scored companies a date (one year); 1,450 different ones in all.
- **Fixed first:** the rules, the words "helped" and "hurt" and the two tests of fairness were committed (`d15e5c3`)
  before any return was computed. Nothing in the score was changed or tuned.

Code: `backend/stocksense/track_record.py`. `python -m stocksense track-record` prints every table here (about five minutes).
Data: the lake as of 22 December 2026. Resampling uses seed 7.

## Can it be tested fairly?

**1. The missing figures: good enough.** Return on equity and debt to equity (35% of the score) need a balance sheet.
The lake has them from March 2025 only, and the published score refuses a company without one of them. The study uses
the other four figures, with the weights scaled up as the score does for any missing figure. Promoter holding starts
with the December 2015 quarter. Where both scores can be worked out they agree well, against a bar of 0.80 and two in three:

| Date | Companies | Rank correlation | Same band | Middle gap |
|---|---|---|---|---|
| 2025-06-30 | 1121 | 0.93 | 82% | 4 |
| 2025-12-31 | 970 | 0.93 | 82% | 4 |
| 2026-06-30 | 1007 | 0.93 | 81% | 4 |
| 2026-12-22 | 1206 | 0.92 | 81% | 4 |

The rebuilt full score also agrees with the one live on the site on 22 December: rank correlation 0.95, same band for 89%
(1,204 companies); the stand-in 0.89 and 80%. This says the stand-in is close today. It can't say so for 2013.

**2. The missing companies: not good enough.** Results were collected company by company from today's list, so no company
that later left has any. Of the 1,027 shares
that could be traded in June 2019, 691 could be scored and 94 have left since, none of them scored.
They matter: over three years they averaged +12%, against +86% for everything that could be traded, and 38% of them lost more
than half. Some merged or were bought out at good prices (Mindtree, HDFC); others went under (DHFL, Reliance Capital). Counting them all as Strong,
then all as Weak, turns the answer round at both horizons. It still does for shares trading ₹1 crore a day (−7.7 to +2.1 over
one year) and for dates from June 2019 (−9.4 to +1.4). The rule set beforehand was that the sign must hold. It doesn't.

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

The rest of the gap between "could be traded" and "scored" is companies without three years of results behind them (new
listings), funds that trade like shares, and holes in the lake: the June 2022 quarter is missing for about 200 companies,
and most 2016 quarters carry a filing date a year late, because they were filed again.

## What the scored companies did

Read these as "among companies that were still listed in December 2026". Averages are over dates; "middle share" is the
company in the middle; "worst fall" is the deepest drop of the whole group from a high while held.

### One year (24 dates)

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

### Three years (20 dates)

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

### Strong against Weak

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

### Year by year (one year held)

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

### Year by year (three years held)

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

### The profile screens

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

### The full score, once

One date has a balance sheet and a finished year. It is one year, so it proves nothing, but it is the score as published:

| Bought | Band | Companies | Average | Middle share | Lost money |
|---|---|---|---|---|---|
| 2025-06-30 | Strong | 168 | -1.1 | -7.6 | 60 |
| 2025-06-30 | Fair | 522 | -2.0 | -9.8 | 66 |
| 2025-06-30 | Weak | 431 | -1.0 | -9.6 | 63 |

## Checks before trusting it

- **Look-ahead:** a test adds a filing dated the day after and nothing changes. The one kept filing per quarter is the latest, so
  a quarter filed again counts only from the later date. Small leaks remain: today's sector is used for past dates, and the
  lake's unit corrections and doubtful marks were made with later filings in view. The curves themselves were chosen in 2026 by people who knew the past.
- **Prices:** every one-day move beyond −40% or +45% in a scored company was read (11 of them), and every dividend above a fifth of the price (15).
  Three were mistakes in the lake and are put right in the study: Adani Enterprises' 2015 demerger was skipped, Indo Count's
  November 2016 split was unread, and Genesys's dividend of Re 0.0125 was read as ₹125. Seven are real
  (63 Moons 2013, PNB 2017, RCom and Infibeam 2018, Yes Bank three times in March 2020); one is after the periods end (see the last suggestion). About 40 smaller demergers have no adjustment; each looks like a fall, most under 10% and one of a third.
- **One change of method after seeing results:** a dividend over a fifth of the price is kept as cash. Majesco (now Aurum) paid ₹974 with the share left at
  ₹12, and putting that back into the share turned a good year into 19 times the money. This and the fixes above moved Strong minus Weak from +1.1 to
  +1.5 points (one year) and −4.7 to −3.5 (three).
- **The biggest winners** (TTML and Brightcom 2021, Tanla and CG Power from 2018 to 2020, Cupid from 2023) agree with prices and splits on record.
  Capping the top 1% of returns gives +2.7 (−1.1 to +6.7) and +3.6 (−6.2 to +13.8).
- **Departed shares:** one that stopped trading keeps its last price as cash, or is worth nothing if its filings showed insolvency or it last
  traded in the non-compliance series. Calling them all worthless widens the range to −16.9 to +11.0 over one year.
- **Overlap:** intervals resample runs of dates as long as the holding period.
- **Costs and tax** are left out for shares and index alike.

## What would make it a fair test

1. **Results and shareholding for the companies that left** (379 shares that could be traded on one of these dates). Try NSE's results
   feed with their old symbols first; not tried here. This is the one that decides it.
2. The missing June 2022 quarter, and first filing dates for 2016.
3. Balance sheets before 2025, from the annual reports, so the full score and the debt limits can be tested.
4. Then run the same command with the same rules. Each June also adds one date with the full score.

## Suggestions, not made here

- Say near the score what it is for: "It describes the company's figures today. We have not been able to show that it tells you
  how the share will do." The course already says it is not a signal to buy; the stock page's score panel and the niche-stock list don't.
- "Strong" and "Weak" are easily read as advice. "Strong figures" and "Weak figures" would say the same more exactly.
- No page, advert or summary should say the score or the screens beat the market.
- In the lake: add the three fixes above, and look at Infibeam (CCAVENUE), whose price goes from ₹13.8 to ₹130.1 over 12 to 19 October 2026
  with no adjustment. It looks like shares being merged, and the site's charts would show it as a ninefold rise.
