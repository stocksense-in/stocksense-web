# Themes (`/themes`, `/themes?t=railways`)

**For:** someone curious about smaller companies who doesn't know where to begin. **Question:** who really works in this, and what could go wrong?
**In a minute they can:** learn what a theme is and how it hurts people, and open the filing that proves a company belongs.

New look only: the classic look shows `NewLookOnly`. Lives under Explore › Stocks. Shared rules: [README](README.md).

## Layout

**The list.** A warning that a good story isn't a good price, then every theme in a fixed order: one line, how many companies
and how many are small, and the typical P/E, with the market's under it. "How a company gets in, and what we left out" is closed.

**One theme**, in this order:

1. **What it is** and **why money goes there**.
2. **What usually goes wrong here.** Three points, in the alert tone.
3. **Price.** The theme's typical P/E beside the market's, in words, with how many companies each figure counts.
4. **Companies**, by size, smallest first. The risks of small companies stand above the small ones (decision 14). Each row:
   market value, price, P/E, what the reader's amount per stock buys (with a profile), Compare and Practise; the quote with its date
   and filing; how much of the business it is; anything worth a closer look; the score. Eight a group, then "Show more".
5. **How this works**, closed.

**On a company's page:** "Part of: Railways and metros", linked, when it is in a theme.

## States

| State | What people see |
|---|---|
| Loading | Skeleton rows, then "Still loading…" after five seconds |
| API away | One error with **Try again** |
| Unknown theme | "We don't have that theme" and a link to the list. Only said when the list itself loaded |
| No list yet | Says it is made weekly, with a link to the screener |
| No market value | The company goes last, under "Size not known" |
| Too few P/Es | Says there is no typical one |

## Rules (`lib/themes.ts`, tested)

- **In insolvency, or with an open case:** a separate group at the end, never among the others (`lib/insolvency.ts`).
- **Order is only an order.** Companies go by market value and the page says that isn't a ranking. No "best", "top" or "recommended".
- **Share of sales** is "at least" from an annual report, "about" from a call, and "not stated" otherwise. Never guessed.
- **Small** means under ₹30,000 crore, as in the screener.
- **A filing over a year old** gets a note to check the company still does it.
- **Price words.** 15% or more above the market is "dearer", 13% or more below is "cheaper", and cheaper is never called a bargain.
- How companies are chosen, and how often it is wrong: [themes-2026-12](../../themes-2026-12.md).
