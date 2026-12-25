# Landing (`/`)

**Question:** "What is this, is it for me, and is it selling something?"
**Primary action:** **Start learning** (lesson 1).
**Lives:** outside the app shell. A returning visitor with anything saved sees **Open StockSense** (`/dashboard`) as the main button instead.

## Content order

1. What it is, one button that opens lesson 1, and four questions people arrive with, each a link to the page that answers it: money to invest, something to save for, a tip, shares already owned (decision 63).
2. **Try it here:** one real company figure explained, live.
3. Three things you can do.
4. How we're different: what we don't do.
5. Start again, then the footer.

## Wireframe: phone

```
StockSense                      Menu
Learn to invest,
one clear step at a time.
Shares and mutual funds for people
in India who are just starting.

[ Start learning           ]
The first lesson takes 4 minutes.
Or start from where you are
I have some money to invest      ›
I'm saving for something         ›
Someone sent me a tip            ›
I already own shares or funds    ›

See how it works
┌──────────────────────────────────┐
│ [ Infosys            ▾ ]         │
│ P/E 14.3                         │
│ You pay ₹14.30 for each ₹1 of    │
│ yearly profit.                   │
│ similar companies  15 ───── 43   │
│                  ●               │
│ A little below most IT companies.│
│ See all six numbers ▸            │
└──────────────────────────────────┘

What you can do
 Learn the basics      40 minutes  ▸
 Plan a goal           2 minutes   ▸
 Practise with ₹1,00,000 of
 virtual money                     ▸

What we don't do
 Tell you what to buy. Take
 commission. Ask for your bank
 details.

[ Start learning ]
Footer: not investment advice · where
the data comes from · classic look
```

## Wireframe: desktop

```
StockSense        Learn  Plan  Explore  Portfolio            [ Start learning ]
┌ Learn to invest, one clear step… (6/12) ┐ ┌ See how it works (6/12) ───────┐
│ Shares and mutual funds for people …    │ │ [ Infosys ▾ ]  P/E 14.3        │
│ [ Start learning ] [ I have money … ]   │ │ 15 ──────────── 43             │
│ Free. No account. No tips.              │ │ A little below most IT …       │
└─────────────────────────────────────────┘ └────────────────────────────────┘
[ Learn the basics ]  [ Plan a goal ]  [ Practise with virtual money ]
What we don't do …                                        [ Start learning ]
```

## Blocks

| Block | Data and functions | Components |
|---|---|---|
| Buttons | `Link` to `/course`, `/invest`, `/dashboard`; "returning" from the saved stores, as `JourneyCard` does | Button |
| Live example | `api.stock(symbol)` for three fixed large companies in different sectors; `api.learn(sector)` for the typical range; `position` and `bandOf` (foundation's `lib/viz.ts`) | Segmented control or select, Stat, Meter |
| What you can do | course minutes from `LESSONS` | Card links |
| Page title and description | `ROUTES['/']` in `lib/seo.ts` | – |

The example's sentence is a template: figure, meaning, position. It never says cheap, expensive or good.

## States

- **Loading:** the headline and buttons render on the server. The example shows a skeleton the size of the card.
- **Error or offline:** the example falls back to a drawn one marked "Example figures". No error on the first page anyone sees.
- **Returning:** "Welcome back." plus the next step from `next(steps(…))`.
- **Old link into the app:** unaffected; only `/` changes.

## Copy

| Where | Text |
|---|---|
| `h1` | Learn to invest, one clear step at a time. |
| Lead | Shares and mutual funds for people in India who are just starting. |
| Buttons | Start learning · I have money to invest |
| Promise | Free. No account. No tips. |
| What we don't do | Tell you what to buy. Take commission. Ask for your bank details. |
| Footer | the shared line, plus "Prices from NSE, company figures from filings, fund prices from AMFI." |

## Accessibility

- One `h1`, a skip link, real links for navigation. No custom cursor, typewriter or moving background.
- The example works by keyboard; changing the company announces the new sentence.
- The headline is text, never an image.

## Dropped from the classic page

| Dropped | Why |
|---|---|
| "India's Geopolitical Intelligence Platform" and "The Market Moves on Intelligence, not Luck" | Neither says it teaches beginners |
| Constellation, custom cursor, typewriter | Motion with no off switch; they compete with the message |
| Five long timeline steps | 7,668px on a phone. Showing one number explained says it faster |
| Links to IPO and geopolitics in the header | Not a first-day need |
| "Find my stocks" as the header button | Sounds like tips |

The classic landing stays as it is behind the switch.

## Acceptance

- [ ] Four of five new people can say what the site is for after ten seconds.
- [ ] Both buttons are visible without scrolling on a 375 × 667 phone.
- [ ] The page is under 2,500px tall on a phone.
- [ ] It is complete and usable with the API down and with JavaScript still loading.
- [ ] Nothing moves by itself.
