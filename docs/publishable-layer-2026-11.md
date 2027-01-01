# Publishable layer: what the public site may show (M4.3), 27 Nov 2026

M4.3 asks that the public site serve only what PLAN §4 marks as publishable: EOD or delayed
prices, our own scores and signals, and headlines with links. This audit goes through every API
endpoint, names the source behind each field, and gives its §4 status. Sign-off is the owner's
call; the four changes at the end are what stands between today's API and a public one.

Legend: ✅ publishable as is · ⚠️ allowed for now, replace before going public · ❌ must not be public.

## Endpoint by endpoint

| Endpoint | What it serves | Source | §4 | Note |
|---|---|---|---|---|
| `/health` | status, data source | — | ✅ | |
| `/market/indices`, `/market/overview`, `/sectors` | index levels, day change, breadth, sector moves | Supabase `live_prices`: written by `prices` (Yahoo, ~15 min delayed) or by `realtime` / the scheduler's Upstox path when a token is fresh | ❌ when from Upstox, ⚠️ when from Yahoo | Upstox quotes need a redistribution licence. **Change 1** |
| `/stocks`, `/stocks/search`, screener filters | price, change, market cap, ratios, score | `live_prices` as above; ratios and score inputs from Supabase `stocks` (`fundamentals` job: Yahoo; promoter holding: Yahoo "insiders", Screener.in fallback for gaps) | ❌ / ⚠️ | Screener.in is ❌ for public; Yahoo ⚠️. **Changes 1, 2** |
| `/stocks/{symbol}` | the above plus the score breakdown | as above | ❌ / ⚠️ | **Changes 1, 2** |
| `/stocks/{symbol}/history` | price chart | Yahoo's chart endpoint, fetched live by the API (`sources/chart.py`) | ⚠️ | **Change 3** |
| `/stocks/{symbol}/financials` | quarterly and yearly results | NSE results feed + SEBI integrated-filing XBRL (`data/financials.json`) | ✅ | derived figures |
| `/stocks/{symbol}/holders` | promoter %, FII/DII split, pledges | NSE shareholding patterns (`data/holders.json`) | ✅ | |
| `/stocks/{symbol}/events` | notable filings (title + link), insider trades, bulk/block deals | NSE announcements, SEBI PIT disclosures, NSE deals files (`data/events.json`) | ✅ | headlines link to the filing |
| `/stocks/{symbol}/dividends` | dividends, splits, bonuses | NSE corporate actions (`data/dividends.json`) | ✅ | |
| `/stocks/{symbol}/news`, `/news` | headlines | public RSS (ET, Mint, BS, Google News) | ✅ | headline + link only, as served |
| `/alerts` | moves, volume, results, orders, stakes, pledges, big deals | lake-derived from bhavcopy and NSE filings (`data/alerts.json`) | ✅ | EOD |
| `/economy` | repo rate, CPI, IIP, forex reserves, 10-year yield | BIS, MoSPI, IMF and OECD via FRED (`data/economy.json`) | ✅ | public statistics; keep the source line shown |
| `/geopolitics`, `/geopolitics/analogues*` | sector signals and past analogues | RSS headlines + GDELT + bhavcopy (`data/geo_analogues.json`) | ✅ | our own analysis |
| `/learn/metrics` | teaching content | ours | ✅ | |
| `/ipos` | open and upcoming issues, live subscription | NSE website API (`sources/nse_ipo.py`) | ⚠️ | §4: prototype only. **Change 4** |
| `/ipos/pipeline` | RHPs filed in the last 45 days, price-band filings, prospectus flags | SEBI's register of red herring documents, PDFs scanned by our rules (`jobs/ipo_pipeline.py`, `data/ipo_pipeline.json`) | ✅ | added 12 Dec: titles, dates and links as filed, plus our own findings |
| `/ipos/listings` | recent listings and gains | NSE past issues + `live_prices`, and the bhavcopy's last close | ⚠️ | follows Changes 1 and 4 |
| `/ipos/record` | what past IPOs did, in counts and percentiles | NSE past issues + bhavcopy (`ipo_record.py`, `data/ipo_record.json`) | ⚠️ | added 25 Dec: counts only, but the source follows Changes 1 and 4 |
| `/mf/categories`, `/mf/funds`, `/mf/funds/{code}` | fund categories with medians; direct-plan growth funds with returns, consistency against the category, volatility, drawdown, weekly NAVs | AMFI's public NAV files (`jobs/ingest_mf.py`, `data/mf.json`) | ✅ in §4, **in question** | added 12 Dec: NAVs as published by AMFI, the figures our own analysis. AMFI's terms may not allow this: see "Open question" below. `expense_ratio` is null for every fund |
| `/prospectus/rules`, `/prospectus/scan` | rule list; scan of a PDF the user uploads (not stored) | our rules (`rhp.py`) | ✅ | |

