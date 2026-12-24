# Themes (`/themes`, `/themes?t=railways`)

**For:** someone curious about smaller companies who doesn't know where to begin, or who has heard that a theme is "hot". **Question:** who really works in this, what could go
wrong, and how much of my money, if any, belongs in one?
**In a minute they can:** learn what a theme is and how it hurts people, and open the filing that proves a company belongs.

New look only: the classic look shows `NewLookOnly`. Lives under Explore › Stocks. Shared rules: [README](README.md).

## Layout

**The list.** A warning that a good story isn't a good price, then every theme in a fixed order: one line, how many companies
how many are small and how many say how much of their sales it is, and the typical P/E, with the market's under it. Then the names we looked for and left
out, with the reason, in the open. "How a company gets in, and what we can miss" is closed.

**One theme**, in this order:

1. **What it is** and **why money goes there**.
2. **What usually goes wrong here.** Three points, in the alert tone.
3. **Price.** The theme's typical P/E beside the market's, in words, with how many companies each figure counts.
4. **How much of these companies is really this theme?** Counts: half their sales or more, a stated part, not stated but a close industry, mainly in another one.
5. **How much of your money could one small company be?** An amount, a time and an answer on risk, filled from the profile when there is one. Nothing is saved.
   The answer comes from the plan's rules (decision 45), and is often "nothing".
6. **Companies**, in one of two views. **Read their filings**: by size, smallest first; within a size, more of the business in the theme first. **Side by side**: a
   sortable table (part of the business, worth, worst fall, traded a day, P/E, sales growth, debt) with up to three to choose for Compare. No score and no default
   sort by merit. What goes wrong with small companies stands above the small ones in both (decision 14), with how many here have halved. Each filing row:
   market value, price, P/E, what the reader's amount for one company buys (when the answer above allows one), Compare and Practise; the quote with its date
   and filing; how much of the business it is, and what the quoted order is worth beside a year of sales; anything worth a closer look; the score. Eight a group, then "Show more".
7. **How this works**, closed.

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

- **In insolvency, or with an open case:** a separate group at the end, never among the others (`lib/insolvency.ts`). The table leaves them out and says so.
- **Order is only an order.** Companies go by market value and the page says that isn't a ranking. No "best", "top" or "recommended".
- **Share of sales** is "at least" from an annual report, "about" from a call, and "not stated" otherwise. Never guessed.
- **Small** means under ₹30,000 crore (`sizeOf` in `lib/screens.ts`).
- **A filing over a year old** gets a note to check the company still does it.
- **Price words.** 15% or more above the market is "dearer", 13% or more below is "cheaper", and cheaper is never called a bargain.
- How companies are chosen, and how often it is wrong: [themes-2026-12](../../themes-2026-12.md).
