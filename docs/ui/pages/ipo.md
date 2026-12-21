# IPOs: open and coming (`/ipo`)

**Question:** "A company is selling shares for the first time. Should I be careful with this one?"
**Primary action:** open an IPO, then **Check its prospectus**.
**Lives in:** Explore › IPOs, beside "Check a prospectus"

## Content order

1. **Open now**, then **Coming up**: one list, warnings first in each row.
2. **An IPO, opened:** what the prospectus check found → dates, price, size → who is bidding → before you apply.
3. **How recent ones did.**
4. **How this works** (closed).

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
│ ! 2 things to read closely ▸ │     │ 9 other checks found nothing│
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
| Filed, not yet dated | `pipeline.issues` with no board entry | rows under Coming up |

**Joining the two sources.** The board has symbols; the pipeline has company names and a symbol only once listed. Match on a normalised company name, in `lib/ipo.ts` with tests (Ltd/Limited, punctuation, case). **If there is no confident match, say "Prospectus not checked"; never guess.** SME issues aren't in the pipeline.

**Address:** `/ipo?i=<symbol>` for an open IPO, so it can be shared. `/ipo` alone shows the list.

**Bids** are shown as "15 times the shares on offer", with the total only; the groups open under it. Bars are neutral, never green.

## States

- **None open:** "No IPOs are open today. 14 are coming up." If neither: "Nothing open or announced on this board." with the recent listings below.
- **Bidding not started:** "Bidding starts on 22 Dec."
- **Not checked:** "We haven't read this prospectus yet." **Check it yourself** → `/rhp-analyser`.
- **No flags:** "Nothing serious in 11 checks of 412 pages. That isn't a clean bill of health: read the risk section."
- **SME:** a line on every SME issue: "Smaller company. You often need over ₹1 lakh to apply, and shares can be hard to sell."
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
| Before you apply | 1. Read what the check found, on the pages it names. 2. See what the company will do with the money. 3. Ask if you'd hold it for five years. 4. Expect to get few shares or none when demand is high. |
| Recent | How recent ones did, from the issue price to the latest close |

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
