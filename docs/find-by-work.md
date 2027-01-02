# Find by work: companies by what they do (January 2027)

`/find-by-work` answers "who makes the pumps on our farm?". Someone types an everyday word and gets the companies whose own filings say they do it, with the words that
matched, and how much of the company it is. Rules and word list are ours and can be read; there is no language model and nothing is downloaded.

## How it works

1. `GET /stocks/work` (`backend/stocksense/work.py`) gives every covered company's own lines: the split of sales in its results (`part`), the one business it reports (`only`),
   the table of products in its annual report (`listed`), a sentence on what it does (`about`), who buys (`buyers`), and orders it told NSE about (`told`, from the themes).
   2,633 companies, about 200 kB compressed, the same answer for everyone. It is fetched when the page opens, not before.
   Companies whose filings name no work get two weaker kinds of line: what their latest results call the business, without a share (`named`), and the kind of business we hold for them (`kind`).
2. The browser searches it (`frontend/lib/work.ts`, up to 0.1 s). **What someone types is never sent, stored or put in an address.** It is kept in memory while the site is open.
3. `frontend/lib/workWords.ts` connects everyday words, in English and in Hindi as people type it, to filing words: *dawai* to "pharmaceutical". It also says what looks alike and isn't
   ("freight car" for cars), which wider words count without a share ("personal care" for soap), and which words need a question back ("apple", "power", "capital").
4. A word it doesn't know is looked for as typed. A likely typing error is read as the nearest word, and the page says so.

5. In "batteries for cars" the thing is the battery. When no company has both words the thing is kept and the use is dropped, and the page says so. A word that is too general alone (test, lab, hall,
   machine, park: `GENERAL` in `work.ts`) is never what is left. Then nothing is found, which is better than every sort of test for "pregnancy test".

## Where a filing names customers or places instead of work

TCS, Infosys and eight more split their sales by who pays ("Retail 13%"), and others by country. Those rows are never read as their work (`BY_CUSTOMER` and `_PLACE` in `work.py`). What we did instead, in this order:

- **Read more of the annual report.** A second reader takes products tables that are set in other ways (names over several lines, "~97%", no line numbers). 98 more companies have their own rows, among them Infosys,
  Wipro, Britannia (biscuits) and Tata Consumer (tea). Where both readers work they agree on 229 tables and differ slightly on 7. A table in which a line lacks its own share is left alone.
- **Use the business named in the latest results**, which have no share for a whole year (`more` in `business.json`).
- **Say what we class it as**, from NSE's old label or Yahoo Finance's industry, only for kinds narrow enough to be true of everyone in them. The page writes "We class it as software and IT services, because its
  split of sales names its customers, not its work", never in quotation marks, in a group of its own. All 200 were read by hand against the company's name and what we hold of it, not against each annual report, and about 60 that were wrong or couldn't be told were taken out
  (`_NOT_SO`). Some are wider than they could be: Goodyear India is "car parts", not tyres.

Of the 446 companies that gave nothing to search, **85 now come by their own words and 143 by our class. 218 still give nothing.**

## The order

By how much of the company it is, never by size, score or price: half of its sales or more, or its only business; 10% to 50%; named without a figure; our class for it; under 10%; and last those that only sell
to such customers or told NSE of an order. **Inside a group the shares with the most trading on a typical day come first** (`trading.json`), because those are the easiest to sell again. Shares on NSE's watch lists
and companies in insolvency come after the others. A to Z put tiny shares that hardly trade in front of a beginner. The page says the order in one line.
 A row that holds other things too ("solar panels, pumps and motors, 90%") never gives its share to one of them: the page says "at most 90%".

Beside each: size in words, whether ₹25,000 of it could be sold easily (the lines of the tip check), NSE's extra-watch lists, and insolvency.

## How good it is

`node --no-warnings scripts/work-quality.mjs` in `frontend` asks 167 questions. The first 135 were written with expected companies before any answer was seen, and prints the first five results of each. All were read by hand, against
the filing's line, not against what we know of the company.

| 135 questions, first five results each | Results | Do what was asked | Wider than asked | Wrong |
|---|---|---|---|---|
| First reading | about 550 | | | about 30 |
| After the fixes | about 540 | about 470 (87%) | about 70 | 2 |

"Wider" is a maker of medical devices for "stents", or a logistics company for "courier": its filing says no more than that. The two wrong ones make car parts and report "Automobile"; they stand under "doesn't say how much".
The table is of the first version. The 32 questions added since are a second reader's and more like them, half of them two words together. In the first five results of each we found none wrong, and six are answered with nothing, as they should be.
Over all 167, 259 of the 263 expected companies come. Five well-known ones whose filings say too little to find them by (Muthoot Finance reports only "Financing", Mazagon Dock "defence platforms", ideaForge nothing we could read; KRBL and Ather too) get our class for them, labelled as ours (`_KNOWN` in `work.py`).

The fixes came from these same questions, so **40 fresh ones** (`--fresh`) were asked once the list was done:

| 40 fresh questions | Right | Wider | Truthfully nothing | Wrong |
|---|---|---|---|---|
| First time | 22 | 4 | 6 | 8 |
| After mending what they showed | 28 | 5 | 7 | 0 |

The first row is the honest one: **about one new question in five was answered wrongly.** All eight were two-word questions of which the page answered the wrong half ("printer ink" gave computers). Now the later word counts, and never one that
says little ("loan app"). The page always says which half it left out. The second row is no test, since the fixes came from it.

**30 more fresh ones** in January 2027, after the changes above, with the expected companies written down before asking:

| 30 fresh questions, first time | |
|---|---|
| Useful first results | 19 |
| Nothing, and rightly | 2 |
| Nothing or nearly, though companies do it (noodles, flight tickets, radio station) | 3 |
| Wrong (baby food, mosquito coils, brakes for cars, gas cylinder, surgical gloves, water park) | 6 |

29 of the 43 expected companies came. So it is still **one new question in five that is answered wrongly**, and it will stay near that while the list is written by hand. Five of the six wrong ones were mended afterwards, with two of the three empty ones; "surgical gloves" still finds
a maker of leather gloves, and the page says that it left out "surgical". Those 30 are no test any more.

**January 2027, niches.** 190 more phrases (`--niches`) brought 183 of 293 expected companies, and 272 after 27 narrower lines of work, 72 companies classed by hand and better reading of split, joined and misspelt words. Of 40 phrases written afterwards, 29 of 38 expected companies came. Each result now shows what one share costs. The reading is in [ui/niche-read-2027-01.md](ui/niche-read-2027-01.md).

## What it misses

- 368 companies gave us no words of their own (149 of them have our class), and the page says so under every answer. Companies with the word in their name, but not in their filings, are listed apart.
- Filings use wide words. No filing we hold names hospital beds, so the page says that and offers medical devices and hospitals. Only 147 companies' lines on who buys are held: one names ISRO.
- In `business.json`, `listed` has the annual report tables that weren't already the split of sales (312); their lines needn't add up, because one that doesn't read cleanly is left out.
- The SME board isn't covered. The list is written by hand: a new kind of business needs a line, and `out` (companies left out by hand) needs reading again when their filings change.
