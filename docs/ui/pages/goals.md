# A goal (`/goals`)

**Question:** "What will my goal cost, and how much do I need to put in each month?"
**Primary action:** **Add a goal** when there are none; otherwise open a goal.
**Lives in:** Plan › A goal

## Content order

1. **Your money** (decision 86): what can be put away each month and what there is now, each over the emergency fund, goals with a date, long-term goals and what is in no goal. The wireframes below show the single line it replaced.
2. **Goals as short cards:** name, year needed, monthly amount. Closed by default.
3. **An open goal:** the three inputs, the monthly amount, the split, the funds.
4. **What SIPs have really returned** (closed on phones).
5. **How this works** (closed).

## Wireframe: phone

```
A goal
₹95,900 a month for 3 goals
You said you can invest ₹20,000.  Change
┌──────────────────────────────────┐
│ ! More than you can invest.      │
│   See what to do first ▸         │
└──────────────────────────────────┘
┌──────────────────────────────────┐
│ Emergency fund        by 2027    │
│ ₹20,400 a month                ▸ │
├──────────────────────────────────┤
│ Home down payment     by 2033    │
│ ₹22,500 a month                ▾ │
│                                  │
│ Costs today    [ ₹ 20,00,000 ]   │
│                  20 lakh         │
│ Years away     ●────────  7      │
│ Saved so far   [ ₹ 2,00,000 ]    │
│                                  │
│ It will cost about ₹30,07,000    │
│ by 2033, as prices rise. (i)     │
│ To get there even in a bad       │
│ stretch: ₹24,800 a month (i)     │
│                                  │
│ Where it goes each month         │
│ ▓▓▓▓▓▓▓▒▒▒▒▒░                    │
│ Shares  55%  ₹12,400           ▸ │
│ Bonds   35%  ₹7,900            ▸ │
│ Gold    10%  ₹2,300            ▸ │
│ Remove this goal                 │
└──────────────────────────────────┘
What SIPs have really returned  ▸
How this works                  ▸
═══════ [ Add a goal ] ════════════
```

## Wireframe: desktop

```
A goal                                                     [ Add a goal ]
┌─ Your goals (5/12) ────────┐ ┌─ Home down payment (7/12) ────────────────┐
│ ₹95,900 a month          │ │ Costs today [₹20,00,000]  Years ●── 7     │
│ You can invest ₹20,000     │ │ Saved so far [₹2,00,000]                  │
│ ! More than you can invest │ │                                           │
│   See what to do first ▸   │ │ ₹22,500 a month                           │
├────────────────────────────┤ │ Will cost about ₹30,07,000 by 2033 (i)    │
│ Emergency fund   ₹20,400   │ │ Even in a bad stretch: ₹24,800 (i)        │
│▌Home             ₹22,500   │ │                                           │
│ Retirement       ₹53,000   │ │ ▓▓▓▓▓▓▓▒▒▒▒▒░                             │
└────────────────────────────┘ │ Shares 55%  Index fund · Flexi cap · …  ▸ │
 Risk: Balanced · Change       │ Bonds  35%  Corporate bond · …          ▸ │
                               │ Gold   10%  Gold fund                   ▸ │
                               └───────────────────────────────────────────┘
What SIPs have really returned ▸          How this works ▸
```

List on the left, the chosen goal on the right. The first goal is open. Figures are what `plan()` returns today for these inputs at balanced risk, rounded to ₹100.

## Blocks

| Block | Data and functions | Components |
|---|---|---|
| Your money | `useMoney()` in `lib/moneyStore.ts`, sums in `lib/money.ts` ([where each amount is kept](../one-money.md)) | `MoneyCard`, `MoneySheet`, `FitSheet` in `pages/money/` |
| Over budget | total above budget → Sheet with the order to fund goals in | Badge, Sheet |
| Goal cards | `state.goals`, `plan()` | Card |
| Add a goal | `KINDS`, `addGoal`, `MAX_GOALS` | Sheet with seven choices, Button |
| Inputs | `updateGoal` | NumberInput (Indian commas, amount in words), Slider + NumberInput for years |
| Result | `plan().cost`, `.sip`, `.sipIfLower`, `INFLATION`, `LOWER_BY` | Stat, InfoTip |
| Split | `splitMoney(goalMoney(…))` (decisions 68 and 79), the same as Money to invest; `splitBefore` for a goal saved earlier | Meter (stacked), list |
| Funds in a part | `loadFunds(FUND_QUERIES[kind])`, `pickFunds`, `dropOut`, `nextInLine`, `rule` | Sheet with FundRow |
| Direct stocks | `plan().directStocks` | one line linking to `/premium` |
| Risk | `useProfile()`, `RISKS` | the shared profile line and Sheet |
| SIP history | `api.sipHistory` via `SipHistory`, `summary()`, `bins()` | Segmented control, histogram, Stat |

