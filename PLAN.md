# StockSense — Plan

> **StockSense teaches beginner investors how to judge a company.** For every stock it
> shows which metrics matter (P/E, ROE, debt/equity, margins, growth, promoter holding),
> the range each should sit in for that sector, and where the company sits today — the
> score and its metric-by-metric breakdown explain; they never tip.
>
> Behind it sits an internal research engine for Indian markets ("our own Bloomberg"):
> 16 years of prices, F&O, filings, macro and world news on the college PC, which keeps
> the numbers trustworthy and adds context such as how sectors react to events. The
> public site is built on the parts we're allowed to publish.
>
> This file is the roadmap for everyone working on the repo, people and AI agents.
> Work one milestone at a time, on a branch, and open a PR. Tick boxes in the PR
> that completes them.

---

## 1. Rules for every session

1. **Keep the golden UI.** The frontend's look (dark, gold `#C9A84C`, green, cream text,
   Playfair Display / DM Sans / JetBrains Mono, constellation landing) is the design.
   Add features inside it; don't restyle. Two redesigns were tried and rejected.
   *Since 22 Dec this covers the classic interface only (tag `ui-classic-2026-12-22`). The owner asked for a new
   one, which lives beside it with a switch: `docs/ui/design-system.md`.*
2. **Branch → PR → review.** Never commit to `main` directly. One milestone per branch
   (`m2-fundamentals-xbrl`, …). PRs list which acceptance criteria they meet.
3. **No AI attribution** in commits, PRs, READMEs, changelogs or author fields.
4. **Secrets stay out of git.** `.env` files are copied by hand. If a key is ever
   printed or committed, say so and rotate it.
5. **Data must be legal for its use.** Check §4 before adding a source. No bypassing
   logins, paywalls, CAPTCHAs or bot protection; no extracting keys from other apps;
   no republishing paid data.
6. **Teach, don't tip.** Every number a user sees should come with what it means and
   what range is healthy for that kind of company. **Not investment advice.** Internal research is fine. Anything public describes
   ("historically, X tended to…"), never recommends ("buy X"). Public buy/sell calls
   would need SEBI research-analyst registration.
7. **Tests with every feature.** Backend: `cd backend && pytest` (offline, fast).
   Network calls are injected so tests use fixtures.
8. **Ask before destructive actions** on shared data (deleting rows, dropping tables,
   rewriting history).

---

## 2. Where things stand (18 Oct 2026)

| Area | State |
|---|---|
| Data pipeline (`backend/stocksense`) | Prices, fundamentals, ownership, scores for ~2,600 NSE stocks → Supabase. Upstox realtime feed. Engine lake (college PC): NSE prices 2010→ (adjusted), every NSE index 2012→, global macro, GDELT 2013→ (~45 GB). |
| REST API (`backend/stocksense/api`) | Overview, screener, stock detail + score breakdown + peers, history, news/geopolitics (rules), IPOs, prospectus scanner. Not deployed. |
| Frontend (`frontend/`) | Golden UI. Dashboard index prices are live; other panels use sample data in `lib/constants.ts`. |
| Geopolitics engine | Live: keyword rules over RSS (`geo.py`). Historical: event study (M3.1) — what each sector did after crude, rupee, US-market and conflict events since 2012 (`/geopolitics/analogues`). Market events show real effects; news-coverage events are near chance level. First model experiment (`ml/sector_gbm.py`): small ranking signal from market state only; GDELT coverage adds nothing. |
| Infra | Supabase free tier. CI on every PR (`.github/workflows/ci.yml`). Scheduled pipeline ready (`pipeline.yml`), waiting for repo secrets. No deployment yet. |
| College PC (engine) | Set up 14 Oct (M0.1–M0.3): repo at `C:\Users\PRO-LAB-2\stocksense-web`, Python 3.12 envs `backend/.venv` (API) and `backend/.venv-ml` (PyTorch CUDA 13.2), A5000 verified, every data source reachable without a proxy, data lake at `E:\stocksense\lake` with daily `live_prices` snapshots (`lake-prices`). No scheduler, backups or remote access yet (M0.4, M0.5). Details: `docs/college-pc-setup.md`. |

Open user actions: run `backend/schema.sql`; decide on `stocksense cleanup --apply`
(41 delisted stocks); rotate the old Upstox token and Superdesign key; add the
`SUPABASE_URL` and `SUPABASE_SERVICE_KEY` repository secrets to switch on the scheduled
pipeline; check college IT policy on long-running jobs and remote access before M0.4/M0.5.

---

## 3. Architecture

```
                    COLLEGE PC (engine — private)                         CLOUD (public)
┌──────────────────────────────────────────────────────────┐
│ Ingestion jobs (python -m stocksense <job>, scheduled)    │
│   prices · filings · holdings · deals · flows · news ·   │      ┌─────────────────────┐
│   F&O · macro · GDELT                                     │      │ Supabase            │
│        │                                                  │      │ (publishable layer) │
│        ▼                                                  │ ───► │ stocks, prices,     │
│ Data lake: Parquet + DuckDB (time series)                 │      │ scores, signals     │
│            LanceDB / pgvector (documents, embeddings)     │      └─────────┬───────────┘
│        │                                                  │                │
│        ▼                                                  │      ┌─────────▼───────────┐
│ GPU (A5000 24 GB): embeddings, local-LLM labelling,       │      │ Public API + site   │
│   fine-tuning, nightly inference, filings Q&A             │      │ (Render/Railway +   │
│        │                                                  │      │  Vercel)            │
│        ▼                                                  │      └─────────────────────┘
│ Internal API (FastAPI) + Terminal UI (golden UI)          │
│   reached only through Tailscale / Cloudflare Tunnel      │
└──────────────────────────────────────────────────────────┘
```

- **Two tiers of data.** *Internal* (anything we may use privately, incl. real-time
  from a personal broker API) stays on the college PC. *Publishable* (EOD/delayed
  prices, our own scores and analysis) is pushed to Supabase for the public site.
- **The college PC is the engine, not the server.** The public site never depends on
  it being up. Nightly backup of the data lake to cloud storage.
- **One code style everywhere:** each source is a module in `stocksense/sources`, each
  job in `stocksense/jobs`, pure logic in top-level modules, thin API routes.