## Open question: AMFI's terms of use (22 Dec 2026)

AMFI's terms (https://www.amfiindia.com/terms-of-use, read 22 Dec 2026) allow personal, non-commercial use only.
Without written approval they bar publishing the site's content, making derivative works from it, and storing a
significant part of it.

- **Expense ratios:** not fetched, stored or published. The API's `expense_ratio` stays null until this is settled.
- **NAVs, already in use:** the same question applies to the AMFI NAV data in `data/mf.json`, which is in this public
  repository and behind `/mf/*`, and to the NAV history in the lake. It comes from portal.amfiindia.com, where we
  found no separate terms. The ✅ above was given on access alone (public, no login), without looking at the terms.

The data and its daily ingest are unchanged: what to do is the owner's decision. A permission request covering both
is drafted in `docs/amfi-permission-request.md`; it has not been sent.

## SEBI's 30-day rule for price data used in education (found 25 Dec 2026)

SEBI's circular of 8 May 2026 (HO/47/17/12(11)2025-MRD-POD3/I/11107/2026, in force since 1 July) lets
market price data be shared for investor education only with a lag of thirty days, and says a person engaged solely
in education shouldn't use the last thirty days' prices of any security. SEBI repeated both in press release 48/2026.
So the ✅ marks above for prices, charts and anything worked out from them are **open again**: whether and how the
rule binds StockSense is the first question for the lawyer (`docs/launch-checklist.md`, step 1).

### What comes from share or index prices

With `STOCKSENSE_DELAYED_PRICES=on` all of it stands as it did on one evening at least 30 whole days back (decision 47). `tests/test_delayed_api.py`
asks every route with every newer price changed, and fails if an answer differs or dates a price later. A new route or data file fails it until it is put in one of these lists.

| Endpoint | What in it comes from prices | With the switch on |
|---|---|---|
| `/market/indices`, `/market/overview` | index levels, day moves, risers and fallers, breadth, sector moves | that day's; SENSEX left out (no end-of-day source of ours) |
| `/stocks`, `/stocks/search`, `/stocks/{symbol}` | price, day move, market value, P/E, P/B, dividend yield, year's high and low, the score and its peers' P/E range, sorting and filters | that day's; P/B left out, and a P/E only Yahoo has |
| `/stocks/names` | only the order: the largest market value first | that day's order |
| `/stocks/{symbol}/history` | charts, and dividends as a share of the price | end that day; no 1-day chart |
| `/stocks/{symbol}/trading` | past moves, falls, volume, what similar shares did | worked out again as of that day |
| `/stocks/{symbol}/financials` | how the share moved after results | only moves complete by then; results themselves are current |
| `/stocks/{symbol}/events`, `/alerts` | bulk and block deals, insider trades with their value, price and volume alerts | later ones left out; filings are current |
| `/stocks/{symbol}/dividends` | the note on yield | the year up to that day; dividends themselves are current |
| `/learn/metrics` | the P/E range and the market's P/E beside its past | that day's |
| `/learn/sip-history`, `/learn/crashes`, `/geopolitics/analogues*` | studies of index prices | worked out again with prices up to that day |
| `/themes`, `/themes/{id}` | sizes, P/E, falls, rupees traded, how often small shares halved | that day's; filings and orders are current |
| `/etfs`, `/etfs/{symbol}` | closing price, gap to the NAV, rupees traded, what the price did in a year | worked out again with prices up to that day; NAVs end there too, because a newer NAV beside an older price would give a wrong gap |
| `/ipos/listings` | price, first day and gain since the issue | that day's; none for a share that listed later |
| `/ipos/record` | what past IPOs did on the first day and after | worked out again with prices up to that day |
| `/ipos/pipeline`, `/prospectus/rules`, `/prospectus/scan` | how past IPOs with a flag did | left out until the study itself is old enough |
| `/health` | counts, the dates of files | of the delayed files |

**Not from prices:** `/directory`, `/addresses`, `/stocks/{symbol}/business`, `/sectors`, `/stocks/actions`, `/stocks/{symbol}/holders`, `/stocks/{symbol}/concall`, `/economy`, `/calendar`, `/news`, `/stocks/{symbol}/news`, `/geopolitics`, and
`/ipos` (offer prices and bids). `/mf/*` serves NAVs, which funds publish. The circular doesn't mention them, so they are left alone and are a question for the lawyer.

