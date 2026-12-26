# One split for the same money

Money to invest and A goal used to split the same money by different rules. This is what they gave, over a grid, and what the one rule (decision 68,
`splitMoney` in `frontend/lib/invest.ts`) gives now. Printed by `node frontend/scripts/split-grid.mjs`; add `--cells` for every case that differed.

The grid: 18 amounts from ₹500 to ₹50 lakh, once and monthly, 1 to 30 years, and the three risk choices, 3,240 cases in all.

## The rules side by side

| rule | over the shares limit (most) | cells with a part under the minimum | most funds | funds, on average | 5+ points under the limit | worst first year beyond the target’s |
|---|---|---|---|---|---|---|
| A goal, before | 686 (10 points) | 1160 | 3 | 2.7 | 44 | -1.8 points |
| Money to invest, before | 1315 (45 points) | 0 | 6 | 3.4 | 59 | -8.7 points |
| Small parts to bonds only | 0 (0 points) | 0 | 3 | 2.2 | 648 | 0.0 points |
| The rule now | 0 (0 points) | 228, on purpose ([monthly](#small-monthly-amounts-decision-79), [one-time](#small-one-time-amounts-decision-85)) | 6 | 3.0 | 357 | 0.0 points |

"Small parts to bonds only" was turned down: it leaves long plans of a few thousand rupees with nothing in shares.

## Where the two pages differed

81 of the 90 cases for each amount have any shares; money needed within three years has none, and there the pages agreed.

| amount | mode | cells where the shares part differed by 1+ points | by 5+ | most |
|---|---|---|---|---|
| 500 | once | 81 | 81 | 60% |
| 1000 | once | 81 | 81 | 60% |
| 1500 | once | 81 | 81 | 60% |
| 2000 | once | 81 | 81 | 50% |
| 3000 | once | 81 | 81 | 30% |
| 5000 | once | 81 | 81 | 14% |
| 7500 | once | 81 | 81 | 15% |
| 10000 | once | 55 | 47 | 5% |
| 15000 | once | 50 | 25 | 5% |
| 25000 | once | 0 | 0 | 1% |
| 50000 | once | 0 | 0 | 0% |
| 100000 | once | 0 | 0 | 0% |
| 150000 | once | 0 | 0 | 0% |
| 200000 | once | 0 | 0 | 0% |
| 500000 | once | 0 | 0 | 0% |
| 1000000 | once | 0 | 0 | 0% |
| 2500000 | once | 0 | 0 | 0% |
| 5000000 | once | 0 | 0 | 0% |
| 500 | monthly | 81 | 81 | 60% |
| 1000 | monthly | 81 | 81 | 50% |
| 1500 | monthly | 81 | 81 | 33% |
| 2000 | monthly | 81 | 81 | 30% |
| 3000 | monthly | 81 | 81 | 13% |
| 5000 | monthly | 57 | 28 | 6% |
| 7500 | monthly | 76 | 47 | 7% |
| 10000 | monthly | 10 | 0 | 2% |
| 15000 | monthly | 6 | 0 | 1% |
| 25000 | monthly | 0 | 0 | 1% |
| 50000 | monthly | 0 | 0 | 0% |
| 100000 | monthly | 0 | 0 | 0% |
| 150000 | monthly | 0 | 0 | 0% |
| 200000 | monthly | 0 | 0 | 0% |
| 500000 | monthly | 0 | 0 | 0% |
| 1000000 | monthly | 0 | 0 | 0% |
| 2500000 | monthly | 0 | 0 | 0% |
| 5000000 | monthly | 0 | 0 | 0% |

Now they differ in none: `frontend/lib/split.test.ts` checks it over 33 amounts, and that the parts add up, that none is too small to stand, that shares never go above the rule, and that more years, more risk or more money never gives less in shares.

## What it does to the bad case

The figures are decision 57's: what 1 in 10 past stretches did worse than.

| who | rule | split | a bad first year | at the end, bad to normal |
|---|---|---|---|---|
| ₹5000 once, 7y, moderate | A goal, before | 56%/34%/10% | -2.5% | 7380 to 8636 |
| ₹5000 once, 7y, moderate | Money to invest, before | 56%/44%/0% | -2.5% | 7366 to 8620 |
| ₹5000 once, 7y, moderate | Small parts to bonds only | 55%/45%/0% | -2.3% | 7370 to 8613 |
| ₹5000 once, 7y, moderate | The rule now | 54%/46%/0% | -2.1% | 7369 to 8607 |
| ₹5000 monthly, 7y, moderate | A goal, before | 56%/34%/10% | -2.5% | 509432 to 551073 |
| ₹5000 monthly, 7y, moderate | Money to invest, before | 50%/40%/10% | -1.5% | 509420 to 550589 |
| ₹5000 monthly, 7y, moderate | Small parts to bonds only | 55%/35%/10% | -2.3% | 509480 to 550993 |
| ₹5000 monthly, 7y, moderate | The rule now | 54%/36%/10% | -2.1% | 509468 to 550912 |
| ₹1000 monthly, 10y, moderate | A goal, before | 70%/30%/0% | -5.2% | 163479 to 181936 |
| ₹1000 monthly, 10y, moderate | Money to invest, before | 100%/0%/0% | -11.0% | 163344 to 182571 |
| ₹1000 monthly, 10y, moderate | Small parts to bonds only | 0%/100%/0% | 4.5% | 161446 to 180467 |
| ₹1000 monthly, 10y, moderate | The rule now | 70%/30%/0% | -5.2% | 163479 to 181936 |
| ₹5000 once, 15y, aggressive | A goal, before | 86%/10%/4% | -7.8% | 14258 to 19468 |
| ₹5000 once, 15y, aggressive | Money to invest, before | 100%/0%/0% | -11.0% | 14307 to 20126 |
| ₹5000 once, 15y, aggressive | Small parts to bonds only | 0%/100%/0% | 4.5% | 11167 to 15519 |
| ₹5000 once, 15y, aggressive | The rule now | 80%/20%/0% | -6.8% | 14183 to 19121 |
| ₹900 monthly, 7y, moderate | A goal, before | 56%/33%/11% | -2.4% | 91705 to 99191 |
| ₹900 monthly, 7y, moderate | Money to invest, before | 100%/0%/0% | -11.0% | 91137 to 99798 |
| ₹900 monthly, 7y, moderate | Small parts to bonds only | 0%/100%/0% | 4.5% | 89879 to 98347 |
| ₹900 monthly, 7y, moderate | The rule now | 44%/56%/0% | -0.6% | 91651 to 98989 |

## Every place that splits money

| Place | Before | Now |
|---|---|---|
| Money to invest | its own rule | the one rule, after the emergency fund |
| A goal, planned or followed | another rule | the one rule, with the years left; a goal saved earlier keeps its split until it is changed |
| The first SIP | the goal's rule | the split of the goal or plan it starts from |
| A practice plan | whatever Money to invest gave | the same |
| Fits my profile, Themes | the part for single companies only | the same figure as in the split |
| Check-up, the yearly look | compare with the aim, split nothing | unchanged |
| The classic look | its own rules | unchanged (decision 40) |

## Small monthly amounts (decision 79)

₹500 a month for 7 years went into bonds alone, because each part had to be ₹500. Printed by `node frontend/scripts/small-amounts.mjs --funds`: ₹100 to ₹2,000 a month in hundreds, 4 to 25 years, the three risk choices, 1,320 cases.

| rule | over the shares limit (most; most for low risk) | nothing in shares | points from the target, on average | worst first year beyond the target’s |
|---|---|---|---|---|
| Before (decision 68) | 0 (0; 0 points) | 302 | 15.1 | 0.0 points |
| One fund, the nearest to the target | 262 (35; 30 points) | 40 | 8.9 | -6.1 points |
| The index fund now, bonds when the amount allows | 302 (80; 80 points) | 0 | 14.8 | -14.3 points |
| One fund that holds both, for everyone | 302 (50; 50 points) | 0 | 9.8 | -8.5 points |
| Shares one month, bonds the next | 0 (0; 0 points) | 40 | 6.0 | 0.0 points |
| Now: a small part in shares may stand | 0 (0; 0 points) | 40 | 7.4 | 0.0 points |

"One fund, the nearest", "the index fund now", "one fund that holds both" and "one month, the next" step in only where the rule before had nothing in shares.

What the funds that pass our checks ask for on 26 December 2026. It is AMFI's least for a one-time purchase; the least for a SIP isn't in our data.

| kind | pass | take ₹100 | ₹500 | ₹1,000 | not known |
|---|---|---|---|---|---|
| Index Fund (NIFTY 50) | 16 | 3 | 6 | 7 | 1 |
| Aggressive Hybrid Fund | 16 | 0 | 0 | 5 | 0 |
| Corporate Bond Fund | 10 | 0 | 0 | 1 | 0 |
| Banking and PSU Fund | 10 | 1 | 2 | 2 | 0 |
| Short Duration Fund | 10 | 1 | 1 | 3 | 0 |
| Gold ETF / Gold Fund | 12 | 2 | 3 | 3 | 0 |

### Before and after

Part in shares, then rupees a month in shares + bonds. "One fund" is the aggressive hybrid fund. One figure where nothing changed; from ₹2,500 a month nothing did.

| a month | 4 and 5, conservative (aim 20%) | 4 and 5, moderate (aim 35%) | 4 and 5, aggressive (aim 50%) | 6 to 8, conservative (aim 40%) | 6 to 8, moderate (aim 55%) | 6 to 8, aggressive (aim 70%) | 9 to 25, conservative (aim 55%) | 9 to 25, moderate (aim 70%) | 9 to 25, aggressive (aim 85%) |
|---|---|---|---|---|---|---|---|---|---|
| ₹100 | 0%: 0 + 100 | 0%: 0 + 100 | 0%: 0 + 100 | 0%: 0 + 100 | 0%: 0 + 100 | 70%: one fund | 0%: 0 + 100 | 70%: one fund | 70%: one fund |
| ₹200 | 0%: 0 + 200 | 0%: 0 + 200 | 0%: 0 + 200 → **50%: 100 + 100** | 0%: 0 + 200 | 0%: 0 + 200 → **50%: 100 + 100** | 70%: one fund | 0%: 0 + 200 → **50%: 100 + 100** | 70%: one fund | 70%: one fund |
| ₹300 | 0%: 0 + 300 | 0%: 0 + 300 → **33%: 100 + 200** | 0%: 0 + 300 → **33%: 100 + 200** | 0%: 0 + 300 → **33%: 100 + 200** | 0%: 0 + 300 → **33%: 100 + 200** | 70%: one fund | 0%: 0 + 300 → **33%: 100 + 200** | 70%: one fund | 70%: one fund |
| ₹400 | 0%: 0 + 400 | 0%: 0 + 400 → **25%: 100 + 300** | 0%: 0 + 400 → **50%: 200 + 200** | 0%: 0 + 400 → **25%: 100 + 300** | 0%: 0 + 400 → **50%: 200 + 200** | 70%: one fund | 0%: 0 + 400 → **50%: 200 + 200** | 70%: one fund | 70%: one fund |
| ₹500 | 0%: 0 + 500 → **20%: 100 + 400** | 0%: 0 + 500 → **20%: 100 + 400** | 0%: 0 + 500 → **40%: 200 + 300** | 0%: 0 + 500 → **40%: 200 + 300** | 0%: 0 + 500 → **40%: 200 + 300** | 70%: one fund | 0%: 0 + 500 → **40%: 200 + 300** | 70%: one fund | 70%: one fund |
| ₹600 | 0%: 0 + 600 → **17%: 100 + 500** | 0%: 0 + 600 → **33%: 200 + 400** | 0%: 0 + 600 → **50%: 300 + 300** | 0%: 0 + 600 → **33%: 200 + 400** | 0%: 0 + 600 → **50%: 300 + 300** | 70%: one fund | 0%: 0 + 600 → **50%: 300 + 300** | 70%: one fund | 70%: one fund |
| ₹700 | 0%: 0 + 700 → **14%: 100 + 600** | 0%: 0 + 700 → **29%: 200 + 500** | 0%: 0 + 700 → **43%: 300 + 400** | 0%: 0 + 700 → **29%: 200 + 500** | 0%: 0 + 700 → **43%: 300 + 400** | 70%: one fund | 0%: 0 + 700 → **43%: 300 + 400** | 70%: one fund | 70%: one fund |
| ₹800 | 0%: 0 + 800 → **13%: 100 + 700** | 0%: 0 + 800 → **25%: 200 + 600** | 0%: 0 + 800 → **50%: 400 + 400** | 0%: 0 + 800 → **38%: 300 + 500** | 0%: 0 + 800 → **50%: 400 + 400** | 70%: one fund | 0%: 0 + 800 → **50%: 400 + 400** | 70%: one fund | 70%: one fund |
| ₹900 | 0%: 0 + 900 → **11%: 100 + 800** | 0%: 0 + 900 → **33%: 300 + 600** | 0%: 0 + 900 → **44%: 400 + 500** | 0%: 0 + 900 → **33%: 300 + 600** | 0%: 0 + 900 → **44%: 400 + 500** | 70%: one fund | 0%: 0 + 900 → **44%: 400 + 500** | 70%: one fund | 70%: one fund |
| ₹1,000 | 0%: 0 + 1000 → **20%: 200 + 800** | 0%: 0 + 1000 → **30%: 300 + 700** | 50%: 500 + 500 | 0%: 0 + 1000 → **40%: 400 + 600** | 50%: 500 + 500 | 70%: one fund | 50%: 500 + 500 | 70%: one fund | 70%: one fund |
| ₹1,200 | 0%: 0 + 1200 → **17%: 200 + 1000** | 0%: 0 + 1200 → **33%: 400 + 800** | 50%: 600 + 600 | 0%: 0 + 1200 → **33%: 400 + 800** | 50%: 600 + 600 | 70%: one fund | 50%: 600 + 600 | 70%: one fund | 70%: one fund |
| ₹1,500 | 0%: 0 + 1500 → **20%: 300 + 1200** | 33%: 500 + 1000 | 47%: 700 + 800 | 40%: 600 + 900 | 53%: 800 + 700 | 70%: one fund | 53%: 800 + 700 | 70%: one fund | 70%: one fund |
| ₹1,700 | 0%: 0 + 1700 → **18%: 300 + 1400** | 29%: 500 + 1200 | 47%: 800 + 900 | 35%: 600 + 1100 | 53%: 900 + 800 | 65%: 1100 + 600 | 53%: 900 + 800 | 65%: 1100 + 600 | 71%: 1200 + 500 |
| ₹2,000 | 0%: 0 + 2000 → **20%: 400 + 1600** | 35%: 700 + 1300 | 50%: 1000 + 1000 | 40%: 800 + 1200 | 55%: 1100 + 900 | 70%: 1400 + 600 | 55%: 1100 + 900 | 70%: 1400 + 600 | 75%: 1500 + 500 |

### The bad case

| who | rule | in shares | a bad first year | at the end, bad to normal |
|---|---|---|---|---|
| ₹500, 7y, moderate | Before (decision 68) | 0% | 4.5% | ₹49,933 to ₹54,637 |
| ₹500, 7y, moderate | One fund, the nearest to the target | 70% | -5.2% | ₹50,858 to ₹55,200 |
| ₹500, 7y, moderate | The index fund now, bonds when the amount allows | 100% | -11.0% | ₹50,632 to ₹55,443 |
| ₹500, 7y, moderate | One fund that holds both, for everyone | 70% | -5.2% | ₹50,858 to ₹55,200 |
| ₹500, 7y, moderate | Shares one month, bonds the next | 50% | -1.5% | ₹50,924 to ₹55,039 |
| ₹500, 7y, moderate | Now: a small part in shares may stand | 40% | 0.1% | ₹50,912 to ₹54,958 |
| ₹500, 7y, conservative | Before (decision 68) | 0% | 4.5% | ₹50,352 to ₹54,330 |
| ₹500, 7y, conservative | One fund, the nearest to the target | 70% | -5.2% | ₹50,737 to ₹54,887 |
| ₹500, 7y, conservative | The index fund now, bonds when the amount allows | 100% | -11.0% | ₹50,512 to ₹55,127 |
| ₹500, 7y, conservative | One fund that holds both, for everyone | 70% | -5.2% | ₹50,737 to ₹54,887 |
| ₹500, 7y, conservative | Shares one month, bonds the next | 33% | 1.2% | ₹50,770 to ₹54,595 |
| ₹500, 7y, conservative | Now: a small part in shares may stand | 40% | 0.1% | ₹50,791 to ₹54,648 |
| ₹500, 15y, conservative | Before (decision 68) | 0% | 4.5% | ₹1,39,204 to ₹1,63,947 |
| ₹500, 15y, conservative | One fund, the nearest to the target | 70% | -5.2% | ₹1,47,704 to ₹1,74,556 |
| ₹500, 15y, conservative | The index fund now, bonds when the amount allows | 100% | -11.0% | ₹1,48,345 to ₹1,79,445 |
| ₹500, 15y, conservative | One fund that holds both, for everyone | 70% | -5.2% | ₹1,47,704 to ₹1,74,556 |
| ₹500, 15y, conservative | Shares one month, bonds the next | 50% | -1.5% | ₹1,45,185 to ₹1,71,413 |
| ₹500, 15y, conservative | Now: a small part in shares may stand | 40% | 0.1% | ₹1,43,953 to ₹1,69,876 |
| ₹1,000, 7y, conservative | Before (decision 68) | 0% | 4.5% | ₹1,00,704 to ₹1,08,661 |
| ₹1,000, 7y, conservative | One fund, the nearest to the target | 70% | -5.2% | ₹1,01,473 to ₹1,09,774 |
| ₹1,000, 7y, conservative | The index fund now, bonds when the amount allows | 50% | -1.5% | ₹1,01,605 to ₹1,09,455 |
| ₹1,000, 7y, conservative | One fund that holds both, for everyone | 70% | -5.2% | ₹1,01,473 to ₹1,09,774 |
| ₹1,000, 7y, conservative | Shares one month, bonds the next | 33% | 1.2% | ₹1,01,540 to ₹1,09,189 |
| ₹1,000, 7y, conservative | Now: a small part in shares may stand | 40% | 0.1% | ₹1,01,581 to ₹1,09,295 |

## Small one-time amounts (decision 85)

Part in shares, then rupees in shares + bonds, before and after. "One fund" is the aggressive hybrid fund; none that passes takes under ₹1,000 at once.

| once | 7 years, conservative (aim 40%) | 7 years, moderate (aim 55%) | 7 years, aggressive (aim 70%) | 12 years, moderate (aim 70%) |
|---|---|---|---|---|
| ₹100 | 0%: 0 + 100 | 0%: 0 + 100 | 70%: one fund → **0%: 0 + 100** | 70%: one fund → **0%: 0 + 100** |
| ₹300 | 0%: 0 + 300 → **33%: 100 + 200** | 0%: 0 + 300 → **33%: 100 + 200** | 70%: one fund → **67%: 200 + 100** | 70%: one fund → **67%: 200 + 100** |
| ₹500 | 0%: 0 + 500 → **40%: 200 + 300** | 0%: 0 + 500 → **40%: 200 + 300** | 70%: one fund → **60%: 300 + 200** | 70%: one fund → **60%: 300 + 200** |
| ₹900 | 0%: 0 + 900 → **33%: 300 + 600** | 0%: 0 + 900 → **44%: 400 + 500** | 70%: one fund → **67%: 600 + 300** | 70%: one fund → **67%: 600 + 300** |
| ₹1,000 | 0%: 0 + 1000 → **40%: 400 + 600** | 0%: 0 + 1000 → **50%: 500 + 500** | 70%: one fund | 70%: one fund |
| ₹1,500 | 0%: 0 + 1500 → **40%: 600 + 900** | 0%: 0 + 1500 → **53%: 800 + 700** | 70%: one fund | 70%: one fund |
| ₹2,000 | 0%: 0 + 2000 → **40%: 800 + 1200** | 50%: 1000 + 1000 → **55%: 1100 + 900** | 70%: one fund | 70%: one fund |
| ₹3,000 | 40%: 1200 + 1800 | 53%: 1600 + 1400 | 70%: one fund | 70%: one fund |

## How the emergency fund fills (decision 85)

Printed by `node frontend/scripts/first-month.mjs`. A bad month is one month of expenses, needed at once, in a month when shares have fallen by a third. Balanced, 7 years.

| a month, expenses | rule | first mark | full | invested after 3 years | bad months of the first 60 the fund covers | with what is invested too |
|---|---|---|---|---|---|---|
| ₹500, ₹8,000 | Now: half, before and after | 1 year 5 months | 10 years | ₹0 | 44 | 44 |
| ₹500, ₹8,000 | All until one month, then half | 1 year 5 months | 10 years | ₹0 | 44 | 44 |
| ₹500, ₹8,000 | Half until one month, then a quarter | 1 year 5 months | 18 years | ₹3,800 | 44 | 44 |
| ₹500, ₹8,000 | All until it is full | 1 year 5 months | 10 years | ₹0 | 44 | 44 |
| ₹1,000, ₹20,000 | Now: half, before and after | 3 years 8 months | 40 years | ₹18,000 | 17 | 38 |
| ₹1,000, ₹20,000 | All until one month, then half | 1 year 9 months | 33 years | ₹7,500 | 40 | 40 |
| ₹1,000, ₹20,000 | Half until one month, then a quarter | 3 years 8 months | never | ₹18,000 | 17 | 38 |
| ₹1,000, ₹20,000 | All until it is full | 1 year 9 months | 14 years | ₹0 | 40 | 40 |
| ₹2,000, ₹20,000 | Now: half, before and after | 1 year 9 months | 14 years | ₹36,000 | 40 | 49 |
| ₹2,000, ₹20,000 | All until one month, then half | 11 months | 12 years | ₹25,000 | 50 | 50 |
| ₹2,000, ₹20,000 | Half until one month, then a quarter | 1 year 9 months | 33 years | ₹43,500 | 40 | 49 |
| ₹2,000, ₹20,000 | All until it is full | 11 months | 6 years | ₹0 | 50 | 50 |
| ₹5,000, ₹20,000 | Now: half, before and after | 9 months | 4 years 6 months | ₹90,000 | 52 | 56 |
| ₹5,000, ₹20,000 | All until one month, then half | 5 months | 3 years 11 months | ₹77,500 | 56 | 56 |
| ₹5,000, ₹20,000 | Half until one month, then a quarter | 9 months | 9 years | ₹1,22,400 | 52 | 56 |
| ₹5,000, ₹20,000 | All until it is full | 5 months | 2 years 2 months | ₹50,000 | 56 | 56 |
| ₹10,000, ₹30,000 | Now: half, before and after | 7 months | 3 years 3 months | ₹1,80,000 | 54 | 57 |
| ₹10,000, ₹30,000 | All until one month, then half | 4 months | 2 years 11 months | ₹1,65,000 | 57 | 57 |
| ₹10,000, ₹30,000 | Half until one month, then a quarter | 7 months | 7 years | ₹2,52,500 | 54 | 57 |
| ₹10,000, ₹30,000 | All until it is full | 4 months | 1 year 7 months | ₹1,70,000 | 57 | 57 |
| ₹25,000, ₹40,000 | Now: half, before and after | 4 months | 1 year 8 months | ₹6,50,000 | 57 | 59 |
| ₹25,000, ₹40,000 | All until one month, then half | 2 months | 1 year 6 months | ₹6,50,000 | 59 | 59 |
| ₹25,000, ₹40,000 | Half until one month, then a quarter | 4 months | 3 years 1 month | ₹6,48,400 | 57 | 59 |
| ₹25,000, ₹40,000 | All until it is full | 2 months | 10 months | ₹6,50,000 | 59 | 59 |
