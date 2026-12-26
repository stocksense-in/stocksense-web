# What still comes from Yahoo Finance

Counted on 25 December 2026 on the 2,633 companies with a price from that week, with the figures filed up to 24 December.
The choices are in decisions 62 and [76](decisions.md); how to switch Yahoo off is in the [launch checklist](launch-checklist.md).

Yahoo's terms don't allow republishing, and it refuses requests without warning. Everything it supplies reaches the site
through two Supabase tables (`stocks`, `live_prices`), three calls the API makes while someone waits, and two files.

## Field by field

"Yahoo's" counts the companies that show Yahoo's figure (for sales growth, some are Screener.in's). "Switch on" counts the companies that keep a figure.

| Field | Yahoo's before | Yahoo's now | Switch on | What replaces it | What is left to do, and its cost |
|---|---:|---:|---:|---|---|
| Debt to equity | 2,408 | 308 | 2,085 | Half-year balance sheets, raw filings | Nothing more is filed. 94 sheets are doubtful, 72 companies have no equity left |
| Market value | nearly all of 2,589 | 430 | 2,169 | NSE's close × filed shares | 83 share counts are open and 406 have no second witness. NSE's daily market-value file may settle both: we haven't looked at it |
| P/E | 429 | 424 | 1,607 | Filed profit (decision 36) | Follows market value and four clean quarters |
| Return on equity | 445 | 404 | 1,882 | Filed profit and equity; banks' from their own sheet now | As above |
| Net margin | 475 | 475 | 1,933 | Filed results (decision 43) | As above |
| Sales growth | 1,599 | 1,599 | 904 | Filed years | Three years back is missing for companies listed since 2022. Time, or reading older annual reports |
| Promoter holding | 0 | 0 | 2,324 | Shareholding patterns (decision 43) | Done |
| Price to book | 2,620 | 2,620 | 2,070 | Market value ÷ the owners' equity | Built, used only with the switch on. Not part of the score |
| Dividend yield | 2,625 | 2,625 | 1,933 | NSE's dividends of 12 months ÷ the close | The same. 684 of the 697 blanks are companies Yahoo has at 0 |
| 52-week high and low | 2,633 | 2,633 | 2,626 | NSE's closes | The same. Closes, not the day's extremes, so the range is a little narrower |
| Price, day's change | 2,633 | 2,633 | 2,626 | NSE's end-of-day file | Yahoo's are the prices during trading hours. A licence for live prices costs money: not looked into |
| Industry | 2,633 | 2,633 | 0 | – | NSE's label reaches about 900 companies and is no longer given for new ones |
| Sector | 2,633 | 2,633 | 1,010 | NSE's old label, or the kind of results filed | 1,623 fall to "Other". The biggest loss, see below |
| Name | 2,633 | 2,633 | 2,633 | NSE's list | – |

Beyond the companies:

| What | Where | With the switch on |
|---|---|---|
| One-day chart; charts of companies NSE's files don't have | asked from Yahoo by the API (`sources/chart.py`) | gone |
| SENSEX, level and chart | `live_prices`, `sources/chart.py` | gone. NSE doesn't publish BSE's index |
| Geopolitics study: 8 of 14 kinds of event, and the gold sector | `geo_analogues.json` | gone. The six dated by the RBI or GDELT stay |
| NIFTY 50 before February 2012 | the bad cases in `ml/reports/bad-case-2026-12.md`, as constants in the site | **stays:** percentages worked out from it, no price |
| "Close" companies in themes | `themes.json` was sorted with Yahoo's names of industries | **stays:** a judgement, not a figure |

## Debt to equity: who was right

**The rule.** Loans, plus what is still owed on leases, over all of the equity, the outside owners' part included. Decision 43 said the
filings have no line for leases. That was wrong: they have no *fixed* line, and companies name leases in free lines. IndiGo files
₹85,022 crore of leases, which gives 17.39 against Yahoo's 17.4.

A sheet is doubted when it doesn't add up, when the interest is too much for the debt, when rent on leases is paid but no lease debt is named, or
when debt disappeared without being repaid. The filed figure is used when it is near Yahoo's (0.1, or a quarter) or raises no doubt. If it does, Yahoo's stands.

**What changed after the comparison** (the rest was fixed before it): loans named in other lines are counted (Titan's gold on loan, Jio's spectrum); equity of 1% of the
assets or less counts as used up; and what is owed on leases may be 5.5 years of rent, not 3, by the spread of the filed ones and not by Yahoo's figures.

**All 2,135 companies with both:** 1,905 within 0.02, 2,055 within 0.1, 58 far apart. Of those 58, 33 raised no doubt and take the filed figure.
317 companies also state a ratio themselves: ours matches 229 of them, Yahoo's 170.