**Files:** `charts`, `trading`, `alerts`, `events`, `financials`, `dividends`, `valuation_context`, `sip_history`, `crash_replay`, `geo_analogues`, `rhp_evidence`, `ipo_pipeline`, `ipo_record` and `etfs` get a delayed twin; `snapshot`'s prices are dropped as it is read.
The reason each other file needs none is in `NOT_PRICED` (`backend/stocksense/delayed.py`).

**Pages** work out more from those answers in the browser: what you own, the practice portfolio with its safety sales and tax sketch, fits my profile, the plan's companies, tip check, compare and what changed. They get no newer price, so they can't show one.
A pasted tip and a broker's file are read in the browser too. A file's own "worth today" column belongs to the person who brought it.

**Written into the code:** the bad case of a plan (`BAD_POINTS` in `frontend/lib/goals.ts`) and the results quoted on `/how-it-works` come from studies that used index and share prices up to the day each was run. The switch doesn't change them.

## The four changes before going public

1. **EOD prices in Supabase, never Upstox.** The public deployment must not read quotes the
   `realtime` job or the scheduler's Upstox path wrote. The simplest safe layout is to keep
   Upstox quotes in a table the public API never reads, and have the engine publish each day's
   close and change from the bhavcopy (already in the lake) into the table it does read. Yahoo's
   delayed quotes can bridge the gap but are ⚠️. *Writes to Supabase: needs the owner's go-ahead.*
2. **Fundamentals and promoter holding from filings.** Done in the lake and compared across the
   market (M1.2, M1.3); switching the published score is one `rescore --fundamentals filings
   ... --apply` and the promoter switch is one more (`docs/fundamentals-from-filings-2026-11.md`,
   `docs/promoter-holding-switch-2026-11.md`). That also retires the Screener.in fallback for
   anything shown. *Supabase writes: awaiting the owner.*
3. **Charts from our own EOD history.** The API fetches Yahoo charts live. A public API with the
   college PC off can't read the lake, so the engine would publish adjusted daily closes (one row
   per stock per day, about 2,600 rows a day) to Supabase or a static file the API serves, the
   same way `financials.json` is served today. Intraday ranges (1d, 5d) would then be dropped or
   shown as EOD only.
   *Done 30 Nov, except where the file is published:* `charts-export` (a daily engine step) writes
   `backend/data/charts.json` from `eod_adjusted` and NSE's index closes: the last 260 sessions'
   closes and five years of week-end closes for 3,026 symbols (main-board equity that traded in
   the last month, plus NIFTY50, BANKNIFTY and INDIAVIX), about 10 MB. The API serves 5d, 1mo,
   6mo, 1y and 5y from it; only the intraday 1d chart, SENSEX (a BSE index) and symbols the file
   lacks still go to Yahoo. Checked against Yahoo on 30 Nov for NIFTY50, BANKNIFTY, INDIAVIX and
   six stocks: the year of daily closes is identical, and so are the weekly closes once Yahoo's
   week stamps are lined up. The file is kept out of git (rewritten daily); publishing it beside
   the public API (Supabase storage or the deploy) is part of M4.1.
4. **IPO data from filings, not NSE's site API.** For production, build open/upcoming issues from
   SEBI's offer documents (the register `ingest-rhp` already reads) and exchange circulars; keep
   live subscription numbers out of the public site until a sanctioned source is found.
   *Started 12 Dec: `/ipos/pipeline` lists upcoming mainboard issues from SEBI's register alone (RHP and
   price-band filings), each prospectus scanned before the issue opens. What remains: opening and
   closing dates and the price band as numbers (they are in the price-band addendum, not yet parsed),
   and SME issues, which file with the exchanges. Until then the public site can show the pipeline and
   drop the NSE board.*

## Checklist for sign-off

- [ ] No public endpoint serves Upstox data (Change 1)
- [ ] No public field comes from Screener.in (Change 2): built, `STOCKSENSE_NO_YAHOO=on` (decision 62)
- [ ] Yahoo removed from scores (Change 2), quotes (Change 1) and charts (Change 3), the intraday 1d chart and
      SENSEX included: built, the same setting. The owner decides when, because about a quarter of the scores go with it
- [ ] IPO pages use filings, or are marked as a prototype (Change 4)
- [x] Filings, holdings, events, dividends, alerts, economy, geopolitics, news and mutual funds (AMFI NAVs) already
      publishable as served (headlines and filings shown as title + link)
- [x] Nothing behind bot protection is collected (NSE's deals API is skipped for its public
      archive files; BSE's API isn't used)
