# Find by work (`/find-by-work`)

**For:** someone who wonders who makes or does something, and knows no names. **Question:** which companies do this, and how much of each is it?
**In a minute they can:** type "chai" or press an example, and open a company at its own words.

New look only: the classic look shows `NewLookOnly`. Lives under Explore › Stocks, and is a line in the search box. Method and quality: [find-by-work.md](../../find-by-work.md). Shared rules: [README](README.md).

## Layout

1. **The question.** One field and Find. Under it, until something is asked, ten examples with how many companies do each. After that they move to the end.
2. **What we looked for**, as the heading, and how many companies do it. Then, when they apply: the spelling we read, the part we left out, which meanings a word has (as buttons), a note.
3. **The order in one line**, then **six groups**, the most of a company first: most or all, a real part, no figure given, our class for it, a small part, and those that only sell to such customers or told NSE of an order (folded, unless that was the question).
   Each row: name, size, how easily it is sold, NSE's lists and insolvency; how much of it this is; the filing's words with the matched ones marked, and the filing. Our class is a plain sentence without quotation marks. Inside a group the shares traded most come first, and watch-list or insolvent ones last. Eight a group, then "Show all".
4. **The word is in their name**, when the filings don't say it.
5. **How this works, and what it misses**, closed.

The name leads to the company's page, at "How it earns its money" when that card has the words. No score and no price on this page.

## States

| State | What people see |
|---|---|
| Loading | The examples at once, their counts when the filings are here. A question asked before that waits with skeleton rows |
| API away | One error with **Try again** |
| Nothing found | That no filing says it, that this isn't proof nobody does it, and related things as buttons or a tip to use a wider word |
| A word with several meanings | The meanings as buttons. For "power" the likeliest is shown as well |