We read the raw filings of the largest disagreements:

| Right | Companies |
|---|---|
| The filing | NECLIFE (0, having repaid ₹649 crore; Yahoo 64), Antarctica (0.54; 65), Seshasayee Paper (0; 3.8), Jocil (0; 2.6), Insolation Energy (1.76; Yahoo's is March's), PNB Housing (3.93) and Shriram Finance (2.12), where Yahoo leaves out deposits, Sandesh, Motor & General Finance, Surana Solar (0) |
| Yahoo, and the rules keep it | BEML Land Assets, Westlife, Jubilant FoodWorks, Bata, Arvind Fashions, MedPlus, Exicom, Speciality Restaurants, Travel Food, Byke, Lenskart, Tega, Bhagyanagar, Aditya Birla Real Estate, MTAR, RKEC, Surana Telecom. Mostly shops and restaurants that don't name their leases |
| Neither clearly: other definitions | Davangere Sugar, Bajaj Electricals, RMC, Jamna Auto, Hindware, BPL, BAG Films, Virinchi, DAM Capital, Campus, ENIL, NCC, Elecon |

Banks and insurers have no debt to equity, as before.

## Market value: whose count of shares

A count needs two witnesses in the filings: the capital ÷ face value of the results and the shareholding pattern of that day; or either with profit ÷ EPS; or
three filings in a row that say the same. Splits, bonuses and numbered allotments since then are added.

**All 2,129 firm counts against Yahoo's value:** 1,855 within 0.5%, 2,026 within 2%, 2,087 within 5%. Yahoo's stands where we are over 5% apart, unless the pattern of
the day is one of the witnesses. The disagreements, from the companies' own announcements:

- **Shares issued after the quarter** (Capri Global, IIFL Capital, Hubtown, Poonawalla), **warrants** (Kiri, Raymond Realty), **buybacks** (GE Shipping, Genus Power, VRL) and **new listings**: Yahoo was right. These counts are now marked open and not used.
- **Capital in the wrong unit** (Bajaj Hindusthan, ₹3,094 crore for 239): no second witness agrees, so it isn't used.
- **An old count at Yahoo** (Chalet, Orchid Pharma, Uniphos Enterprises, MSP Steel, Ice Make): the filing was right, and is used.
- **Not explained:** 360 ONE, Thermax, Blue Jet, FirstCry, Pricol, BLS E-Services. Yahoo's stands.

A fourth rule was dropped after the comparison: 10 of the 19 counts it gave were wrong.

## What moves in the scores (switch off)

Of 2,510 companies scored before and after, 637 moved: 514 by one point, 84 by 3 or more, 21 by 10 or more; 180 up, 457 down; 34 changed band.
Of the 84, 54 are companies for which Yahoo has a blank and the balance sheet shows hardly any debt. The blank had cost them the points.

| Company | Score | Why | Checked in the raw filing |
|---|---|---|---|
| Zodiac Energy | 42 → 59 | P/E 51 → 9.0 | Profit of ₹31.9 crore; 1.515 crore shares by its shareholding pattern. Yahoo has no market value |
| NECLIFE | 11 → 26 | debt 64 → 0 | ₹649 crore of loans repaid |
| VL E-Governance | 3 → 18 | debt blank → 0 | no loans, no leases |
| Rajdarshan Industries (ARENTERP) | 9 → 23 | debt blank → 0 | no loans; its own filings state a ratio of 0 |
| Seshasayee Paper | 35 → 49 | debt 3.8 → 0 | no loans |
| Tracxn | 7 → 21 | debt blank → 0 | no loans |
| Jocil | 24 → 37 | debt 2.6 → 0 | no loans |
| Pearl Polymers | 12 → 25 | debt blank → 0 | no loans |
| HDFC Bank | 49 → 55 | return on equity 11.0 → 14.0 | ₹80,102 crore on ₹5,71,306 crore, the average of two sheets |
| GIC Housing Finance | 50 → 41 | P/E 4.00 → 3.99 | the score treats a P/E under 4 as a one-off |

Also read and found free of debt: Odigma, AAA Technologies, Priti, LMW, Agritech (₹0.6 crore), FCS Software, De Nora, RIIL, Munjal Showa.
Six lose their score because losses have used up the equity, where Yahoo showed ratios such as 14,097: Global Vectra, McLeod Russel, NDTV, Praxis Home Retail, Shivam Autotech, Tarapur Transformers.
Three gain one: Naga Dhunseri, Paras Petrofils, Prudential Sugar.

