# What we suggest, read as a sceptical adviser would (January 2027)

The site's main job is to show shares and funds that fit an amount, a number of years and a temper. This is the first time its whole output was read. Prices are
those of 31 December 2026, fund values those of 30 December. The rules changed as a result are decision 94.

**How.** `frontend/scripts/suggestions-audit.mjs` runs the site's own rules against the site's own API for 114,210 plans: ₹100 to ₹50 lakh, monthly and once, 1 to 30 years,
each answer about a fall, every kind of goal, with and without an emergency fund, any sector or one. It adds 4,968 visits to "Fits my profile", and someone who owns three of the companies already.
29,313 of the plans hold companies. A grid isn't a crowd: shares of plans below are not shares of people.

## The worst first

| | What was wrong | Before | After |
|---|---|---|---|
| 1 | **Most smaller companies could never be shown.** We asked for the 50 best scores among small companies, and then dropped those under ₹5,000 crore. The tiny ones filled the page | 112 of 491 that fit "Add more" were ever seen | the smallest size is asked of the server; 250 of 422 are seen, and no list is short because of it |
| 2 | **Very high prices, shown to the most careful people without a word.** Divi's at 103 times a year's profit, Siemens Energy at 66, Pidilite at 60 under "Sell to stop the loss" | 14 of 39 over 50 times | none for the two calmer answers; a warning for the third |
| 3 | **Companies new to the exchange.** Siemens Energy, LG Electronics, ICICI Prudential AMC, Emmvee and Atlanta Electricals were on the first lists, with 1 to 18 months on NSE | 21 of 190 shown had under two years | none |
| 4 | **A share that costs more than its part.** Force Motors at ₹27,200 for a part of ₹12,400 | 8,437 times | none; the page names who was left out for it |
| 5 | **Two government companies as a whole list.** Every "Wait it out" plan with two companies held NMDC and Bank of Maharashtra | always | one of a group at most, and the government counts as one |
| 6 | **Six small companies in seven,** in every "Add more" plan | 6 of 7 | at most half, rounded up |
| 7 | **Owning something changed nothing.** The next plan suggested the same companies again | always | left out, and said so |
| 8 | **Managed funds were ordered by past returns.** A fund with 58 weekly three-year stretches, four years of values, led every mid-cap part that could afford it, because it was ahead in all 58 | 22,969 plans | longest record first, then the smallest swings |
| 9 | **Nothing said what could go wrong** with this company or this kind of fund | – | every one says it, companies with their own worst fall in five years |
| 10 | **The index fund was a sentence, not a choice** | – | a button beside the companies, in the plan and in the sheet |
| 11 | "Enough for one company at ₹100" on Fits my profile | – | "Too little to spread…" |

**What was right already.** Every plan adds up to the rupee, and so do its practice orders. Nobody in insolvency or on NSE's extra-watch lists was suggested. No plan had all its funds from one house. Each
company and fund said why it was there and what would remove it. Nothing was called best or recommended.

## Who can be shown: before and after

All who pass, not only the ones a page shows.

| Answer about a fall | Before | After | Large | Mid | Small |
|---|---|---|---|---|---|
| Sell to stop the loss | 39 | 23 | 39 → 23 | – | – |
| Wait it out | 112 | 77 | 52 → 30 | 60 → 47 | – |
| Add more | 491 | 422 | 78 → 70 | 89 → 80 | 324 → 272 |

By sector, where it changed most:

- **Sell to stop the loss:** industrials 7 → 1, financial services 6 → 3, consumer discretionary 2 → 0. Materials, electronics and healthcare had one each and have none.
- **Wait it out:** industrials 16 → 6, consumer discretionary 8 → 4, financial services 10 → 6, metals and materials 9 → 6, healthcare 8 → 5, automobile 8 → 5. Banks (9), defence (3), energy (3) and real estate (3) stay as they were.
- **Add more:** industrials 102 → 83, consumer discretionary 40 → 32, IT 30 → 23, NBFC 29 → 23, metals and materials 64 → 58. No sector is gone.

Of the 190 companies the grid showed, 75 were small; now it is 62 of 163. 38 cost over 50 times a year's profit; now 23, each with a warning, and only for "Add more".

## Lists that hardly change between people

They still hardly do. Without a sector, 25 different companies were shown across the whole grid; now it is 23. The same answers give the same list to everyone, because nothing else about a person says which share suits them, and a list
shuffled for variety would pretend to know. What changes it: the amount, a sector, what they own. The page now says that everyone with these answers sees the same. The same holds for funds: each kind has one first fund for everyone who can afford it.
Parag Parikh Flexi Cap now leads all plans with that kind, as Bank of India Flexi Cap led most of them before; two others stand below it.

