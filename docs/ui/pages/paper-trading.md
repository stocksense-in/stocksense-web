# Practice (`/paper-trading`)

**Question:** "What is it like to buy a share, and how are my practice picks doing?"
**Primary action:** **Buy with virtual money**.
**Lives in:** Portfolio › Practice. Portfolio opens here.

## Content order

**First time:** what this is, in two lines → choose a company → the order → review → done.
**After the first trade:** total and how it compares → holdings → value by day → next habit → trades → How this works.

The order form is not part of the page. It opens as a Sheet, from the main button, a holding, or a link such as `/paper-trading?s=INFY&q=8`.

## Wireframe: phone

```
FIRST TIME                    PORTFOLIO                      ORDER (Sheet)
Practice                      Practice [Virtual money]       Buy Infosys          ✕
You have ₹1,00,000 of         ₹1,02,340                      ₹1,115 at 3:30 pm, 21 Dec
virtual money. Real           +₹2,340 (+2.3%) since 12 Nov
prices, real charges,         Nifty 50 did +1.1% in the      How many shares?
nothing to lose.              same time (i)                  [ −  8  + ]
                                                               ₹8,920 · 9% of your
Try one of these              Cash          ₹70,012          money
 Infosys       ₹1,115  ▸                                     (₹5,000)(₹10,000)(₹20,000)
 ITC           ₹301    ▸      Holdings (2)
 HDFC Bank     ₹868    ▸      ┌───────────────────────┐      Sell if it falls by
Well-known names to           │ Infosys      ₹11,150  │      ( None | 8% | Other )
learn on, not picks.          │ 10 shares    +₹150    │      Sells at about ₹1,026 (i)
                              │ Safety sale at ₹1,012 │
[ Search any company ]        └───────────────────────┘      Charges          ₹11 (i)
                              ▁▂▂▃▃▄  Value by day    ▸      You pay      ₹8,931
New to this? Lesson 4                                        Cash left    ₹91,069
explains buying (5 min) ▸     Next habit: Spread out
                              Hold 3 different sectors       ═══[ Review order ]═══
                              ██▒ 2 of 3              ▸
                              Trades (2)              ▸
═══[ Buy with virtual ]═══    ═══[ Buy with virtual ]═══
```

**Review** repeats the order in one sentence: "Buy 8 shares of Infosys for ₹8,931 of virtual money, and sell if the price falls to about ₹1,026." **Place practice order** / **Change**.
**Done:** "You own 8 shares of Infosys. The price will move every day; that's normal. There's nothing more you need to do today." **See my portfolio** / **Next lesson**.

## Wireframe: desktop

```
Practice [Virtual money]                                [ Buy with virtual money ]
┌─ ₹1,02,340 ──────────────────────────────┐ ┌─ Next habit (4/12) ───────────┐
│ +₹2,340 (+2.3%) since 12 Nov             │ │ Spread out                    │
│ Nifty 50: +1.1%, you're 1.2 points ahead │ │ Hold 3 different sectors 2/3  │
│ LineChart: you and Nifty 50              │ │ All six habits ▸              │
└──────────────────────────────────────────┘ └───────────────────────────────┘
Holdings      Shares   Paid    Now     Gain          Safety sale
Infosys         10    ₹1,100  ₹1,115   +₹150 +1.4%   ₹1,012        [Sell] ⋯
Cash ₹70,012
Trades ▸                                              How this works ▸
```

## Blocks

| Block | Data and functions | Components |
|---|---|---|
| Total and gain | `usePaperPortfolio`, `valuation(p, prices)` | Stat, Change, Badge |
| Against Nifty 50 | `api.history('NIFTY50')`, `benchmarkSince` | text, InfoTip |
| Chart | `valueHistory`, `api.history` per stock | LineChart |
| Holdings | `positions`, `stopPrice`, live prices from `api.screen({ symbols })` each minute | StockRow or Table, Change |
| Order | `api.search`, `api.stock`, `practiceParams`, `charges`, `buy`, `sell` | Sheet, NumberInput with steps, Segmented control |
| Safety sales | `applyStops` on each price update | toast that stays until dismissed |
| Habits | `missions(p, prices, now)`: the first not done; all six in a Sheet | Card, Meter |
| Trades | `trades`, `tradesCsv`, `MAX_TRADES` | Table, Button |
| Start again | `reset` | Dialog |

