# How badly can a plan go? (25 December 2026)

**The old answer, 2 points a year under the planning rates for everything, was far too mild for shares held a few years, and
about right for the planner's own goals on their date,** because those leave shares before it. The new bad case depends on how
long the money is in shares and how much of it. Of the planner's own plans of 4 to 9 years, begun in every month since October 2007, at
most 5.7% ended below it.

| A SIP all in shares, dividends counted where known | 3 years | 5 years | 7 years | 9 years |
|---|---|---|---|---|
| 1 in 10 returned less than | 3.7% | 7.6% | 9.2% | 10.1% |
| Worst | −15.3% | −4.5% | 0.4% | 3.4% |
| Old bad case | 9% | 9% | 9% | 9% |
| New bad case | 2.5% | 5.5% | 7% | 8% |
| Separate stretches in the records | 6 | 3 | 2 | 2 |

`python -m stocksense bad-case` prints every table at the end (under two minutes, reads the lake only). The rule and the data are in the head of
`backend/stocksense/bad_case.py`. The points the site uses are `BAD_POINTS` in `frontend/lib/goals.ts`.

## What was measured

- **NIFTY 50** from October 2007, so 2008 is in it: NSE's closes from February 2012 under all its names, Yahoo's before. On the 3,633 days that both have, they
  agree to the paisa. Dividends are added at NSE's own yield from 2012 (about 1.3% a year). Before that we don't have them, so they are left out and those
  years look a little worse than they were.
- **Gold:** the oldest gold ETF as traded from 2010, and the dollar price times the rupee rate before.
- **Bonds:** the average corporate bond fund and the average banking and PSU fund, closed funds included, from July 2018. No such average exists
  before, so the RBI's repo rate stands in. It is smoother than real funds: the bond record is the weakest part.
- **Mixes as mixes,** in the planner's own parts, put right each month.

## The rule, and the one change to it

The rule was committed before its effect on any goal was seen: the return that 1 in 10 past SIPs of that length and mix came in under; never better for a shorter time or for more
shares; never nearer to the planning rate than the old 2 points; rounded up to half a point; and held level past 9 years, the longest time the records hold twice over.

**One point was added after the first run** (point 6): a longer stretch never loses less in all than a shorter one. Without it, a plan that had gone exactly as planned for a year saw its bad
case sink, because two bad years cost less than one. The cause is that shares did better in these years (13% a year in the middle) than the 11% we plan with, and that luck made up for
falls. The change can only make the bad case worse. Both versions are in the tables, and so is the bad case measured from the middle of the past instead of from our rate: it gives nearly the same points.

## What it means for goals

What a goal asks a month as planned / in the old bad case / in the new one:

| Years | Careful | Balanced | Bold |
|---|---|---|---|
| 3 | ₹20,800 / ₹21,600 / ₹21,600 | ₹20,800 / ₹21,600 / ₹21,600 | ₹20,800 / ₹21,600 / ₹21,600 |
| 4 | ₹15,900 / ₹16,700 / ₹16,900 | ₹15,900 / ₹16,700 / ₹17,000 | ₹15,800 / ₹16,700 / ₹17,100 |
| 5 | ₹33,300 / ₹35,400 / ₹35,500 | ₹33,200 / ₹35,200 / ₹35,700 | ₹33,000 / ₹35,100 / ₹35,900 |
| 7 | ₹24,500 / ₹26,700 / ₹26,800 | ₹24,200 / ₹26,400 / ₹26,700 | ₹24,000 / ₹26,200 / ₹26,700 |
| 10 | ₹17,600 / ₹20,000 / ₹20,000 | ₹17,200 / ₹19,600 / ₹19,700 | ₹16,900 / ₹19,200 / ₹19,400 |
| 20 | ₹77,000 / ₹98,200 / ₹98,200 | ₹72,800 / ₹93,100 / ₹93,100 | ₹68,700 / ₹88,100 / ₹90,500 |

₹8 lakh with ₹1 lakh saved for 3 and 4 years, ₹20 lakh with ₹2 lakh for 5 to 10, ₹1.5 crore with ₹3 lakh for 20.

