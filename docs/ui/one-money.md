# One person's money, and where each amount is kept

Decision 86. Before it, five pages asked for amounts on their own. This is where each one is kept and who reads it, and how they add up now.

| Amount | Kept in the browser as | Written by | Read by |
|---|---|---|---|
| What can be put away each month | `monthlyBudget` in `stocksense.goals` | Your money, a first monthly plan from Money to invest, the classic goals page | A goal, Money to invest, the first SIP, the yearly look, the emergency fund's first mark |
| What there is to invest now | `capital` in `stocksense.profile` | My profile, Your money, the risk question on Money to invest, the classic pages | My profile, Fits my profile, Money to invest, the first order, company pages |
| What a goal asks for a month | not kept: worked out, or `track.sip` once it is followed | the goal | A goal, Home, the first SIP |
| What a goal holds | `saved`, or the last update once it is followed | the goal, a saved plan | A goal, Money to invest |
| What is in no goal | `loose` in `stocksense.goals`: the amount, and the profile's amount when it was said | Your money, a saved one-time plan | the same pages as `capital` |
| The amount typed on Money to invest | not kept | | that page, until the site is closed |
| Amounts in the two rehearsals | `stocksense.firstSip`, `stocksense.firstOrder`, as part of the rehearsal | the rehearsals | the rehearsals: a made-up purchase is no promise |
| A sale being thought through | `stocksense.sell` | Before you sell | that page. Its last step reads the goals, the emergency fund and what is in no goal from here, and changes none of them |
| What I own | `stocksense.holdings` | What I own | not added: it may be the same money as a goal's |

**What the profile's amount means** (decision 96): everything there is to invest, not only the part for shares. How much of it is for companies someone picks is the plan's answer, from `shareMoney` in `frontend/lib/shareMoney.ts`. Fits my profile, My profile, company pages and Compare all take it from there.

`loose` is the only new thing. Goals saved without it load as they were, and older code ignores it.

## How it adds up (`frontend/lib/money.ts`)

- **Each month:** what goals get + what is left = what can be put away. What goals get + what is missing = what they ask for. The emergency fund is first in line, then the soonest goal (`fundInOrder`).
- **Now:** the emergency fund + the other goals + what is in no goal = all of it.
- **The profile's amount and the goals' savings may be the same money.** When both are there and nobody has said, the profile's amount isn't added, and the card asks. The emergency fund isn't part of that question, because the profile asks to leave it out.
- **"It's other money"** holds when the profile's amount changes later. **"It's the same money"** is asked again then, because the new part may be either.
- **Saving a one-time plan as a goal** moves its amount out of what is in no goal. Removing a goal that held money asks again.

## When goals ask for too much

1. **One goal changed, and the others stay:** later, or smaller, at what is left for it once the others are paid. A goal isn't offered less than a quarter of its target, and an emergency fund may take longer but is never made smaller.
2. **A part for each:** the emergency fund up to half, as in any plan, and the rest in proportion.
3. **More a month,** or one goal after another.

A goal that is followed has a plan of its own, so its change is made there. Every other change has an Undo. `frontend/lib/money.test.ts` checks over thousands of random sets of goals that the parts add up, that nothing is negative or counted twice, and that whatever is offered does fit.