**Funds Sheet.** Opened from Shares, Bonds or Gold. For each kind: its one-line reason (`category.why`), then up to three `FundRow`s: name, why it passes. **What would remove it** opens under each. Footer: "How we choose" (`rule(q)`).

## Following a goal

**Question:** "Am I on course?" An open goal offers **Follow this goal**. Once followed, the inputs give way to the answer, and the
list shows the plan's amount, its year and a few words ("On course"). A goal nobody follows stays exactly as above.

| Order | What people see | From (`lib/goalTrack.ts`) |
|---|---|---|
| 1 | One sentence: ahead, on course or behind, in rupees; what the plan expected by then; the range it is heading for against the cost; how sure that is | `course`, `headline`, `leads`, `verdict`, `sureness` |
| 1a | Once a year: **Take the yearly look** (see below) | `lookDue`, `YearlyLook` |
| 2 | **Add an update**: day, total put in, worth and, if known, the part in shares. **Change the plan**: cost today, years and a month | `UpdateSheet`, `ChangeSheet`, `replan` |
| 2a | Only when it applies: after a big fall, moving out of shares, putting the mix right, the last year (see below) | `fall`, `Care.tsx`, `lib/goalMix.ts` |
| 3 | Why it differs: what you put in, and what the market did, never mixed | `reasons` (`fromPut` + `fromMarket` = the gap) |
| 4 | When it falls short: put in more, give it longer, or aim for less, each enough on its own, with its cost in rupees and **Try this**, which opens Change the plan filled in. Folded away after a fall with years to go | `options` |
| 5 | Chart: the plan's range as a band, entered values as dots; "So far" or "To the date"; "Show as table" | `path`, `LineChart` with `band` |
| 6 | Shares and bonds: planned now, what you hold (when holdings are chosen), and the next step with its day | `glide`, `held` |
| 7 | Where each month's amount goes now, with the funds; the updates, removable | `categories`, `SplitList`, `Table` |

Rules:

- **On course** is anywhere between the plan's path at the planning rates and a bad stretch of just that length (`BAD_POINTS`, decision 57), give or take
  one monthly payment. Payments that leave it over 5% under the path are behind whatever the market did. Before 60 days it is "Too early to tell".
- **The path follows the planned mix.** It earns less as money moves to bonds. `plan()` counts this too, so the card, An amount and
  following a goal give the same monthly figure.
- **A fall is never the person's mistake.** The wording for each cause is in `reasons`, with tests.
- **Holdings** come from Check-up. One belongs to one goal, and practice shares aren't offered: virtual money can't pay for a real goal.
- **Changing the plan** starts a new path from the last figures. Updates stay in the list. It keeps the plan's own risk; when the profile now says otherwise, a switch offers the new one.
- **In the last year** a goal that will fall short by more than a payment is behind, however close it is to the path, and the sentence says how much is missing.
- **Changed elsewhere** (the classic page, a plan saved from An amount): a notice offers to follow the changed goal or keep the plan.
- **Past the date:** what there was against the cost, then a new date or a smaller target.
- **No update for more than 35 days:** one quiet line here and on Home. Home's card shows only when a goal is being followed.

### Over the years

- **The yearly look** is due a year after the plan began, was changed, or was last looked at, and not in the last two months. It needs figures from the last 35 days, and asks for them first.
  Two questions (what does it cost today, what can you put in a month), the range that leads to, and a line on the mix. Leaving both as they are is a fine answer.
  Chips offer 10% more, what the goal needs, and what they can invest that no goal asks for.
- **A big fall** is one that takes a fifth or more of the plan's shares part since an update of the last two years, counting what went in and out. With no such update, being that far under the
  plan by returns alone counts, and is called a poor stretch. With more than a year to the next step out of shares: nothing has to be done today. Closer than that: the choices, none hidden.
- **The mix** needs to know what is in shares: entered with an update, else from the holdings chosen. Without either, the page goes by the plan only around a step, and says so.
  Five points off counts. New money goes to the short side first; only what a year of it can't do is worth selling for, with the most it could cost in tax and exit load.
- **A step out of shares** is prepared for a year ahead: new money to bonds, then the rest in up to four parts before the day. After the step, in up to three monthly parts counted from it.
- Falls and mixes are read from figures no older than 92 days.
- **The last year** says when to take the money out, and what tax on bond funds could take from it.

Saved with the goal as `track` in `stocksense.goals`. `shares` on an update and `looked` on the plan are optional; plans saved without them load unchanged. Goals without it load as before; a damaged one is dropped and the goal stays.

