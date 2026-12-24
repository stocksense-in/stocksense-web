# Which shares NSE has under extra watch, and what that changes (25 December 2026)

NSE puts limits on some shares: the whole price up front, no selling on the day of buying, a smaller daily price limit, a deposit, or
trading once a week. A beginner should meet that before the price or the score. `sources/nse_surveillance.py` reads the lists,
`python -m stocksense ingest-watch` saves them in the lake (`extra_watch`), `extra-watch-export` writes `data/extra_watch.json`, and the
API puts it on every company as `watch`. The words are in `frontend/lib/extraWatch.ts`.

## Where it comes from

| What | File | Notes |
|---|---|---|
| Every list and its stage, and whether a share trades | `nsearchives.nseindia.com/content/cm/REG1_IND<ddmmyy>.csv` | Each trading day at about 19:30 to 20:00. One row per security, 100 = not on that list. Old days stay available |
| Daily price limit | `…/content/equities/sec_list_<ddmmyyyy>.csv` | "No Band" for shares with futures |
| Suspensions and moves to the Z category still ahead | `/api/circulars`, then the notice's PDF | Symbols, date and "comply by" are read from the text. A cancelled one is dropped |

**The file of a day holds from the next trading day.** The file of 23 December equals what NSE's own list pages showed on the 24th, apart from
three long-suspended shares in the GSM list and small differences in the short-term list (44 and 42).
The file has no published description that still opens, so its columns are read by their names and that comparison.

## What each stage changes

| List | Stage | What NSE does |
|---|---|---|
| Graded (GSM) | 0 | Shortlisted, no limit |
| | 1 | Whole price up front, 5% limit |
| | 2 | Delivery only, 5%, buyer's deposit of half the price |
| | 3 | The same with a full deposit, trades once a week |
| | 4 and up | The same, and the price may not rise |
| Additional, long-term (LT-ASM) | 1 | Whole price up front |
| | 2, 3 | The same, and the daily limit one step smaller each |
| | 4 | Delivery only, whole price up front, 5% |
| Additional, short-term (ST-ASM) | 1, 2 | Half, then the whole price up front |
| Enhanced (ESM), under ₹1,000 crore | 1, 2 | Whole price up front, delivery only, 5%; then 2% and short auctions |
| Insolvency (ASM-IBC) | 0, 1, 2 | Delivery only, whole price, 5%; then 2% and a full deposit; then once a week |
| Lenders' agreement (ICA) | 1, 2 | Whole price, 5%; then delivery only too |

Read in NSE's FAQs on [ASM](https://nsearchives.nseindia.com//web/mediaattachment/2026-08/FAQs_-_Additional_Surveillance_Measure_ASM_20260812103311.pdf) (v1.2, 11 August 2026),
[GSM](https://nsearchives.nseindia.com//web/mediaattachment/2026-06/FAQs_-_Graded_Surveillance_Measure_GSM_Version_1.1_20260612125858.pdf) (v1.1, 12 June 2026) and
[ESM](https://nsearchives.nseindia.com/web/sites/default/files/inline-files/FAQs%20-%20Enhanced%20Surveillance%20Measure%20%28ESM%29_25.7.2025.pdf) (v1.1, 25 July 2025), and its *Legend of series*.
The FAQs on ASM and ESM say a listing should not be taken as an adverse action against the company. The one on GSM has no such sentence.
The stage of ICA that NSE doesn't describe (0) is ignored.

Where a daily file states a fact (price limit, series, trading days), the file wins over the stage's usual rule.

## The rules here

- **Levels:** `stop` when suspended or trading weekly, `caution` for any list, delivery only, or a notice ahead, `none` when on nothing.
- **Weekly or suspended** comes from the last ten files: marked as not trading on all of them, or on all but the week's first day. Checked against
  the days with trades: CMICABLES and UNIVAFOODS traded only on Mondays, AURIGROW not at all.
- **Since:** the first file in an unbroken run. If the run reaches back to our first file, the page says "or earlier".
- **Not known is said, never guessed.** A company missing from the file, or a file older than five days, gives no `watch` at all.
- **Series BE alone** says the file gives no reason: new listings can start there too.
- **Never suggested:** shares at any level but `none` are kept out of "Fits my profile" and the picks in a plan, and the page names those that would have passed.

## Limits

- A stage changed during the day is known only after that evening's file.
- Notices are read from their text. One laid out in a new way gives nothing, and the share isn't marked until it takes effect.
- BSE's own lists aren't read. NSE and BSE usually act together, but that wasn't checked.