- **On the date, little moves:** the plans hold shares for only part of the time, and for much of it only some.
- **On the way, a lot does.** A year into a long balanced goal, a bad stretch leaves 7.7% less than planned, where the old figure allowed 1%. By the old figure,
  the past stood under the plan's range 41% of the time after a year and 34% after two. One monthly payment of leeway hid much of that for a SIP in its first year, but not for money that was already there:
  ordinary markets read as "Behind the plan".
- **In the first year the new figure is still too mild:** after six months the past was under it about 1 time in 5. The page says so.

## The middle planning rates

They stay. Shares: the middle SIP made 13% a year against our 11%, before fund costs and in a good stretch of history. Bonds: 7.1% against 7%. Gold: 8.7% to 10.8% over 3 to 10 years against 8%, with a worst nine years of 2.1%.
Nothing here is clearly against them.

## Spending the money

A retirement goal used to end on its date. Each month's money is now treated as a goal of its own, as far away as that month: the planner's mix for those years, its rates, its bad case. Out of that
come what the sum pays a month (rising 6% a year), and the mix on the date: about 55% in shares for a balanced 25 years. The plan itself still goes to none.

The records can test 15 years of spending from 51 starting months, which is barely more than one separate stretch. The amount for a bad stretch lasted in 48 to 51 of them, the amount as planned in 24 to 32. No starting month can test 25 years.

## Limits

- 19 years, of one country that did well. About two separate stretches of nine years. 1 in 10 of overlapping stretches is a description of the past, not odds.
- One index stands for all share funds. Mid and small cap funds fall further. The cost of a share fund isn't taken off.
- The part of a plan that holds bonds is always at least 2 points under its rate in the bad case, which is more careful than its record.
- The page about past SIPs on Goals (`sip-history`) starts in 2012 and leaves dividends out, so its figures differ from these.

# The tables

Printed on 25 December 2026.

Months: 2007-10 to 2026-12, 230 of them; the longest held twice is 9 years.

## SIPs, by mix

