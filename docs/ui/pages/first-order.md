# Your first real order (`/first-order`)

**Question:** "What will the broker's screen ask me, and what happens after I press Buy?"
**Primary action:** **Open the order screen**, then **Buy, as a rehearsal**, then one next step.
**Lives in:** Learn › An order. Lesson 4 and Practice link to it. New look only: classic shows a note and a switch.

The course explains orders and Practice fills at once at the last price. Neither shows the screen where beginners freeze, or what a wrong
choice on it costs.

## Steps

1. **Choose:** a company (one they watch, else one they practise with, else Infosys), an amount (₹500 to ₹1,00,000) and one of four markets.
2. **Order:** delivery or intraday, market or limit, shares, price, good for today, with five prices a side. Pay later is explained, not offered.
3. **The day:** the status after Buy, then at the close. An order that is waiting can be cancelled and changed.
4. **What it cost:** what happened and why; T+1 and the contract note, or the same-day sale; the same order placed other ways; the list for real money.

## The rules (`lib/firstOrder.ts`)

| Rule | Busy | Quiet |
|---|---|---|
| Gap between prices, at least one step | 0.02% of the last price | 0.4% |
| Shares at the nearest price, at least one | about ₹2,00,000 | about ₹3,000 |

- Each price further away has a fifth more. Twenty prices a side, five shown.
- A rising day moves +0.2%, −0.5%, +0.4%, +1% from the last price at 11:30, 1:00, 2:30 and 3:15. A falling day is its mirror image. They take
  turns. After an evening order the share opens 0.6% up or down.
- A market order takes the nearest sellers in turn. A limit order takes those at its price or less, then waits; when sellers come down to it, it fills at
  the limit, for as many shares as they have. What is left at the close is cancelled.
- Intraday shares are sold to the buyers there at 3:15 pm.
- At the daily limit (20% here) there are buyers and no sellers.
- Prices keep to NSE's steps (`tickSize`). Delivery charges are `charges()` in `lib/paper.ts`; same-day ones swap in their own STT and stamp duty.
- Break-even is the lowest price at which selling everything on one day returns all that was paid, with charges both ways.

## Keep to

- **No real broker's name, logo or look.** The "Rehearsal, no real money" Badge is on the order screen, the status and the contract note.
- **No warnings before the choice.** The screen says what each option does; the result says what it cost, in rupees.
- **Every figure follows from the rules.** No statistics about how often orders fill.
- **Say what is made up**, where it is shown and under "What’s real and what’s made up".
- **Sources** for every rule are in [course-sources.md](../../course-sources.md).

## States

- **Reload or leave:** the setup and the order are in `localStorage` (`stocksense.firstOrder`) with the starting price; the rest is worked out again.
  A damaged save loses only the damaged part.
- **API unreachable, or no connection:** only choosing a company needs it. **Use a made-up company** starts at ₹500, says that neither is real, and ends without links to
  the company. A rehearsal under way and the list still work. The price on the order screen is the "last price when you began", as a saved rehearsal can be days old.
- **Storage blocked:** one line says leaving ends the rehearsal.
- **Phone:** the Buy button stays above the tab bar; the order book comes after the form, with the lowest seller's price beside the limit.
- **Keyboard:** each step moves focus to its heading.