Banks' return on equity comes from their capital and reserves, for all 41: 34 are within 0.2 points of Yahoo's. The largest gap besides HDFC Bank is Canara Bank (16.8; 15.1).

## What the switch would cost

**644 of 2,513 companies lose their score,** 13 of the 117 worth over ₹1 lakh crore, among them ICICI Bank, LIC, Hindustan Unilever, Bajaj Finserv, Siemens and SBI Life.
371 have no four quarters of results we can use, and for 189 the filings contradict each other with nobody to ask.
No company gains one. Of the 1,869 that keep a score, 898 move by 3 points or more and 186 change band, partly because without Yahoo's sectors 1,623 companies are compared with one group called "Other".
**Since then** ([sectors-2026-12.md](sectors-2026-12.md)): 1,959 companies have a sector from their own filings, 806 scores move by 3 points or more and 178 change band. The 644 still lose theirs, because they lack figures and not a sector.
**And since decision 76:** about 200 have a score again. The next section says which, and why the others don't.

**A sector for every company** was named here as the first thing to mend, and is done for three in four. NSE groups its companies by industry (**not confirmed** where it publishes that for all of them); whether we may use it is a question for the same letter as the prices.

## The scores that went missing, and what brought 197 back

Counted again on 26 December, after the correction in [sectors-2026-12.md](sectors-2026-12.md) and with one-off gains left out of the score ([decision 78](decisions.md)): 2,476 companies have a score today and 633 of them lose it with the switch on.
A score needs four of six figures. Each company is counted once, under the first cause that applies; the columns say for how many each figure was missing, and the last how many have a score again.

| Why | Companies | P/E | Return on equity | Margin | Growth | Promoters | Debt | Score back |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Listed on BSE only: files no results with NSE | 203 | 203 | 203 | 203 | 203 | 200 | 203 | 0 |
| Results with NSE stopped (Gensol, SETU Infra), or never were there for long (Abbott India and Bayer list on BSE) | 23 | 23 | 23 | 23 | 22 | 20 | 22 | 0 |
| Listed recently: fewer than four quarters filed | 124 | 124 | 124 | 124 | 124 | 2 | 4 | 0 |
| Files by the half-year, or for odd periods | 11 | 11 | 11 | 11 | 11 | 0 | 3 | 4 |
| Insurers: the figures are on lines we didn't read | 11 | 11 | 11 | 11 | 11 | 0 | 11 | 9 |
| One quarter is missing, blank or out of line | 62 | 62 | 62 | 62 | 59 | 0 | 13 | 49 |
| A business was separated during the year | 17 | 17 | 17 | 17 | 17 | 0 | 6 | 1 |
| The group's results don't cover the year | 68 | 68 | 68 | 68 | 68 | 1 | 26 | 50 |
| Figures in one filing contradict each other | 91 | 91 | 91 | 91 | 54 | 0 | 5 | 72 |
| Growth is missing, and with it the fourth figure (banks, companies without promoters, a one-off gain) | 19 | 3 | 1 | 0 | 18 | 9 | 11 | 10 |
| No share count that two filings agree on | 4 | 4 | 0 | 0 | 4 | 2 | 3 | 2 |
| **Together** | **633** | 617 | 611 | 610 | 591 | 234 | 307 | **197** |
| Still missing after the filling | 436 | 458 | 422 | 421 | 519 | 234 | 280 | |

Equity that is used up costs some of them return on equity and debt as well, but is never the only cause. None of it is a PDF: all 2,331 filings we hold of these companies' last year are XBRL. 35 companies have one whose quarter is empty and that gives only longer periods; Siemens' for December gives nothing at all.

**What fills them** (`own_figures.py`; read only with the switch on). Every results filing also gives the half-year, the nine months or the year so far, which we never read.
A figure is filled only from filings we hold, on one basis, and the note under it says so in words when it isn't the usual four quarters:

