# What a cheap phone on mobile data waits for, January 2027

Twelve pages, measured on 2 January 2027 with `frontend/scripts/slow-phone.mjs`: 375 px wide, processor 6 times slower, 1.6 Mbit/s, 150 ms before each
answer, a new visitor. Production builds on this computer, main at `5742eaf8` beside the mended one, at the same moments. The middle of three visits,
in milliseconds from opening the page. The API is the one the journeys use, so its answers are the same every time.

**The short of it:** on six pages the page itself was a grey box for 3 to 4 seconds. Now its title can be read after 1.2 to 1.5, and on four of them the whole first screen. Check a tip no longer freezes for 1.5
seconds. What I own and Practice move far less as their figures arrive. What is left is mostly the scripts every page shares.

## Before and now

*Words*: the page's title can be read. *First screen*: no grey placeholder is left on it. *A tap works*: the page's first control does what it should; a
tap sooner than that may do nothing. *Longest freeze*: the longest time the page answered nothing. *Movement*: Google calls 0.1 good and 0.25 poor, but counts
the worst five seconds, while this is the sum of all.

| Page | Words | First screen | A tap works | Longest freeze | Movement |
|---|---|---|---|---|---|
| Home | 1,401 → 1,100 | 3,773 → 3,474 | 3,423 → 3,113 | 531 → 456 | 0.001 → 0.001 |
| A company | 1,252 → 1,244 | 4,384 → 4,188 | 3,887 → 3,714 | 497 → 432 | 0.012 → 0.012 |
| A fund | 1,284 → 1,316 | 4,160 → 4,294 | 4,160 → 4,294 | 635 → 580 | 0.002 → 0.002 |
| Funds | 3,571 → 1,422 | 3,571 → 1,422 | 3,571 → 2,944 | 508 → 677 | 0.018 → 0 |
| Stocks | 3,474 → 1,467 | 3,474 → 1,467 | 3,474 → 2,947 | 495 → 697 | 0 → 0 |
| Start investing | 1,372 → 1,451 | 1,372 → 1,451 | 3,162 → 2,999 | 661 → 674 | 0 → 0 |
| First order | 1,500 → 1,468 | 3,778 → 3,549 | 3,432 → 3,312 | 663 → 685 | 0.012 → 0.012 |
| A goal | 3,760 → 1,357 | 3,760 → 1,357 | 3,760 → 3,128 | 478 → 626 | 0 → 0 |
| What I own, filled | 4,004 → 1,192 | 5,146 → 6,033 | 4,004 → 3,558 | 447 → 549 | 0.698 → 0.26 |
| Practice, filled | 3,954 → 1,344 | 5,998 → 5,179 | 3,954 → 3,321 | 463 → 579 | 0.116 → 0.006 |
| Check a tip | 2,931 → 1,279 | 2,931 → 1,279 | 2,931 → 2,526 | 1,490 → 581 | 0 → 0 |
| A lesson | 1,340 → 1,340 | 1,340 → 1,340 | 2,663 → 2,665 | 625 → 624 | 0 → 0 |

Bytes stay the same, 310 to 506 kB in all: when the pages behind links are fetched changed, not how much. An answer to a tap, once the page is quiet, takes 70 to 130 ms, but 390 on Stocks (it
opens the search) and about 460 on A goal (it draws the whole goal).

## What cost the most, and what was done

1. **Six pages weren't in their own HTML.** Funds, Stocks, A goal, What I own, Practice and Check a tip read what follows the "?" in their address with `useSearchParams`, and Next then
   leaves the page out of the HTML. Their HTML now holds what a first visit sees (`components/next/Opening.tsx`). That would be wrong for somebody with something saved,
   and for a link with a question in it, so a script in `<head>` looks for both before anything is painted and shows a placeholder instead (`lib/opening.ts`). It notes only whether
   something is saved, and only on the page itself.
2. **Check a tip froze twice.** A hundred search patterns each listed every letter of every script, twice. Making them froze the page for 1.5 seconds as it settled, and the first message read cost about as much again (timed outside the browser). They now name the 26 signs that can stand between words. 70,000 made-up messages are read the same both ways.
3. **The header's date.** The first `toLocaleDateString` of a page loads the browser's calendar data: 140 to 157 ms in which nothing answers. Short dates are now
   written by hand (`lib/dates.ts`). Pages that write longer dates or times themselves still pay it.
4. **Pages nobody had asked for yet.** Next fetched the page behind every link in the bars, twice each: about 20 requests and 30 to 60 kB, in the same seconds as the page's own figures. They now wait five seconds
   or for a touch, and with the phone's data saver on only for a touch.
5. **Movement.** Practice put its notice about dividends and splits above the total once prices came. It is below the total now, and the notice of a safety sale stays on top. On What I own the card of checks shrank to one line and grew again with each answer; its placeholders now give way one by one.

**What got longer.** On Funds, Stocks, A goal, What I own and Practice the longest freeze grew by 100 to 200 ms. The likely reason is that the first drawing now holds a whole page instead of a grey box; that wasn't traced page by page.

Not worth doing: the fonts (48 kB, one file, already asked for first) and images (there are none).

## Limits of these figures

- **The table is older than the final code.** It was measured before two merges with main and before the last change to What I own, which put the line "Still checking" back below the findings. One visit after that change moved 0.197 instead of 0.26. The merged site hasn't been measured three times over.
- This is a fast computer slowed down, not a phone. Compare the two columns, not the milliseconds with a stopwatch. The first drawing of each page (450 to 700 ms in "longest freeze") holds about 280 ms of Windows looking up its own fonts, which a phone does differently.
- The line is slowed inside the browser, and opening a connection costs nothing there. The real site also sends Brotli over HTTP/2.
- "First screen" of What I own is later than before because its placeholders now stay until the checks are done. Before, one line of text said that they weren't.
- Somebody with something saved sees the title and placeholders at 1.3 seconds, and their own figures when they always did.

## What is left, biggest first

- **The shared scripts.** About 140 kB of React and Next on every page, and nothing can be tapped before they have run.
- **What I own asks four questions for each share**, 32 for a list of ten. One answer for the whole list would spare most of them, and needs a new address in the API. The time it would save wasn't measured.
- **Other pages that read their address the old way:** IPOs, Compare, First SIP, World news, a metric's page and the list of ETFs. `useQuery` and `FirstVisit` do for them too, once what each shows somebody who is back is looked at.
- **The first tap on A goal** draws everything at once.

## Measuring again

```
npx next build && npx next start --port 3009 --hostname 127.0.0.1
node scripts/slow-phone.mjs --site=http://127.0.0.1:3009 --moves
```

Add `--against=` with an older build's address to measure both side by side, which is the only fair comparison on a busy computer. `--page=`, `--runs=` and `--shots=` are described at the top of the file.