| Mix | Years | Starts | Middle | 1 in 10 under | Worst | We plan with | Under that less 2 points |
|---|---|---|---|---|---|---|---|
| Shares | 1 | 219 | 12.7% | -10.9% | -65.5% | 11.0% | 44% |
| Shares | 3 | 195 | 13.3% | 3.7% | -15.3% | 11.0% | 30% |
| Shares | 5 | 171 | 13.1% | 7.6% | -4.5% | 11.0% | 18% |
| Shares | 7 | 147 | 13.5% | 9.2% | 0.4% | 11.0% | 9% |
| Shares | 9 | 123 | 13.0% | 10.1% | 3.4% | 11.0% | 4% |
| Shares | 10 | 111 | 13.3% | 10.3% | 3.8% | 11.0% | 5% |
| Shares | 15 | 51 | 13.3% | 12.2% | 11.2% | 11.0% | 0% |
| Bonds | 1 | 219 | 7.1% | 4.7% | 1.3% | 7.0% | 17% |
| Bonds | 3 | 195 | 7.2% | 5.5% | 4.3% | 7.0% | 6% |
| Bonds | 5 | 171 | 7.1% | 6.0% | 5.7% | 7.0% | 0% |
| Bonds | 7 | 147 | 7.1% | 6.4% | 6.2% | 7.0% | 0% |
| Bonds | 9 | 123 | 7.0% | 6.5% | 6.4% | 7.0% | 0% |
| Bonds | 10 | 111 | 7.0% | 6.6% | 6.5% | 7.0% | 0% |
| Bonds | 15 | 51 | 6.9% | 6.8% | 6.7% | 7.0% | 0% |
| Gold | 1 | 219 | 13.6% | -8.1% | -25.3% | 8.0% | 35% |
| Gold | 3 | 195 | 10.5% | -3.0% | -9.9% | 8.0% | 36% |
| Gold | 5 | 171 | 10.8% | 0.0% | -4.3% | 8.0% | 36% |
| Gold | 7 | 147 | 9.5% | 1.5% | 0.1% | 8.0% | 37% |
| Gold | 9 | 123 | 8.8% | 3.4% | 2.1% | 8.0% | 30% |
| Gold | 10 | 111 | 8.7% | 4.5% | 3.1% | 8.0% | 23% |
| Gold | 15 | 51 | 9.8% | 8.4% | 7.7% | 8.0% | 0% |
| Shares 85, bonds 10, gold 5 | 1 | 219 | 11.8% | -7.1% | -57.7% | 10.5% | 43% |
| Shares 85, bonds 10, gold 5 | 3 | 195 | 12.6% | 5.0% | -10.9% | 10.5% | 27% |
| Shares 85, bonds 10, gold 5 | 5 | 171 | 12.4% | 8.5% | -2.0% | 10.5% | 10% |
| Shares 85, bonds 10, gold 5 | 7 | 147 | 12.9% | 9.3% | 1.9% | 10.5% | 5% |
| Shares 85, bonds 10, gold 5 | 9 | 123 | 12.4% | 10.0% | 4.3% | 10.5% | 2% |
| Shares 85, bonds 10, gold 5 | 10 | 111 | 12.6% | 10.3% | 4.7% | 10.5% | 4% |
| Shares 85, bonds 10, gold 5 | 15 | 51 | 12.8% | 11.9% | 11.2% | 10.5% | 0% |
| Shares 55, bonds 35, gold 10 | 1 | 219 | 11.1% | -2.2% | -38.6% | 9.3% | 37% |
| Shares 55, bonds 35, gold 10 | 3 | 195 | 10.6% | 6.6% | -2.8% | 9.3% | 14% |
| Shares 55, bonds 35, gold 10 | 5 | 171 | 10.5% | 8.4% | 2.3% | 9.3% | 2% |
| Shares 55, bonds 35, gold 10 | 7 | 147 | 11.2% | 9.0% | 4.5% | 9.3% | 1% |
| Shares 55, bonds 35, gold 10 | 9 | 123 | 11.2% | 9.3% | 5.8% | 9.3% | 1% |
| Shares 55, bonds 35, gold 10 | 10 | 111 | 11.3% | 9.4% | 6.1% | 9.3% | 1% |
| Shares 55, bonds 35, gold 10 | 15 | 51 | 11.3% | 10.7% | 10.4% | 9.3% | 0% |
| Shares 20, bonds 70, gold 10 | 1 | 219 | 8.7% | 3.8% | -10.3% | 7.9% | 23% |
| Shares 20, bonds 70, gold 10 | 3 | 195 | 8.7% | 7.1% | 5.3% | 7.9% | 1% |
| Shares 20, bonds 70, gold 10 | 5 | 171 | 8.7% | 7.6% | 6.4% | 7.9% | 0% |
| Shares 20, bonds 70, gold 10 | 7 | 147 | 8.8% | 7.7% | 6.8% | 7.9% | 0% |
| Shares 20, bonds 70, gold 10 | 9 | 123 | 8.7% | 7.9% | 7.1% | 7.9% | 0% |
| Shares 20, bonds 70, gold 10 | 10 | 111 | 8.8% | 8.0% | 7.2% | 7.9% | 0% |
| Shares 20, bonds 70, gold 10 | 15 | 51 | 8.9% | 8.5% | 8.4% | 7.9% | 0% |

## Points under the planning rate, as measured

| Years | 0% shares | 20% shares | 40% shares | 55% shares | 70% shares | 85% shares | 100% shares |
|---|---|---|---|---|---|---|---|
| 1 | 2.3 | 4.1 | 8.1 | 11.5 | 14.5 | 17.5 | 21.9 |
| 2 | 1.8 | 1.8 | 3.1 | 4.8 | 7.7 | 9.8 | 12.5 |
| 3 | 1.5 | 0.8 | 1.6 | 2.7 | 4.2 | 5.4 | 7.3 |
| 4 | 1.3 | 0.5 | 1.0 | 1.7 | 2.6 | 3.5 | 5.0 |
| 5 | 1.0 | 0.3 | 0.5 | 0.9 | 1.5 | 2.0 | 3.4 |
| 6 | 0.7 | 0.3 | 0.3 | 0.7 | 1.2 | 1.7 | 2.3 |
| 7 | 0.6 | 0.2 | 0.1 | 0.3 | 0.6 | 1.1 | 1.8 |
| 8 | 0.6 | 0.1 | -0.0 | 0.0 | 0.3 | 0.7 | 1.2 |
| 9 | 0.5 | 0.0 | -0.0 | 0.0 | 0.0 | 0.4 | 0.9 |

