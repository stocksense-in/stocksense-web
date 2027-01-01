# Before you sell (`/sell`)

**Question:** "I'm thinking of selling this. What should I look at, and what would I really get?"
**Primary action:** **Next** on each step.
**Lives in:** Portfolio › What I own, without a tab of its own. A holding in What I own, a followed goal and every company's page link to it, and so does search ("before you sell", "exit load").
New look only: classic shows a note and a switch.

## Steps

1. **What:** something from What I own, a search, or a name and a price typed by hand. Then each purchase: day, how many, price. A lone purchase may have no day. A monthly SIP can be filled in from the fund's past values.
2. **Why:** money by a date, the reason is gone, too much in one, it fell, it rose, someone said so. Each shows what to look at, then the same facts: the person's own note, how far the share, NIFTY 50 and its sector's index moved since they bought, results, debt, promoters and pledges, NSE's lists. A fund is set beside the average of its kind.
3. **How much:** all or part, its share of all their money before and after, the goal it belongs to, and the least that leaves the amount they need.
4. **What you'd get:** charges, exit load, tax for each purchase, the yearly tax-free part, losses, the days the money arrives, and what waiting would change.
5. **The order:** for a share, the broker's screen in a busy share, one that is hard to sell, and one at its lower limit. For a fund, units, amount or all, and before or after 3 pm.
6. **The money:** what is left, each rupee in one place: what they need, what the emergency fund lacks, the rest. Then the tax to set aside, dearer debt, the goal, the plan, Your money ([one-money.md](../one-money.md)) and bringing What I own up to date.

## The rules (`lib/sell.ts`, `lib/sellOrder.ts`)

- **Tax** is `lib/tax.ts` by the rules of the day in `lib/rules.ts`, charges are `lib/paperBook.ts`, the made-up market is `lib/firstOrder.ts`. Nothing is worked out a second time here.
- **First in, first out,** by purchase. Charges and exit load are shared among the purchases as a running total, so the parts always add up to the whole.
- **No day given:** the bill is shown for both cases, long-term and not.
- **Waiting** is mentioned when it saves ₹100 or more, always with the fall in price that would cost as much. Two tax years are counted by the rules known for each.
- **The amount needed** is met after charges and tax, by the smaller of the two bills when no day is known.
- **A quarter in one company** is the course's upper limit for a beginner.
- **The sector's index** is shown only for kinds of company an index fits closely: IT, banks, finance, cars, medicines, household goods, energy, property and defence.
- **In the address:** `#own=` a holding, `#s=` a company, `#goal=` a goal. What follows # isn't sent to a server.
- **Saved** in this browser under `stocksense.sell`.

## Keep to

- **Neither "sell" nor "hold" is ever the answer.** The facts are the same whatever the reason; only their order changes.
- **Say what we don't know:** other sales this year until they are typed, exit loads, the broker's own charges, shares that were given or inherited.
- **If nothing loads,** a typed price is enough and every step works.
- **Sources** for every rule are in [course-sources.md](../../course-sources.md).
