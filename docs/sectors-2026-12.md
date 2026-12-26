# A sector for every company, without Yahoo (December 2026)

`python -m stocksense sectors-export` writes `backend/data/sectors.json`: one of our sector codes for each company, or none, with the reason and what each source said (date and link).
It runs weekly in the engine, before `financials-export`, and takes about 80 seconds. Nothing is downloaded and no model takes part. The API uses it only with `STOCKSENSE_NO_YAHOO` on.
Rules: `backend/stocksense/filed_sector.py`; words: `sector_words.py`.

## Result

| Of 2,633 companies | Before | Now |
|---|---|---|
| Have a sector with the switch on | 1,010 | **1,959** (84% of the market value) |
| Same sector as the site shows today | 770 of 1,010 (76%) | 1,790 of 1,959 (91%) |
| Lose their score with the switch on | 644 | **644** |
| Score within 2 points of today's, of the 1,869 that keep one | 958 | 1,063 |

**No score comes back.** The yahoo-figures report suggested sectors were the first thing to mend. For scores they aren't: those 644 lack figures (P/E, return on equity, margin or debt), and a company without a sector is scored all the same.
What the sector changes is the scale and the peers: 1,428 scores move, 154 of them by 5 points or more.

1,094 companies gain a sector and 145 lose the one the old rule gave. The old rule called every company that files on the finance form a lender: 115 brokers, holding companies and others.

## How it is worked out

| Source | Points |
|---|---|
| The form the results are filed on: a bank's or an insurer's | settles it |
| The business named in the results, or the part with at least half of the sales | 3 (1.5 if the words are vague) |
| The products table of the annual report | 2 (1) |
| "The Company is engaged in…", from an annual report, a prospectus or the notes | 2 (1) |
| NSE's old label on announcements | 2 ("Power" 1.5) |
| The company's name | 1.5 (0.5) |

A sector needs 3 points and 1.5 times the next one's. A name or a label may stand alone only if it is of a kind that is nearly always right ("Spinning Mills", "Sugar") and the results name nothing.

**Lenders:** a company is an NBFC only if it files on the finance form and loans are at least half of what it owns (without that figure, interest at least half of its income). SBI Card is at 80%, Angel One at 35%.
Talk of finance without that proof stays open.

**Where lines are drawn:** stationery, education and jewellery are Consumer; outsourced office work is IT; pipes, tiles, cables and plastic goods are Industrials; steel tubes, laminates and packaging are Materials; lubricants are Energy; solar contractors are Industrials.

## How often it is right

- **Where it agrees with Yahoo:** 100 drawn at random after the rules were fixed, 70 of them from the smaller half, read against their own filed words. All 100 were right. Four of them rest on the name alone (plus a label for a fifth).
- **Where it disagrees:** all 169 read. Ours is right in 104, either answer can be defended in 45, ours is wrong in 20.
- **Together: about 99% right, or 96.7% if every arguable one counts as wrong.** In the smaller half 14 are known to be wrong.
- **Three cautions.** A sample of 100 without a miss still allows about 3 misses in 100, which would bring the stricter figure to 94%. The disagreements were also used to improve the words, so that part flatters us. And one reader judged them all, mostly from the words quoted in the file and not from whole reports.