## The same after the rule (what the site uses)

| Years | 0% shares | 20% shares | 40% shares | 55% shares | 70% shares | 85% shares | 100% shares |
|---|---|---|---|---|---|---|---|
| 1 | 2.5 | 4.5 | 8.5 | 11.5 | 15.0 | 18.0 | 22.0 |
| 2 | 2.0 | 2.5 | 4.5 | 6.0 | 8.0 | 10.0 | 13.0 |
| 3 | 2.0 | 2.0 | 3.0 | 4.0 | 5.5 | 7.0 | 8.5 |
| 4 | 2.0 | 2.0 | 2.5 | 3.0 | 4.0 | 5.0 | 6.5 |
| 5 | 2.0 | 2.0 | 2.0 | 2.5 | 3.5 | 4.0 | 5.5 |
| 6 | 2.0 | 2.0 | 2.0 | 2.0 | 3.0 | 3.5 | 4.5 |
| 7 | 2.0 | 2.0 | 2.0 | 2.0 | 2.5 | 3.0 | 4.0 |
| 8 | 2.0 | 2.0 | 2.0 | 2.0 | 2.0 | 2.5 | 3.5 |
| 9 | 2.0 | 2.0 | 2.0 | 2.0 | 2.0 | 2.5 | 3.0 |

## For comparison: points under the middle result, not under our rate

| Years | 0% shares | 20% shares | 40% shares | 55% shares | 70% shares | 85% shares | 100% shares |
|---|---|---|---|---|---|---|---|
| 1 | 2.5 | 4.9 | 9.6 | 13.3 | 16.0 | 18.9 | 23.6 |
| 2 | 1.9 | 2.6 | 4.4 | 6.5 | 9.0 | 11.3 | 13.8 |
| 3 | 1.7 | 1.5 | 2.6 | 4.0 | 5.7 | 7.5 | 9.6 |
| 4 | 1.5 | 1.2 | 2.1 | 2.9 | 4.0 | 5.0 | 6.5 |
| 5 | 1.1 | 1.2 | 1.7 | 2.1 | 3.1 | 3.9 | 5.5 |
| 6 | 0.8 | 1.2 | 1.6 | 2.3 | 3.2 | 4.1 | 4.9 |
| 7 | 0.7 | 1.1 | 1.8 | 2.2 | 2.7 | 3.6 | 4.3 |
| 8 | 0.6 | 0.8 | 1.2 | 1.6 | 1.9 | 2.6 | 3.1 |
| 9 | 0.5 | 0.8 | 1.4 | 1.9 | 1.8 | 2.4 | 2.9 |

## For comparison: the rule without point 6

| Years | 0% shares | 20% shares | 40% shares | 55% shares | 70% shares | 85% shares | 100% shares |
|---|---|---|---|---|---|---|---|
| 1 | 2.5 | 4.5 | 8.5 | 11.5 | 15.0 | 18.0 | 22.0 |
| 2 | 2.0 | 2.0 | 3.5 | 5.0 | 8.0 | 10.0 | 13.0 |
| 3 | 2.0 | 2.0 | 2.0 | 3.0 | 4.5 | 5.5 | 7.5 |
| 4 | 2.0 | 2.0 | 2.0 | 2.0 | 3.0 | 3.5 | 5.0 |
| 5 | 2.0 | 2.0 | 2.0 | 2.0 | 2.0 | 2.0 | 3.5 |
| 6 | 2.0 | 2.0 | 2.0 | 2.0 | 2.0 | 2.0 | 2.5 |
| 7 | 2.0 | 2.0 | 2.0 | 2.0 | 2.0 | 2.0 | 2.0 |
| 8 | 2.0 | 2.0 | 2.0 | 2.0 | 2.0 | 2.0 | 2.0 |
| 9 | 2.0 | 2.0 | 2.0 | 2.0 | 2.0 | 2.0 | 2.0 |

## The planner's own plans over the past

