# Audit of today's app

Checked on 22 Dec 2026 at `85fd6ce`, against the live API, with three goals, two paper positions and three real holdings
saved in the browser. Each page was loaded at 375px and 1280px wide and measured by script; every component was read.
The dashboard and stock page are left to the foundation session.

How to read the table: **Under 12px** is the share of visible text set below 12px. **Low contrast** is the share whose
colour gives less than 4.5:1 against the page background (WCAG AA for body text). **Taps** is controls on a phone shorter than 44px,
out of all of them. Words exclude the shell. Data changes daily, so expect small differences on a re-run.

| Page | Words | Phone height | Under 12px | Low contrast | Taps under 44px |
|---|---|---|---|---|---|
| `/goals` (3 goals) | 1,063 | 3,866px | 99% | 26% | 46 of 46 |
| `/invest` | 467 | 2,086px | 96% | 39% | 18 of 18 |
| `/funds` (list) | 883 | 2,355px | 79% | 53% | 31 of 32 |
| `/funds?code=…` (one fund open) | 1,601 | 4,995px | 88% | 63% | 38 of 39 |
| `/screener` | 585 | 3,511px | 73% | 36% | 23 of 24 |
| `/paper-trading` | 320 | 2,284px | 92% | 74% | 11 of 11 |
| `/checkup` (3 holdings) | 741 | 3,013px | 96% | 51% | 16 of 16 |
| `/course` (lesson list) | 194 | 1,435px | 38% | 34% | 1 of 10 |
| `/premium` | 686 | 3,082px | 90% | 57% | 1 of 11 |
| `/profile` | 185 | 1,547px | 89% | 49% | 26 of 26 |
| `/ipo` | 1,022 | 5,637px | 85% | 25% | 46 of 52 |
| `/rhp-analyser` (before a scan) | 929 | 2,299px | 99% | 24% | 1 of 2 |
| `/geopolitics-engine` | 693 | 3,762px | 72% | 28% | 4 of 14 |
| `/learn` | 760 | 2,913px | 91% | 4% | 1 of 7 |
| `/` (landing) | 523 | 7,668px | 5% | 26% | 5 of 5 |

## Severity 1: stops people using it

1. **Almost everything is too small to read.** On ten of the fourteen app views above, at least 85% of the text is
   under 12px. Explanations sit at 9–10.5px. The smallest text is 7px (`/ipo` "SUBSCRIBED", `/geopolitics-engine`
   "notable"). The teaching, which is the product, is the least readable thing on the page.
2. **The quiet text fails contrast.** `--cream-mute` (`#6B6358`) is 3.3:1 on the page and 3.2:1 on cards; AA needs 4.5:1. It
   carries captions, healthy ranges, hints and every disclaimer. Small and faint together is the worst case.
3. **No clear next step.** Fifteen sidebar items of equal weight, in four groups whose names (Core, Intelligence) say
   nothing to a beginner. "Start Here" is 13th. `/goals`, `/invest`, `/funds`, `/learn` and `/ipo` have no main button at all.
4. **`/funds` opens on the riskiest funds.** The default is every fund by 3-year return: today a FANG+ fund (worst fall −41%),
   a gold-mining fund (−45%), then Taiwan, pharma and defence themes. A beginner reads the top of a list as the best.

## Severity 2: makes it hard

5. **Explanation before answer.** `/checkup`, `/invest` and `/goals` start with a 60–100-word paragraph; `/checkup` then puts
   a note under nearly every figure. All the text is good and most of it is needed once, not on every visit.
6. **The fund you open appears above the list.** It pushes the list down about 2,600px on a phone and scrolls
   the page under your finger. Six metric cards each hold a value, a sub-line, a reading, a meaning and a healthy range.
7. **Tables scroll sideways on phones.** `/funds` is 767px of table in 299px, `/screener` 610 in 299, `/checkup` 476 in 335,
   `/geopolitics-engine` 420 in 299. Nothing hints that more is off-screen. The first thing hidden is often the figure sorted by.
8. **Controls are hard to hit.** On ten of the fourteen views most controls are under 44px on a phone, and on `/ipo` 45 of 52 are under 24px (WCAG 2.2's
   minimum). "Remove", "Practise ↗" and "Funds that pass the checks" are 9–10px.
9. **The screener asks for expertise first.** Eleven filters, five presets, saved screens and a naming box come before any
   result: on a phone the results start more than a full screen down. Hints for insiders, pledges and red flags are only in `title`.
10. **The same question is asked in several places.** Risk is on `/goals`, `/invest` and `/profile`; amount on `/invest` and
    `/profile`; horizon in years on two pages and in four fixed steps on another. They share a store for risk, but the pages don't say so.
11. **Names don't say what things are.** "Niche Stocks · PRO" is free and mostly lists large companies with good scores. "RHP Scanner", "Geopolitics
    Engine" and "Learn the Metrics" need explaining before you click. The landing page calls IPO Analyser "IPO Scorer".

12. **`/learn` shows two ranges that disagree.** For IT services, ROE is "typical 5–20%" (similar companies) and "weak: below 20%" (the fixed
    scale for all companies), so a perfectly ordinary IT company reads as weak. Both are right and the page doesn't explain how.

## Severity 3: accessibility and polish

13. **No headings.** None of the pages measured has a heading element in its content (a lesson has one `h2`). Screen-reader users can't skim or jump.
14. **Mouse-only controls.** Sidebar items and landing links are `div`s and `a`s without `href`; sortable headers and rows in
    `/funds` and `/screener` respond to clicks only (32–33 per page). Company names in the screener aren't links.
15. **Meaning hidden in `title`.** Filter hints, column meanings and prospectus flag summaries never appear on touch or by keyboard.
16. **Unlabelled inputs.** Six on `/screener`, three on `/paper-trading`, one each on `/checkup`, `/learn` and `/geopolitics-engine`: a
    label is drawn above but not tied to the field.
17. **Colour does several jobs.** Green means gain, "passes", "strong demand", "low severity" and the emergency fund. Gold means
    brand, "typical", "watch out" and gold the asset. The new rule (green and red only for gain and loss) fixes this.
18. **Motion can't be turned off.** The landing page's animated background, typewriter and custom cursor don't check
    `prefers-reduced-motion`.
19. **Developer errors.** `/funds` and `/screener` show the API's address when it is down. There is no retry button anywhere.
20. **Loading jumps.** Blocks appear one at a time with "Loading…" text, so the page shifts while you read.

## What works: keep it

- **Every pick says why it is there and what would remove it.** Nobody we looked at does this.
- Figures are compared with a peer group, with the healthy range written out.
- Risk, amounts and progress are saved with no account.
- Views live in the address on `/funds` and `/screener`, so they can be shared.
- The voice is plain, honest about limits, and never tips.
- No page overflows sideways as a whole: the November phone pass holds.
- Real charges on paper trades, and the comparison with NIFTY 50.
