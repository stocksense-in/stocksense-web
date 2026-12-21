# A goal (`/goals`)

**Question:** "What will my goal cost, and how much do I need to put in each month?"
**Primary action:** **Add a goal** when there are none; otherwise open a goal.
**Lives in:** Plan › A goal

## Content order

1. **Total a month** for all goals, against what you can invest. One line.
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
│ If returns are 2% lower:         │
│ ₹24,600 a month                  │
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
│ Emergency fund   ₹20,400   │ │ If returns are 2% lower: ₹24,600          │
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
| Total and budget | `useGoals()`, sum of `plan(g, risk).sip`, `state.monthlyBudget` | Stat, NumberInput in a Sheet |
| Over budget | total above budget → Sheet with the order to fund goals in | Badge, Sheet |
| Goal cards | `state.goals`, `plan()` | Card |
| Add a goal | `KINDS`, `addGoal`, `MAX_GOALS` | Sheet with seven choices, Button |
| Inputs | `updateGoal` | NumberInput (Indian commas, amount in words), Slider + NumberInput for years |
| Result | `plan().cost`, `.sip`, `.sipIfLower`, `INFLATION`, `LOWER_BY` | Stat, InfoTip |
| Split | `plan().mix`, `categories(years, risk, kind)` | Meter (stacked), list |
| Funds in a part | `loadFunds(FUND_QUERIES[kind])`, `pickFunds`, `dropOut`, `nextInLine`, `rule` | Sheet with FundRow |
| Direct stocks | `plan().directStocks` | one line linking to `/premium` |
| Risk | `useProfile()`, `RISKS` | the shared profile line and Sheet |
| SIP history | `api.sipHistory` via `SipHistory`, `summary()`, `bins()` | Segmented control, histogram, Stat |

**Funds Sheet.** Opened from Shares, Bonds or Gold. For each kind: its one-line reason (`category.why`), then up to three `FundRow`s: name, why it passes. **What would remove it** opens under each. Footer: "How we choose" (`rule(q)`).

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
| Budget unset | How much can you invest a month? **Add** |
| Over budget | More than you can invest. **See what to do first** |
| That Sheet | 1. Fill the emergency fund. 2. Then the goal you need soonest. 3. For later goals, move the date, lower the target, or raise the amount 10% a year as you earn more. |
| InfoTip, future cost | Prices rise about 6% a year, so ₹100 of things today costs about ₹179 in ten years. |
| InfoTip, monthly amount | Assumes shares grow 11% a year, bonds 7% and gold 8%. Real returns will differ, and some years will be negative. |
| No shares in the split | You need this money soon, so none of it goes into shares: they can fall by a third and take years to recover. |
| Remove | Remove "Home down payment"? **Remove goal** / **Keep it** |
| How this works | Three short parts: *Where the numbers come from*, *Direct or regular plans*, *What isn't included* (tax and fund costs). |

Rates and percentages in copy are filled from `INFLATION`, `RATES` and `LOWER_BY`, never typed in.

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
- [ ] No text under 13px; every control at least 44px on phones.
