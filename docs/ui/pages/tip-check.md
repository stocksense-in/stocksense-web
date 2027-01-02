# Check a tip (`/tip-check`, `/tip-check?s=INFY`)

**For:** someone who was just told to buy a share, by a group, a video or a friend. **Question:** what should I look at before I act on this?
**In a minute they can:** see which parts of the message are warnings by themselves, what the figures say about the share, and what nobody has answered yet.

New look only: the classic look shows `NewLookOnly`. Lives under Explore. Shared rules: [README](README.md).

## Layout

**Order since decision 63:** the message, which share, its warnings, the form (folded until there is no message and a share is chosen), **where that leaves you**, then the share's figures and the target (folded on
phones), then fraud and how it works. When the message itself is reason to stop, the main button is the lesson on tips. The parts are:

1. **The message, pasted or shared.** A box, a **Paste** button, a line that says where the text goes (nowhere), and a made-up message to try. Shared from another app, it is there when the page opens. Once something is in it:
   - **Which share.** Companies it surely names, choices where it isn't clear, an earlier symbol, a small-firm share, or a name we can't find. Nothing is chosen until it is tapped.
   - **What the message tells you.** Each sign with the message's own words, the telling ones in bold, and why they matter. A target, news and results are listed apart, because they aren't warnings.
2. **The tip,** filled in from the message, to correct or to answer by hand. The share (the usual search, or "I can't find it here"), where the tip came from, what it said, what it asked for. A target price and
   a time appear when "A target price" is chosen. Answers work at once; there is no button to press.
3. **The message, without pasting.** One short note for each warning sign. It takes the alert tone, and comes with SEBI's and the government's own pages, only when the
   message asks for money, a login or an app, or promises a sure return.
4. **Not on NSE.** Its own answer when the share can't be found: that we have no data from BSE, and what to look at on BSE's own site.
   **An SME share** gets a card that says what that is, NSE's watch notice if there is one, and the figures below that we have for it: lot, a day's trading in lots, moves, worst fall, NSE's insolvency list. No link to a company page.
5. **The share.** The insolvency warning and the notice of NSE's extra watch when there is one, then the facts in four groups: getting in and out, what the price has done, the business,
   and what the company told the exchange. A fact that is weak or unusual is marked "Look closer".
6. **The target, and the promise.** What rise it needs, the yearly pace, and how often shares traded about as much rose that much in that time. "Double in a month" gets the same count;
   "5% daily" is first worked out for a month. A promise without a figure gets none.
7. **Where that leaves you.** What you know now, what is still unanswered, and what you can do next.
8. **Answer the group.** Opens a short text made from what was found, to change and then share or copy. After it, with the second to the fourth tip, the offer to put StockSense on the home screen.
9. **If you suspect a fraud.** 1930, and the four official places to report.
10. **How this works, and what it can't know**, closed.

**Ways in:** Explore, the search (`TIP`), the Share button of another app once StockSense is installed on Android, a line on each company's page, and the lesson on tips.

## States

| State | What people see |
|---|---|
| Nothing chosen | The form only |
| A shared message that was lost | Says where it went (nowhere, or to our server, unread), and asks to paste it |
| Message without a sign | "We didn't spot a usual warning sign. That doesn't make it safe" |
| Message with nothing useful | The same, and "We found no company's name in it" |
| Over 20,000 characters | Says that only the first 20,000 are read |
| The connection drops before the answer for the group has loaded | A line says so in its place; the rest of the page works |
| List of companies away | Says so, with **Try again**. The signs are still read, and the share can be searched for |
| The rules that read a message haven't come yet | They are fetched with the first touch of the box. Skeleton rows until then; if they can't be had, the page says so, offers another try, and says to send no money meanwhile |
| Loading | Skeleton rows under the message's notes |
| API away | An error with **Try again**. The notes on the message still work |
| Part of it away | The rest, and an error that says some figures didn't load. A missing part is never shown as good news |
| Unknown symbol | "Nothing here is listed as …" and where else it could be |
| SME share without price figures | That it is an SME share, and "We have no trading figures for it" |
| A BSE number in the message | Shown back, with "we can't say which company it is" |
| Newly listed | Says there is too little history, and gives no count for the target |
| Old results | Says how old they are and marks them "Look closer" |

## Rules (`lib/tipCheck.ts`, tested)

- **Never a verdict.** No word on whether to buy, and none that calls a company or a price manipulated. The page says what the data shows.
- **The message stays in the browser.** The rules are in `lib/tipMessage.ts` and `lib/findShare.ts`; no language model. The list of names comes from `/stocks/names`, the same request for everybody. Spell checking and
  translation are off in the box, because some browsers do them on a server. `lib/tipPrivacy.test.ts` fails when the files that hold the text gain a way out. Looked at in a browser on 25 December 2026, with a
  marked message: it was in no request, address, stored value or console line, nor in the log of the server.
- **A shared message goes through the service worker's memory** (`lib/shared.ts`, `offline/worker.js`, decision 89). `scripts/offline-check.mjs --only=shared,updates` looks at everything that leaves a real browser for a marked message: nothing with
  the worker, the body of one unopened post without it.
- **The answer to the group** (`lib/tipReply.ts`) has none of the message's own words, so no number or payment address travels on with it.
- **Nobody is called a fraudster, and no message is called safe.** We don't say whether a registration number is real.
- **The rules miss a lot, and the page says so.** Each new set of messages was counted once before the rules were worked on with it: 112 of 250 signs found in 225 messages, with 21 that weren't there. 11 of those were in 70 everyday Hindi and
  Hinglish messages, which raise none now. Those still read wrongly are named in `lib/tipMessage.test.ts`. When the rules change, write new samples first and put the first count in `FIRST_COUNT`.
- **Everyday words count only beside shares.** "Jaldi", "order", "group me" or "50% off" are signs when the message is about shares or money to be made (`weak` in `lib/tipMessage.ts`), and some words never are in their everyday sense ("call karo jaldi").
- **The link holds the symbol only.** Answers aren't saved, sent or put in the address.
- **Little traded** means under ₹1 crore on a typical day: the middle one of the last 60 trading days, counting days without a trade as nothing.
- **Time to sell** ₹25,000 assumes a tenth of a typical day's trading. That is our rule of thumb, and the page says so.
- **Busier than usual** needs three times a typical day over the last five, and ₹10 lakh a day.
- **An SME share is harder to sell** when one lot is more than a tenth of a typical day, or under ₹1 crore is traded. The lot is marked "Look closer" above ₹25,000, the small holding the page uses elsewhere.
- **A name on both boards is asked about,** except one of the 300 largest companies' own. Rules in `lib/findShare.ts`; the figures come from `/stocks/sme/{symbol}` (`backend/stocksense/sme.py`).
- **Risen already** means 20% in a month, 40% in three or 100% in a year, and at least 15 points more than the market.
- **News** is held against the filings on orders, deals, dividends and bonuses of the past year. No filing is said as "we found none".
- **The count for a target** uses the nearest rise at or below it, and never says it is the chance for this share. How it is made: `backend/stocksense/trading.py`.