### After the date of a retirement goal

- **How long could it last?** What the sum pays a month in today's money over 20, 25, 30 and 35 years, as planned and in a bad stretch, all in bonds (as the plan leaves it) or part in shares. Then what
  that says about the mix on the date. It changes nothing in the plan, and says so. Sums in `lib/spending.ts`, block in `goals/Spending.tsx`, shown in the editor and on a followed goal.
- No product is named, and nothing is said to be the right number of years.

### When the lower figure changed

- Goals saved before decision 57 show a note once, with what moves for each of them; "Got it" keeps it away (`toldBad`). Nothing in a saved goal is rewritten.

## States

- **Loading:** goals come from the browser, so there is no skeleton for them. Funds: three `FundRow` skeletons in the Sheet.
- **Empty:** *"What are you saving for?"* "Pick one. You'll see what it will cost and how much to put in each month." Seven choices as large buttons, **Emergency fund** first with "Most people start here".
- **Error:** funds only. "We couldn't load the funds. Your goals are saved." **Try again**. The plan still shows.
- **Long:** a goal's name is cut at two lines in the list and full in the editor. Ten goals: "You have 10 goals, the most we keep. Remove one to add another."
- **Nothing more needed** (`sip` is 0): "You've already saved enough if returns match our estimate."
- **Bad input:** blank or 0 cost: keep the last result dimmed and say "Enter what it costs today."

## Copy

| Where | Text |
|---|---|
| `h1` | A goal |
| Intro (empty only) | Turn something you want into a monthly amount. |
| Budget unset | Your goals ask for, each month ₹61,100. **Add what you have** |
| Over budget | Your goals ask for ₹61,100, which is ₹31,100 more. **See what would fit** |
| The profile has an amount and goals hold money | Your profile has ₹1,00,000 to invest. It isn’t counted here yet. **Is it in these goals already?** |
| Emergency goal, not full | `FirstMark`: "First mark: one month of expenses, ₹20,000", six cells, and when it is reached at what the goal asks, or at what they can invest if that is less. A month is a sixth of the target, and it says so (decision 85). |
| That Sheet | Change one goal, and the others stay as they are. Give every goal a part. Or put away more. Or leave them, and go one after another. |
| InfoTip, future cost | Prices rise about 6% a year, so ₹100 of things today costs about ₹179 in ten years. For education, `feesNote()` follows: official education costs rose about as fast as all prices. |
| InfoTip, monthly amount | Assumes shares grow 11% a year, bonds 7% and gold 8%. Real returns will differ, and some years will be negative. |
| No shares in the split | You need this money soon, so none of it goes into shares: they can fall by a third and take years to recover. |
| Under the split, when more than half is in bonds or cash | **Why not a fixed deposit?** (closed), a comparison with a bond fund. All its words are in `lib/deposits.ts`. |
| Remove | Remove "Home down payment"? **Remove goal** / **Keep it** |
| How this works | Three short parts: *Where the numbers come from*, *Direct or regular plans*, *What isn't included* (tax and fund costs). |

Rates and percentages in copy are filled from `INFLATION`, `RATES` and `BAD_POINTS`, never typed in. What a bad stretch is, and how thin the evidence is for that length, is always `badMeans()`.

## Accessibility

- Goal list: buttons with `aria-expanded` on phones; on desktop, `aria-current` on the chosen one, and focus stays in the list.
- Sliders always have a number field beside them, sharing one label and value.
- The live region says "₹22,500 a month" half a second after typing stops.
- The split bar is decorative (`aria-hidden`); the list under it carries the figures.

## Dropped from the classic page

| Dropped | Why |
|---|---|
| Every goal fully open | Three goals took 3,866px on a phone and 1,063 words |
| Intro, "How the numbers are worked out" and "Before you start a SIP" as open cards | Needed once; now under How this works |
| Seven "+ add" chips above the goals | One button, with the choices in a Sheet |
| Fund lists inside each card | A Sheet per part keeps the goal in view |
| Red and green for the budget | Not a gain or loss |

## Acceptance

- [ ] With no goals, a first-time visitor adds one and sees a monthly amount in two taps, with no typing.
- [ ] With three goals on a 375px phone, all three names and amounts show without scrolling.
- [ ] Every figure matches `plan()` for the same goal and risk.
- [ ] Goals saved in the classic look appear unchanged, and the other way round.
- [ ] Each fund shows why it passes and what would remove it.
- [ ] The page works with the API down, apart from funds and SIP history.
- [ ] A followed goal keeps its plan and updates after a change in the classic look.
- [ ] A followed goal's gap is always the two causes added together.
- [ ] No text under 12px; every control at least 44px on phones.
