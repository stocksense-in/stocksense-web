# What a company does, from its own filings (December 2026)

`python -m stocksense business-export` writes `backend/data/business.json` (1 MB) for `/stocks/{symbol}/business`. It runs weekly in the
engine and takes about five minutes. It reads what the lake already holds and downloads nothing. The rules are in `backend/stocksense/business.py`.

## Where each answer comes from

| Question | Source | Companies |
|---|---|---|
| What does it do? | Annual report notes ("The Company is engaged in…"), the notes to its latest results, or a prospectus's business summary | 378 |
| Where do its sales come from? | The segment table filed with a full year's results, else the products table in the annual report (BRSR, section A) | 850 (760 by business, 49 by product, 41 by region) |
| Which one business does it report? | The single segment named in its results | 1,309 |
| How much is exported? | BRSR, section A | 237 |
| Who buys? | "A brief on types of customers", BRSR, section A | 147 |
| What could hurt it? | The risk pages of the annual report, or a prospectus's risk factors | 190 (254 risks) |

Of 2,633 companies, 2,191 have at least one of the first three. We hold recent annual reports for 465 companies and prospectuses under three years old for 207.
Earnings calls were left out: they cover 472 companies, and what is said there is about the quarter.

Since January 2027 `listed` holds every clean line of the annual report's products table for 312 companies whose split comes from their results instead, 98 of them through a second reader for tables set in other ways (`listed_anyhow`). Each line stands by
itself: they needn't add up. They are shown on the company's page and searched by [Find by work](find-by-work.md). `more`, beside `companies`, has what results or NSE's old label say of companies with no words here; only Find by work uses it.

## What keeps wrong ones out

- A sentence is dropped if it praises the company, speaks of a subsidiary or another company, names no product or service, or has words the PDF broke.
  Accounting language after the point is cut, and "…" marks the cut.
- If the results are a group's, a sentence about "the Company" alone must mention every part that brings 15% or more of sales.
- A sales table must add up to its own total (within 1%) and match the sales in the accounts (−5% to +10%, because some include the tax collected). The year must have ended within 550 days.
- Sales between a company's own parts are inside the shares. When they are over 5%, the page says how much.
- Four sentences are left out by hand: Nykaa, IIFL Finance, Premier Energies and BHEL. So are nine business names that say nothing ("In line with").

## How it was tested

Samples were drawn by size and sector before looking at any output. Two (A and D, 113 companies) were for writing the rules. B and E (48 each) were meant to be held out, but both
led to changes, so they don't count. **F, 48 companies, was drawn at the same time and read once, after the last change to the rules.**

| Sample F | Shown | Right | Thin | Wrong |
|---|---|---|---|---|
| What it does | 11 | 10 | 1 | 0 |
| Sales by part | 29 | 29 | 0 | 0 |
| One business | 16 | 12 | 3 | 1 ("Operational", ideaForge; now on the hand list) |
| Who buys | 11 | 8 | 3 | 0 |
| Risks | 11 | 10 | 1 | 0 |

"Thin" is true but says little ("NBFC"). All 29 sales tables were read for sense; 13 of them were also compared with the raw filings, and all matched.
For two of the 48, MCX and GIC Re, nothing was found.
11 sentences are few: seeing none wrong can still mean a few in a hundred are.

Two more checks covered the whole market:

- **All descriptions outside the samples were read** before the last change to the rules. About 10 of 322 (3%) were wrong or misleading, mostly a parent speaking for its group. They are what the group rule and the hand list came from.
- **All 672 quotes from reports and prospectuses are word for word on the page they cite,** checked by program. All 1,012 different business names were read.

## Known gaps

- Good sentences are lost to the group rule when the words differ from the part's name (Bharat Forge, ONGC). We prefer that to a wrong one.
- New filings are judged by the rules alone. The hand list won't know about next year's reports, so read a sample again each August, after the annual reports arrive.
- Names are as filed, with their typing errors ("Electronics Manufaturing Services").