**First three companies:** a fixed list of three large companies from different sectors, in `lib/paper.ts` as `STARTERS` with a test that all three are in different sectors. Labelled as examples. They never change with performance.

**Quantity starts filled in:** whole shares for about ₹10,000 (10% of the start), at least 1, using `sharesFor(10_000, price)` from `lib/checklist.ts`. A `q` in the address wins.

**One stop choice, explained.** "Stop loss" is named in the InfoTip; the label says what it does. 8% stays the starting value.

**Selling** opens the same Sheet with all shares filled in, and shows what you would make or lose after charges before you confirm. The classic one-press SELL ALL goes.

**What you'd keep** (added after this spec). The sell sheet leads with "You'd keep about ₹X after charges and tax", opens into the tax by purchase, and says from which
date part of it turns long-term, what waiting would change, and the fall in price that would cost as much. **Tax this year** follows the holdings: tax on sales so far, tax if
everything were sold, and the free ₹1.25 lakh used. Tax is never taken from the practice cash. Rules: `lib/rules.ts`, applied in `lib/tax.ts`.

**Mutual funds** (added after this spec). **Buy a fund** sits beside the main button, and `/paper-trading?fund=120716` opens that fund; a fund's own page links there.
A fund is bought by amount at its latest NAV, and every value says which day it is from. Stamp duty of 0.005% comes out of the amount. Exit load, tax and the 0.001% tax on selling equity funds aren't counted, and the order says so.
- **Stored** in `funds` and `fundTrades`, apart from the shares and missing until the first fund is bought. Each holding keeps its newest NAV, so `valuation(p, prices)` is right on the classic page too, which lists shares only.
- **Against NIFTY 50:** both are compared up to the day the funds are valued (`compareSameDay`), because a NAV comes a day or more after share prices.
- **Value by day:** funds move once a week and at their latest NAV, which is what the API keeps. The chart says so.
- **Habits** stay about companies, except keeping something for 30 days and finishing a trade, which a fund can do.

**Why I bought it** (added after this spec). Rules and wording: `lib/notes.ts`, tested. Parts: `pages/notes/`, shared with What I own.
- **When buying:** optional, after the quantity. Reasons to press, each tied to a figure the API has for that company; then the person's own words
  and what would make them sell, behind one tap. Each reason pressed shows its figure at once, and says so when the figures don't bear it out. Review repeats only those. Nothing blocks the order.
- **Offered only where it fits:** no debt reason for a lender; no return or price reason for a company losing money; none whose figure isn't known.
  "Someone told me about it" and "It has been going up" are always there, with what to check and the lesson `tips`.
- **Thresholds are the site's own:** `debtCheck`, `priceCheck` and `promoterCheck` in `lib/checklist.ts`, `GOOD` and `ODD` in `lib/profile.ts`. Figures too odd to trust are neither yes nor no.
- **On the holding:** one line under the name opens the note beside today: *Still holds*, *Changed*, *Wasn't so then either*, *Can't be checked*, with both figures. It never says what to do.
- **The price is kept apart.** A fall never breaks a reason, and a rise doesn't mend one; one sentence says so when the two disagree.
- **Not a change in the company:** a different figure with no new filing behind it, accounts on another basis, another sector to compare with, dividends a share across a split. These are "can't be checked", with the reason.
- **Read again:** when results newer than the last reading are out, a month after writing, and then every 90 days. A **Time to look back** card at the top names the ones that are due, and What changed has one line for it.
- **What would make them sell** is asked in the open once a reason is chosen. It can be added to a note later (`sellAt`), which leaves the reasons and their figures alone.
- **When selling:** the note, then "What made you sell?" in one tap, what they had written first. The sale keeps the note and the answer, and so does a safety sale.
- **Looking back** (`lib/lookBack.ts`, decision 50). Under the note after a week, after every sale, and for each past sale under **Look back at your sales**. *How you decided* uses
  only what was written and known when buying: whether the figures backed the reasons, whether they said what would make them sell, and the share of their starting money. *How it turned out* uses only prices, against
  the same rupees put in NIFTY 50 on the same days (`spellOf` in `lib/paper.ts`). A last part sets the two side by side and points to one lesson, if there is a gap.
