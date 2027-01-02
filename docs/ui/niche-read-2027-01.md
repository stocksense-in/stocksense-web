# The niche lists, read as a sceptic (January 2027)

Someone says what interests them and how much they have, and looks for lesser-known companies in that line. Four pages lead there: the themes, Find by work, the screener's ideas, and what each says about money.

## What was read

- The ten themes: all 250 places, each against the company's filed split of sales, its one reported business or its own sentence on what it does, and the 247 places that are new.
- Find by work: 190 phrases in beginners' words, misspellings and Hinglish (`frontend/scripts/work-niches.mjs`), with the companies expected for each written down before asking. Then every company under each of the 27 new lines of work.
- The 475 companies that no line of work found: those worth over about ₹1,500 crore, name by name.
- The screener's five ideas, against every company they return.

## What was wrong, and what was done

| Fault | How many | Mended by |
|---|---|---|
| A theme never looked at the split of sales a company files with its results, only at orders, annual-report tables and calls | 63 places missing from ten themes: Syngene, Cohance, Akums and Biocon from contract drug makers, 15 from cables | `from_business()` in `themes.py`. The filing is quoted, as for the others |
| "At least 89% of sales" from a line that also holds motors and generators | 3 of the old places, 10 now | The share is marked `mixed`: the page says "at most", and it isn't counted among those who state one |
| A company in a theme for what it isn't | Marine Electricals in defence. New ones caught while reading: a lender to solar farms, a cable TV network, a helicopter service, a maker of food for other brands | Words that name a user or a lender (`user`), or the list `READ_AND_LEFT_OUT` |
| No theme for lines a beginner would ask about | Six | Electronics makers 10, speciality chemicals 38, sugar and ethanol 44, hospitals and blood tests 30, hotels and resorts 42, exchanges, fund houses and wealth managers 21. Only filed sales and work count there |
| A narrow thing answered by its wider neighbour: solar panels by power producers, surgical gloves by leather gloves, stock exchanges by brokers, beer by whisky makers | 27 lines of work | Rows of their own in `workWords.ts`, standing before the wider ones. Where nobody files it, the page says so and offers what is close |
| A company whose filings are too wide to find it by ("Financial activities" for a microfinance lender) | 71 | Classed by hand in `work.py`. The page says it is our word and not theirs |
| Words typed as two, joined, or wrong inside a longer phrase ("foot wear", "datacenter", "solar pannel"), and Hindi filler | 19 phrases | `mend()` and `ask()` in `work.ts` |
| One odd word hid everything: for "private hospital" only a supplier's customer line came | 3 of 40 fresh phrases | A customer's line no longer counts as an answer when a company's own work does |
| No word on money in Find by work, and in a theme none for someone with a small sum | Every row | One share's price beside what they have, if they type it. Themes also say when a share is hard to sell |
| "Healthy across all six numbers" for a score of 65 or more | Of 560 companies, 63 earned under 10% on equity, 93 grew under 5% a year and 25 owed more than their equity | Renamed, and the hint says that one weak number can hide |
| The screener's ideas held shares on NSE's watch lists | 43 of 560, and 30 of 324 | Left out of all ideas |
| Every idea about size was for large companies | – | One for small companies, whose hint says many are hard to sell |

## How good it is now

| Phrases | Before | After |
|---|---|---|
| 190 niche phrases, used while mending | 183 of 293 expected companies came | 272 |
| The 167 older ones | 260 of 263 | 261 |
| 30 older ones kept fresh | 36 of 43 | 40 |
| 40 new ones, written after the lists were done | – | 29 of 38, and 31 after one rule was mended |

The last row is the fair one: about one expected company in five still doesn't come for words nobody thought of.

## What was left

- **Toys, surgical gloves, beer, wine:** one company or none on NSE says it makes them. The page says that, and it is right to.
- **Not covered at all:** NSDL, Hindustan Syringes and Indira IVF aren't among our companies.
- **Drones, space and nuclear, semiconductors** still have no theme: too few companies file enough. Semiconductors are under 5% of sales in the three that state it.
- **Lines too wide to split:** many chemical companies file only "chemicals", so some speciality makers are missing. The theme says so.
- **In the data itself:** 264 entries of `business.json` have no date of filing. Themes read it from the filing's address; the export should write it.
- **The word list is written by hand.** A new company with odd wording needs reading again: `node scripts/work-quality.mjs --niches` shows what stopped coming.
- **Themes need their weekly export after the split of sales.** The weekly job now runs them in that order.
