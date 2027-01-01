# Money to invest (`/invest`)

**Question:** "I have ₹X. What should I do with it?"
**Primary action:** **See my plan**, then **Save this plan**, then **Practise this plan**.
**Lives in:** Plan › My money. This is the page Plan opens on, so it is most people's first real result.

## Content order

1. **Five short questions**, one at a time on phones, all visible on desktop.
2. **The plan in one sentence**, then its parts in rupees.
3. **What it could grow to**, main and lower case together.
4. **What to do next**, five steps outside StockSense.
5. **How this works** (closed).

The questions: how much (once or monthly) · when you might need it · how you'd feel about a fall · six months of expenses set aside? · any credit card or personal loan debt?

## Wireframe: phone

```
QUESTIONS                              PLAN
An amount                              An amount
Step 1 of 5  ●○○○○                     ₹1,00,000 once · 7 years · Balanced
                                       Change answers
How much do you have?                  ┌──────────────────────────────┐
( One time | Every month )             │ Put ₹60,000 aside for        │
[ ₹ 1,00,000 ]                         │ emergencies first, and       │
  1 lakh                               │ invest ₹40,000.              │
(₹25,000)(₹1 lakh)(₹5 lakh)            └──────────────────────────────┘
                                       ▓▓▓▓▓▓▓▓▓▓▓▓▒▒▒▒░░░░
                                       Emergency fund     ₹60,000   ▸
                                        Liquid fund
                                       Shares             ₹22,000   ▸
                                        3 kinds of fund
                                       Bonds              ₹14,000   ▸
                                       Gold                ₹4,000   ▸

                                       In 7 years this could be
                                       ₹1,50,000 to ₹1,70,000 (i)
                                       Not a promise: it can also fall.

                                       What to do next               ▸
                                       How this works                ▸
══════ [ Next ] ═══════                ══════ [ Save this plan ] ══════
```

## Wireframe: desktop

```
An amount
┌─ Your answers (4/12) ──────┐ ┌─ Your plan for ₹1,00,000 (8/12) ──────────┐
│ How much                   │ │ Put ₹60,000 aside for emergencies first,   │
│ ( One time | Every month ) │ │ and invest ₹40,000.                        │
│ [₹1,00,000] 1 lakh         │ │ ▓▓▓▓▓▓▓▓▓▓▓▓▒▒▒▒░░░░                       │
│ When you might need it     │ │ Emergency fund  60%  ₹60,000  Liquid fund ▸│
│ ●──────  7 years           │ │ Shares          22%  ₹22,000  3 kinds     ▸│
│ If shares fell by a third  │ │ Bonds           14%  ₹14,000              ▸│
│ ( Sell | Wait | Add more ) │ │ Gold             4%   ₹4,000              ▸│
│ 6 months' expenses saved?  │ ├────────────────────────────────────────────┤
│ ( Yes | Not yet )          │ │ In 7 years: ₹1,50,000 to ₹1,70,000 (i)     │
│ Card or personal loan?     │ │ [ Save this plan ]   What to do next ▸     │
│ ( Yes | No )               │ └────────────────────────────────────────────┘
└────────────────────────────┘ How this works ▸
```

On desktop the plan updates as answers change; there is no "See my plan" button. Answers stay in view while the plan scrolls.

## Blocks