- **A quarter that is missing or blank** is the longer period less the quarters filed inside it. Two halves make a year; half of a half never does.
- **A quarter that looked wrong** stands if the year adds up with it (Godrej Properties, whose sales come when flats are finished). A profit typed on the wrong line is read from the lines above it, if the EPS agrees (Glenmark, TCPL Packaging).
- **The parent's own results** stand in for a group's only if the two were within 10% of each other whenever both were filed, or if the group stopped filing and the parent had at least three quarters of its sales. The two are never mixed in one figure.
- **A separated business** is taken out only where every quarter names its profit on a line of its own (Hindustan Unilever's ice cream).
- **Insurers' lines** are read under their own names. The form changed in June 2026, and the old and new equity are measured differently, so they aren't averaged.
- **One-off gains** (decision 78) are looked for again in the quarters a filled profit is made of. Where a quarter is worked out from longer periods, only what the filings name for it is seen.
- **Growth** may run to the last quarter instead of to March when a quarter three years ago is missing. The note names both years.

**What it gives:** 203 margins, 194 returns on equity, 175 P/Es, 510 growth figures, 32 debt ratios and 29 market values, for 683 companies. ICICI Bank, LIC, Hindustan Unilever, Bajaj Finserv, SBI Life and HDFC Life have a score again.
Half of the 197 are within 3 points of today's score, 130 within 5, and 8 are over 15 away. 846 other scores move, most by a point, because growth is filled or their peers have changed.

**Checked against the raw files** with a second reader that shares no code with the first: the year to March plus the half to September, less the half before.

| Figure | Checked | Agree | The rest |
|---|---:|---:|---|
| Margin and return on equity | 362 | 327 | 35, explained below |
| Growth, 45 drawn at random | 44 | 43 | RML Info: two old quarters filed in the wrong unit, which the lake has put right |
| Debt to equity | 32 | 31 | OLIL: ours divides by all of the equity, as everywhere |

The 35: in four filings the owners' profit is a slip and ours follows the statement and the EPS (Glenmark −₹0.1 crore for 301, The Leela 33 for 403, Alembic, TVS Srichakra); GM Breweries' sales there include excise duty; for HDFC Life and Indian Overseas Bank
the second reader doesn't know the lines of equity. For the others the filed year isn't the sum of the filed quarters: by 1 to 8% for most (ITDC, Vadilal, Annapurna, Hatsun), 13% for Shanti Gold and 0.8 of 2.6 crore for Uravi Defence, or on sales of a few crore, where little is a lot (Maskinvest, Maha Rashtra Apex, Gayatri Highways).
Four companies couldn't be checked this way.

**Against Yahoo, where both exist:**

| Figure | Compared | Far apart | Why |
|---|---:|---:|---|
| P/E | 172 | 17 | Profits near zero (Vinny, WSI, WIPL, Biofil). For the others our profit is the filings' and Yahoo's isn't: Atlanta Electricals ₹224 crore for 365, Go Digit ₹492 crore for 808, STC India, Navkar Urbanstructure, Gencon, Libas, Rustomjee. We couldn't find out why. For Vaishali the number of shares is in doubt too: Yahoo counts twice as many |
| Return on equity | 186 | 5 | Hardly any equity (SPARC, Antarctica), new shares (Sai Parenteral's), GIC Re's equity with or without its gains on investments, and Greaves Cotton, where ours is the filings' |
| Margin | 195 | 8 | Income that isn't sales (Hindustan Composites, Pilani, HB Stockholdings, Ansal, Maha Rashtra Apex), interest counted differently (SG Finserve), a business left out (Ashima), GM Breweries: Yahoo counts excise duty as sales |
| Debt to equity | 27 | 1 | MTAR: it doesn't name its leases (0.51 for 0.65) |
| Market value | 28 | 2 | United Polyfab and Seya, by a tenth: not settled |
| Growth | 506 | 151 | The years compared, see below |

**Growth is the weak one.** 30% of the filled ones are more than 5 points from Yahoo's, because ours runs to September 2026 and Yahoo's to March. For 849 companies with both from the filings alone, the two differ by over 5 points in 31%, by 3.2 in the middle, and rank the companies nearly the same way (0.90).
Measured to March, ours is over 5 points from Yahoo's for 3%. So it is another question, not an error, and the note under it says which years it compares.

**What stays open,** 436 companies:

- **BSE's results (203, and Abbott India and Bayer).** We have no fetcher for them. This is now the largest gap, and the only one worth new work.
- **Time (124 recently listed).** Most get their fourth quarter in 2027.
- **Promoters (234).** 200 are the BSE companies. For most others we hold only patterns from before 2025.
- **Separated businesses (16, and Siemens),** Vedanta, Triveni and SKF among them, until a full year without the part is filed; and Niva Bupa and Star Health, which have only two quarters on the new form.
- **Contradictions nobody can settle** (Asian Granito: ₹2 crore by its quarters, ₹11 crore by its year). These stay blank on purpose.

## How we know nothing gets out

- A test asks every route with marked figures in both Supabase tables, and fails if a mark comes out or a new route isn't on its list.
- On the real tables we falsified every figure Yahoo wrote and compared the results: with the switch on none of the 2,684 companies changed, with it off all of them did.
- We asked a running API for 255 companies, ten routes each, and 25 other addresses. Neither name was in any answer.

Not covered: Supabase's own tables, which anyone with the public key can read, and the data files already in this public repository.
