# Your first SIP, rehearsed (`/first-sip`)

**Question:** "I know the kind of fund and the amount. What will the app ask me, and what happens after?"
**Primary action:** **Start the rehearsal**, then **Next** on each step, then **Follow this goal**.
**Lives in:** Learn › Exercises. The path (Home) for anyone with a plan, a goal, the plan on Money to invest, the lessons "SIPs and mutual funds for your goals" and "Regular or direct", and every fund's page link to it.
New look only: classic shows a note and a switch.

## Steps

1. **Start:** whose numbers (a goal, followed ones first; the plan just made; an example of ₹5,000 for 10 years), the amount, the years and a fund.
2. **KYC:** what it says (never done, Validated, Registered, On hold or Rejected, don't know) and what that allows.
3. **Where:** the fund house, one site for all, a share broker, an app, or a bank or agent. Which plan each gives and what it costs.
4. **Fund:** four look-alike names: no word, Direct IDCW, Regular, Direct. The commission in rupees over their own years.
5. **Payment:** SIP or one-time, payday and SIP date, the mandate's upper limit, a yearly raise.
6. **First month:** when they pay, which day's NAV that gets, when units and the statement come, and a statement to check.
7. **Later:** a bounced payment, a first bad year (carry on, pause, stop, sell), the raise against the limit, and selling with exit load and tax.
8. **Your list:** what they chose and what it comes to, the way back to the goal, and eight things to settle before real money.

A one-time payment skips the date, the mandate, the bounce and the raise.

## The rules (`lib/firstSip.ts`)

- **The fund** is the first that passes the site's checks in the plan's main kind: the largest kind of whatever most of the money goes into. It says "an example, not a suggestion", and can be changed.
- **The cost of a regular plan** is the fund's own measured gap; if we have none, the middle one of similar funds, and the page says which. Growth is the goal planner's rate. Estimates years ahead are given to three figures.
- **A bad first year** is what 1 in 10 one-year SIPs did worse than (`ml/reports/bad-case-2026-12.md`). The counts for three and five years are the ones from `/learn/sip-history`.
- **The first SIP date** is at least a week away, and moves to the next working day. Holidays are the share market's.
- **Selling** gives each instalment its own clock. The exit load, 1% within 12 months, is an example and says so.
- **In the address:** `?goal=1`, `?fund=` a fund's code, or `?amount=&years=&kind=`. With a rehearsal under way, the set-up offers to carry on with it.
- **A goal that needs nothing more a month** gives what is already there, paid once.
- **Before the first rehearsal** the list for real money is folded.
- **Saved** in this browser under `stocksense.firstSip`, with whether one was ever finished (`been`). An answer that can't be read sends them back to its question.

## Keep to

- **No real app's name, logo or look,** and no link that earns anything. Kinds of places are named, never favourites. MF Central is named as an example, because the fund houses' record keepers run it.
- **No warnings before the choice.** What follows from it comes after, in rupees where we can.
- **Say what we don't have:** exit loads, the smallest SIP, the dates and the yearly cost of each fund.
- **If no fund loads,** a made-up one stands in, and every step works.
- **Sources** for every rule are in [course-sources.md](../../course-sources.md).