Target repo layout (additions in **bold**):

```
backend/stocksense/
  sources/   nse_ipo, chart, news, yahoo, upstox, … **bhavcopy, xbrl, shareholding,
             announcements, deals, flows, fno, rbi, gdelt**
  jobs/      … **ingest_* per source, backup, train_*, infer_***
  **lake.py**        DuckDB/Parquet paths and helpers
  **models/**        geopolitics + filings models, each with train/eval/infer
  api/       app.py, schemas.py (+ routers as it grows)
**ml/**                notebooks/experiments that aren't production code yet
```

---

## 4. Data sources

"Internal" = fine for our own research. "Public" = fine to show on the public site.

| Source | What | Access | Internal | Public | Refresh |
|---|---|---|---|---|---|
| NSE bhavcopy archives | EOD prices, volumes, all stocks, 10+ yrs | Public download | ✅ | ✅ (EOD) | Daily |
| NSE F&O bhavcopy | EOD options/futures, open interest | Public download | ✅ | ✅ (EOD) | Daily |
| Upstox / Kite Connect | Real-time quotes and ticks | Personal API account | ✅ | ❌ needs redistribution licence | Live |
| NSE/BSE financial results (XBRL) | Quarterly P&L, balance sheet, cash flow | Public filings | ✅ | ✅ (derived figures) | Quarterly |
| Shareholding patterns, SAST | Promoter/FII/DII/MF holdings, pledges | Public filings | ✅ | ✅ | Quarterly / event |
| Insider trading (PIT), bulk & block deals | Who bought/sold | Public disclosures | ✅ | ✅ | Daily |
| Corporate announcements | Orders, results dates, board meetings | NSE/BSE feeds | ✅ | ✅ (headline + link) | Live |
| NSE board meetings, holiday list | Results dates, trading and settlement holidays | NSE website API | ✅ | ✅ (date + link) | Daily |
| RBI policy schedule | Dates of the rate decisions | RBI press release, once a year | ✅ | ✅ | Yearly |
| NSE extra-watch lists (ASM, GSM, ESM), price bands, suspension notices | Limits on trading a share, delivery only, suspended or trading weekly | NSE daily files and circulars | ✅ | ✅ (status + link) | Daily |
| FII/DII flows | Daily cash-market flows | NSE reports | ✅ | ✅ | Daily |
| NSE IPO data | Open/upcoming issues, subscription | NSE website API | ✅ | ⚠️ prototype only; prefer filings/BSE for production | 5 min while open |
| SEBI DRHP/RHP PDFs | Prospectuses | Public | ✅ | ✅ (our analysis) | Per issue |
| Annual reports, concall transcripts | Text for Q&A / summaries | Company sites, exchange filings | ✅ | ✅ (our summaries, short quotes) | Per filing |
| Yahoo Finance | Fundamentals, charts, indices | yfinance / chart endpoint | ✅ | ⚠️ replace with filings + bhavcopy before going public | Daily |
| GDELT 2.0 | Global events, themes, tone since 2015 | Public | ✅ | ✅ | 15 min |
| News RSS (ET, Mint, BS, Google News) | Headlines | Public RSS | ✅ | ✅ (headline + link only) | 15 min |
| RBI DBIE, MOSPI, data.gov.in | Rates, CPI, IIP, forex, trade | Public | ✅ | ✅ | As released |
| AMFI NAV files (NAVAll, NAV history report, scheme master) | Every mutual fund scheme's daily NAV, category, launch date, minimum investment | Public download (portal.amfiindia.com) | ✅ | ✅ (NAVs and our analysis); AMFI's terms of use question this, owner to decide (M5.3) | Daily |
| AMFI TER page (total expense ratios) | Every scheme's daily expense ratio, direct and regular plans | Public page, no login (amfiindia.com) | ❌ until the owner decides or AMFI agrees (M5.4) | ❌ same | — |
| Screener.in | Promoter/CAGR fallback | Scraping (light) | ⚠️ gaps only | ❌ | — |

Not allowed: logged-in/paid data from Trendlyne, Moneycontrol Pro, Bloomberg, Refinitiv,
broker back-ends; anything behind bot protection.

**Open decision (before Phase 5):** delayed/EOD prices on the public site (free, safe) or
licensed real-time (cost, paperwork).

---

## 5. Phases and milestones

Each milestone: one branch, one PR, acceptance criteria met, tests pass, docs updated.

### Phase 0 — Foundation

- [x] **M0.1 Merge & move.** PRs for `overhaul-2026-10-06` and `backend-api-2026-10-14`
  merged into `main`; repo cloned on the college PC; `.env` files copied by hand; keys
  rotated. *Accept:* `cd backend && pytest` passes on the college PC; `python -m stocksense api` serves `/health` with `data_source: supabase`.
  *Done 14 Oct: 71 tests pass; `/health` → supabase, 2,646 stocks. Key rotation not confirmed yet (§2).*
- [x] **M0.2 GPU & network check.** *Accept:* PyTorch sees the A5000 (`torch.cuda.is_available()`); NSE archives, Yahoo, GDELT, RSS all reachable from the campus network (or a documented workaround).
  *Done 14 Oct: all reachable, no proxy; only BSE's API refuses (its bot protection, not the campus).*
- [x] **M0.3 Data lake skeleton.** `stocksense/lake.py` with raw/clean/feature folders, DuckDB catalogue. *Accept:* one job writes Parquet and DuckDB can query it; layout documented in `backend/README.md`.
  *Done 14 Oct: `lake-prices` writes 2,648 rows to `clean/prices/`, `lake-query` reads them back.*
- [ ] **M0.4 Scheduler & backups.** Jobs run on a timetable (cron/systemd or the existing `scheduler`); nightly lake backup to cloud storage. *Accept:* a week of unattended runs with logs; restore tested once.
  *Part done 27 Nov: Task Scheduler runs `engine-daily` Mon–Sat 19:30 and `--weekly` Sunday since 25 Nov, one line per run in `<lake>/runs.jsonl`. Data checks now flag patterns (a feed failing) and list single late filers as notes, so a clean day reads OK. `python -m stocksense backup` copies what's new in the lake (54 GB in all: 48 GB raw, 5.5 GB clean) to a folder, never deletes from it, and restore-tests five datasets row for row; tried on three real datasets, identical. Waiting on a destination off this machine (external drive or a synced cloud folder), then a week of runs with the backup in the nightly script.*
