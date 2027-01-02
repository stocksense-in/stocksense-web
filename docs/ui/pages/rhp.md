# IPOs: check a prospectus (`/rhp-analyser`)

**Question:** "This document is 400 pages. What in it should worry me?"
**Primary action:** **Choose a PDF**.
**Lives in:** Explore › IPOs, beside "Open and coming"

## Content order

**Before:** what you get → choose a file → where to find one → already checked for you → what we look for (closed).
**After:** the count in one sentence → warnings, most serious first → what couldn't be read → nothing to warn of → check another.

## Wireframe: phone

```
BEFORE                               AFTER
IPOs                                 ‹ Check another
( Open and coming | Check a          Company-RHP.pdf · 412 pages
  prospectus )                       4 things to read closely,
Check a prospectus                   2 of them serious.
We read every page and show the      8 other checks found nothing.
warning signs, with page numbers.
┌──────────────────────────────┐     ┌─────────────────────────────┐
│ [ Choose a PDF ]             │     │ Serious                     │
│ Up to 60 MB. We don't keep   │     │ Most sales from few         │
│ the file.                    │     │ customers                   │
└──────────────────────────────┘     │ {summary}                   │
Where do I find one?           ▸     │ Page 34: "{quote}"          │
                                     │ Why it matters            ▸ │
Already checked for you              │ How past IPOs with this   ▸ │
 Company name · 2 things       ▸     │ did                         │
 Company name · nothing serious▸     └─────────────────────────────┘
 See all ▸                           ┌ …                           ┐
                                     Checked and not found (8)     ▸
What we look for (12)          ▸     Read the pages before deciding.
```

## Wireframe: desktop

```
BEFORE: file area (7/12) beside "Already checked for you" (5/12); "What we look for" below, closed.
AFTER:  contents (4/12: each warning, with its level) beside the warnings (8/12). Choosing one scrolls to it.
```

## Blocks

| Block | Data and functions | Components |
|---|---|---|
| Upload | `scanProspectus(file, signal)`; PDF only, 60 MB | Button with a file input; drop area on desktop |
| Already checked | `api.pipeline()`, newest five | rows linking to `/ipo` |
| What we look for | `api.prospectusRules()` (`title`, `why`, `track_record`) | Disclosure list |
| Result | `ScanResult`: `pages`, `findings`, `clear` | Card, Badge |
| A warning | `title`, `severity`, `summary`, `why`, `track_record`, `evidence` (up to 3) | Card, Disclosure |

Levels in words: high "Serious", medium "Read closely", low "Minor". Minor ones are folded together at the end.

The quote comes straight after the summary: the page number is what makes the result checkable.

**Cancel** uses the `signal` that `scanProspectus` already takes. Leaving the page during a scan asks first.

## States

- **Reading:** "Reading Company-RHP.pdf. A long document can take a minute or two. Keep this page open." with an indeterminate bar and **Cancel**. No invented percentage.
- **Wrong file:** "That isn't a PDF. Choose the prospectus as a PDF file."
- **Too large:** "That file is over 60 MB. Upload only the prospectus, not the annexures."
- **Couldn't read:** the API's own message, then "Scanned copies often have no readable text. Try the version on SEBI's site."
- **Nothing found:** "We found nothing in 12 checks of 412 pages. That doesn't prove the company is safe: read the Risk Factors section."
- **Checker offline:** "The checker isn't available right now. You can still see the ones we've already read." **Try again**
- **Results are not saved:** say so beside the result: "This result isn't saved. Print or copy it if you need it."
- **Long:** quotes over 300 characters are cut with "Show all".

## Copy

| Where | Text |
|---|---|
| `h1` | Check a prospectus |
| Lead | We read every page and show the warning signs, with page numbers. |
| What it is | A prospectus (called a DRHP or RHP) is the document a company must publish before an IPO. |
| Where to find one | On SEBI's site under Filings › Public issues, or on NSE's IPO pages. |
| Privacy | We don't keep the file. |
| After | Every company lists risks. What matters is how big they are for this one. |

Counts such as 12 come from the rules and the result, never typed in.

## Accessibility

- A real button and file input; dropping a file is extra, never the only way.
- Start, finish and failure are announced. When finished, focus moves to the result sentence.
- Warnings are `h3`s under one `h2`, so they can be skimmed. Quotes are `blockquote`s with the page number read first.

## Dropped from the classic page

| Dropped | Why |
|---|---|
| All rules with reasons and track records open before a scan | 929 words before you've done anything |
| The large empty panel | Replaced by prospectuses already checked |
| DRHP and RHP as the first words | Explained once, then "prospectus" |
| Red, gold and green levels | Words and an icon |

## Acceptance

- [ ] Someone without a PDF still gets something useful: a prospectus already checked.
- [ ] Every warning shows a page number and a quote without opening anything, when the scan returns one.
- [ ] A scan can be cancelled, and a failed one says what to do next.
- [ ] Works on a phone with the system file picker.
- [ ] The before screen is under 200 words with everything closed.