## From one evening to the next

`python -m stocksense pick-replay` asks the same questions as of each of the last eleven evenings (16 to 31 December), and `scripts/suggestions-churn.mjs` compares the lists. Replayed for 31 December, its scores match the site's within one point for all 1,156 companies both have.

| Companies that leave the list in an evening, on average | Before | New limits alone | With scores compared in steps of five |
|---|---|---|---|
| Sell to stop the loss, 8 companies | 0.20 | 0.70 | 0.20 |
| Sell to stop the loss, 12 | 0.60 | 1.10 | 0.40 |
| Wait it out, 2 / 5 / 10 | 0 / 0 / 0.20 | 0 / 0.20 / 0.20 | 0 / 0 / 0 |
| Add more, 2 / 5 / 7 | 0 / 0 / 0 | 0.40 / 0 / 0 | 0 / 0 / 0 |

The new limits first made it worse: Hindustan Aeronautics and Union Bank swapped places five times over one point of score. A point says nothing about a company, so scores in the same block of five now count as equal and the larger company goes first.
Steps of three and ten were tried on the same evenings; three was worse, ten threw away more of the score for nothing.

Funds: the first one of each kind never changed in these evenings. Second and third places did among liquid funds (on 8 of 10 evenings), gold funds (5) and NIFTY 50 funds (4), over hundredths of a point. Comparing tenths instead made it worse (the first
NIFTY 50 fund then changed on 6 of 10 evenings), so it was left alone.

## Does a fund's past say anything?

Rules fixed before looking. At 27 dates, funds of one kind were ordered by what was known then, and held against the next three years. Rank correlation: 1 is the same order, 0 is none.

| Kind | How often ahead → next 3 years' return | Swings → next 3 years' swings | Worst fall → next worst fall | First on the old list ahead of the middle |
|---|---|---|---|---|
| Flexi cap | −0.07 | +0.24 | −0.03 | 37% |
| Mid cap | 0.00 | +0.23 | −0.19 | 33% |
| Small cap | −0.09 | +0.37 | +0.35 | 41% |
| Balanced advantage | +0.11 | +0.53 | −0.23 | 78% |
| Aggressive hybrid | +0.30 | +0.22 | +0.03 | 44% |
| Liquid | +0.48 | +0.11 | | 100% |
| Short duration | +0.47 | +0.18 | | 100% |
| Corporate bond | +0.26 | +0.06 | | 52% |
| Banking and PSU | +0.09 | +0.33 | | 37% |

So for share funds the old order was close to a coin toss. How much a fund swings carries over a little, in all five kinds, which is why it now decides between equally long records; a worst fall doesn't. **Steadier funds then earned less, not more** (−0.09 to −0.36), in years
when markets mostly rose: the page says that smaller swings don't mean higher returns. Bond funds keep their order, because there it held in most kinds.

**This is weak evidence.** The 27 dates overlap, so there is about one separate three-year period. Only funds that still exist are in it. Swings were looked at before worst falls, and both before choosing.

## What we still don't know, and say

- **Whether a fund takes new money, and how large it is.** We hold neither. The fund sheet now says so and sends people to the fund house.
- **Smallest monthly amounts.** AMFI's minimums are for one-time purchases. 11,240 parts of the grid, most of them monthly, were below the minimum of every fund that passes (aggressive hybrid and corporate bond, ₹1,000); the page says so.
- **Business groups** are told by the first word of a name. Bajaj and Tata are seen; a group whose companies have different names isn't. The government's companies are a list by hand, from public lists opened on 1 January 2027: it needs a look once a year.
- **9,732 parts for one sector have fewer companies than the money is meant for** (7,963 before). The page says how many pass, and that the rest belongs in the index fund.

## Limits

- One date. Results season wasn't in the eleven evenings; results and shareholding filed since weren't rolled back, so lists move more in November and May than shown here.
- The lines (two years, 50 times, ₹1 crore a day, a quarter pledged, 160 days) are judgements about what a beginner can check and get out of. None was tested against returns and none is claimed to improve them.
- The score sets the order, and it was never shown to say which shares do better (`backend/ml/reports/score-track-record-2026-12.md`).
- Nobody new to investing has read the new words yet.

## Run it again

```
cd frontend
node --no-warnings scripts/suggestions-audit.mjs --api http://127.0.0.1:8000 --save answers.json --out shown.json
cd ../backend && python -m stocksense pick-replay ../frontend/answers.json <folder>
cd ../frontend && node --no-warnings scripts/suggestions-churn.mjs <folder>
```
