# The new interface: design system

The owner asked for a new interface on 22 December 2026. It lives beside the classic one: `data-ui="next"` or
`"classic"` on `<html>` decides which shows. People switch with "Settings" (new) or "Switch to the new look"
(classic sidebar). `NEXT_PUBLIC_UI=classic` makes classic the default for everyone who hasn't chosen.

See every part working, in both themes and on a phone, at `/ui-gallery` (development only, or with
`NEXT_PUBLIC_UI_GALLERY=on`).

## Principles

1. **Teach, don't tip.** Every figure says what it means, beside it or behind an `InfoTip`. Never "buy X".
2. **One thing to do first.** One primary button per view; the rest are quiet.
3. **Green and red are money.** Gain and loss only, always with a sign or arrow. A weak score or a warning is `alert`.
4. **The rule.** A number with a range sits on a `Meter`: a measured scale, the healthy stretch in brass, a needle.
   It is the logo and the one decorative idea; keep everything around it plain.
5. **Space and hairlines before boxes.** One card per group, no cards inside cards, shadows only on what floats.

Writing: sentence case, plain verbs, no all-caps labels, no "·" chains, no arrows typed into text. An error says what
didn't load and what to do; an empty state says how to start.

## Tokens (`frontend/app/next.css`)

| Kind | Tokens |
|---|---|
| Surfaces | `--nx-canvas` page, `--nx-surface` cards, `--nx-sunken` wells, `--nx-line` hairline, `--nx-line-strong` control border |
| Text | `--nx-ink`, `--nx-ink-2` secondary, `--nx-ink-3` captions |
| Brand | `--nx-brass` text, `--nx-brass-fill` marks, `--nx-brass-tint` and `--nx-brass-line` panels |
| Money | `--nx-gain`, `--nx-loss`, and their `-tint` |
| Attention | `--nx-alert`, `-tint`, `-line` |
| Chart series | `--nx-s1` to `--nx-s4`, in that order; a single line is ink. `--nx-bar` is a whole bar with a part inside it |
| Type | `--nx-t-xs` 13, `sm` 14, `md` 16, `lg` 18, `xl` 22, `2xl` 28, `3xl` 38. Nothing under 13px |
| Space | `--nx-1` 4, `2` 8, `3` 12, `4` 16, `5` 20, `6` 24, `8` 32, `10` 40, `14` 56 |
| Radius | `--nx-r-xs` marks, `sm` controls, `md` cards, `lg` overlays |
| Elevation | `--nx-float` menus, `--nx-over` dialogs |

The typeface is Anek Latin (Ek Type, Mumbai): legible small, true tabular figures, and it has the ₹ sign.
`lib/nextCss.test.ts` checks that every rule is scoped, no type is under 13px, and every text and background pair
meets WCAG AA in both themes. Add new pairs to it.

## Parts (`frontend/components/next/ui/`)

Import each from its own file; there is no index file.

| Part | From | Use |
|---|---|---|
| `Button`, `ButtonLink`, `IconButton` | `Button` | `busy` while saving; `ButtonLink` when it goes somewhere |
| `Card`, `SectionHeader` | `Card` | `tone="brass"` for the next step, `"alert"` for a warning |
| `Tabs` + `TabPanel`, `Segmented` | `Tabs` | tabs swap a panel; segmented picks a range or view |
| `Badge`, `LevelBadge`, `Chip` | `Badge` | `LevelBadge` for Strong, Fair, Weak; `Chip` for filters |
| `Input`, `TextArea`, `RupeeInput`, `Select`, `Slider`, `Switch` | `Field` | all take `label`, `hint`, `error`; `RupeeInput` reads "1.5 lakh" |
| `InfoTip`, `Tooltip` | `Tooltip` | `InfoTip` explains a term; a tooltip is never the only place something is said |
| `Table` | `Table` | sortable; each row becomes a card on phones, or `phone="scroll"` |
| `Price`, `Change` | `Price` | rupees, and a move with arrow, sign and colour |
| `Stat`, `StatGrid`, `Facts` | `Stat` | a figure with its meaning; short lists of facts |
| `Meter`, `ProgressBar` | `Meter` | `low` and `high` are the healthy stretch, `mid` the median |
| `Skeleton`, `SkeletonRows`, `Loading`, `EmptyState`, `ErrorState` | `State` | every section that fetches needs all of loading, empty and error |
| `Dialog` | `Dialog` | `kind="sheet"` slides in from the right, or up on phones |
| `toast()` | `Toast` | confirms something done, with an optional undo. Errors belong on the page |
| `List`, `StockRow`, `FundRow` | `Rows` | the standard company and fund rows |
| `LineChart`, `Sparkline` | own files | `summary` says in words what the chart shows. `band` draws an expected range behind the line; `sparse` is for values at a few dates |
| `BarChart` | own file | A `part` is drawn inside its bar (profit inside revenue); `values` prints the figure on each bar |
| `BarList`, `MoveBars` | `BarList` | Shares of a whole; gains and losses either side of zero |
| `Disclosure` | own file | Detail most people can skip, as a native `<details>` |
| `Fold` | own file | What a wide screen has room for and a phone doesn't: folded under 1024px, open above. `lazy` when what is inside fetches |
| `Icon` | `Icon` | add new icons to its `PATHS`: 24px grid, 1.75 stroke |

