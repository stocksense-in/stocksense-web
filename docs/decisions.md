# Decision log

Major decisions taken while building StockSense: what was chosen, what else was possible, why, and how
to undo it. Newest first. Day-to-day choices stay in pull requests; milestones stay in `PLAN.md`.

"Needs the owner" marks what only the owner can settle.

## 22 December 2026

### 1. The new interface is built beside the classic one, not over it
- **Chosen:** new components in `frontend/components/next/`, with all logic shared in `frontend/lib/`, and
  a visible switch between the two. The classic look is also tagged `ui-classic-2026-12-22`.
- **Other options:** restyle the classic components in place; or keep the new design on a long-lived branch.
- **Why:** two earlier redesigns were rejected, so going back has to be easy. Restyling in place would
  change the classic look too. A long branch drifts from `main` and can't be tried next to the old one.
- **Cost:** two sets of components until one is chosen.
- **To undo:** use the switch, set `NEXT_PUBLIC_UI=classic`, or delete `components/next/`.

### 2. Light by default, ink and brass, with green and red only for gains and losses
- **Chosen:** a light theme with an equally complete dark one, larger text (14 to 16 px, never below 12),
  top navigation on desktop and a bottom bar on phones.
- **Other options:** keep dark and gold as the only theme; or a green brand colour, as several Indian
  brokers use.
- **Why:** today's 9 to 11 px text is hard to read, and beginners expect the clarity of mainstream
  investing apps. A green brand colour would blur with "price went up" and look like someone else's
  product. Brass keeps the link to today's gold.
- **To undo:** the colours are tokens in one file.

### 3. No AMFI expense ratios until AMFI gives permission
- **Chosen:** build the field, the sorting and the ranking, and leave every cost empty. Draft a request to
  AMFI for the owner to send.
- **Other options:** collect and publish the data anyway; or wait and build nothing.
- **Why:** AMFI's [terms of use](https://www.amfiindia.com/terms-of-use) (read 22 December) allow personal,
  non-commercial use, and bar publishing the content or storing a significant part of it without written
  approval. This repository is public, and `PLAN.md` rule 5 requires data that is legal for its use.
- **To undo:** once permission arrives, connect the source; nothing else has to change.
- **Needs the owner:** review and send the request.

### 4. The fund prices already in use stay for now
- **Chosen:** leave the AMFI NAV data (`data/mf.json`) and its nightly update as they are, and include NAVs
  in the same permission request.
- **Other options:** remove the data now, which would empty the fund explorer, the goal planner's picks and
  most of `/invest`; or do nothing and not mention it.
- **Why:** the NAV files come from a different AMFI address where no separate terms were found, so whether
  the same terms apply is unclear. The site isn't deployed. Removing working features on an unclear reading
  would cost a lot, but it must be settled before a public launch.
- **Needs the owner:** AMFI's answer, before launch (M4.3).

### 5. GPU work uses the language models already on this PC
- **Chosen:** run the filings answers and call summaries on models already in `E:\ollama-models`, through a
  local server that listens only on this machine and stops when the work is done.
- **Other options:** download other models; or a paid API.
- **Why:** nothing to download or pay for, and filings never leave the PC. Other projects' GPU jobs always
  come first.
- **To undo:** nothing persists; the models are only read.

### 6. Limits on the work itself
- **Chosen:** sessions stop at 65% of each 5-hour window, and work continues after each reset up to 85 to
  90% of the week.
- **Why:** the owner asked for about 30% of each window to stay free for exams on 22 and 23 December.

### 7. Left for the owner, even with leave to decide
- Writing new scores or promoter holdings to Supabase, deploying, sending anything outside, and permanently
  deleting files. These are hard to undo or act in the owner's name, and none of them blocks the current work.

### 8. The new look is what people see first
- **Chosen:** the new interface is the default. Pages not rebuilt yet show their classic version, recoloured,
  inside the new frame.
- **Other options:** keep classic as the default until every page is rebuilt; or hide unfinished pages.
- **Why:** it can only be judged by using it, nothing goes missing meanwhile, and the site isn't public yet.
- **To undo:** "Switch to the classic look" in the display settings, or `NEXT_PUBLIC_UI=classic` for everyone
  who hasn't picked one.

### 9. Five questions as the navigation
- **Chosen:** Home, Learn, Plan, Explore and Portfolio (`docs/ui/ia.md`), the same five on desktop and phones, with
  the pages of each always visible in a second row. Done before the remaining pages are rebuilt.
- **Other options:** keep the drop-down menus that shipped first (Home, Markets, Plan, Research, Learn; on phones
  Home, Stocks, Invest, Learn, More).
- **Why:** beginners arrive with a question, not a page name, and a "More" tab hides pages. Changing it after the
  pages are built would mean redoing their links. Every address stays the same, and search still finds the old names.
- **To undo:** revert the pull request; the places themselves are data in `lib/nav.ts`.

### 10. Corporate actions are fetched every night, not weekly
- **Chosen:** daily, before charts and alerts are built.
- **Other options:** stay weekly; or a small extra request for the calendar alone.
- **Why:** the investor calendar needs fresh ex-dates, and prices are adjusted on the day of a split. It costs about
  95 seconds a night.
- **To undo:** move the step back and set `weekly=True` in `jobs/engine_daily.py`.

### 11. IPO dates come partly from NSE's website
- **Chosen:** NSE's dates where it lists the issue, otherwise the prospectus. Dates not yet official are marked as
  expected.
- **Other options:** prospectuses only, which miss small-company issues and listing dates.
- **Why:** complete dates matter more while the site is a prototype, which is what `PLAN.md` §4 allows NSE's site for.
- **Needs the owner:** a licensed source, or prospectuses only, before a public launch.