- **Counts:** from three sales with a note, counts and rupees by why they sold and why they had bought, and how few that is.
- **Stored** as `note` on the position and `note`, `why`, `stood` (how each reason stood that day) on the sale, all optional. Shares only: funds have no figures of this kind.
- **Bought more:** the first note stays and is shown in the order. "Write a new one" on the holding replaces it.

## States

- **Loading:** saved holdings show at once with "Getting prices…"; totals are skeletons until prices arrive.
- **First time:** as drawn. `portfolio` is null, so nothing is saved until the first order.
- **Prices unavailable:** "Prices aren't loading, so orders and safety sales are paused. Your portfolio is saved." **Try again**. The order button is off, with that line as its reason.
- **One price missing:** that row shows "No price yet", and the total says "without ITC".
- **Too little cash:** under the quantity, before pressing: "You have ₹8,200. That buys 7 shares." with **Buy 7 instead**. The `buy()` error stays as the backstop.
- **Safety sale happened:** "Infosys fell to your limit, so 10 shares were sold at ₹1,010: −₹939 after charges." Stays until dismissed, and is marked in Trades.
- **Market closed:** "The market is closed. This order uses the last price."
- **First day:** the Nifty line says "Compare with the market from tomorrow."
- **Long:** over 10 holdings, show 10 and **Show all**; trades show 15, then the CSV.

## Copy

| Where | Text |
|---|---|
| `h1` | Practice |
| Badge | Virtual money |
| Charges InfoTip | Taxes and exchange fees you'd pay on a real buy: STT, stamp duty, exchange and SEBI fees, and GST. Selling adds a depository fee of about ₹16. |
| Safety sale InfoTip | Also called a stop loss. If the price drops this far, your shares are sold for you. After a sudden fall the sale can happen lower. |
| Nifty InfoTip | The 50 largest companies on NSE. If a fund that simply follows them does better than you, that's worth knowing. |
| Behind the market | Nifty 50 did better by 1.4 points. Most people find this hard to beat. |
| Habits | First trade · Set a safety sale · Know your reasons · Be patient · Spread out · No single bet. None asks for a sale (`habits` in `lib/paper.ts`; the classic page keeps its own six) |
| Start again | Start again with ₹1,00,000? "Your practice holdings and trades will be cleared. This can't be undone." **Clear and start again** / **Keep my portfolio** |
| How this works | Which price is used, when safety sales are checked, what charges assume |

## Accessibility

- The order Sheet is a form; Enter goes to Review, never straight to an order.
- − and + are 44px buttons beside a real number field; "8 shares, ₹8,920" is announced after a pause.
- Gains carry + or − and the word "gain" or "loss" for screen readers, not colour alone.
- Confirmation and safety sales are announced; neither disappears on a timer.
- The chart summary says both lines' change; "Show as table" lists days.

## Dropped from the classic page

| Dropped | Why |
|---|---|
| Four equal stat cards | One total; cash and gain sit under it |
| The order form always open beside an empty holdings card | A Sheet when it's wanted |
| STT, stamp and fees in the charges line | One total, split in the InfoTip |
| Six mission cards | One next habit at a time |
| SELL ALL in one press | A mistake with no way back |
| Four-second toasts for results | Too short to read, and missed by screen readers |

## Acceptance

- [ ] A first-time visitor on a phone makes a practice buy in four taps with no typing: company, Review order, Place practice order, See my portfolio.
- [ ] `/paper-trading?s=INFY&q=8` opens the order with Infosys and 8 filled in.
- [ ] Totals, charges and the Nifty comparison equal `lib/paper.ts` results.
- [ ] Portfolios from the classic look work unchanged.
- [ ] "Virtual money" shows beside every total and in the order Sheet.
- [ ] Every sale is reviewed before it happens, except safety sales.
