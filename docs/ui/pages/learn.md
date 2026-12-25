# Metrics (`/learn`)

**Question:** "What does this number mean, and what's normal?"
**Primary action:** choose a sector, then open a metric.
**Lives in:** Learn › Metrics. Every metric InfoTip elsewhere links here: `/learn#roe`.

## Content order

1. **The six questions**, one line each.
2. **Sector**, which changes every range.
3. **A metric, opened:** what it means → what's normal here → how we score it → watch for → try it on a company.
4. How a company's stage changes things; how the score is made (closed).

## Wireframe: phone

```
Metrics
Six numbers tell you most of what
matters about a company.

What's normal in  [ IT services  ▾ ]

┌──────────────────────────────────┐
│ How much do you pay for profits? │
│ P/E · most are 15–43           ▸ │
├──────────────────────────────────┤
│ How well does it use its money?  │
│ ROE · most are 5–20%           ▾ │
│                                  │
│ The profit it makes in a year on │
│ each ₹100 its owners have in it. │
│                                  │
│ Most IT companies                │
│      5 ▓▓▓▓▓▓▓▓▓ 20%             │
│ The middle one: 12%              │
│                                  │
│ Our score also asks: is it high  │
│ for any company? 35% or more is. │
│                                  │
│ Watch for                      ▸ │
│ Try it: Infosys 31.9%          ▸ │
├──────────────────────────────────┤
│ How much has it borrowed?        │
│ Debt to equity · most are 0–0.4▸ │
└──────────────────────────────────┘
How the score is made             ▸
```

## Wireframe: desktop

```
Metrics                                   What's normal in [ IT services ▾ ]
┌ Six questions (4/12) ──────┐ ┌ How well does it use its money? (8/12) ─────┐
│ How much do you pay …      │ │ ROE: the profit it makes in a year on each  │
│▌How well does it use …     │ │ ₹100 its owners have in it.                 │
│ How much has it borrowed?  │ │ Most IT companies  5 ▓▓▓▓▓▓ 20%  middle 12% │
│ How much of each sale …    │ │ Watch for · Common traps                    │
│ Do its owners hold shares? │ │ Try it on: Infosys 31.9% · TCS … · HCL …    │
│ Is it growing?             │ │                                             │
└────────────────────────────┘ └─────────────────────────────────────────────┘
```

The middle value is an example; ranges are today's from the API.

## Blocks

| Block | Data and functions | Components |
|---|---|---|
| Sector | `api.sectors()`; `?sector=` in the address | select |
| Metrics | `api.learn(sector)`: `label`, `measures`, `peers.typical_range`, `.median`, `.peers`, `higher_is_better`, `healthy_range`, `watch_for`, `weight` | Disclosure list, Meter |
| Why and traps | `METRIC_CONTENT[metric].why`, `.risks` | text, list |
| Try it | `api.screen({ sector, sort: 'market_cap', page_size: 3 })`: the open metric's figure for each | StockRow |
| Valuation today | `market_note` | one line under P/E only |
| Stages | `stages` | closed section |

**Two ranges, explained.** Today a metric shows "typical in IT: 5–20%" and "weak: below 20%" side by side, so an ordinary IT company looks weak. Both are right: one compares with similar companies (70% of the score), the other with a fixed scale for all (30%).
The new page **leads with similar companies** and puts the fixed scale in a sentence: "Our score also asks…". The labels Strong, Fair and Weak appear only under How the score is made.
**Decided:** the scoring stays as it is; only the explanation changes. Whether the fixed scale's cut-offs should sit this far above what is typical in a sector is a scoring question for the owner: changing them would move every company's score.

**The questions** are new text in `lib/metricContent.ts` as `question`, with a test that all six have one:
P/E "How much do you pay for profits?" · ROE "How well does it use its money?" · debt "How much has it borrowed?" · margin "How much of each sale does it keep?" · promoter "Do its owners hold a big share?" · growth "Is it growing?"

**Address:** `/learn?sector=it#roe` opens that metric.

## A page for each number

`/learn/pe-ratio`, `/learn/return-on-equity`, `/learn/debt-to-equity`, `/learn/net-profit-margin`, `/learn/promoter-holding`, `/learn/revenue-growth` (decision 72). `/learn` compares the six within one sector; these explain one, for somebody who asked a search engine.

Order: what it is and what is good, in the brass card → the sum in small numbers → what is usual, in the whole market and by kind of business → when it misleads → what to read beside it. Beside them: where it is on a company's page, a lesson, and the other five.

- **Words:** `lib/metricPages.ts`. **Figures:** `GET /learn/metrics/{metric}`, written into the page by the server. Not the P/E's: it moves with prices, so the browser asks for it and says which day's prices it is from.
- **No figures:** a skeleton, then "We couldn't load what is usual. The explanation is all here." with **Try again**. Without JavaScript the P/E's page says why its figures are missing.
- **Another address** (`/learn/roe`): "We don't have a page on that number", the six, and status 404.
- The fixed cut-offs (below) aren't on these pages.

## States

- **First visit:** "All companies", nothing open on phones, the first metric open on desktop.
- **Loading:** questions and meanings ship with the page; only ranges are skeletons.
- **Error:** "We couldn't load today's ranges. The explanations are all here." **Try again**
- **No range for a sector** (too few companies): "Too few companies to say what's normal. Showing all companies."
- **Banks and lenders, debt:** "Borrowing is a lender's business, so this number isn't compared the usual way."
- **Long:** the sector list has a search when opened on phones.

## Copy

| Where | Text |
|---|---|
| `h1` | Metrics |
| Lead | Six numbers tell you most of what matters about a company. |
| Under the sector | None means much alone. Compare a company with others like it. |
| Range label | Most IT companies |
| How the score is made | Each number is scored out of 100, then combined. 70% is how it compares with similar companies; 30% is a fixed scale for all. A high score describes healthy figures, not a rising price. |

## Accessibility

- Metrics are `h2`s with buttons that carry `aria-expanded`; the classic cards wrap everything in one clickable `div`.
- An address with `#roe` opens the metric and moves focus to it.
- Meters read "Most are between 5 and 20 percent; the middle company is 12 percent".
- Changing the sector announces "Ranges for IT services".

## Dropped from the classic page

| Dropped | Why |
|---|---|
| Six dense cards all showing every field | 760 words at once; one question at a time |
| Strong, Fair and Weak cut-offs beside the typical range | They disagree without explanation |
| "10% of score" on each card | Interesting later; now under How the score is made |
| Valuation note as an alert | It concerns P/E only |
| Two closing cards and a boxed disclosure | Moved or replaced by the footer line |

## Acceptance

- [ ] Every metric can be understood from its question, one-line meaning and range, with nothing else open.
- [ ] `/learn?sector=…#…` links from InfoTips open the right metric and sector.
- [ ] The typical range and the fixed scale never appear side by side without the explaining sentence.
- [ ] Ranges equal the API's for each sector.
- [ ] Explanations show when the API is down.
