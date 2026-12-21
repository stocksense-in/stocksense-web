# Page specs: shared rules

Each spec describes one page of the new interface. This file holds what is true for all of them, so the specs only say what differs.
Background: [research](../research.md), [audit](../audit.md), [information architecture](../ia.md).

## Rules for every page

1. **Answer first, reason on tap.** The result comes before the explanation. An explanation is one line; more sits in an `InfoTip`, a Sheet or a "How this works" section, closed by default.
2. **A range beside every number.** `Stat` or `Meter` shows the figure, its comparison and a plain reading. The range is visible, never only in a tip.
3. **One obvious next step.** One primary `Button` per screen. On phones it sits in a bar fixed above the tab bar when the page has a form or an order.
4. **Teach, don't tip.** "Passes the checks", "fits", "worth a look". Never "best", "recommended", "buy", "sell now", "top pick". Every pick shows why it is there and what would remove it.
5. **Green and red only for gain and loss** (`Change`). Checks use an icon and a word: ✓ Passes, ! Worth a look, – Not known. Mixes use the chart colours, not green or red.
6. **Say "a year" or "in total"** on every return.
7. **Logic stays in `lib/`.** A page may format and arrange. If a spec needs a new calculation it is listed under "New in lib" and gets a test.

## Layout

- Phone (up to 767px): one column, 16px side padding, nothing wider than the screen. Tables become rows (`StockRow`, `FundRow`) or label–value pairs.
- Desktop (1024px and up): content up to 1120px wide; text no wider than 68 characters. From 768 to 1023px, use the phone layout with wider cards.
- Body text 16px on phones, 15–16px on desktop; captions 13–14px; nothing under 12px, and 12px only for chart axis labels. Figures use tabular numerals.
- Headings: one `h1` (the page), `h2` per block, `h3` per item. The `h1` names the page even when the tab already does.

## States

| State | What people see |
|---|---|
| **Loading** | `Skeleton` in the shape of the content, sized so nothing jumps. After 5 seconds add "Still loading…". When a filter changes, keep the old rows, dimmed, with `aria-busy`. |
| **Empty** | `EmptyState`: what goes here, why it's empty, one button. |
| **Error** | `ErrorState` in the block that failed, never the whole page: what we couldn't load, that nothing saved is lost, and **Try again**. Never an address or a code. |
| **Partly missing** | A dash with "Not reported" or "Too new", never 0. |
| **Long** | Names wrap to two lines, then "…" with the full name in the accessible name. Lists show the first 5–10 and **Show more**; pagination stays for the big ones. |
| **Stale** | "Prices from 21 Dec, 3:30 pm" under the title, once. |

Default error copy: **"We couldn't load {thing}."** "Your saved data is safe. Check your connection and try again." · **Try again**

## Accessibility baseline (WCAG 2.2 AA)

- Text contrast 4.5:1, controls and chart lines 3:1, in both themes.
- Every control has a visible label tied to it; hit areas are at least 44px on phones, 24px on desktop.
- Everything works by keyboard in reading order, with a visible focus ring. A row that opens something contains a real link; the whole row may be clickable as well.
- Nothing is only in `title`, only on hover, or only in colour.
- Results that change after an input are announced in a polite live region as one sentence, not every figure.
- Charts have a text summary and a "Show as table" option.
- Dialogs and Sheets trap focus, close on Esc and return focus to what opened them.
- Motion stops under `prefers-reduced-motion`.
- 200% zoom and 320px width lose nothing.

## Words we use

| Say | Instead of |
|---|---|
| shares and equity funds | equity |
| bonds and deposits | debt |
| worst fall | max drawdown |
| ups and downs | volatility |
| how often it beat similar funds | rolling 3-year consistency |
| similar companies | peers |
| similar funds | category median |
| practice, virtual money | simulator |
| fits my profile | niche |

The technical word follows once in its `InfoTip`, so people can recognise it elsewhere: "Worst fall. *Also called maximum drawdown.*"

**One footer line on every page:** "For learning, not investment advice. StockSense isn't a SEBI-registered adviser." It replaces the per-page disclaimers; anything specific to a page's figures goes in "How this works".

## Reading the wireframes

`[ Button ]` · `( Segmented | control )` · `▁▂▃` Sparkline · `●──` Slider or Meter · `(i)` InfoTip · `▸` opens · `═` the fixed bar on phones. Figures are examples.
The shell (top bar, tab bar, second row) comes from [ia.md](../ia.md) and is drawn only where it matters.
