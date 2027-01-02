# IPOs: open and coming (`/ipo`)

**Question:** "A company is selling shares for the first time. Should I be careful with this one?"
**Primary action:** open an IPO, then **Check its prospectus**.
**Lives in:** Explore › IPOs, beside "Check a prospectus"

## Content order

0. **New to IPOs?** What one is, the least it costs, the draw, and the three parts of the prospectus to read first.
1. **Been told an IPO is a sure gain?** How many past ones ended the first day below the issue price, and how many 40% above. A closed note on the grey market premium.
2. **Open now**, then **Coming up**: one list, warnings first in each row. On wide screens the first main board one is open beside it.
3. **An IPO, opened:** what to find out from the prospectus (five questions, with what the check found under each) → dates, price, size → who is bidding, and the least a small investor's chance can be → how applying works.
4. **What happened to past IPOs:** by board, time since listing and buyer; losers first, the index beside it, limits under it.
5. **How recent ones did**, with the first day and now.
6. **How this works** (closed).

**The main change:** the classic page shows bids first and red flags further down. Here the flags lead and the bids follow, because demand says nothing about the business.

## Wireframe: phone

```
LIST                                 ONE IPO
IPOs                                 ‹ IPOs
( Open and coming | Check a          Company name
  prospectus )                       Main board · closes 24 Dec
( All | Main board | SME )
                                     What the prospectus check found
Open now (9)                         ┌─────────────────────────────┐
┌──────────────────────────────┐     │ ! 2 things to read closely  │
│ Company name                 │     │ Few large customers       ▸ │
│ Closes tomorrow · ₹512–539   │     │ Owners selling shares     ▸ │
│ ! 2 things to read closely ▸ │     │ 10 other checks: nothing    │
├──────────────────────────────┤     │ [ Read the prospectus ↗ ]   │
│ Company name         SME     │     └─────────────────────────────┘
│ Closes 24 Dec · ₹84          │     Price      ₹512–539 a share
│ – Prospectus not checked   ▸ │     Opens–closes   18–22 Dec
└──────────────────────────────┘     Size           ₹620 crore
Coming up (14)                 ▸
How recent ones did            ▸     Who is bidding                 ▸
How this works                 ▸      15× the shares on offer (i)
                                     Before you apply               ▸
```

## Wireframe: desktop

```
IPOs  ( Open and coming | Check a prospectus )        ( All | Main board | SME )
┌ Open now (5/12) ─────────────┐ ┌ Company name (7/12) ──────────────────────┐
│▌Company name                 │ │ ! 2 things to read closely                │
│ Closes tomorrow · ! 2 things │ │  Few large customers · Owners selling …   │
│ Company name · SME           │ │ Price · Dates · Size                      │
│ Coming up …                  │ │ Who is bidding: 15× overall               │
└──────────────────────────────┘ └───────────────────────────────────────────┘
How recent ones did:  Company · Listed · Issue price · Now · Change · Flags
```

## Blocks

| Block | Data and functions | Components |
|---|---|---|
| Open and coming | `api.ipos()` (`IpoBoard.open`, `.upcoming`) | list rows, Segmented control |
| Prospectus check | `api.pipeline()` (`PipelineIssue.flags`, `.clear`, `.low`, `.pages`, `.url`) | Badge, Disclosure |
| Bids | `ipo.subscription`, the five investor groups, `demand.summary` | Meter, InfoTip |
| Recent listings | `api.listings()` | Table, list on phones, Change |
| Past IPOs | `api.ipoRecord()` (`ipo_record.json`), `lib/ipoRecord.ts` | Segmented, Facts, BarList, Table |
| Five questions | `answers()` in `lib/ipo.ts`, from `flags`, `minor`, `clear_ids` and `Ipo.seller` | list rows |
| How applying works | `lotShares()`, `timetable()` in `lib/ipo.ts` | ordered list |
| Filed, not yet dated | `pipeline.issues` with no board entry | rows under Coming up |

**Joining the two sources.** The board has symbols; the pipeline has company names and a symbol only once listed. Match on a normalised company name, in `lib/ipo.ts` with tests (Ltd/Limited, punctuation, case). **If there is no confident match, say "Prospectus not checked"; never guess.** SME issues aren't in the pipeline.

**Address:** `/ipo?i=<symbol>` for an open IPO, so it can be shared. `/ipo` alone shows the list.

**Bids** are shown as "15 times the shares on offer", with the total only; the groups open under it. Bars are neutral, never green.

## States

- **None open:** "No IPOs are open today. 14 are coming up." If neither: "Nothing open or announced on this board." with the recent listings below.
- **Bidding not started:** "Bidding starts on 22 Dec."
- **Not checked:** "We haven't read this prospectus yet." **Check it yourself** → `/rhp-analyser`.
- **No flags:** "Nothing serious in 11 checks of 412 pages. That isn't a clean bill of health: read the risk section."
- **SME:** a line on every SME issue: "Smaller company. You need over ₹2 lakh to apply, and shares can be hard to sell. The rules it follows are lighter too."
- **Loading:** six rows; the check loads separately and holds its space.
- **Error:** each source fails alone. "We couldn't load today's bids. The prospectus check is still here." **Try again**
- **Not tracked after listing:** "Price not tracked" in place of a dash.

## Copy

| Where | Text |
|---|---|
| `h1` | IPOs |
| Lead | Companies selling shares to the public for the first time. |
| Flag count | 2 things to read closely |
| Bids InfoTip | How many times over the shares have been asked for. High demand can lift the first day's price. It says nothing about the business. |
| How applying works | Six steps with this issue's own amounts and dates, by SEBI's timetable. Facts and sources: `docs/course-sources.md` |
| Recent | How recent ones did: 36 of the 77 listed since 29 Sept are below their issue price now |

## Accessibility

- Flags are text with an icon; the summary is readable without hover (it was in `title`).
- Bid Meters say "Institutions: 21 times the shares on offer".
- On desktop, choosing an IPO moves focus to its heading. External links say "opens SEBI's site".

## Dropped from the classic page

| Dropped | Why |
|---|---|
| Large subscription multiple as each card's main figure | Treats popularity as quality |
| "Strong demand" in green, "Demand building" in red | Colour and words that nudge |
| 7–8px labels and flag pills | Unreadable |
| "IPO TRACKER" live badge | Decoration |
| A separate "Filed with SEBI" section | Joined to the IPO it belongs to |

## Acceptance

- [ ] Every row says what the prospectus check found, or that it wasn't checked.
- [ ] No IPO shows another company's flags: matching has tests, including near-miss names.
- [ ] The opened IPO shows flags before bids.
- [ ] Nothing on the page suggests applying.
- [ ] If either source is down, the other still shows.
