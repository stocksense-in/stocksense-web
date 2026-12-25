# What still comes from Yahoo Finance

Counted on 25 December 2026 on the 2,633 companies with a price from that week, with the figures filed up to 24 December.
The choices are in [decision 62](decisions.md); how to switch Yahoo off is in the [launch checklist](launch-checklist.md).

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

**A sector for every company** was named here as the first thing to mend, and is done for three in four. NSE groups its companies by industry (**not confirmed** where it publishes that for all of them); whether we may use it is a question for the same letter as the prices.

## How we know nothing gets out

- A test asks every route with marked figures in both Supabase tables, and fails if a mark comes out or a new route isn't on its list.
- On the real tables we falsified every figure Yahoo wrote and compared the results: with the switch on none of the 2,684 companies changed, with it off all of them did.
- We asked a running API for 255 companies, ten routes each, and 25 other addresses. Neither name was in any answer.

Not covered: Supabase's own tables, which anyone with the public key can read, and the data files already in this public repository.
