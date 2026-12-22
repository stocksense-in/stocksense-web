# What changed (`/what-changed`)

**For:** someone who owns, practises with or watches a few companies or funds. **Question:** has anything happened that I should know about?
**In a minute they can:** see what happened since they last looked, what it usually means, and that there is mostly nothing to do.

New look only: the classic look shows `NewLookOnly`. Lives under Portfolio as "Changes". Shared rules: [README](README.md).

## Layout

1. **Title.** "since you last looked on 15 Dec" (or "in the last 30 days" on a first visit) and the day the filings run to.
2. **Summary.** How many things happened and whether any asks for something. Under it, one line on prices beside NIFTY 50 over
   the same two closes, with each company's move behind a tap.
3. **What we couldn't see**, only when there is something: sources that didn't load, unknown symbols, data more than two weekdays behind.
4. **Groups**, in the order they matter to an owner: Results, Checks and red flags, Dates, Who owns it, Other news. Six each, then "Show more".
   Each item: company, whose list it is on, the day, what happened, what it usually means, what to do, links to the page, filing and lesson.
5. **How this works**, closed.

**Home** has a card with up to three items from the quick sources (`/alerts`, `/calendar`). It never marks anything as seen.

The summary has one line when a "Why I bought it" note is due to be read again, linking to `/checkup?why=INFY` or `/paper-trading?why=INFY`.

## States

| State | What people see |
|---|---|
| Holds nothing | What the page will do, and **Practise a first buy** |
| Nothing happened | "Nothing new, and that's normal", the price line, and the dates ahead |
| Nothing in what loaded | Says so, and names what is missing. Never shown as "nothing new" |
| API away | One error with **Try again**. Nothing is marked as seen |

## Rules (`lib/whatChanged.ts`, tested)

- **Sources.** Results: `/alerts`, `/financials` and `/events`, one item a quarter, dated to the first of them. Dates: `/calendar`, and `/dividends` for
  ex-dates gone by. Owners: `/alerts`, and `/holders` when a newer filing than the last one seen exists. Filings: `/events` and `/alerts`.
  Checks: `lib/checklist.ts`, and the check-up's rule for funds. Prices: `/history`, `/mf/funds/{code}`.
- **Seen.** `stocksense.changes` (version 1) keeps the latest look and the one before that day: when, how far the data ran, what was listed, and how each check stood.
  It is saved after 1.5 seconds on screen. Opening the page twice in a day shows the same list.
- **Late files.** Each company is read from three days before the last look, leaving out what was listed. One that didn't load keeps its older start.
- **Checks.** A check with no data today keeps its last known answer, so a gap isn't a change. Price, size and score checks wait out a split or bonus.
- **Only as firm as the source.** "Announced", "filed" and "expected" are kept apart. A stake that fell isn't called a sale. A quarter is named only when a source names it.
- **Left out:** one-day price moves, heavy trading, routine letters, and all but three other filings a company (the rest are counted).
- **Cost.** Four requests for everything at once, then up to six for each of the first 20 companies, three companies at a time.
