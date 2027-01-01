# Find by work: companies by what they do (January 2027)

`/find-by-work` answers "who makes the pumps on our farm?". Someone types an everyday word and gets the companies whose own filings say they do it, with the words that
matched, and how much of the company it is. Rules and word list are ours and can be read; there is no language model and nothing is downloaded.

## How it works

1. `GET /stocks/work` (`backend/stocksense/work.py`) gives every covered company's own lines: the split of sales in its results (`part`), the one business it reports (`only`),
   the table of products in its annual report (`listed`), a sentence on what it does (`about`), who buys (`buyers`), and orders it told NSE about (`told`, from the themes).
   2,633 companies, 190 kB compressed, the same answer for everyone. It is fetched when the page opens, not before.
2. The browser searches it (`frontend/lib/work.ts`, up to 0.1 s). **What someone types is never sent, stored or put in an address.** It is kept in memory while the site is open.
3. `frontend/lib/workWords.ts` connects everyday words, in English and in Hindi as people type it, to filing words: *dawai* to "pharmaceutical". It also says what looks alike and isn't
   ("freight car" for cars), which wider words count without a share ("personal care" for soap), and which words need a question back ("apple", "power", "capital").
4. A word it doesn't know is looked for as typed. A likely typing error is read as the nearest word, and the page says so.

## The order

By how much of the company it is, never by size, score or price: half of its sales or more, or its only business; 10% to 50%; named without a figure; under 10%; and last those that only sell
to such customers or told NSE of an order. A row that holds other things too ("solar panels, pumps and motors, 90%") never gives its share to one of them: the page says "at most 90%".
For a software company whose sales are split by customer, "Retail 13%" counts as a customer.

Beside each: size in words, whether ₹25,000 of it could be sold easily (the lines of the tip check), NSE's extra-watch lists, and insolvency.

## How good it is

`node --no-warnings scripts/work-quality.mjs` in `frontend` asks 135 questions, written with expected companies before any answer was seen, and prints the first five results of each. All were read by hand, against
the filing's line, not against what we know of the company.

| 135 questions, first five results each | Results | Do what was asked | Wider than asked | Wrong |
|---|---|---|---|---|
| First reading | about 550 | | | about 30 |
| After the fixes | about 540 | about 470 (87%) | about 70 | 2 |

"Wider" is a maker of medical devices for "stents", or a logistics company for "courier": its filing says no more than that. The two wrong ones make car parts and report "Automobile"; they stand under "doesn't say how much".
210 of the 221 expected companies come. Most of the other 11 say nothing useful in what we hold: TCS and Infosys never write "software" in their split of sales, MRF and ideaForge gave us no words, Muthoot Finance reports only "Financing".

The fixes came from these same questions, so **40 fresh ones** (`--fresh`) were asked once the list was done:

| 40 fresh questions | Right | Wider | Truthfully nothing | Wrong |
|---|---|---|---|---|
| First time | 22 | 4 | 6 | 8 |
| After mending what they showed | 28 | 5 | 7 | 0 |

The first row is the honest one: **about one new question in five was answered wrongly.** All eight were two-word questions of which the page answered the wrong half ("printer ink" gave computers). Now the later word counts, and never one that
says little ("loan app"). The page always says which half it left out. The second row is no test, since the fixes came from it.

## What it misses

- 552 companies gave us nothing to search, and the page says so under every answer. Companies with the word in their name, but not in their filings, are listed apart.
- Filings use wide words. No filing we hold names hospital beds, so the page says that and offers medical devices and hospitals. Only 147 companies' lines on who buys are held: one names ISRO.
- Annual report tables are held for 263 companies. In `business.json`, `listed` has those that weren't already the split of sales (214); their lines needn't add up, because one that doesn't read cleanly is left out.
- The SME board isn't covered. The list is written by hand: a new kind of business needs a line, and `out` (companies left out by hand) needs reading again when their filings change.
