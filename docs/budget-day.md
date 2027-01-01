# Budget day: what to change, in which order

The Budget is expected on **1 February 2027** (not official on 2 January). It can change tax on shares and funds from the same day, as on 23 July 2024.
Until step 3 is done, the site says by itself that its rates are from before the Budget. Allow an hour.

**Before.** When the day is announced, set `official: true` in `BUDGET` (`frontend/lib/budget.ts`); correct `day` and `market` if they differ.

**On the day, after the speech**

1. **Read the papers, not the news:** "Key features" and the Finance Bill's memorandum on indiabudget.gov.in, or the releases on pib.gov.in. Look for
   capital gains (ss. 196–198), debt funds (s. 76), STT, cess, slabs, losses, ELSS, TDS on interest. Note **from which day** each holds.
2. **One new entry per starting day** at the end of `TABLE` in `frontend/lib/rules.ts`, with only what changes. Never edit an old entry: old sales need it.
   Rates, holding periods and charges go by the day of the sale; the tax-free amount, cess and slabs by the last day of the financial year.
3. **Say it was read:** `CHECKED` in the same file: `on` is today, `to` the last day these rules are known for. Do this even if nothing changed.
4. **Run `npm test`** in `frontend`. `rules.test.ts` names each sentence that is no longer true: rewrite it, or give it an `until`
   (`lib/rulesPins.ts` says how). The Hindi takes the same figures; rewritten sentences need their Hindi too. Then `npm run hindi-review`.
5. **Write down the source** in `docs/course-sources.md`, and a line in `PAST` in `lib/budgetSays.ts` once the rule has begun (move `PAST_TO` too).
6. **Look:** `/sell` with a typed share bought 10 months ago, `/course/taxes#budget`, a practice sale. Work one tax out by hand.
   To see a later day's words: `NEXT_PUBLIC_RULES_DAY=2027-04-02 npm run build`.
7. Merge, build and publish.

**On the day a new rule begins**, if that is later: run `npm run hindi-review`, then **build and publish again**. Sums follow the day by
themselves; written sentences follow the day of the build.

**In March**, when Parliament passes the Bill, read it again. The 2023 rule for bond funds came only then.
**A month later:** add the day to `BUDGETS` in `backend/stocksense/budget_days.py` and run `python -m stocksense budget-days`.

**An entry is not enough for** a new kind of rule (a rate by size of gain, by day of purchase, by age; indexation): that is code in `lib/tax.ts`. Gains typed
under "anything else this year" on `/sell` have no dates, so a rate that changes inside a year counts them at the rate of the sale. Company tax is
apart: `MOST_TAX` in `backend/stocksense/one_offs.py`.