Layout helpers: `.nx-stack` and `.nx-row` (set `--nx-gap`), `.nx-cols` (two columns that fold), `.nx-prose`,
`.nx-note`, `.nx-num`, `.nx-sr`.

The search box opens from anywhere with `openSearch()` (`components/next/shell/Search.tsx`).

## What the shared styles do for you

- **Pressing:** a link in a sentence or heading, and `.nx-text-link`, gets a taller area to press without moving anything. Set `--nx-press` to change how much.
- **Tab key:** `scroll-padding` keeps what has focus clear of the header and of the bars at the foot of a phone, so nothing needs a `scroll-margin` for them.
- **Focus after a press:** when the button pressed goes away with the press, `KeepFocus` (in the shell) moves the focus to the nearest named part that is left. Where a better place is known, such as the title of the next step, call `focusOn(id)`; it waits for a step that is still loading. Don't disable a button while it has the focus: `busy` on `Button` and `end` on `IconButton` stop the press and keep the place.
- **Read out once:** a live region holds one short line, kept in the page from the start, and changes through `useSettled` when it follows typing. Never put `aria-live` on a panel of text.
- **Wrong fields:** pass `error` to the field, or tie it with `aria-describedby` and `aria-invalid`, and move the focus to the first one.
- **Text size** is in rem (`--nx-t-*`), so it follows the browser's setting. Widths that depend on words are in rem too. `@media (max-width: 22.4em)` is a small phone or large text; `16em` is text so large that things side by side go below each other.
- **Wide tables** go in `Sideways`, which takes the Tab key only while there is something to scroll.
- **High contrast colours of the system** drop backgrounds and shadows. What is chosen or has the focus needs a line or `Highlight`: see `forced-colors` in `next.css`.
- **Less motion:** every animation and transition stops when the person asked for that. Nothing to add.
- **Dialogs** give focus back to what opened them, whether closed with `open={false}` or taken out of the page.
- **`.nx-footbar`** holds a page's one main button at the foot of a phone, above the tab bar. The footer and the messages keep clear of it.
- **Classes from another page's stylesheet** work only for people who came from that page. Import the file, or move the class to `app/next.css`; `lib/nextCss.test.ts` checks it.

### Without a connection

The course, `/crash` and `/first-order` work offline (`OFFLINE_PAGES` in `lib/offline.ts`); every other page gives way to `/offline`. On those three:

- Something loaded with `import()` after the page has opened must be fetched soon after, or it is missing offline and the page stops. Call the very same `import()` that will be used later: a second one to the same file gets a file of its own.
- Anything from the API needs an answer for when there is none. Don't add to `KEPT_DATA`: a kept figure would be shown later as if it were today's.
- After changing one, run `scripts/offline-check.mjs`.

### Going over every page

`frontend/scripts/ui-audit.mjs` opens every page (and the views in its `STATES`, new and used) in a hidden Chrome at 375, 768 and 1440px in both themes and lists: sideways scrolling, text cut off or
overlapping, small controls, contrast, names, labels, headings, focus, dialogs, motion, console errors, blocked requests, and pages that are blank in the classic look. `--only=speed` gives the JavaScript, layout shift and slow scripts of each page.
It needs no packages: how to run it is at the top of the file. Run it against a production build after changing a shared part. `--part=1/6` to `--part=6/6` side by side take about four minutes.
A link on a line of its own gets the class `nx-alone` on what holds it, which makes it 44px high on a phone. A link within a sentence doesn't need it.

## Speed

The measure is a cheap phone on a weak connection. Every page starts with about 140 kB of React and Next, so what a page adds is what we can keep small.

