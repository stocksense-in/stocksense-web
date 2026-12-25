# Live through a crash (`/crash`)

**Question:** "What would I do if my money fell by a third?"
**Primary action:** **Start with ₹1,00,000**, then the decisions, then one next step.
**Lives in:** Learn › A crash. The "mistakes" lesson links to it. Its reading counterpart is [Could you have seen it coming?](spot-the-trouble.md). New look only: classic shows a note and a switch.

Beginners lose most by selling at the bottom. Reading that doesn't teach it; seeing ₹1,00,000 become ₹62,095 and having to press
something does.

## The falls

`EPISODES` in `backend/stocksense/crash_replay.py`. Dates are fixed; `python -m stocksense crash-replay` (weekly job) writes
`backend/data/crash_replay.json`, served by `GET /learn/crashes`.

| Id | Shown as | Is | A step | Held to the end | Sold at the first big fall |
|---|---|---|---|---|---|
| `a` | Fifty large companies | NIFTY 50, 1 Jan 2015 to 1 Mar 2017 | 2 months | +8.0% | −6.0% |
| `b` | Fifty large companies, up close | NIFTY 50, 30 Dec 2019 to 17 Nov 2020 | 2 weeks | +5.0% | −14.7% |
| `c` | 250 smaller companies | NIFTY Smallcap 250, 1 Nov 2017 to 3 May 2021 | 2 months | +9.4% | −14.9% |
| `d` | Banks the government owns | NIFTY PSU Bank, 3 Nov 2014 to 4 Nov 2019 | 3 months | −32.2% | −19.8% |

`d` is there because holding isn't always right: it passed its January 2015 high only in December 2022. Steps fall on set dates, not on
the lows. Smallcap 250 is used because the lake's Smallcap 100 history has gaps in 2016 and 2018–19.

## Rules

- **Never give the ending away.** Before the end: no dates, month names, index names or levels, and nothing computed from later prices.
  `lib/crash.test.ts` reads every sentence of every real step for them. Ids and saved games say nothing either.
- **Every sentence comes from the index's own closes**, or India VIX. No headlines: our data can't back them.
- **No choice looks like the right one.** Hold, Sell and Put in more have the same weight. The page's one primary button is at the start and the end.
- **Fair comparisons.** Your choices, holding, selling everything at the first step 10% or more below the highest so far, and the same money
  as a monthly SIP. All are gains in rupees, because extra money can go in (up to the starting amount again).
- **Each choice has its cost.** `effect()` is what one sale or purchase made by the end; they add up exactly to the difference from holding.
- **The takeaway can go either way** (`takeaway()`): selling that worked is called that, and so is holding that didn't.
- **Said on the page as left out:** dividends, interest on cash, charges, tax.

## The rule, along time

The base of the chart is the brand's rule: a tick for each decision and a needle at today, with the line drawn only as far as it has been
lived. At the end the same rule gets its dates and what came after, dotted. That redraw is the page's one animation, and it stops under
`prefers-reduced-motion`.

## States

- **Reload or leave:** the game is its list of choices in `localStorage` (`stocksense.crash`); everything else is worked out from it.
- **No connection:** it plays from the copy kept on the device; these falls ended years ago, and every figure has its date.
- **API unreachable** and nothing kept: an error that says saved choices are safe. **Storage blocked:** one line says leaving ends the game.
- **Keyboard:** Hold keeps focus so it can be pressed again; after a sale or purchase, and at the end, focus moves to the heading. Each step is
  announced as one sentence.
- **Phone:** the decision stays above the tab bar.