- [ ] **M0.5 Private access.** Tailscale or Cloudflare Tunnel to the internal API/UI. *Accept:* reachable from a laptop off-campus; not reachable from the open internet.

### Phase 1 — Core datasets (validation checks on every one: row counts, ranges, gaps, duplicates)

- [x] **M1.1 EOD prices** from bhavcopy, 10+ yrs, adjusted for splits/bonuses (corporate actions). *Accept:* spot checks against exchange data for 10 stocks; adjustment verified on 3 known splits.
  *Done 18 Oct: 4,167 trading days 2010→2026 in the lake (`eod_prices`, `eod_adjusted`); 8 of 10 large caps match Yahoo to the paisa, RELIANCE/ITC differ <2% only before their demergers (method noted); NESTLEIND, HDFCBANK, RELIANCE splits exact. `ml/checks/eod_spot_check.py`.*
- [x] **M1.2 Fundamentals from XBRL** filings (quarterly + annual). *Accept:* revenue/profit for 20 large caps match published results; scoring switched from Yahoo to these numbers behind a flag, scores compared.
  *Part done 25 Nov: quarterly results 2005 → Sep 2026 (NSE results feed to Dec 2024, SEBI integrated-filing XBRL after, balance sheets from Mar 2025) for 17 of the 20; 78 of 89 judged FY2023–26 comparisons within 2% (profit 49/53, misses only HDFC Bank where we match its reported figures). `rescore --fundamentals filings` compares scores (median move 2; max 13, Titan, where filings supply an ROE Yahoo lacks) and saves only with `--apply`. 26 Nov: 50 companies (6,252 filings): profit 154/168 within 2% (92%); revenue 58% — filed revenue includes excise/other operating income that Yahoo nets out (IOC, ITC). Excise is now netted out where filings separate it (IOC, ITC within 1.3%). 27 Nov, done: the whole market, 17,301 filings for 2,347 companies, filed inputs for 2,094; scores compared across the market (median move 1, verdict band changes for 5%), with differences traced to definitions (lease liabilities, one-off items). Switching the published score is one `--apply` command, awaiting a go-ahead because it writes to Supabase. 30 Nov: the full backfill finished (165,224 filings, 2,405 companies). Filed 3-year growth now covers 1,590 companies, 63% within 5 points of Yahoo's. The two cover different years: exactly three years to the latest quarter, against Yahoo's annual statements. Filed growth is left out for 10 excise-industry companies whose excise share moved (the cigarette cess became excise in Feb 2026). `docs/fundamentals-from-filings-2026-11.md`.*
- [x] **M1.3 Shareholding & pledges.** *Accept:* promoter %, FII %, DII %, pledge % history for any stock; matches filings for 10 samples.
  *Part done 26 Nov: promoter/public % by quarter (2015→2026) and promoter pledges for every listed equity: the first full pass covered 2,371 companies, 44,583 company-quarters and 1,458 pledge snapshots, refreshed weekly via `engine-daily --weekly`. Every latest pattern adds to 100%. Yahoo's "insiders" (the score's input) is >5 points off filed promoter holding for 1,159 of 2,242 scored companies (52%); switching is one command (`docs/promoter-holding-switch-2026-11.md`), awaiting a decision. FII/DII/mutual fund/insurer/retail split from the latest filed pattern (XBRL); 45 of 45 companies with a promoter match their filed pattern exactly (`ml/checks/shareholding_spot_check.py`). Served at `/stocks/{symbol}/holders`; the promoter metric gains a trend note and pledge warning. 28 Nov: the split now goes back about three years (12 quarters, as far as NSE lists) for the 1,000 largest companies, 934 of them with five or more quarters (`ingest-shareholding --top 1000 --history 20`). Foreign plus domestic institutions never exceed the public's share in any of 11,893 company-quarters. The holders tab says how foreign investors, mutual funds and domestic institutions moved over the year, and the screener filters for funds buying (339 companies). Still to do: smaller companies have the latest split only, and pledges have history only from the weekly snapshots.* Done 28 Nov: promoter pledges are read from each quarter's pattern too (both the pre-2024 single column and the newer pledge/encumbrance split), so pledge history now runs back with the FII/DII split: 2,252 companies have a year or more, 837 have about three years (the 1,000 largest; NSE's archive keeps about 12 quarters of XBRL). Checks: the pattern's pledged share matches NSE's pledge disclosures within a point for 1,395 of 1,404 companies (99%; `ml/checks/pledge_spot_check.py`), and 22,017 of 22,067 company-quarters match their filed pattern (promoter total and a split adding to 100%; the rest are BSE Ltd's old rows and a few summaries NSE never corrected). The holders tab shows the pledge trend, the screener filters on pledges, and alerts fire on pledge moves in new patterns.*
- [x] **M1.4 Announcements, insider trades, bulk/block deals, FII/DII flows.** *Accept:* daily ingestion, deduplicated, searchable by symbol and date.
  *Part done 19 Oct: 1.37 M announcements since 2015 and 337k insider trades (Nov 2015 → May 2026; since then NSE takes them as XBRL filings, read from 23 Dec by `ingest-insider`), daily, deduplicated, searchable (`filings SYMBOL`). FII/DII cash flows collected daily from 16 Oct 2026 (NSE serves only the latest day). Done 27 Nov: bulk and block deals collected daily from NSE's public archive files (`bulk.csv`, `block.csv`; its deals API stays behind bot protection), one `deals` partition per trading day, history from 27 Nov (126 deals that day); shown on the company Filings tab and as big-deal alerts (₹10 crore+). Limits: insider trades after May 2026 aren't in NSE's feed for any company (rechecked 27 Nov, by date and by symbol), and deals and FII/DII history start when collection did.*
- [x] **M1.5 F&O EOD** (option chain snapshots, OI, PCR). *Accept:* history for NIFTY/BANKNIFTY and F&O stocks.
  *Done 19 Oct: 4,163 days 2010→2026 of every contract (`fno_prices`) and a per-underlying summary (`fno_summary`: OI, put/call ratios, max-OI strikes). NIFTY/BANKNIFTY on every day; near-month futures sit 0.19%/0.22% (median) above spot, 99% of days within 0.9%. `fno_summary_current` maps renames (INFY history from 2010).*