Wrong: Steel Strips Infrastructures, Majestic Auto, HB Estate Developers, Bajaj Steel Industries and Tecil Chemicals (judged by name); Garden Reach, Apollo Micro Systems (defence, but their results don't say so);
Sansera, Craftsman, VST Tillers, Birla Cable, Coffee Day, Aarti Surfactants, Aqylon, Godrej Industries, IntraSoft, Valiant Laboratories, Palred, GVK Power, Rama Newsprint.

| Yahoo's sector | Companies | Given one | Same | Most often instead |
|---|---|---|---|---|
| Banking | 41 | 41 | 41 | |
| NBFC | 84 | 67 | 66 | Financial Services 1 |
| Financial Services | 153 | 103 | 94 | NBFC 4, Real Estate 2 |
| Pharma | 187 | 165 | 161 | Materials 3 |
| FMCG | 165 | 125 | 123 | |
| IT | 140 | 82 | 80 | |
| Consumer | 360 | 287 | 273 | Materials 5, Industrials 4 |
| Telecom & Media | 78 | 52 | 49 | |
| Automobile | 123 | 89 | 83 | Industrials 4 |
| Materials | 469 | 377 | 351 | Industrials 9, Energy 7, FMCG 5 |
| Real Estate | 109 | 73 | 65 | |
| Industrials | 527 | 364 | 310 | Materials 22, IT 7, Automobile 6 |
| Utilities | 43 | 31 | 26 | Industrials 4 |
| Energy | 61 | 51 | 39 | Industrials 6, Utilities 3 |
| Defence | 22 | 14 | 9 | Industrials 4 |
| Electronics | 48 | 29 | 18 | Industrials 4, Consumer 3 |
| New-age | 14 | 4 | 2 | |
| Other | 9 | 5 | 0 | |

**Banks, lenders and insurers:** no bank or insurer is mislabelled, and no company is called a bank or an NBFC without the form. One company Yahoo calls a lender gets another sector: TCI Finance, whose loans are 0% of its assets.
17 more lenders by Yahoo's count are left open, IFCI among them.

## Where Yahoo is wrong

With the switch off nothing changes: 2,633 companies gave the same rows and scores before and after. These are for the owner to decide:

- **Judged as ordinary companies, but they lend:** SG Finserve (loans 95% of assets), Team India Guaranty (93%). Corrected since, with six others: see the end of this page.
- **Auto, shown as Industrials:** Ashok Leyland, Sundaram-Clayton, Rolex Rings, Pritika Auto.
- **Real estate, shown as Industrials or Media:** Sri Lotus Developers, Man Infraconstruction, Cinevista.
- **Pharma and hospitals, shown as Materials or Industrials:** Shivalik Rasayan, Vineet Laboratories, Evervie Health.
- **Others:** Vedanta Oil and Gas (Materials), Krishna Defence (Industrials), Cyient DLM (Defence; it makes electronics), BCPL Railway (70% edible oils), Tainwala Chemicals (Financial; plastic sheets), DCM (Metal; 98% IT), Eurotex (Real Estate; yarn), GTL Infrastructure and Shyam Telecom (Electronics; telecom).
- **Blank, shown as "Other":** Artemis Medicare, Zodiac Energy, Bajaj Nivesh, Singer India, Aarnav Fashions.

## What stays open

674 companies: too little said (332), nothing we hold names the business (249), and 93 where the sources contradict each other or don't settle it. Among them Reliance, Larsen & Toubro, Wipro and Vodafone Idea, whose filings list regions, several businesses or words of their own.
They show "Other". Nine of them file as finance companies and may lend, and their debt is then judged like any other company's.

## Not used

- **NSE's own industry classification.** It would close most of the gap. We haven't read its terms, so nothing was fetched: a question for the same letter as the prices.
- **The text of announcements:** mostly set phrases. Only NSE's label and the name are taken.
- **Results before March 2025:** the few companies with nothing newer stopped reporting years ago.

## Found on the way, and corrected since (decision 76)

`jobs/ingest_results.py` gave a company one kind for all its years, and one old filing on the finance form was enough for "finance". Now a margin goes by the form of the filings it comes from: the kind of most of the last four quarters.
We compared every filing's own form, taken from its file's name, with what the lake said. 28 companies were wrong, with 2,543 of their quarters:

- **22 ordinary companies with a stray finance filing:** Alankit, Black Box, Bluechip, CCCL, GLFL, HGM, India Nippon, Kalyani, MM Forgings, NDL Ventures, PTC Industries, PTL, Radio City, Rajesh Exports, Rollt, S&S Power, Sagardeep, Steel City, Sunflag, Take Solutions, Tokyo Plast, TVS Srichakra.
- **4 that left the finance form:** Centrum (March 2026), Geojit (June 2026), Smartlink (December 2024), RHFL.
- **2 whose newest filing alone is on it:** Algoquant, Dolat Algotech.

**Lender or not** is now asked of the company's own balance sheet (loans at least half of what it owns) where the sector shown says one thing and the filings another:

- **Now judged as lenders:** SG Finserve, Team India Guaranty, Aditya Birla Capital (loans 59%) and Bajaj Finserv (67%).
- **No longer:** Hexa Tradex, Maha Rashtra Apex, DCM Financial and TCI Finance, which have lent nothing.
- **Left as they are,** because their sheets don't settle it: Kissht, IFCI, Capital Trust, CP Capital, IITL, Starteck, TFL, RHFL, TVS Holdings.

**What changes with the switch off,** and nothing else does. "Raw" is worked out again from the XBRL files by themselves:

| Company | Net margin | Raw | Growth | Debt to equity | Score |
|---|---|---:|---|---|---|
| Alankit | 6.42 → 6.69 | 6.69 | 5.0 → 3.29 | | 53 → 52 |
| Algoquant | 19.29 → 18.21 | 18.21 | | | 62 |
| Black Box | 3.56 → 3.47 | 3.47 | −0.15 → 0.18 | | 36 |
| Bluechip | −155.33 → −174.86 | −174.91 | | | none |
| CCCL | −3.8 → −3.93 | −3.93 | 70.62 → 28.37 | | 35 → 34 |
| Centrum | −12.37 → −7.36 | −7.36 | | | 17 |
| Dolat Algotech | 39.26 → 35.75 | 35.75 | | | 73 → 72 |
| Geojit | 9.82 → 9.89 | 9.89 | | | 41 |
| GLFL | 7.11 → none | no sales | | | none |
| HGM | −19.94 → −20.57 | −20.57 | | | 20 |
| India Nippon | 9.14 → 9.29 | 9.29 | 16.59 → 17.64 | | 66 → 67 |
| Kalyani | 0.48 | 0.48 | 20.92 → 20.94 | none → 4.55 | 57 → 48 |
| MM Forgings | 11.11 → 10.86 | 10.86 | | 1.18 → 1.02 | 42 → 43 |
| NDL Ventures | 15.14 → 10.36 (Yahoo's) | no sales | | | 52 → 50 |
| PTC Industries | 17.28 → 17.66 | 17.66 | | | 56 |
| PTL Enterprises | 62.26 → 64.92 | 64.92 | | | 65 |
| Radio City | −14.49 → −16.42 | −16.42 | −3.85 → −4.27 | 0.04 → 0 | 25 → 29 |
| S&S Power | 0.95 → 0.94 | 0.94 | 24.18 → 23.64 | | 36 |
| Sagardeep | 1.57 | 1.57 | 27.01 → 27.05 | | 61 |
| Smartlink | 5.89 → 6.10 | 6.10 | | | 72 |
| Steel City | 25.52 → 26.95 | 26.95 | 4.2 → 4.48 | | 62 |
| Sunflag | 5.34 → 5.29 | 5.29 | 4.39 → 4.04 | | 43 → 42 |
| Take Solutions | 7.14 → 7.67 | 7.67 | | none → 0 | 57 → 64 |
| Tokyo Plast | −3.51 → −3.39 | −3.39 | | | 18 |
| SG Finserve | | | | | 58 → 61 |
| Team India Guaranty | | | | | 39 → 43 |
| Aditya Birla Capital | | | | | 46 → 40 |
| Bajaj Finserv | | | | | 44 → 42 |
| Hexa Tradex | none → 25.85 (Yahoo's) | | | | 51 → 49 |
| Maha Rashtra Apex | none → −149.99 (Yahoo's) | | | | 46 → 34 |
| DCM Financial | none → −135.26 (Yahoo's) | | | | none |

For about 20 of them debt now comes from the filing and no longer from Yahoo, with the same value. 70 other scores move, nearly all by one point, because their peers changed.
TVS Srichakra keeps Yahoo's margin (2.97): in its September filing the owners' profit is typed as −₹0.46 crore, a fault the lake leaves out.