- **Limits:** `npm run sizes` after a build fails when a page's scripts, styles, fonts or HTML pass the limits in `frontend/scripts/page-size.mjs`. CI runs it.
- **Measuring:** `frontend/scripts/page-speed.mjs` opens the main pages in a hidden Chrome made slow. `--quick` gives sizes and requests in under a minute; without it, times too. How to run it is at the top of the file.
- **Import from the light file.** The bundler takes a module whole, even for one small function. Links to other pages are in `links.ts`, lesson names and progress in `courseOutline.ts`, the practice book in `paperBook.ts`,
  holdings in `holdings.ts`, a profile in `profileBook.ts`, goals in `goalsSaved.ts`, one lesson in `courseLesson.ts`, dates in `dates.ts`. `course.ts`, `paper.ts`, `checkup.ts`, `mf.ts`, `themes.ts`, `goals.ts` and `profile.ts` bring
  their page's rules or texts with them. Where a light file was cut from a heavy one, the heavy one passes it on (`export *`), so either name works and only the light one is light.
- **What nobody sees at first** loads after the page has opened: `laterSheet` for a sheet behind a button, `laterPanel` for a tab or a part far down, `useLoaded` for rules and data (`ui/later.tsx`). All three fetch once the page has
  settled, or at once when it is wanted sooner. When the code can't be had they say "This part didn’t load" and offer another try; give code you load by hand the same.
- **Rules that read an answer from the API** can come beside that answer, so nobody waits longer (`compare/rules.ts`, `checkup/judge.ts`).
- **What a page shows first is a plain import.** Every page is itself loaded with `dynamic`, and a `dynamic` inside it isn't named in the page's HTML. The part would come late, `npm run sizes` wouldn't count it, and the
  offline copy wouldn't hold it. So the steps of the first order and the views of the course, which have to open without a connection, are plain imports.
- **A late part that is kept for offline use** must import nothing that only some pages load, or its file differs from page to page and the kept one doesn't fit. `course/given.tsx` is small for that reason.
- **The first questions to the API** are asked before the scripts have run: `lib/ahead.ts` lists them by address. When a page's first request changes, change it there too; `page-speed.mjs` fails on one that is wasted.
- **What a person waits for:** `frontend/scripts/slow-phone.mjs` times twelve pages as a new visitor on a slow phone: words, first screen, first tap that works, longest freeze, movement. `--against=` measures an older build beside it.
  What it found in January 2027 is in [slow-phone-2027-01.md](slow-phone-2027-01.md).
- **A page that reads its address** uses `useQuery` from `components/next/Opening.tsx`, never `useSearchParams`, which leaves the whole page out of its HTML. What a first visit sees goes in `FirstVisit`, and what the page
  keeps in the browser is named in `lib/opening.ts`, so somebody who is back never sees it flash by.
- **Links** come from `ui/Link`, which fetches the next page after five seconds or at a touch. Next's own fetches it at once, beside the page's own figures.
- **Dates** come from `lib/dates.ts`. The first `toLocaleDateString` of a page costs a slow phone about 150 ms.
- **Keep room for what comes late,** and put what may or may not come below what people read first.
- **Asking again and again:** `whileSeen` instead of `setInterval`, so that a page left open in the background asks for nothing.

## Adding a page

1. Write `components/next/pages/<Name>Page.tsx`. It gets `onNav`; start it with `PageHeader` from `shell/Shell`.
2. Name it in `PAGES` in `components/next/NextApp.tsx`, loaded with `dynamic`, and give it a limit in `scripts/page-size.mjs`.
3. Styles only that page needs go in `components/next/pages/<name>.css`, scoped under `[data-ui="next"]`.
4. Logic stays in `lib/`, shared with classic: never copy it. Useful ones: `companyHref` (`company.ts`), `pageHref`
   (`nav.ts`), `parseAmount` and `inWords` (`inr.ts`), `sortRows` (`table.ts`), chart geometry (`viz.ts`).
5. Look at it at 375, 768 and 1440px in light and dark, with the API off, and with a very long company name.

Don't edit the classic components, `globals.css` or `classic.css`: the switch back has to bring back exactly what was there
(tag `ui-classic-2026-12-22`).

The landing page (`/`) sits outside the shell and isn't in `PAGES`: `app/page.tsx` shows `pages/LandingPage.tsx` in the
new look and the classic landing in the classic one. It brings its own header and footer, and carries
`data-shell="next"` so that it stays hidden until it matches the saved choice. `/login` still shows classic in both.

### The two reference pages

`pages/HomePage.tsx` and `pages/StockPage.tsx` (its tabs are in `pages/stock/`) show how the parts go together. Copy how they:

- keep page styles in their own file beside the page (`home.css`, `stock.css`), scoped under `[data-ui="next"]`;
- show loading, empty and failed as three different things: `undefined` while loading, `null` when it failed;
- put wording and arithmetic in tested modules (`lib/today.ts`, `lib/indices.ts`), not in the component;
- change the address with `window.history.replaceState(null, …)`. Passing `history.state` back makes Next.js ignore the change, so the page doesn't update.
