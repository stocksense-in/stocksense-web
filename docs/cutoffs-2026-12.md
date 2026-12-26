# Where strong, fair and weak begin (26 December 2026)

Decision 74. Rules: `backend/stocksense/scoring.py`. To go back: `CUTOFFS = "curves"` there; the old words, ranges and scores return.
Figures: 2,633 companies as served on 25 December; past years from the filings after they were corrected on 26 December.

## What was wrong

- **No source.** The old cut-offs came in with the sample interface of 13 April 2026 (commit `3fedfb3`): straight lines ending at round numbers (ROE 50%, margin 38%, growth 55%). Nothing says why.
- **The range called ordinary companies weak:** 81% on ROE, 77% on margin, 76% on growth. No bank was strong on ROE or growth.
- **Two rules on one card.** The *range* came from the old curve, but the *word* came from the points (70% rank among peers, 30% curve). So JARO read "ROE 15.6%, Fair" beside "Weak: below 20%". By the words alone, 49% were weak on ROE.

## The rule now

The word is the range read out, always. Both come from one pair of lines, which only a change in our code can move.

| Number | Weak | Strong | Why there |
|---|---|---|---|
| Return on equity | below 7% | 15% or more | About what a bank deposit pays (SBI's were [up to 6.4%](https://www.businesstoday.in/personal-finance/story/sbi-new-fd-rates-bank-revises-bulk-deposit-interest-by-up-to-25-bps-keeps-retail-rates-unchanged-551906-2026-08-28) in August 2026; the site's own examples use 7%), and about twice that |
| Sales growth | below 5% | 15% or more | Prices rose 5% a year on average from 2015-16 to 2024-25 ([PIB](https://www.pib.gov.in/FactsheetDetails.aspx?Id=149209)); 15% doubles sales in five years |
| Debt to equity | above 1 | 0.5 or less | See below |
| … NBFCs | above 6 | 3 or less | The RBI's limit for smaller ones is 7 ([para 17](https://www.rbi.org.in/Scripts/NotificationPreVersion.aspx?Histid=132&id=12959)) |
| … utilities | above 2 | 1 or less | Plants are built mostly on loans; the ten between 1 and 2 covered their interest 2.8 times (middle one), like other companies at 0.5 to 1 |
| … banks | not judged | | Deposits are their business. We show no figure for them |
| Promoter holding | below 25% | 50% or more | With over a quarter of the votes one can block a special resolution; with half, decide ordinary ones |
| Net margin | by kind of business, 2% to 17% | 6% to 55% | A quarter and three quarters of the way up what its kind had in 2017 to 2026. Never under 2%: of companies that kept 0 to 2%, 17% made a loss a year later; at 5 to 8%, 6% |
| P/E | by kind of business, above 28 to 50 | 8 to 20 | The same. Never over 50, where ₹100 of shares stands for ₹2 of profit. Not judged for new-age companies, as before |

**Debt and interest.** Profit before interest and tax, over interest, year to September 2026 (1,828 companies that aren't lenders):

| Debt to equity | Middle company covers its interest | Cover under 3 times |
|---|---|---|
| 0.25 to 0.5 | 4.4 times | 32% |
| 0.5 to 0.75 | 3.3 | 42% |
| 0.75 to 1 | 2.5 | 61% |
| 1 to 1.25 | 2.2 | 70% |
| 2 to 3 | 1.5 | 84% |

**The score** keeps its make-up: 70% rank among peers today, 30% fixed part. In the fixed part a figure now gets 40 points where weak ends and 70 where strong begins.
`python -m stocksense cutoffs` works out the margin and P/E lines again. Look once a year, not more: they are meant to stand still.

## Options compared

Strong / fair / weak, % of companies with the figure:

| | ROE | Margin | Growth | Debt | P/E | Promoter |
|---|---|---|---|---|---|---|
| Old range | 5/14/81 | 11/12/77 | 10/13/76 | 88/8/4 | 45/21/33 | 56/34/9 |
| Old word | 18/34/49 | 20/31/49 | 20/31/49 | 41/37/23 | 33/29/38 | 35/34/30 |
| A. Own history for all six | 29/47/24 | 28/52/20 | 33/45/22 | 18/49/33 | 27/52/22 | 27/48/25 |
| B. Peers today only | 25/50/25 | 26/50/24 | 25/50/24 | 26/50/25 | 23/51/25 | 25/50/24 |
| **C. Meaning where there is one, history for the rest (chosen)** | 31/34/35 | 28/49/23 | 36/28/36 | 68/19/13 | 24/52/24 | 70/25/5 |

- **A** calls 98 companies with debt of 0.5 or less weak, because their kind hardly borrows, 15 loss-makers fair on margin and 69 with shrinking sales fair on growth. ROE and debt have been on file only since March 2025, so that history isn't long.
- **B** says a quarter are strong whatever happens. It calls 51 loss-makers fair on margin, and a word can change because others changed.
- **C** has none of these cases. In a poor kind of business most companies can be weak: half of real estate is on ROE.
- **Gentler old curves** weren't measured: one line for margin can't fit both a supermarket and a stock exchange.

## Before and after, by kind of business

Strong/fair/weak in %, old range → new. ("Other", 9 companies, is left out.)

| | ROE | Margin | Growth | Debt | P/E | Promoter |
|---|---|---|---|---|---|---|
| Automobile | 7/23/70 → 44/37/19 | 3/6/91 → 37/46/16 | 2/9/89 → 33/41/25 | 84/12/3 → 61/23/16 | 33/32/35 → 24/56/20 | 57/37/5 → 68/30/2 |
| Banking | 0/5/95 → 29/59/12 | 39/37/24 → 51/44/5 | 0/5/95 → 29/61/10 | – | 85/10/5 → 62/36/3 | 55/14/31 → 59/14/28 |
| Consumer | 5/13/82 → 28/27/45 | 5/8/87 → 26/43/31 | 8/13/79 → 31/28/41 | 82/12/7 → 60/21/19 | 45/21/33 → 29/54/17 | 59/34/7 → 71/24/5 |
| Defence | 0/33/67 → 38/43/19 | 18/32/50 → 55/32/14 | 41/18/41 → 68/23/9 | 95/0/5 → 86/9/5 | 0/16/84 → 0/26/74 | 50/40/10 → 75/20/5 |
| Electronics | 0/29/71 → 45/19/36 | 2/4/93 → 50/24/26 | 23/21/55 → 57/19/23 | 88/9/2 → 70/14/16 | 17/23/60 → 17/31/51 | 52/33/15 → 63/28/9 |
| Energy | 14/23/62 → 45/32/23 | 13/20/67 → 31/62/7 | 28/17/55 → 53/15/32 | 80/17/3 → 62/18/20 | 62/17/21 → 21/57/23 | 68/28/4 → 82/16/2 |
| Financial services | 7/8/85 → 24/34/42 | 46/13/41 → 20/57/23 | 17/25/59 → 53/24/23 | 87/4/9 → 80/7/14 | 48/19/33 → 24/51/25 | 61/28/11 → 78/16/6 |
| FMCG | 6/14/80 → 31/35/33 | 2/10/88 → 23/47/30 | 5/10/85 → 25/28/48 | 88/10/2 → 67/21/12 | 49/16/34 → 31/51/17 | 57/34/9 → 66/28/6 |
| Industrials | 5/16/79 → 35/33/32 | 6/10/85 → 32/49/20 | 12/14/74 → 39/27/35 | 90/7/4 → 70/19/11 | 43/20/37 → 26/47/27 | 57/34/9 → 73/22/4 |
| IT | 8/16/76 → 40/25/34 | 4/15/80 → 20/52/28 | 17/15/68 → 51/27/21 | 96/4/1 → 84/10/6 | 49/18/33 → 25/47/28 | 38/42/20 → 48/41/12 |
| Metals and materials | 2/12/85 → 26/40/34 | 5/8/86 → 25/56/19 | 4/8/88 → 19/27/54 | 91/7/2 → 68/22/11 | 52/26/21 → 20/61/19 | 62/34/4 → 75/23/2 |
| NBFC | 0/5/95 → 25/52/23 | 68/15/17 → 24/58/18 | 13/33/54 → 62/18/20 | 95/4/1 → 57/34/9 | 67/15/18 → 19/64/16 | 39/42/18 → 55/32/13 |
| New-age | 0/21/79 → 21/7/71 | 21/7/71 → 29/21/50 | 14/21/64 → 50/36/14 | 86/14/0 → 79/7/14 | – | 45/45/9 → 64/27/9 |
| Pharma | 7/14/79 → 37/37/26 | 8/17/75 → 22/54/24 | 6/11/82 → 41/38/22 | 96/4/1 → 78/16/5 | 19/22/59 → 16/44/40 | 46/46/9 → 62/36/2 |
| Real estate | 8/5/86 → 25/24/51 | 26/13/61 → 34/38/29 | 24/19/57 → 50/15/35 | 78/11/12 → 55/22/23 | 47/23/30 → 34/45/21 | 66/30/5 → 80/17/2 |
| Telecom and media | 5/8/87 → 16/35/48 | 7/17/76 → 29/33/38 | 10/8/82 → 27/27/46 | 89/3/8 → 69/20/11 | 49/15/36 → 21/51/28 | 62/19/19 → 73/14/14 |
| Utilities | 0/7/93 → 20/41/39 | 17/14/69 → 26/55/19 | 9/14/77 → 35/19/47 | 63/24/12 → 59/27/15 | 60/9/31 → 14/54/31 | 48/40/12 → 71/19/10 |

Defence (17 companies with a past) and new-age have fewer than 20, so their margin, and defence's P/E, go by all companies. The page says so.

## Scores

2,513 companies have one. The average goes from 47.6 to 51.5. The middle change is +4, the range −3 to +12; 44% move by 5 or more, 0.5% by 10 or more. The order hardly changes (rank correlation 0.99).

| | Strong | Fair | Weak |
|---|---|---|---|
| Before | 365 (15%) | 1,193 (47%) | 955 (38%) |
| After | 642 (26%) | 1,084 (43%) | 787 (31%) |

449 overall words change: 278 Fair → Strong, 169 Weak → Fair, 2 down. Among the 279 companies worth ₹30,000 crore or more, Strong goes from 44 to 80. Lists that ask for a score get longer: 938 companies have 60 or more, from 624.

## 25 companies, read by eye

Old range / old word → new word. S strong, F fair, W weak, · not judged, – no figure.

| Company | Score | P/E | ROE | Debt | Margin | Promoter | Growth |
|---|---|---|---|---|---|---|---|
| HDFCBANK | 55 Fair → 60 Fair | 16.6 S/W→F | 14.0 W/F→F | – | 25.3 F/F→S | – | 34.7 F/S→S |
| SBIN | 47 Fair → 51 Fair | 11.2 S/F→F | 14.1 W/F→F | – | 22.1 F/F→F | 55.5 F/F→S | 10.6 W/W→F |
| CANBK | 70 Strong → 72 Strong | 5.5 S/S→S | 16.8 W/S→S | – | 34.8 S/S→S | 62.9 S/F→S | 3.2 W/W→W |
| BANDHANBNK | 25 Weak → 29 Weak | 13.2 S/F→F | 7.3 W/W→F | – | 13.2 W/W→F | 37.0 F/W→F | 5.0 W/W→F |
| BAJFINANCE | 52 Fair → 54 Fair | 31.7 W/W→W | 19.2 W/S→S | 3.97 S/F→F | 36.6 S/F→F | 54.7 F/F→S | 23.1 F/F→S |
| LICHSGFIN | 59 Fair → 60 Fair | 5.3 S/S→S | 14.3 W/F→F | 6.49 S/W→W | 65.4 S/S→S | 45.2 F/W→F | 11.3 W/W→F |
| PFC | 58 Fair → 61 Fair | 3.8 ·/·→· | 19.2 W/S→S | 5.30 S/W→F | 57.8 S/S→S | 56.0 F/F→S | 14.5 W/W→F |
| TCS | 68 Strong → 72 Strong | 17.4 S/F→F | 45.8 S/S→S | 0.10 S/F→S | 18.2 F/S→S | 71.8 S/S→S | 5.8 W/W→F |
| WIPRO | 57 Fair → 61 Fair | 13.7 S/S→S | 16.0 W/F→S | 0.28 S/F→S | 13.6 W/F→F | 72.6 S/S→S | 0.8 W/W→W |
| INFY | 60 Fair → 65 Strong | 14.3 S/S→F | 30.4 F/S→S | 0.09 S/F→S | 16.2 F/F→S | 13.9 W/W→W | 6.8 W/W→F |
| HINDUNILVR | 56 Fair → 65 Strong | 47.1 W/W→F | 21.8 F/S→S | 0.03 S/S→S | 15.5 F/S→S | 61.9 S/F→S | 2.7 W/W→W |
| NESTLEIND | 65 Strong → 72 Strong | 60.6 W/W→W | 79.9 S/S→S | 0.08 S/S→S | 15.9 F/S→S | 62.8 S/F→S | 16.1 W/F→S |
| ITC | 72 Strong → 78 Strong | 19.7 S/F→F | 26.5 F/S→S | 0.01 S/S→S | 24.4 F/S→S | – | 5.5 W/W→F |
| INDIGO | 12 Weak → 14 Weak | – | -60.2 W/W→W | 17.39 W/W→W | -4.4 W/W→W | 41.6 F/W→F | 16.0 W/F→S |
| TATASTEEL | 37 Weak → 40 Weak | 17.0 S/F→F | 11.7 W/F→F | 0.97 S/W→F | 4.7 W/W→F | 32.9 F/W→F | -1.6 W/W→W |
| JSWSTEEL | 62 Fair → 67 Strong | 11.2 S/S→F | 29.0 F/S→S | 0.61 S/F→F | 14.3 W/S→S | 44.3 F/W→F | 3.8 W/W→W |
| NTPC | 54 Fair → 57 Fair | 10.3 S/S→F | 14.7 W/F→F | 1.26 F/F→F | 14.8 W/F→F | 51.1 F/F→S | 2.1 W/W→W |
| ONGC | 48 Fair → 50 Fair | 5.5 S/S→S | 12.9 W/W→F | 0.42 S/F→S | 6.7 W/W→F | 58.9 S/F→S | -1.1 W/W→W |
| BHEL | 43 Weak → 51 Fair | 54.6 W/W→W | 11.2 W/F→F | 0.23 S/F→S | 7.6 W/F→F | 58.2 S/F→S | 13.1 W/F→F |
| MARUTI | 53 Fair → 60 Fair | 30.9 F/F→F | 12.9 W/W→F | 0.00 S/S→S | 6.5 W/F→F | 58.7 S/F→S | 16.0 W/F→S |
| DMART | 49 Fair → 57 Fair | 71.8 W/W→W | 12.7 W/F→F | 0.16 S/S→S | 4.2 W/W→F | 74.5 S/S→S | 17.1 W/F→S |
| JARO | 75 Strong → 81 Strong | 13.3 S/S→F | 15.6 W/F→S | 0.02 S/S→S | 19.9 F/S→S | 61.9 S/F→S | 30.9 F/S→S |
| DLF | 62 Fair → 68 Strong | 42.2 W/W→F | 10.3 W/F→F | 0.01 S/S→S | 71.6 S/S→S | 74.1 S/S→S | 12.9 W/F→F |
| OLAELEC | 10 Weak → 9 Weak | – | -43.4 W/W→W | 0.53 S/F→F | -104.7 W/W→W | 32.5 F/W→F | -5.0 W/W→W |
| SWIGGY | 36 Weak → 37 Weak | – | -26.7 W/W→W | 0.15 S/F→S | -13.3 W/W→W | – | 40.8 S/S→S |

- **Reads right now:** HDFC Bank and SBI at 14% ROE are fair, not weak. DMart's 4.2% margin is fair for a shop. NTPC isn't marked down for loans. IndiGo, Ola Electric and Swiggy stay weak on profit whatever their sales do.
- **Still needs its note:** HDFC Bank's growth is strong because of its merger. IndiGo's debt is mostly leases. Hindustan Unilever's P/E of 47 is only just fair, as its kind has long been dear.
- **One-off gains still flatter:** Vodafone Idea's margin of 80% is strong (it has no score), and Alfred Herbert scores 97 on a margin of 100%. That is a fault in the input, not the lines. Since decision 78 both are judged without such a gain ([one-off-gains-2026-12.md](one-off-gains-2026-12.md)).

## How often words change

Eight quarters, filings known 75 days after each quarter ended. "There and back": changed and returned the next quarter at least once.

| | Old word: changes a quarter | There and back | New: changes a quarter | There and back |
|---|---|---|---|---|
| P/E | 18.4% | 20% | 16.6% | 18% |
| ROE | 11.7% | 8% | 12.4% | 8% |
| Debt | 7.5% | 2% | 5.1% | 0% |
| Margin | 10.1% | 8% | 9.4% | 6% |
| Promoter | 2.7% | 2% | 1.0% | 0% |
| Growth | 12.9% | 9% | 13.9% | 7% |

The overall word changed 0.86 times per company in the seven steps, from 0.82: **no steadier than before**. Quarterly changes are mostly the companies' own.
From day to day only the P/E moves. Over 60 trading days its word changed 0.85 times per company (old: 1.07; peers only: 0.99), and 13% changed three times or more (16%).

So the page says when a figure is right beside a line. 99.7% of the P/E's daily changes happened there; 13% of companies carry the sentence today. A word that lags behind its figure would change less often, but would contradict the range printed beside it.

## What remains a judgement

- **The lines themselves.** Why 15% and not 12% for ROE, or 1 and not 1.5 for debt? They are round numbers with a meaning, not facts.
- **Ten years.** With fifteen, 10% of P/E words and 5% of margin words would differ; with the last five, 11% and 3%. Under 0.2% of scores would move by 2 points.
- **A quarter and three quarters** as the edges of ordinary.
- **What the overall words mean** (65 and 45) is unchanged, so one company in four is now Strong, not one in seven.
- **More promoter holding counts as better,** as before. The page says that it isn't a mark for how good the business is.
- **History leaves out companies that have since left the exchange,** so the past looks a little better than it was.

**No link with returns.** No share return was looked at. Our study found no proof that the score says anything about them (decision 31); it tested the old score, and nothing here changes that.