| Risk | Years | Paid | Starts | Ended under the bad case | Without point 6 | Under the old one | Under the plan | Worst, as a part of the bad case |
|---|---|---|---|---|---|---|---|---|
| careful | 4 | monthly | 183 | 1.6% | 1.6% | 1.6% | 38.8% | 98.9% |
| careful | 4 | at once | 183 | 3.3% | 3.3% | 3.3% | 37.2% | 93.2% |
| careful | 5 | monthly | 171 | 0.6% | 0.6% | 0.6% | 31.6% | 99.3% |
| careful | 5 | at once | 171 | 0.0% | 0.0% | 0.0% | 31.0% | 101.8% |
| careful | 6 | monthly | 159 | 0.6% | 0.6% | 0.6% | 28.9% | 99.7% |
| careful | 6 | at once | 159 | 1.9% | 1.9% | 1.9% | 35.8% | 94.1% |
| careful | 7 | monthly | 147 | 0.0% | 0.0% | 0.0% | 31.3% | 100.9% |
| careful | 7 | at once | 147 | 0.0% | 0.0% | 0.0% | 37.4% | 107.3% |
| careful | 8 | monthly | 135 | 0.0% | 0.0% | 0.0% | 29.6% | 101.4% |
| careful | 8 | at once | 135 | 0.7% | 0.7% | 0.7% | 28.1% | 99.7% |
| careful | 9 | monthly | 123 | 0.0% | 0.0% | 0.0% | 29.3% | 102.2% |
| careful | 9 | at once | 123 | 3.3% | 3.3% | 3.3% | 35.0% | 91.9% |
| balanced | 4 | monthly | 183 | 3.3% | 3.3% | 4.9% | 33.9% | 97.8% |
| balanced | 4 | at once | 183 | 3.3% | 3.3% | 8.2% | 38.8% | 84.5% |
| balanced | 5 | monthly | 171 | 0.6% | 1.2% | 1.2% | 31.0% | 97.4% |
| balanced | 5 | at once | 171 | 0.6% | 1.2% | 1.2% | 38.6% | 98.3% |
| balanced | 6 | monthly | 159 | 0.6% | 1.3% | 1.3% | 26.4% | 97.1% |
| balanced | 6 | at once | 159 | 1.9% | 3.8% | 4.4% | 35.2% | 91.0% |
| balanced | 7 | monthly | 147 | 0.7% | 0.7% | 0.7% | 27.2% | 97.8% |
| balanced | 7 | at once | 147 | 0.0% | 1.4% | 1.4% | 38.1% | 100.6% |
| balanced | 8 | monthly | 135 | 0.7% | 0.7% | 0.7% | 26.7% | 97.8% |
| balanced | 8 | at once | 135 | 1.5% | 2.2% | 2.2% | 31.1% | 93.4% |
| balanced | 9 | monthly | 123 | 0.8% | 0.8% | 0.8% | 28.5% | 98.0% |
| balanced | 9 | at once | 123 | 3.3% | 4.1% | 4.1% | 35.8% | 83.3% |
| bold | 4 | monthly | 183 | 3.8% | 3.8% | 6.0% | 32.8% | 96.1% |
| bold | 4 | at once | 183 | 3.8% | 3.8% | 13.7% | 40.4% | 76.3% |
| bold | 5 | monthly | 171 | 1.2% | 1.8% | 1.8% | 36.8% | 95.5% |
| bold | 5 | at once | 171 | 1.2% | 1.2% | 4.7% | 40.4% | 94.6% |
| bold | 6 | monthly | 159 | 1.3% | 1.9% | 1.9% | 29.6% | 94.6% |
| bold | 6 | at once | 159 | 3.8% | 5.7% | 7.5% | 38.4% | 86.9% |
| bold | 7 | monthly | 147 | 1.4% | 2.0% | 2.0% | 29.3% | 95.1% |
| bold | 7 | at once | 147 | 2.7% | 3.4% | 4.1% | 40.8% | 92.6% |
| bold | 8 | monthly | 135 | 0.7% | 1.5% | 1.5% | 26.7% | 94.9% |
| bold | 8 | at once | 135 | 2.2% | 8.1% | 8.1% | 36.3% | 89.2% |
| bold | 9 | monthly | 123 | 0.8% | 1.6% | 1.6% | 26.8% | 94.8% |
| bold | 9 | at once | 123 | 5.7% | 7.3% | 7.3% | 35.8% | 75.3% |