- [x] **M1.6 Macro** (RBI rates, CPI, IIP, forex reserves, crude, USD/INR). *Accept:* tidy time series with release dates (no look-ahead).
  *Part done 18 Oct: every NSE index since Feb 2012 (`index_prices`) and full daily history of crude, gold, copper, gas, USD/INR, dollar index, US 10y, S&P 500, VIX (`macro_prices`). Done 27 Nov: `india_macro` (`ingest-india-macro`, weekly in the engine) adds the RBI repo rate (every change since 2005, BIS), CPI and inflation (Jan 2013 → Dec 2025, MoSPI; the API doesn't serve the new 2024 base yet), IIP and growth (2013 → Sep 2026, MoSPI, both bases), forex reserves (IMF via FRED) and the 10-year G-sec yield (OECD via FRED), each with the date it became public; `as_of(series, day)` returns only what was known that day.*

### Phase 2 — Terminal (inside the golden UI)

- [x] **M2.1 Wire existing panels to the API**: dashboard, screener, stock analysis, IPO analyser, geopolitics, RHP scanner. *Accept:* no panel uses `lib/constants.ts` sample data; the look is unchanged.
  *Done 27 Nov: all six panels read the API (`frontend/lib/api.ts`, `NEXT_PUBLIC_API_URL`). Dashboard: indices, sector moves, breadth, movers with scores, headlines, geopolitics banner. Screener: filters, teaching presets, sorting, paging. Stock analysis: the M2.3 company page. IPOs: open and upcoming issues, subscription by investor type, recent listings. Geopolitics: news-driven sector exposure and the M3.1 event study. RHP: uploads to the real scanner. Buy/sell wording removed throughout ("Strong Buy", BUY/WATCH, Subscribe/Risky). Fixed on the way: mainboard IPOs missing from listings (NSE now labels them "Equity"), NCD tranches shown as IPOs, and the stock universe frozen at 14 Oct (the cloud pipeline reads the committed NSE list; refreshed to 2,633). `lib/constants.ts` keeps only UI settings plus sample data for paper trading, niche picks and profile (accounts work, M4.4).*
- [x] **M2.2 Command bar**: `INFY ⏎` opens a company, `INFY FA` financials, `INFY HDS` holders, `INFY N` news, `IPO`, `GEO`, `FLOWS`. Keyboard navigation throughout. *Accept:* every screen reachable without a mouse.
  *Done 27 Nov: the command bar sits in the top bar of every screen (`/` or Ctrl+K). `SYMBOL` opens a company, then `FA` financials, `HDS` holders, `DVD` dividends, `RV` peers, `N` news (new `/stocks/{symbol}/news`: headlines that name the company); `DASH`, `EQS`, `ANA`, `IPO`, `GEO`, `RHP`, `PT`, `MF`, `NICHE`, `PROF` open screens; type-ahead turns names into symbols. The company page follows the address (`?s=TCS&tab=financials`), so links and back/forward work. `FLOWS` waits for data: NSE serves only the latest day of FII/DII flows and the engine has collected two days so far; a flows screen once a few weeks exist.*
- [x] **M2.3 Company page**: overview, financials (from M1.2), holders (M1.3), events, news, peers, score breakdown. *Accept:* parity with the data available for 20 sample stocks.
  *Backend ready 26 Nov: `/stocks/{symbol}` (score breakdown in three layers + the company's own history, peers, `available` panels), `/financials` (12 quarters, 6 years, margin vs its five-year range, market reaction to each result), `/holders` (promoter %, FII/DII, pledges, trend note), `/dividends` (every company: years, streak, yield, splits/bonuses). 27 Nov: the UI is live in the golden design: the Analysis screen reads the API for any NSE company (type-ahead search, `?s=SYMBOL` links, price chart by range) with tabs for the score breakdown (peer position, healthy ranges, stage/market/history notes), financials (12 quarters, 6 years, margin vs its own range, market reaction to each result), holders (ownership split, promoter trend, pledges), dividends and sector peers. 20 sample stocks (INFY, TCS, HDFCBANK, ICICIBANK, RELIANCE, ITC, HINDUNILVR, SBIN, BAJFINANCE, LT, MARUTI, SUNPHARMA, TATAMOTORS, ADANIENT, ONGC, ETERNAL, PAYTM, IRCTC, LICI, COALINDIA) open with every panel their data supports and no runtime errors; panels without data hide. 27 Nov, done: a News tab (headlines that name the company), the last two weeks' alerts on every company page, and a Filings tab (`/stocks/{symbol}/events`, `events-export` daily): the past year's notable announcements for 2,471 companies, grouped (results, orders, deals, capital, ratings, management, business, exchange queries, legal, red flags such as defaults, insolvency, forensic audits or an auditor resigning), each linking to the filing; routine notices are left out and red flags always shown. Plus promoters', directors' and key managers' market purchases and sales for 906 companies (NSE's insider feed in the lake ends May 2026). Results for the whole market: 1,677 companies have a financials tab after the `--all --recent` run.*
- [x] **M2.4 Watchlists & alerts**: price moves, unusual volume, pledge changes, large orders, results dates. *Accept:* alerts fire on historical replay of a known event.
  *Part done 26 Nov: alert rules over the lake (`alerts.py`, `python -m stocksense alerts --date --symbols`): 5%+ moves vs NIFTY, 3× volume, results filed, order wins, promoter stake ±1 pt, pledge ±2 pts. Replaying 27 Jan 2023 (Adani sell-off) fires on Adani Enterprises, Ports and Green and nothing on TCS or a control day (`ml/checks/alerts_replay.py`). 27 Nov: delivered to the site. `alerts-export` (daily in the engine run) writes every company's alerts over the last 10 sessions to `data/alerts.json` (4,168 for 12–26 Nov); `/alerts` filters by symbols, kind and sessions. Watchlists are saved in the visitor's browser: ☆ Watch on a company page, and the dashboard shows each watched company's price, score and latest alert; company pages show their last two weeks. Server-side watchlists and notifications come with accounts (M4.4).*

### Phase 3 — Intelligence (GPU)

- [x] **M3.1 Event study engine (no ML).** For each event type (crude spike, conflict, rate change, rupee move, tariff…), sector excess returns vs NIFTY over 1/3/10 days across history. *Accept:* "historical analogues" table per event type with sample sizes and confidence intervals; served by the API.
  *Done 18 Oct: 12 event types (crude, rupee, US markets, gold, GDELT conflict/India–Pakistan/China/Middle East/sanctions), 481 episodes since 2012, n + 95% CI per sector and horizon; `/geopolitics/analogues`. Results: `docs/event-study-2026-10.md`. 27 Nov: RBI rate cuts (22) and rises (12) added from M1.6; PSU banks lag NIFTY after cuts (−1.7% over three days, 4 of 22 beat it). Tariffs wait for a headline archive (M3.2).*
- [ ] **M3.2 Labelled dataset.** Local LLM (e.g. Qwen 2.5 14B / Llama 3.1 8B) labels headlines + GDELT events with topic, region, affected sectors, direction. *Accept:* ≥50k labelled items; 500-item human-checked sample with measured agreement.
  *Prepared 22 Dec: schema and prompt (`stocksense/headline_labels.py`), tried on 300 headlines with two models. They agree on the topic for 74% (κ 0.69) but on whether a sector is affected for only 62% (κ 0.30), so that question needs rewriting before the 50,000-item run (`ml/reports/headline-labels-2026-12-22.md`).*
- [ ] **M3.3 Geopolitics models.** Fine-tuned FinBERT/DeBERTa-v3 classifier (topic/sector/direction) + embedding-based analogue retrieval + gradient-boosted model predicting next-day sector excess returns from daily features. *Accept:* see §6; beats the keyword-rule baseline (`geo.py`) on held-out later periods.
  *Part done: the gradient-boosted sector model runs on the CPU (`ml/sector_gbm.py`). 27 Nov: next-day IC 0.047 (t 7.5), positive in all 11 walk-forward test years, beating trailing-mean and momentum baselines; most of the signal is market data. India's macro series (M1.6), tried from their release dates, lower the IC, so the main model leaves them out (`ml/reports/sector-gbm-2026-11-27.md`). The classifier and analogue retrieval wait for the GPU.*
- [ ] **M3.4 Nightly signals.** Score new news, write `geo_signals` (sector, effect, strength, analogues, evidence links) to Supabase; `/geopolitics` serves models instead of rules. *Accept:* runs unattended for a week; model version recorded with every signal.
- [ ] **M3.5 Filings Q&A.** Vector index over annual reports, DRHPs, concall transcripts; local LLM answers with citations. *Accept:* 50 test questions, answers cite the right document/page ≥80% of the time.
  *Part done 28 Nov: the search half, on the CPU (`stocksense/filings_qa.py`, `python -m stocksense ask SYMBOL "question"`). It ranks the pages of a company's prospectus (468 extracted) with BM25, the company's name counting half and plain English mapped to prospectus terms. On 50 hand-checked test questions (`ml/filings_qa_eval.py`; settings chosen on 90 other questions), the top page holds the answer for 56%, the top 3 for 80%, the top 5 for 88%. Net worth is the weakest (the summary table is mostly numbers). Meeting the 80% bar needs the local LLM to read the top pages and cite one, which waits for the GPU. Earnings calls since 28 Nov (`ask SYMBOL "question" --calls`, the latest call by default; `--last N` for more): on 52 guidance questions from the M3.6 spot check, the top page is the guidance page for 19%, the top 5 for 56% (`ml/calls_qa_eval.py`); generic questions share few words with the answer, so the LLM matters more here. Annual reports since 30 Nov (`ingest-annual-reports`, `ask SYMBOL "question" --reports`): the latest report of the 500 largest, 465 companies and 154,325 pages (16 PDFs are scans with no text). On 55 hand-checked questions about 16 companies' reports (auditors, final dividend, CSR spent, AGM date; `ml/annual_reports_qa_eval.py`, 69 more on 24 other companies as the dev set), the top page holds the answer for 42%, the top 3 for 67%, the top 5 for 69%. Asked in the report's own words, the top 3 hold it for 89%; in plain English, 44%. BM25 settings make no difference beyond noise on the dev set, so the gap is vocabulary, which the LLM (rewriting the question, then reading the top pages) has to close.*
  *22 Dec: the reading half (`stocksense/filings_answer.py`, a local model through `llm.py`; `ask … --answer`), **switched off** with `STOCKSENSE_FILINGS_ANSWERS`. Right answer and right page on the held-out questions: prospectuses 84%, annual reports 75%, calls 56%, against 80%. With the answer's pages taken away it still answers wrongly for 34–35%; the bar for switching it on is 10%. No API route or page uses it; one that does must check the setting. What is missing: `ml/reports/filings-answers-2026-12-22.md`.*
- [ ] **M3.6 Concall summaries & guidance tracking.** *Accept:* summary + guidance changes for 50 companies' latest calls, spot-checked.
  *Part done 28 Nov, on the CPU without a language model: `ingest-transcripts` collects the call transcripts companies file with NSE (last 4 calls of the 500 largest: 1,549 transcripts, 461 companies); `stocksense/concalls.py` quotes management's reported results and forward-looking figures with their pages, and sets it beside the previous call's where both say the same kind of thing (repeated or changed). Served as the Earnings call tab (`data/concalls.json`: 410 companies, 309 with guidance; 70 with guidance matched to the previous call's, 77 repeated and 16 changed, e.g. Infosys revenue 1.5–3% → 1–2%, RVNL growth 15% → 10%, Sagility margins 24–25% → 25–26%). Spot check of the 50 largest (`ml/concall_spot_check.py`, `ml/reports/concall-spot-check-2026-11-28.md`): every quote is on the page it cites; read and judged, 80 of 86 highlights are reported results (93%) and 65 of 74 guidance lines are the company's guidance (88%); 14 of 16 changes are real, and 19 of 20 sampled repeats. Misses are mostly statements of fact; market figures without "we/our" are left out. Claiming guidance as new or dropped was wrong more often than right (the same guidance lands under another topic, or isn't picked up on one call), so it isn't claimed. 15 of the 50 (TCS, HDFC Bank, Airtel…) give no numeric guidance. Written summaries wait for the local LLM (GPU).*
  *22 Dec: written summaries (`stocksense/concall_summary.py`, a local model through `llm.py`; `concall-summaries`), **switched off** with `STOCKSENSE_CALL_SUMMARIES` and not in `data/concalls.json`. 334 of 419 companies get one, 35 of the 50 largest. Of 60 read against their transcripts, 8 have a misleading sentence; the bar is 1 in 50. The figures are right, but the sentence loses a condition or which business the figure is for. The API's `summary` field and its type are ready for when they pass. What is missing: `ml/reports/concall-summaries-2026-12-22.md`.*
- [x] **M3.7 Prospectus model.** Train on historical DRHPs + listing outcomes: which red flags actually preceded weak listings. *Accept:* evaluated on later IPOs; rules in `rhp.py` reweighted by evidence.
  *Done 28 Nov; re-run 29 Nov on all 468 IPOs since 2016 once SEBI's site was back. Litigation, criminal-case, regulatory, auditor and related-party rules now read the prospectus's own numbers. No flag predicts weak six-month returns. Criminal cases and large litigation go with a listing day 5–6 points weaker. The flags together score AUC 0.55 on the 240 IPOs from 2023 on. So the rules weren't reweighted: each finding shows its track record instead (`docs/prospectus-evidence-2026-11.md`).*

### Phase 4 — Public StockSense

- [ ] **M4.1 Deploy the API** (Docker on Render/Railway) with the read-only key and CORS for the site. *Accept:* `/health` public; uptime monitor.
  *Prepared 25 Dec: the API holds up under load, slow or missing Supabase and uploads (measurements in the PR); the daily data files have a way to a deployed server (`data-publish`, switched off). What the owner does, in order, with costs: `docs/launch-checklist.md`. Its first step, SEBI's 30-day rule for price data used in education, comes before any public launch.*
- [ ] **M4.2 Deploy the site** (Vercel) pointed at the public API. *Accept:* every public page works with Supabase only (college PC off).
- [ ] **M4.3 Publishable layer only.** EOD/delayed prices, own scores/signals, headlines with links. *Accept:* checklist against §4 signed off.
  *Audit 27 Nov (`docs/publishable-layer-2026-11.md`): every endpoint mapped to its source. Filings, holdings, events, dividends, alerts, economy, geopolitics and news are publishable as served; four changes remain: EOD prices instead of Upstox quotes, fundamentals and promoter holding from filings (retiring Screener.in and Yahoo in scores), charts from our EOD history, and IPO data from filings. The first two write to Supabase, so they wait for the owner. Charts done 30 Nov (`charts-export`, daily): every range but the intraday 1d is served from our adjusted closes, identical to Yahoo's on the stocks checked; the file reaches the public API with the deploy (M4.1). IPO data started 12 Dec (`ipo-pipeline`, daily): upcoming mainboard issues from SEBI's RHP register, each prospectus scanned before it opens, at `/ipos/pipeline` and on the IPO page; issue dates and price bands as numbers, and SME issues, still come from NSE's site.*
- [ ] **M4.4 Accounts** (Supabase Auth): saved watchlists, paper-trading portfolios. *Accept:* data private per user (RLS tested).
  *Part done 12 Dec: both features work without accounts, saved in the browser. The watchlist (`lib/watchlist.ts`) since November; paper trading (`lib/paper.ts`, tested with `npm test`) now trades any stock at the latest price with Indian delivery charges, stop losses and a NIFTY 50 comparison, instead of five made-up prices moved by random numbers. Also 12 Dec: the investment profile (`lib/profile.ts`) saves too, and the Niche Stocks page screens for stocks that fit it instead of showing four fixed picks. Accounts only have to move these three stores into Supabase tables with row-level security.*


### Phase 5 — Teach people to invest (the product's core, set by the owner 12 Dec)

The point of StockSense is to teach Indian retail investors to invest: how to buy a stock, how to
plan for goals with mutual funds, and what fits the amount they have. Recommendations are screens
with their reasons shown, never tips; the site stays educational, not SEBI-registered advice.

- [x] **M5.1 Learn-to-invest course.** A beginner path from why invest to a first (paper) trade: accounts,
  orders, charges, reading a company, sizing, SIPs, mistakes, taxes; quizzes and practice tasks; progress saved.
  *Accept:* every lesson has a quiz and a link to practise on the site.
  *Done 12 Dec: `/course` ("Start Here"), nine lessons (`lib/course.ts`), each with a 3-question quiz (2 right
  completes it) and a "Try it" link; progress in this browser (`lib/courseStore.ts`). Lesson 4 quotes the paper
  simulator's `CHARGES`; taxes are stated as of the 23 Jul 2024 rules. Tests check every quiz has one right answer
  and the worked rupee figures.*
- [x] **M5.2 Goal planner.** Goals with future cost, monthly SIP, a mix by horizon and risk, fund kinds, and when
  direct stocks fit. *Accept:* the SIP maths tested against worked examples. *Started 12 Dec: `/goals`
  (`lib/goals.ts`). Done 23 Dec: SIP, future value and inflation sums match an independent calculation to the rupee
  (₹4,707 a month for ₹10 lakh in 10 years at 11%); goals are followed against their plan since 22 Dec.*
- [x] **M5.3 Mutual fund data.** Every scheme from AMFI: NAV history, returns, consistency against its category,
  drawdown; served at `/mf/*`. *Accept:* returns for well-known funds match their factsheets.
  *Done 12 Dec: `ingest-mf` (daily in the engine) keeps every scheme's NAV from AMFI's public files: one day a week
  back to Dec 2016 (521 weeks, none missing), every day from now, the exact days 1/3/5 years back, and a scheme
  master (22,188 scheme codes; SEBI category, plan, option, launch date, minimum investment). `mf-export` writes
  `data/mf.json`: 1,753 current direct-plan growth funds in 47 categories with 1/3/5-year returns on factsheet dates,
  how often each beat its category median over rolling 3-year periods (closed and merged funds count in past
  medians), volatility, max drawdown, age and weekly NAVs, plus category medians. Factsheet check (30 Nov 2026):
  Parag Parikh Flexi Cap 2.93/13.43/12.96% against 2.91/13.41/12.95% (1/3/5 years), Parag Parikh ELSS Tax Saver
  -1.77/10.10/12.66% against -1.76/10.09/12.65%, UTI Nifty 50 Index 3 years 10.12% against 10.11%. Expense ratios
  aren't in these files (see M5.4).*
  *Open question for the owner, 22 Dec: AMFI's terms of use (https://www.amfiindia.com/terms-of-use, read 22 Dec
  2026) allow personal, non-commercial use only, and bar publishing the site's content or storing a significant
  part of it without written approval. The NAV data already in `data/mf.json` and the lake comes from AMFI, so the
  question applies to it too (it comes from portal.amfiindia.com, where we found no separate terms). Data and
  ingest left as they are until the owner decides; a permission request is drafted in
  `docs/amfi-permission-request.md`, not sent.*
- [ ] **M5.4 Funds and stocks that fit.** The planner's fund kinds filled with the funds that pass transparent
  checks (direct plans, age, consistency, cost when available), and the profile's stock screens sized to the
  amount. *Accept:* every pick shows why it passed and what would remove it.
  *Funds started 12 Dec: each kind of fund on a goal opens the three that pass (`lib/funds.ts`): 5+ years and
  most often ahead of the category median for managed funds, cost-driven 3-year return for index trackers,
  consistency then steadiness for debt. 12 Dec: every pick now says what would remove it. Funds: the figure
  where the next fund in line would overtake it (e.g. "beats the typical Flexi Cap fund in under 90.7% of its
  3-year periods (now 98.9%)"), with the next fund named; managed and debt funds must also beat the category
  median in more than half of the periods. Stocks on Niche Stocks: the nearest of the profile's score, size and
  debt lines (e.g. "score falls below 55 (now 62)") and what the per-stock amount buys at today's price.
  Still to do: expense ratios.*
  *22 Dec: ready for expense ratios, but none are loaded, so M5.4 stays open. AMFI's TER page has what we need
  (daily, direct plans, no login), but its terms bar storing and publishing it without written approval (see M5.3),
  so nothing was ingested. In place: `expense_ratio` and `expense_ratio_date` in `mf-export` and `/mf/*` with
  `sort=expense_ratio`, null for every fund; `mf-export` reads them from the lake dataset `mf_expense_ratios`
  (code, date, expense_ratio), which a cleared source only has to fill. `lib/funds.ts` ranks index trackers by cost
  once it is known for 80% of them, and says the cost in the reason and in what would remove the pick; until then
  picks and wording are unchanged. Left: a cleared source, its fetcher and daily step, the match to AMFI codes, and
  a check of five funds against their factsheets.*
  *12 Dec: `/invest` turns an amount (once or monthly) into a plan: the emergency fund first, the planner's mix
  over the kinds of fund (index fund as the core), the fund for each part that passes the checks and meets its
  minimum, and direct stocks sized to the amount from the profile's screens (`lib/invest.ts`).*
- [x] **M5.5 Investor calendar.** What is coming up for the companies someone follows: results, ex-dates, IPOs and
  RBI decisions, each with what it means and the filing behind it. *Accept:* sampled events match their filings;
  a watchlist sees its own dates.
  *Data and API done 22 Dec: `ingest-calendar` + `calendar-export` (daily), `/calendar`, `lib/calendar.ts`
  (days, "today / tomorrow / this week", watchlist filter, `.ics`). 29 of 30 sampled events matched their filings
  and the miss is fixed; replaying October–December, 98.9% of 2,452 results dates had an outcome filed that
  day or the next. Corporate actions moved from weekly to daily, so a split is adjusted on its ex-date. The
  screen followed the same day. Done 23 Dec: a watchlist shows its own companies' dates, and exchange holidays are in the
  calendar and the market status.*

### Merged 23–25 December 2026 (new look; the numbers are decisions in `docs/decisions.md`)

- **Figures.** P/E, margin, return on equity, growth and promoter holding come from companies' own filings, with Yahoo as the
  fallback; debt stays Yahoo's (36, 43). Wrong filings are left out or said in words (49), market values that missed a split
  are put right (37), and so are 46 old price histories (38). Insider trades come from the XBRL filings again (34).
- **Choosing.** The stock page says what a company does, in its own filed words (53). *Check a tip* reads a pasted message in the
  browser (30, 54). Shares under NSE's extra watch are marked and never
  suggested (39). Themes say how much of a company the theme is (45). The IPO page counts what happened to every past IPO (55).
- **Funds.** Regular against direct plans, by the measured gap (32). Every past stretch, beside an average that counts closed
  funds (46). Funds whose minimum is over the amount are left out (44).
- **Plans.** One split on both sides of three, five and eight years (40), a sum belongs to one goal (44), a followed goal gets a
  yearly look and calm after a fall (51), and the bad case comes from past stretches (57).
- **Practice and holdings.** A practice buy is looked back on, decision apart from result (50). A whole list comes in from a
  broker's file without being sent (56).
- **Honesty.** The score says what it can't do where it is shown (35). *How it works* and *About* are open; terms, privacy and
  disclaimer are drafts, hidden until approved (52). Two studies had their rules fixed first: insider buying was followed by a
  little more on average (41), and the score study, run again with 260 companies that have left the exchange, still couldn't
  show that the score tells how a share will do (31, `ml/reports/score-track-record-2026-12.md`).
- **Going public.** The API and the site are prepared for one small server behind a CDN, switched off (42, M4.1).
  *Waiting for the owner: `docs/launch-checklist.md`, `docs/legal-review.md`, AMFI's permission.*

---

## 6. How models are judged

- **Time-based splits only.** Train on earlier periods, test on later ones
  (walk-forward). Never shuffle across time; no feature may use information released
  after the prediction time.
- **Baselines first.** Every model is compared with (a) the keyword rules in `geo.py`
  and (b) "no change" / sector-average. If it doesn't beat both on held-out periods,
  it doesn't ship.
- **Metrics.** Classifiers: macro-F1 per label, on a human-checked test set. Return
  models: rank correlation (IC) between predicted and realised sector excess returns,
  hit rate, and stability across years — not a single lucky period.
- **Report honestly.** News-to-returns is noisy; a small, stable edge is a good result.
  Write results to `ml/reports/<model>-<date>.md` with data ranges and baselines.
- **Reproducible.** Fixed seeds, data snapshot IDs, model version stored with every
  prediction.

---

## 7. College PC setup checklist

- [ ] Confirm college IT policy allows long-running personal jobs, outbound internet to data sources, and storing personal API keys. Get it in writing if unsure.
- [ ] Install: git, Python 3.12, CUDA drivers + PyTorch (CUDA build), Node 22, DuckDB, Tailscale (or cloudflared), Docker (optional).
  *14 Oct: all but Tailscale/cloudflared (M0.5) and Docker; DuckDB is the Python package.*
- [x] `git clone https://github.com/stocksense-in/stocksense-web.git && cd stocksense-web`
- [x] Copy `backend/.env` and `frontend/.env.local` by hand (USB/password manager/remote desktop), never via git or chat. A repo-root `.env.local` isn't needed.
- [x] Python envs + tests: see `docs/college-pc-setup.md` (Windows, uv).
- [x] `python ml/gpu_check.py` → A5000, CUDA available
- [x] Reachability: NSE archives, Yahoo chart URL, GDELT, RSS feeds (table in `docs/college-pc-setup.md`).
- [x] Disk: lake on `E:` (408 GB free at setup).
- [ ] Power/reboots: jobs must resume safely (idempotent, checkpointed); note the machine's maintenance windows.
  *Resuming checked 28 Nov ("After a reboot" in `docs/college-pc-setup.md`): missed scheduled runs start when the PC is back, raw files are written atomically, the results backfill takes a checkpoint file. The maintenance windows still need asking.*
- [x] Claude Code logged in **locally** on this PC for GPU/data work (cloud sessions have no GPU).

---

## 8. How to run sessions (budget)

- **Cloud sessions** (≈$100 credit): application code — API endpoints, wiring the golden
  UI, tests. One milestone per session; stop when the PR is open.
- **Local sessions on the college PC**: data ingestion, training, anything needing the GPU
  or the lake.
- Start each session with: *"Read PLAN.md. Next milestone: M_._. Work on branch
  `<name>`; open a PR when the acceptance criteria pass."*
- Keep sessions small and specific; long open-ended sessions burn credit and drift.

---

## 9. Decisions log

| Date | Decision |
|---|---|
| 2026-10-06 | Backend restructured into one package; scores fixed (D/E units, missing-metric handling). |
| 2026-10-06 | Two UI redesigns tried and rejected; original golden UI kept. |
| 2026-10-14 | REST API added; geopolitics v0 = keyword rules over live news (the baseline). |
| 2026-10-14 | Direction: internal Indian-markets terminal + public StockSense on the publishable subset. Training/inference on the college A5000; public site never depends on it. |
| 2026-10-14 | College PC is the engine: Windows 11, Xeon W-2295 (18 cores), 128 GB RAM, RTX A5000 24 GB (driver 596.51, CUDA 13.2). Data lake root `E:\stocksense\lake` (Parquet + DuckDB, `STOCKSENSE_LAKE_DIR`). ML in a separate `backend/.venv-ml` (`requirements-ml.txt`, PyTorch 2.14.1+cu132) so the API env stays identical to its container. |
| 2026-10-18 | Price history from NSE bhavcopy (not Yahoo). Adjustments read from NSE's corporate-action wording and checked against the overnight price jump (the bhavcopy's prev_close is *not* adjusted on ex-dates); demergers and rights issues adjusted on price only; splits missing from the feed inferred from round overnight ratios. Dividends not adjusted. |
| 2026-10-18 | Event study before models (M3.1): 12 event types, declustered, bootstrap CIs, published as a JSON the API serves (public API never needs the engine). News signals are coverage spikes in GDELT dated by file day; the India signal counts hostile acts between India and Pakistan/China (6 of 7 known crises caught). |
| 2026-10-18 | Baseline for M3.3: a LightGBM ranking of next-day sector moves reaches IC ≈ 0.045 from market state alone (`ml/reports/sector-gbm-2026-10-18.md`); daily GDELT coverage adds nothing. Geopolitics models must beat that market-only IC, not zero; next step is LLM-labelled events (M3.2), not more coverage counts. |
| 2026-10-19 | F&O history from NSE's F&O bhavcopy with units checked across the 2024 format switch; summary per underlying computed with vectorised group-bys and built in parallel (whole history in ~4 min). |
| 2026-10-19 | Filings and flows from NSE's own APIs, one request per month, dated by when the market could know (broadcast / disclosure time). Bulk/block deals skipped rather than scraped past bot protection. |
| 2026-11-24 | Core purpose stated: teach beginner investors which metrics matter and what healthy ranges look like; the research engine serves that. |
| 2026-11-24 | No fixed "golden ranges": every metric is read against sector peers, the company's stage and the sector's valuation vs its own history (since Apr 2021, NSE's switch to consolidated P/E). Score stays on fixed curves until a sector-relative version is compared before/after. |
| 2026-11-25 | Score = 70% versus sector peers + 30% fixed curves (`blend.py`), after the before/after comparison (rank agreement 0.92; NBFCs were ~12 points too high). The UI shows the API's scores, never recomputes them. |
| 2026-11-25 | Fundamentals history from companies' own filings (NSE results feed + SEBI integrated filing), standalone and consolidated kept apart, implausible quarters flagged. The published score stays on Yahoo until filing-based inputs cover whole sectors; switching is an explicit `--apply`. |
| 2026-11-26 | Promoter holding from NSE shareholding patterns, not Yahoo's "insiders" (13 of the 50 largest off by >5 points); promoter pledges read from the promoter fields, not all depository pledges. Shown to users as a trend note and a pledge warning (≥10% of the stake). |
| 2026-11-26 | Revenue net of excise duty where filings separate it (margin), reported revenue for growth and history (like with like); royalty-type levies not netted. Promoter holding may switch to filings alone, before other metrics, because patterns cover the whole market — memo awaiting your decision. |
| _open_ | Public prices: delayed/EOD vs licensed real-time. |
| _open_ | AMFI data (NAVs in use since 12 Dec, expense ratios wanted): its terms of use bar storing and publishing without written approval. Ask AMFI (`docs/amfi-permission-request.md`), accept the risk, or stop using it. |
