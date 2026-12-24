# Stocks: find by numbers (`/screener`)

**Question:** "Which companies are like the one I'm looking for?"
**Primary action:** pick an idea, then open a company.
**Lives in:** Explore › Stocks. Explore opens here.

## Content order

1. **Search a company** for people who already have a name in mind.
2. **Start from an idea:** the ready-made screens and "Fits my profile".
3. **What's applied:** the filters as chips, and how many companies pass.
4. **Results.**
5. **Filters** in a Sheet (phone) or side panel (desktop).
6. **My screens** (saved), when there are any.

Before an idea or filter is chosen, show the ideas and the largest companies (`sort=market_cap`), titled "Largest companies". Never an unfiltered list by score: it reads as a tip sheet.

## Wireframe: phone

```
Stocks
( Find by numbers | Fits my profile )
[ Search a company              ]

Start from an idea
┌────────────────┐┌────────────────┐
│ Good returns,  ││ Lower price for│
│ little debt    ││ its profits    │
└────────────────┘└────────────────┘
┌────────────────┐┌────────────────┐
│ Healthy across ││ Large          │
│ all six numbers││ companies      │
└────────────────┘└────────────────┘
 More ideas ▸      My screens (2) ▸

86 companies                  Sort ▾
(ROE 18%+ ✕)(Debt under 0.5 ✕)
(No red flags ✕)     Clear all
┌──────────────────────────────────┐
│ Infosys                    Score │
│ IT · Large · ₹1,115         72   │
│ ROE 31.9% · Debt 0.09            │
├──────────────────────────────────┤
│ …                                │
└──────────────────────────────────┘
 1–25 of 86                    ‹  ›
═════════ [ Filters (3) ] ══════════
```

A row shows the figures the screen filters on, so people see why each company is there.

## Wireframe: desktop

```
Stocks   ( Find by numbers | Fits my profile )      [ Search a company ]
Start from an idea:  [Good returns, little debt] [Lower price…] [Healthy…] [Large] More ▾
┌─ Filters (3/12) ─────┐ ┌─ 86 companies (9/12) ───────────  Sort ▾  Save  Share ┐
│ Sector       [All ▾] │ │ (ROE 18%+ ✕) (Debt under 0.5 ✕) (No red flags ✕)     │
│ Size   (L | M | S)   │ │ Company          Score  Size     P/E   ROE   Debt     │
│ Score at least  [  ] │ │ Infosys · IT      72    Large   14.3  31.9%  0.09     │
│ P/E at most     [  ] │ │ …                                                     │
│ ROE at least    [18] │ │                                                       │
│ Debt at most   [0.5] │ └───────────────────────────────────────────────────────┘
│ ▸ Ownership          │
│ ▸ Warnings           │
└──────────────────────┘
```

## Blocks

| Block | Data and functions | Components |
|---|---|---|
| Company search | `api.search` | Input with results |
| Ideas | the five `PRESETS` (move from the component to `lib/screens.ts`), `profileFilters` | Card buttons |
| Chips and count | `fromQuery`, `EMPTY`, `ScreenPage.total` | Badge with remove |
| Results | `api.screen`, `toQuery`, `SORTS`, page size 25 | StockRow (phone), Table (desktop) |
| Filters | `Filters`, `api.sectors` | Sheet, NumberInput, Segmented control, switches |
| My screens | `useScreens` (`add`, `rename`, `remove`), `MAX_SCREENS`, `MAX_NAME` | list with a menu, Dialog to name |
| Share | the address | icon Button, toast |

**Filters apply as they change** on desktop. In the phone Sheet, the button counts first: **Show 86 companies**, from a `page_size: 1` request. No "Run screener".

**Every numeric filter shows a typical value** for the chosen sector: "P/E at most [ ] · typical in IT: 15–43", from `api.learn(sector)` metrics' `peers.typical_range`. This is what turns the form into teaching.

**Groups:** *The basics* (sector, size, score, P/E, ROE, debt) open; *Ownership* (insiders buying, funds buying) and *Warnings* (no red flags, no pledges, pledges rising) closed with a count. Each switch has its explanation as visible text, not a `title`.

**Safety by default.** Ideas apply `red_flags: 'none'` as a visible chip that can be removed, and the two that look for value or insider buying also start with large companies. **Decided:** large only, because `cap` takes one size at a time and no API change is needed: on 22 December that gave 15 and 9 companies. The idea's line says "large companies", and the size is a chip that can be removed or changed.
Old shared links are untouched: they run exactly the filters in the address.

## States

- **Loading:** eight row skeletons; on a change, old rows dim and the count shows "Counting…".
- **No matches:** "No company passes all of these. The one doing most of the work may be **ROE 25%+**." with one-tap removal of each chip. **Clear all**. (Don't work out which filter it is in the first version: list the chips and say "Try removing one".)
- **Error:** "We couldn't load the companies. Your filters are kept." **Try again**
- **Missing figure:** dash with "Not reported". Note under the chips when a numeric filter is on: "Companies that don't report this figure are left out."
- **No profile:** the "Fits my profile" switch leads to `/premium`, which explains itself. No disabled buttons.
- **Saved limit:** "You've saved 20 screens, the most we keep. Delete one to save another."
- **Long:** company names wrap to two lines; chips wrap to two rows, then "+2 more".

## Copy

| Today | New | Line under it |
|---|---|---|
| Quality | Good returns, little debt | ROE 18% or more, debt under half of equity |
| Value | Lower price for its profits | P/E 15 or less, ROE 12% or more. Cheap can be cheap for a reason |
| Strong fundamentals | Healthy across all six numbers | Score 65 or more |
| Large caps | Large companies | Worth over ₹1 lakh crore |
| Insiders buying | Owners buying their own shares | Promoters and directors bought more than they sold |

| Where | Text |
|---|---|
| `h1` | Stocks |
| Before anything is chosen | Largest companies |
| Under results | A list to read from, not to buy from. |
| Score InfoTip | Six numbers from the company's filings, mostly compared with similar companies. It describes the business today, not where the price will go. |
| Not under extra watch | Leave out shares NSE has on a watch list, trades for delivery only or has suspended. They carry a small tag otherwise (`lib/extraWatch.ts`) |
| Red flags | Leave out companies that reported a default, a forensic audit, an auditor resigning or similar in the past year |
| Pledges rising | Promoters used more of their shares as loan security this year. Worth asking why. |
| Save | Name this screen |

## Accessibility

- Rows contain a link to `/analysis?s=…`. Table headers are buttons with `aria-sort`.
- Chips are buttons: "Remove filter: ROE 18% or more". Removing one moves focus to the next chip, or to the count.
- "86 companies" is a polite live region.
- The filter Sheet keeps focus inside, and its button always states the result.
- Rename and delete live in a menu with words, not ✎ and ×.

## Dropped from the classic page

| Dropped | Why |
|---|---|
| The full filter form above the results | Results started more than a full screen down on a phone |
| Run screener | Results follow the filters |
| "Today" column | A day's move says nothing about the company; it stays on the stock page |
| The naming box always on screen | A Dialog when you press Save |
| Gold tickers and `#` | Decoration; the ticker moves into the row's second line on desktop |
| "Filter universe · NSE" | Jargon |

## Acceptance

- [ ] On a 375px phone the first result is visible within one screen after choosing an idea.
- [ ] Every link made by the classic screener gives the same companies in the same order.
- [ ] Each filter shows its explanation without hovering; the six basic ones show a typical value when a sector is chosen.
- [ ] Each row shows the figures that were filtered on.
- [ ] Screens saved in the classic look appear, open, rename and delete.
- [ ] No sideways scrolling at 320px.