| Block | Data and functions | Components |
|---|---|---|
| Amount and mode | `Mode`, presets, `parseAmount` and `inWords` (foundation's `lib/inr.ts`) | Segmented control, NumberInput, Buttons |
| Years | `yearsFor(profile.horizon)` as the start; 1–40 | Slider with NumberInput |
| Risk | `RISKS`, saved through `useProfile()` | Segmented control |
| Emergency fund | the emergency goal from `useGoals()`; `EMERGENCY_MONTHS` | Segmented control, two NumberInputs if "Not yet" |
| Plan sentence and parts | `mix`, `categories`, `directShare`, `allocate`, `effectiveMix` | Meter (stacked), Card rows |
| "Why not a fixed deposit?", closed, when more than half is in bonds or cash | `lib/deposits.ts` (all its words) | Disclosure, Table |
| A part, opened | `loadFunds`, `pickFunds`, `choose`, `rule` | Sheet with FundRow |
| Direct stocks, opened | `queries`, `pick`, `sizing`, `stockRhythm`, `charges`, `practiceHref` | Sheet with StockRow |
| Growth | `futureValue` with `mixRate(all)` and `mixRate(all, LOWER_BY)` | Stat, InfoTip |
| Why the split moved | `splitMoney` (decisions 68 and 79), `aimGap` | InfoTip on the bar |

**Risk asked as behaviour.** "If shares fell by a third, you would: sell to stop the loss · wait it out · add more." maps to conservative · moderate · aggressive. People can answer this; "moderate" they can't.
The profile keeps the three existing values.

**A part, opened.** The fund `choose()` picks comes first with "Passes because…", its minimum, and a **Compare with others that pass** link. Funds whose minimum (AMFI's, one-time) is more than the part are left out and counted (`picksFor`). When none that passes takes so little, those asking for the least are shown with `minimumNote`, here and in the list on the page.
Merged parts say "Includes your small-cap share: too little for a fund of its own."

**Direct stocks** sit in their own row, last: "Shares you pick yourself, ₹X · optional". Under the parts, "pick companies, or not?" puts that money in the index fund with one press (`withoutCompanies`), and the Sheet has the same button. Each company says what could go wrong (`badTimes`) and what asks for a closer look (`lookCloser`); companies they own or whose one share costs more than its part are left out and named (`PassedOver`). Decision 94.

**Save this plan** stores it as a goal through `addGoal` and `updateGoal` (kind `wealth`, the years, and the amount as saved), then opens `/goals` on it.
Under the amount, `MoneyHint` says when it isn't what they said elsewhere, or when goals ask for it already, with a button for each way out (decision 86). A one-time plan sets `saved` to the invested part; a monthly plan sets `monthlyBudget` if it is empty. **Decided:** `target` is the plan's main growth figure in today's rupees (divide by `(1 + INFLATION) ** years`, since `Goal.target` is in today's rupees). Show it before saving, in a field that can be changed: "Aim for ₹X in today's money".
Someone who already has goals is asked first whether this money is for one of them. **Yes** saves nothing and opens that goal; **No, it's separate money** adds a goal. An emergency fund that is already there is shown as it is now and as it will be.
If that confuses people in testing, drop saving and make **What to do next** the primary action.

**Practise this plan** (beside Save) opens one Sheet: every fund and share with its amount, units or shares, price and charges, then what stays in cash and why.
One press places them all with virtual money, or none if one can't be placed. The lines are made by `reviewPlan` in `lib/practicePlan.ts` and add up to the plan's amount to the paisa.
- **Larger than the practice cash:** practise it at the size of the cash, in the same proportions and the same funds, or in a new practice portfolio of the plan's size (a year of it, for a monthly plan). A portfolio that exists is cleared only after a second screen that says what goes.
- **Didn't load:** that part's money stays in cash and says so, with **Try again**. With nothing loaded, nothing can be placed.
- **Shares** are bought without a safety sale: a plan for years sits through falls. In a monthly plan they are saved up until there is enough for one company.
- **Monthly** places the first month only. There is no automatic practice SIP: the API has one NAV a week, so a due date's own NAV isn't known.

## States

- **Saved:** the page stays on the plan and says so, with **Practise this plan** as the one main button and a link to the goal. Changing an answer makes it a new, unsaved plan.
- **First visit:** question 1 with ₹1,00,000 filled in, so **Next** always works. Choice questions move on when answered. No empty plan is ever shown.
- **Returning:** the profile is saved, so open on the plan with "Change answers".
- **Loading:** the split needs no network, so it shows at once. Fund rows in a Sheet: skeletons.
- **Error:** in the Sheet: "We couldn't load the funds. Your plan doesn't depend on them." **Try again**.
- **Emergency question unanswered** (desktop): the plan shows with a line above it, "Answer the emergency question: it changes this plan."
- **Owes costly debt:** the first row becomes "Pay off your card or loan first", and the plan is titled "After that".
- **Everything goes to the emergency fund:** "All of this goes to your emergency fund for now. That's the right first step." The growth block hides. Monthly mode adds when it will be full (`emergencyMonths`).
- **Emergency fund not full:** under the sentence, `FirstMark`: "First mark: one month of expenses, ₹20,000", six cells, when it is reached at this amount, what it covers, and that the fund goes on to six months. Then when all six are there, and past five years what raising the amount by 10% a year does. Never says that one month is enough (decision 85).
- **No stock passes:** "Nothing passes every check today. Leave this part in the index fund."
- **Small amount** (parts merged down to one or two): say why in one line, with the amount from which every part stands alone.

## Copy

| Where | Text |
|---|---|
| `h1` | Money to invest |
| Q1 | How much do you have? |
| Q2 | When might you need it? — hint under 3 years: "Too soon for shares. They can fall by a third and take years to recover." |
| Q3 | If shares fell by a third, what would you do? |
| Q4 | Do you have six months of expenses you could reach in a day? |
| Q5 | Do you owe anything on a credit card or personal loan? |
| Debt | Clear this first. Cards often charge 36–42% a year; no investment reliably earns that. |
| Growth InfoTip | The higher figure assumes shares grow 11% a year, bonds 7% and gold 8%. The lower one is a bad stretch: `badMeans(years)`, decision 57. Before tax. |
| Funds Sheet title | Funds that pass the checks |
| Under it | Same checks for everyone. Not a recommendation. |
| Next steps | 1. Finish KYC once, with your PAN and bank account. 2. Choose the **direct** plan of each fund: same fund, lower cost. 3. (monthly) Set the SIP for just after payday / (once) If a fall would worry you, spread it over 6–12 months. 4. Practise the whole plan first. 5. Look again once a year. |

## Accessibility

- Phone steps are one form. Each step moves focus to its heading and announces "Step 2 of 5". **Back** is always there and keeps answers.
- Yes/no and risk choices are radio groups with the question as their label.
- On desktop the live region reads the plan sentence only, half a second after the last change.
- The growth range is text, not only a chart.

## Dropped from the classic page

| Dropped | Why |
|---|---|
| The 65-word introduction | The first question explains itself |
| All four numbered cards before the plan on phones | The result started far below them |
| Fund, reason, minimum, alternatives and rule under every part | One tap away; the parts and rupees are the answer |
| A single large growth figure with the lower case in small print | The range is the honest headline |
| "Conservative, Moderate, Aggressive" as the question | Asked as behaviour |

## Acceptance

- [ ] From `/invest` to a plan in five taps on a phone: Next, Next, then one tap on each choice question.
- [ ] The same inputs give the same parts and rupees as the classic page.
- [ ] Emergency fund and costly debt always come before investments, and the sentence says so.
- [ ] The lower growth figure is as large as the higher one.
- [ ] Risk set here shows on `/profile` and `/goals`.
- [ ] With the API down, the full split still shows.
- [ ] No fund or stock appears without its reason.