## SIPs in the first years of a long goal

| Risk | Months in | Starts | Bad case, under the plan by | Old one | Stood under the bad case | Under the old one |
|---|---|---|---|---|---|---|
| careful | 6 | 225 | 3.2% | 0.5% | 18.2% | 41.3% |
| careful | 12 | 219 | 5.9% | 1.0% | 10.0% | 37.0% |
| careful | 24 | 207 | 5.8% | 2.0% | 6.8% | 26.1% |
| careful | 36 | 195 | 5.8% | 2.9% | 4.6% | 13.8% |
| careful | 60 | 171 | 6.1% | 4.9% | 1.8% | 2.3% |
| careful | 84 | 147 | 6.9% | 6.9% | 1.4% | 1.4% |
| careful | 108 | 123 | 8.9% | 8.9% | 0.8% | 0.8% |
| balanced | 6 | 225 | 4.2% | 0.5% | 19.6% | 43.6% |
| balanced | 12 | 219 | 7.7% | 1.0% | 10.0% | 40.6% |
| balanced | 24 | 207 | 7.7% | 1.9% | 8.7% | 33.8% |
| balanced | 36 | 195 | 7.9% | 2.9% | 7.2% | 24.1% |
| balanced | 60 | 171 | 8.4% | 4.9% | 2.3% | 5.3% |
| balanced | 84 | 147 | 8.5% | 6.9% | 2.0% | 3.4% |
| balanced | 108 | 123 | 9.0% | 9.0% | 2.4% | 2.4% |
| bold | 6 | 225 | 5.1% | 0.5% | 19.6% | 44.4% |
| bold | 12 | 219 | 9.2% | 1.0% | 10.0% | 42.9% |
| bold | 24 | 207 | 9.6% | 1.9% | 9.2% | 35.3% |
| bold | 36 | 195 | 9.9% | 2.9% | 7.2% | 26.7% |
| bold | 60 | 171 | 9.5% | 4.9% | 2.9% | 9.9% |
| bold | 84 | 147 | 10.2% | 6.9% | 2.7% | 4.8% |
| bold | 108 | 123 | 11.1% | 9.0% | 2.4% | 2.4% |

## Spending ₹1 crore, a month, in the money of the first month

| Kept in | Years | Normal | Bad | In shares at the start | Normal amount lasted | Bad amount lasted |
|---|---|---|---|---|---|---|
| all bonds | 15 | 59,536 | 51,702 | 0% | 32 of 51, shortest 14.8 years | 51 of 51, shortest 15.0 years |
| all bonds | 20 | 45,684 | 37,847 | 0% |  |  |
| all bonds | 25 | 37,384 | 29,545 | 0% |  |  |
| all bonds | 30 | 31,861 | 24,021 | 0% |  |  |
| careful | 15 | 63,813 | 55,561 | 34% | 31 of 51, shortest 13.6 years | 51 of 51, shortest 15.0 years |
| careful | 20 | 51,088 | 42,748 | 38% |  |  |
| careful | 25 | 43,625 | 35,127 | 41% |  |  |
| careful | 30 | 38,766 | 30,081 | 42% |  |  |
| balanced | 15 | 65,327 | 56,458 | 45% | 28 of 51, shortest 12.7 years | 50 of 51, shortest 14.9 years |
| balanced | 20 | 52,831 | 44,037 | 50% |  |  |
| balanced | 25 | 45,542 | 36,643 | 53% |  |  |
| balanced | 30 | 40,830 | 31,754 | 55% |  |  |
| bold | 15 | 66,837 | 56,691 | 56% | 24 of 51, shortest 11.8 years | 48 of 51, shortest 14.3 years |
| bold | 20 | 54,608 | 44,520 | 62% |  |  |
| bold | 25 | 47,529 | 37,224 | 65% |  |  |
| bold | 30 | 42,991 | 32,380 | 67% |  |  |
