# Stocks: fits my profile (`/premium`)

**Question:** "Which companies suit someone like me, and why?"
**Primary action:** open a company.
**Lives in:** Explore › Stocks, as the second half of the switch with "Find by numbers". The address stays `/premium`; the word "premium" and the PRO tag go.

## Content order

1. **Your profile in one line**, with Change.
2. **What we check**, as chips.
3. **Companies that pass**, each with its reasons and what would remove it.
4. **How this works** (closed).

## Wireframe: phone

```
Stocks
( Find by numbers | Fits my profile )
Balanced · 3+ years · ₹1,00,000 · any sector
Change

10 companies pass
(Large or mid) (Score 55+) (Debt ≤ 1)
(No pledges) (No red flags)       (i)

┌──────────────────────────────────┐
│ Company name               Score │
│ IT · Large · ₹1,115          72  │
│ ✓ Return on equity 32%           │
│ ✓ Almost no debt                 │
│ ₹10,000 buys 8 shares            │
│ What would remove it ▸           │
├──────────────────────────────────┤
│ …                                │
└──────────────────────────────────┘
These pass our checks. They aren't
recommendations.
How this works                     ▸
```

## Wireframe: desktop

```
Stocks   ( Find by numbers | Fits my profile )
Balanced · 3+ years · ₹1,00,000 · any sector  Change
10 companies pass   (Large or mid)(Score 55+)(Debt ≤ 1)(No pledges)(No red flags)
Company          Why it passes                          Size   Score  ₹10,000 buys
Name · IT        Return on equity 32% · Almost no debt  Large   72     8 shares     ▸
  Would drop out if its score falls below 55 (now 72)
```

## Blocks

| Block | Data and functions | Components |
|---|---|---|
| Profile line | `useProfile`, `defaultProfile`, `HORIZONS`, `RULES[risk].label` | text, Sheet with the `/profile` form |
| Checks | `RULES[risk]`: `minCap`, `minScore`, `maxDe`, `noPledges` | Badge (not removable: they come from the profile) |
| Companies | `queries(p)` → `api.screen`, `pick(results, p, limit)` | StockRow with reasons, Table on desktop |
| Buys how many | `sizing(p)`, `match.shares` | text |
| What would remove it | `match.removal` (nearest first) | Disclosure |
| Notes | `notes(p)` | Card above the list |

**Who may be listed** is decision 94: `LIST_RULES` has it in words. An index-fund card follows the list, and each row says what could go wrong.

**The order is by score today (in steps of five, then size), so rows show no rank number** and the title says "pass", not "top". Lenders' debt note: "Debt isn't checked for banks and lenders: borrowing is their business."

**"Change these checks"** in How this works opens `/screener` with the same rules through `profileFilters`, for people who want to adjust them.

**Sizes** are `sizeOf` in `lib/screens.ts`: large from ₹1 lakh crore, mid-sized from ₹30,000 crore, small below that. The first list is titled by the sizes in it.

## States

- **No profile saved:** don't show a list built for a made-up person. *"Which companies suit you?"* "Answer three questions and we'll show the companies that pass checks for someone like you." **Answer three questions** opens the profile Sheet; **See an example** shows today's sample list, headed "Example: balanced, 3+ years, ₹1,00,000".
- **Loading:** six row skeletons, "Checking about 2,700 companies…" (count from `/health` or left out).
- **Fewer than the profile spreads over:** "Only 6 of the 10 companies you'd spread across pass today. The rest can wait in an index fund." **See index funds** → `/funds?category=Index+Fund+(Equity)`.
- **None:** "Nothing passes every check today. That happens. Try more sectors, or look at index funds."
- **Small amount** (`notes`, under ₹50,000): this card comes first, with **See index funds** as its button, and the list below it.
- **Short horizon** (3 months): the note leads and the list starts closed: "Show companies anyway".
- **One share costs too much:** "One share costs ₹12,400, more than ₹10,000."
- **Error:** "We couldn't check the companies." **Try again**
- **Long:** names wrap to two lines; three reasons at most.

## Copy

| Where | Text |
|---|---|
| `h1` | Stocks |
| Heading | 10 companies pass |
| Under the list | These pass our checks. They aren't recommendations. |
| Score InfoTip | same as on `/screener` |
| Removal | Would drop out if its score falls below 55 (now 72), or if … |
| How this works | *What we check* (from `RULES[risk].desc`), *Why the list changes* ("Scores update every evening"), *How the list is put together* (`LIST_RULES`) |
| After opening one | the stock page offers **Practise buying** with the share count filled in |

## Accessibility

- Each row has one link, the company name. "What would remove it" is a separate button after it.
- Reasons are a list. The tick is decorative; "Passes because" is read first.
- "10 companies pass" is announced after a profile change, and focus returns to **Change**.

## Dropped from the classic page

| Dropped | Why |
|---|---|
| "Niche Stocks", PRO, ★ | Not niche and not paid |
| The banner card | One line does its job |
| Score as a green badge with "Strong" on every card | Every stock here passes, so it says nothing new; green means gain |
| P/E alone at the foot of a card | A figure without its range; it's on the stock page |
| The results for a sample profile shown as if they were yours | Misleading |

## Acceptance

- [ ] Every company shows at least one reason and what would remove it.
- [ ] The list equals `pick()` for the same profile.
- [ ] With no profile, nothing looks personal until the questions are answered.
- [ ] Under ₹50,000, the index-fund note comes before any company.
- [ ] The words "top", "best", "recommended" and "premium" appear nowhere on the page.
- [ ] `/premium` opens this page from old links.
