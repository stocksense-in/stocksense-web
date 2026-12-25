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
| The rule now | 0 (0 points) | 0 | 6 | 2.9 | 426 | 0.0 points |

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

Now they differ in none: `frontend/lib/split.test.ts` checks it over 33 amounts, and that the parts add up, that none is too small for a fund, that shares never go above the rule, and that more years, more risk or more money never gives less in shares.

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
| ₹900 monthly, 7y, moderate | The rule now | 0%/100%/0% | 4.5% | 89879 to 98347 |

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
