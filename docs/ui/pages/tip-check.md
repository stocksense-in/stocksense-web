# Check a tip (`/tip-check`, `/tip-check?s=INFY`)

**For:** someone who was just told to buy a share, by a group, a video or a friend. **Question:** what should I look at before I act on this?
**In a minute they can:** see which parts of the message are warnings by themselves, what the figures say about the share, and what nobody has answered yet.

New look only: the classic look shows `NewLookOnly`. Lives under Explore. Shared rules: [README](README.md).

## Layout

1. **The tip.** The share (the usual search, or "I can't find it here"), where the tip came from, what it said, what it asked for. A target price and
   a time appear when "A target price" is chosen. Answers work at once; there is no button to press.
2. **The message.** One short note for each warning sign. It takes the alert tone, and comes with SEBI's and the government's own pages, only when the
   message asks for money, a login or an app, or promises a sure return.
3. **Not on NSE.** Its own answer when the share can't be found.
4. **The share.** The insolvency warning and the notice of NSE's extra watch when there is one, then the facts in four groups: getting in and out, what the price has done, the business,
   and what the company told the exchange. A fact that is weak or unusual is marked "Look closer".
5. **The target.** What rise it needs, the yearly pace, and how often shares traded about as much rose that much in that time.
6. **Where that leaves you.** What you know now, what is still unanswered, and what you can do next.
7. **How this works, and what it can't know**, closed.

**Ways in:** Explore, the search (`TIP`), a line on each company's page, and the lesson on tips.

## States

| State | What people see |
|---|---|
| Nothing chosen | The form only |
| Loading | Skeleton rows under the message's notes |
| API away | An error with **Try again**. The notes on the message still work |
| Part of it away | The rest, and an error that says some figures didn't load. A missing part is never shown as good news |
| Unknown symbol | "Nothing here is listed as …" and where else it could be |
| Newly listed | Says there is too little history, and gives no count for the target |
| Old results | Says how old they are and marks them "Look closer" |

## Rules (`lib/tipCheck.ts`, tested)

- **Never a verdict.** No word on whether to buy, and none that calls a company or a price manipulated. The page says what the data shows.
- **The link holds the symbol only.** Answers aren't saved, sent or put in the address.
- **Little traded** means under ₹1 crore on a typical day: the middle one of the last 60 trading days, counting days without a trade as nothing.
- **Time to sell** ₹25,000 assumes a tenth of a typical day's trading. That is our rule of thumb, and the page says so.
- **Busier than usual** needs three times a typical day over the last five, and ₹10 lakh a day.
- **Risen already** means 20% in a month, 40% in three or 100% in a year, and at least 15 points more than the market.
- **News** is held against the filings on orders, deals, dividends and bonuses of the past year. No filing is said as "we found none".
- **The count for a target** uses the nearest rise at or below it, and never says it is the chance for this share. How it is made: `backend/stocksense/trading.py`.
