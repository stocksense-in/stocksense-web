# Funds: list and detail (`/funds`, `/funds/<code>-<name>`)

**List question:** "Which kind of fund is this for, and how do the ones in it compare?"
**Detail question:** "Is this fund any good compared with similar ones, and could I live with its falls?"
**Primary action:** list: open a fund. Detail: **Compare with similar funds**.
**Lives in:** Explore › Funds

## The main change

Without a category, the list today is every fund by 3-year return, which puts single-theme funds with 40% falls on top. The new page has two levels:

- **No category and no search:** choose a kind. No ranking at all.
- **A category or a search:** the list. In a category it opens on **how often it beat similar funds** (`rolling_3y_beat_pct`), except index trackers, which open on 3-year return because they hold the same things.

An address that names a sort keeps it. `DEFAULT_SORT` stays `return_3y` for the classic page and old links; `/funds?category=X` with no `sort` is the only case that changes, and only in the new look.

## Content order

**Start:** search → four kinds, one line each → "Kinds a goal usually needs" (the planner's 11, `FUND_QUERIES`) → every category, grouped, closed.
**List:** title and one-line meaning → the typical fund in this category → sort → rows → pages.
**Detail:** name and kind → **the reading in one sentence** → value chart → four measures → does it pass the planner's checks → facts → How this works.

## Wireframe: phone

```
START                           LIST                            DETAIL
Funds                           ‹ Flexi cap                     ‹ Flexi cap
[ Search a fund or company ]    A manager picks companies       Parag Parikh Flexi
                                of any size.                    Cap Fund
What do you need it for?                                        Direct plan · Growth
┌────────────────────────┐      The typical fund here:
│ Growth over 5+ years   │      12.9% a year over 3 years,     Steady, and ahead of
│ Shares of companies  ▸ │      worst fall −34%  (i)           similar funds most
├────────────────────────┤                                     of the time.
│ Safety in 1–3 years    │      Sort: Beat similar funds ▾     ▁▂▃▃▄▅▅▆▇
│ Bonds and deposits   ▸ │      ┌────────────────────────┐     (1Y|3Y|5Y|All)
├────────────────────────┤      │ Fund name on up to      │    ₹10,000 became
│ A mix of both        ▸ │      │ two lines               │    ₹17,200 in 5 years
├────────────────────────┤      │ Beat similar funds      │
│ Gold, overseas, other▸ │      │ 91% of the time         │    3-year return
└────────────────────────┘      │ 14.1% a year · fell −31%│    11.5% a year
Kinds a goal usually needs      └────────────────────────┘     typical 10.6% ──●──
 Index fund (Nifty 50)  ▸       ┌────────────────────────┐     Beat similar funds
 Flexi cap              ▸       │ …                       │    Worst fall
 Liquid fund            ▸       └────────────────────────┘     Ups and downs
 Show all 11                     1–25 of 40   ‹  ›             Planner's checks   ▸
All 47 kinds            ▸                                      Facts              ▸
                                                               ═[ Compare similar ]═
```

## Wireframe: desktop

```
Funds › Flexi cap                      [ Search a fund or company ]
A manager picks companies of any size. Typical: 12.9% a year (3y) · worst fall −34%
Fund                       Beat similar ▾  3y a year  5y a year  Worst fall  Age
Fund name · company             91%          14.1%      15.0%      −31%      12 y
…

Detail
‹ Flexi cap
Parag Parikh Flexi Cap Fund                          Value of one unit ₹96.53, 18 Dec
Steady, and ahead of similar funds most of the time.
┌─ chart (8/12) ───────────────────────┐ ┌─ Planner's checks (4/12) ─────┐
│                                      │ │ ✓ Passes for a Flexi cap fund │
│ (1Y | 3Y | 5Y | All)                 │ │ ✓ 13 years of history         │
└──────────────────────────────────────┘ │ ✓ Beat similar funds 78%      │
┌ 3-year ┐┌ Beat    ┐┌ Worst ┐┌ Ups and ┐│ What would remove it ▸        │
│ return ││ similar ││ fall  ││ downs   │└───────────────────────────────┘
└────────┘└─────────┘└───────┘└─────────┘  [ Compare with similar funds ]
```

Figures in the drawings are examples. On desktop the detail replaces the list, with "‹ Flexi cap" going back to the same page, sort and scroll position. It never opens above the list.

## Blocks

| Block | Data and functions | Components |
|---|---|---|
| Four kinds | `api.mfCategories`, `groupCategories`, `KIND_NOTES` | Card links |
| Planner's kinds | `FUND_QUERIES` keys, `categories()` for the one-line reason | list |
| Search | `api.mfFunds({ q })`, `MAX_Q`, 350ms pause as now | Input |
| List | `fromQuery`, `toQuery`, `listQuery`, `sortBy`, `SORTS`, `pages` | FundRow (phone), Table (desktop) |
| Typical fund | `category.median` | Stat line, InfoTip |
| Reading sentence | `readReturn`, `readConsistency`, `readDrawdown` tones | text |
| Chart | `weekly`, `lastYears`, `navChange`, `RANGES` | LineChart, Segmented control, Change |
| "₹10,000 became" | `navChange().total` × 10,000 | text |
| Four measures | `readReturn/Consistency/Drawdown/Volatility`, `healthy()`, `category_median` | Stat with Meter |
| Planner's checks | `plannerKind`, `pickFunds`, `verdict`, `rule`, `dropOut` | Card, Badge |
| Facts | age, launch date, minimum, company, AMFI code, ISIN, cost when available | label–value list |

**New in lib:** `headline(fund, median)` in `lib/mf.ts`: one sentence from the existing tones, tested. Rules, in order: too young (`readAge` weak) → "Too new to judge: it needs about 5 years of history."; good consistency and fall not deeper → "Steady, and ahead of similar funds most of the time.";
good consistency, deeper fall → "Often ahead of similar funds, with deeper falls on the way."; weak consistency → "Behind similar funds more often than not."; otherwise "About the same as similar funds." Never "good" or "bad".

**Compare with similar funds** opens the category list with this fund pinned as the first row, marked "You were looking at this".

**The four measures** each show the figure, the typical figure on the same Meter, and the reading in at most ten words. The healthy range is visible under the Meter; the meaning is in the InfoTip.
Worst fall adds "₹10,000 would have become ₹6,600 before recovering."

## States

- **Loading:** eight `FundRow` skeletons; the detail keeps the name from the list so the title never blinks.
- **Nothing found:** "No fund matches 'xyz'. Try part of the fund company's name, such as 'parag'." **Clear search**
- **Error:** "We couldn't load the funds." **Try again**
- **Unknown code:** "We don't have that fund. It may be a regular plan or closed. We list direct plans that are still open." **Search funds**
- **Young fund:** missing figures read "Too new". The row stays and sorts last, as now.
- **Not a planner kind:** "Goals don't usually need this kind of fund." with a link to the kinds they do. Sector and theme funds add: "It bets on one part of the economy, so it can fall further than the market."
- **Long:** 60-character names wrap to two lines. A category of over 25 keeps pages; the page number is in the address.

## Copy

| Where | Text |
|---|---|
| `h1` | Funds (list and detail use the category's or the fund's name) |
| Start heading | What do you need it for? |
| Sort label | Beat similar funds · 3-year return · 5-year return · Worst fall · Ups and downs · Age · Name |
| Consistency InfoTip | We look at every 3-year stretch in this fund's history and count how often it did better than the middle fund of its kind. Over 60% is a strong record. |
| Worst fall InfoTip | The biggest drop from a high point to the next low. Ask yourself if you could have waited it out. |
| Unit value InfoTip | The price of one unit, called NAV. A low NAV isn't cheap and a high one isn't dear: only the change matters. |
| Cost not known | We don't have this fund's yearly cost yet. The returns here are after it. |
| Under the list | Past returns say what happened, not what will. |

## Accessibility

- Rows hold a link with the fund's full name. On desktop, sortable headers are buttons inside `th`, with `aria-sort`.
- The chart's summary: "Unit value from ₹56 in December 2021 to ₹97 in December 2026, up 72% in total." A table by year sits behind "Show as table".
- Sorting or paging moves focus to the result count, which is announced.
- Meters have text for the figure and the typical fund; position is never the only cue.

## Dropped from the classic page

| Dropped | Why |
|---|---|
| The all-funds ranking as the front page | It teaches chasing themes |
| The detail above the list | It pushed the list about 2,600px down on a phone |
| `#`, 1-year return and Volatility columns in the first view | Rank and one-year returns mislead; Volatility stays in the sort list and the detail |
| Meaning and healthy range as paragraphs on six cards | InfoTip and Meter |
| "Cost: Not yet" as a card | One line in Facts until the data exists |
| Copy link as a button in the filters | A share icon beside the title |

## Acceptance

- [ ] `/funds` shows no ranking until a kind, category or search is chosen.
- [ ] `/funds/122639-parag-parikh-flexi-cap`, `/funds?code=122639`, `/funds?category=…&sort=…&page=…` and shared links open what they name.
- [ ] Back from a fund returns to the same place in the list.
- [ ] A row on a phone shows name, consistency, return and worst fall with no sideways scroll at 320px.
- [ ] Readings match `lib/mf.ts` exactly; the planner's verdict matches `/goals`.
- [ ] Every return says "a year" or "in total".

## Added after this spec: regular or direct

A card across the page, above Facts, when the fund's regular plan is known (`regular` in `/mf/funds/{code}`): the measured gap in one
sentence, a calculator (every month or once, 1 to 30 years) with both outcomes, how it was measured, and what moving involves. A gap
under 0.05% a year says the two cost about the same and shows no calculator. The parts are in `pages/regular/`, shared with What I own.

## Added after this spec: held before, your own SIP, side by side

Sums and sentences are in `lib/held.ts`; the averages come from `backend/stocksense/mf_peers.py` (decision 46).

- **If you had held it before** (full width, under the measures): all at once or every month, 1, 3, 5 or 7 years. Worst start, middle and best, each beside the average of similar funds and NIFTY 50 index
  funds (share funds only) on the same dates; the return by starting date; how many starts lost money; the lowest point on the way; how many stretches fit without sharing dates. Lengths the history can't fill aren't offered.
- **Already have a SIP in it?** Amount and first month, then the same payments in the fund, the average and index funds. The market is read before the fund, and a short SIP says it is short.
- **Before you put money in:** how long the money can wait, any lock-in, the minimum, the ISIN to match, and what we don't have with where to find it.
- **Side by side** (`/funds?compare=122639,120716`, up to three): from **Compare** in a list, or a fund's page. Only shared dates count. Different kinds, and a short shared history, are said above the chart.
- **The typical worst fall** is over the same weeks as the fund's own, and in a list over the funds open in the crash of 2020. A younger fund's figure says since when.
- **Search** takes the full plan name, an ISIN or an AMFI code, of the direct or the regular plan.
- Files written before the averages existed still work: the fund's own past is shown, without anything beside it.
