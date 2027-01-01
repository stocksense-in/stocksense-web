# StockSense backend

Two parts, one Python package (`stocksense/`):

1. **Data pipeline** — jobs that fetch NSE market data, score every stock and
   store the results in Supabase. The only code that **writes** data.
2. **REST API** — a read-only FastAPI service the website (or anything else)
   calls: market overview, screener, stock detail, price history, news-driven
   geopolitics, IPOs and the prospectus scanner.

```
Yahoo Finance ─┐                                   ┌─► Supabase `stocks`, `live_prices`
Screener.in  ──┼─► python -m stocksense <job> ──────┤
Upstox       ──┘                                   └─► backend/data/snapshot.json (offline copy)

Supabase (read-only key) ─┐
News RSS feeds ───────────┼─► python -m stocksense api ─► JSON over HTTP ─► website / apps
NSE IPO data ─────────────┤
Yahoo charts ─────────────┘
```

## Setup

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate          # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env               # fill in the values below
```

| Variable | Used by | Notes |
|---|---|---|
| `SUPABASE_URL` | both | Supabase → Project Settings → API |
| `SUPABASE_SERVICE_KEY` | pipeline | Writes data. Server-side only, never `NEXT_PUBLIC_` |
| `SUPABASE_ANON_KEY` | API | Read-only. The API prefers it, so a leaked API host can't write |
| `API_CORS_ORIGINS` | API | Comma-separated origins allowed to call the API from a browser. Default `http://localhost:3000` |
| `UPSTOX_API_KEY`, `UPSTOX_API_SECRET`, `UPSTOX_REDIRECT_URI` | pipeline | Only for real-time Upstox prices |

Then run [`schema.sql`](schema.sql) once in **Supabase → SQL Editor**: it creates
the tables (or adds missing columns to existing ones) and makes them read-only
for the anon key.

## The API

```bash
python -m stocksense api --reload        # http://localhost:8000/docs — interactive docs for every endpoint
```

| Endpoint | Returns |
|---|---|
| `GET /health` | Data source (supabase / snapshot), stock counts, last price update |
| `GET /directory` | Every company (symbol, name, ISIN) and fund (code, name, ISINs), the same for everybody, so a browser can match a holdings file without sending it |
| `GET /market/indices` | NIFTY 50, SENSEX, BANK NIFTY, India VIX |
| `GET /market/overview` | Indices, breadth, cap-weighted sector moves, gainers/losers, top-scored stocks |
| `GET /stocks/{symbol}/business` | What the company does, who buys, where a full year's sales came from and up to two risks: quotes and filed figures with date and link (`data/business.json`, from `business-export`) |
| `GET /stocks/work` | Every company's own lines on what it does, with share of sales, size, trading and NSE's lists, for the browser to search (`docs/find-by-work.md`) |
| `GET /themes`, `GET /themes/{id}` | Niche areas of the market explained, and the companies whose own filings show they work in them: quote, date, link, stated share of sales, today's figures and typical P/E (`data/themes.json`, from `themes-export`) |
| `GET /sectors` | Sector codes and labels with stock counts (for filter menus) |
| `GET /stocks` | Screener: `sector`, `cap` (large/mid/small), `min_score`, `max_pe`, `min_roe`, `max_de`, `sort`, `order`, `page`, `page_size` |
| `GET /stocks/search?q=` | Symbol / company-name search |
| `GET /stocks/{symbol}` | One stock, its score broken down metric by metric — each metric explained in three layers (see "Reading a metric") — and sector peers |
| `GET /learn/metrics?sector=` | How to read a company in a sector: each metric's meaning, weight, healthy range and what's typical among its companies; how stage changes the reading; whether the sector is cheap or expensive today |
| `GET /stocks/{symbol}/dividends` | Dividend per share for five fiscal years, the last 12 months (with yield at today's price), the paying streak, and recent splits/bonuses/rights/demergers — every listed company (`data/dividends.json`, from `dividends-export`) |
| `GET /stocks/{symbol}/holders` | Promoter holding by quarter (12 quarters) and the promoters' pledges, with a plain-language trend note and pledge warning. 404 until a company's filings are in (`data/holders.json`) |
| `GET /stocks/{symbol}/financials` | Last 12 quarters and 6 fiscal years of revenue and profit from the company's own filings, one basis (consolidated or standalone), plus filing-based margin, growth, ROE, D/E, and `notes`: which periods are missing and why, and which hold a large exceptional item. 404 until a company's results are in (`data/financials.json`, from `financials-export`) |
| `GET /stocks/names` | Every covered symbol and name, the largest first, with earlier symbols and the shares on the SME board. The browser searches it to read a pasted tip, so the message is never sent (`data/share_names.json`) |
| `GET /stocks/{symbol}/trading` | Rupees traded on a typical day, moves against NIFTY 500, the worst fall in five years, and how often shares traded about as much rose by 5% to 900% within a week to three years, delisted ones included (`data/trading.json`, from `trading-export`) |
| `GET /stocks/sme/{symbol}` | A share on NSE's SME board, which isn't covered: its lot, rupees traded on a typical day, moves, the worst fall, and NSE's extra-watch lists (`data/sme.json`). 404 for anything else |
| `GET /stocks/{symbol}/history?range=` | Closing prices: `1d` (5-min), `5d`, `1mo`, `6mo`, `1y`, `5y`. Works for indices too (`NIFTY50`). `dividends` marks the days that look like a fall because 3% of the price or more was paid out, and `with_dividends_pct` is the change with them counted |
| `GET /news` | Market-moving headlines tagged with topics and affected sectors (`topic=`, `sector=` filters) |
| `GET /geopolitics` | Sector exposure computed from the last few days of news, plus the headlines behind it |
| `GET /geopolitics/analogues` | Event types in the historical event study (crude spikes, rupee moves, conflict flare-ups…) with how often each happened |
| `GET /geopolitics/analogues/{code}` | What each sector did vs NIFTY 50 after past events of that type: mean/median excess return, hit rate, 95% CI, n, latest occurrences with news evidence (`horizon=`, `notable=` filters) |
| `GET /ipos` | Open and upcoming NSE IPOs with live category-wise subscription and a demand reading |
| `GET /ipos/listings?days=` | Recent IPOs: return from issue price to today |
| `GET /mf/categories` | SEBI fund categories: group, current direct-plan growth funds, median 1/3/5-year returns, consistency, volatility and drawdown, plus what each figure means (`data/mf.json`, from `mf-export`) |
| `GET /mf/funds` | Direct-plan growth funds: `category`, `group`, `q` (name or AMC), `tracks` (NIFTY 50, Gold, ...), `sort` (return_1y/3y/5y, rolling_3y_beat_pct, volatility, max_drawdown, age_years, expense_ratio, name), `order`, `limit`, `offset` |
| `GET /etfs` | ETFs on NSE: market price against NAV of the same day, rupees traded, the value's return and worst fall, most traded first; `q` (symbol, earlier symbol, name, index), `limit` (`data/etfs.json`, from `etf-export`) |
| `GET /etfs/{symbol}` | One ETF, also by an earlier symbol: a year of gaps, weekly NAVs, past stretches, and the others that follow the same index |
| `GET /mf/funds/{code}` | One fund by AMFI scheme code: its figures, its category's medians and weekly NAVs for a chart |
| `GET /prospectus/rules` | What the prospectus scanner checks |
| `POST /prospectus/scan` | Upload a DRHP/RHP PDF (form field `file`); get red flags with page-numbered quotes |

Example from the website:

```ts
const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/stocks/TCS`);
const { stock, score, peers } = await res.json();
// score.breakdown → [{ metric: 'pe', score: 81, weight: 0.2, points: 16.2 }, …]
```

Behaviour worth knowing:

- **Caching.** Fundamentals are cached 5 min, prices 30 s, news 15 min, IPOs 5 min,
  charts 1 h (2 min for intraday).
- **Outages.** If Supabase is down, the API serves `data/snapshot.json` (~70 large caps)
  and `/health` reports `data_source: snapshot`. If NSE blocks the IPO requests, `/ipos`
  answers 503 with a readable message.
- **Stale stocks.** A stock whose data is over 7 days older than the latest pipeline run
  is usually delisted or renamed. It's left out of rankings and the screener, and
  flagged `stale: true` on its own page. `python -m stocksense cleanup` lists them.
- **Not advice.** IPO "demand" describes subscription so far; it is not a recommendation.

### Deploying the API

`backend/Dockerfile` builds a container that serves the API on `$PORT`
(Render, Railway, Fly.io and Cloud Run all set it):

```bash
docker build -t stocksense-api backend
docker run -p 8000:8000 -e SUPABASE_URL=… -e SUPABASE_ANON_KEY=… -e API_CORS_ORIGINS=https://your-site stocksense-api
```

`.github/workflows/container.yml` builds it on each pull request that changes it, runs it with 1 GB and one processor against a made-up database and
download (`tests/launch_stand_ins.py`), and looks at it from outside (`tests/container_check.py`): start, addresses, memory, prospectuses, a crowd and the stop.
The numbers are in the run's summary.

Every step, with costs and checks: `docs/launch-checklist.md`. What protects a public server:

- `market.py` `TTLCache`: old values are served while new ones load, and kept if the database is down.
- `api/edge.py`: Cache-Control and ETag on every answer, so a CDN takes repeat requests; requests by visitor (`STOCKSENSE_REQUESTS_PER_SECOND`), a key only the CDN
  knows (`STOCKSENSE_EDGE_KEY`, off by default); upload size, speed and number, and each visitor's share of the reading.
- `allowance.py`: so much at once, then as fast as it is given back, in a bounded memory. Also for the charts we ask Yahoo for.
- `scan_worker.py`: a prospectus is read in a process of its own, without keys, and stopped after 90 seconds, when a page won't end,
  when it clearly can't be done in time, or when the visitor has left.
- `published.py`: `STOCKSENSE_DATA_URL` brings each evening's data files; `/health` says `degraded` when one is old.

Without Docker: `pip install -r requirements.txt` then
`uvicorn stocksense.api:app --host 0.0.0.0 --port $PORT`.

## Pipeline jobs

| Command | What it does | How often |
|---|---|---|
| `python -m stocksense fundamentals` | Price, P/E, ROE, D/E, margin, promoter holding → score | Daily after close (~20 min for all stocks) |
| `python -m stocksense ownership` | Promoter holding + 3-yr revenue CAGR (Yahoo → Screener.in → fallback table) → re-score | Weekly (slow) |
| `python -m stocksense prices` | Latest price and day change for all stocks + the four indices | Every few minutes in market hours |
| `python -m stocksense prices --source upstox` | Same, real-time from Upstox | Needs today's Upstox login |
| `python -m stocksense realtime` | Streams Upstox ticks into `live_prices` (1 write/sec) | Runs until stopped |
| `python -m stocksense upstox-login` | Opens Upstox sign-in and saves the day's token | Every morning |
| `python -m stocksense scheduler` | Runs the jobs above on an IST market-hours timetable | Leave running |
| `python -m stocksense rescore` | Recomputes every stored score after a change to `scoring.py` (seconds, no Yahoo). `--fundamentals filings` compares scores using margin and growth from NSE filings | After scoring changes |
| `python -m stocksense cleanup` | Lists stocks no longer on NSE's list; `--apply` deletes them | Occasionally |
| `python -m stocksense snapshot` | Copies ~70 large caps into `data/snapshot.json`, the API's offline data | After a fundamentals run |
| `python -m stocksense api` | Serves the REST API | Always on, in production |
| `python -m stocksense lake-prices` | Copies `live_prices` into the local data lake (`clean/prices/date=<IST day>/`) | Daily, after the close |
| `python -m stocksense lake-query "SQL"` | Runs SQL against the data lake and prints the result | Ad hoc |
| `python -m stocksense ingest-bhavcopy` | NSE end-of-day prices for every security, 2010 → today, into the lake (resumable; `--start`, `--end`, `--download-only`, `--build-only`, `--rebuild`) | Daily, after ~18:00 IST |
| `python -m stocksense ingest-corporate-actions` | NSE corporate actions, main board and SME, + symbol changes → split/bonus adjustment and the `eod_adjusted` view | Daily, after `ingest-bhavcopy` and before the exports: a split must be known by its ex-date |
| `python -m stocksense ingest-calendar` | Board meetings, market and settlement holidays, and IPO dates from NSE's public feeds, into the lake (five requests) | Daily |
| `python -m stocksense calendar-export` | What is coming up for companies, a week back to 60 days ahead → `data/calendar.json` (`/calendar`) | Daily, after `ingest-calendar` |
| `python -m stocksense ingest-watch` | NSE's extra-watch lists (ASM, GSM, ESM and others), price limits and suspension notices, into the lake (`--start` for older days) | Daily, after ~20:00 IST |
| `python -m stocksense ingest-insolvency-letters` | The letters behind insolvency filings, read as text into the lake: up to 600 new ones a run (`--most N`). `insolvency-export` goes by the letter before NSE's short line; rules in `insolvency_letters.py` | Daily, after `ingest-filings` and before `insolvency-export` |
| `python -m stocksense extra-watch-export` | The newest of those with the day each share came on → `data/extra_watch.json` (`watch` on every company, `/stocks?watch=none`); rules in `extra_watch.py` | Daily, after `ingest-watch` |
| `python -m stocksense share-names-export` | Earlier symbols and the shares on the SME board → `data/share_names.json` (`/stocks/names`) | Daily, after `ingest-bhavcopy` |
| `python -m stocksense old-symbols-export` | What renamed, split and merged companies became, from symbol changes, demergers and filings → `data/old_symbols.json` (the company page, search, `/stocks/names`, `/directory`) | Daily, after the filings |
| `python -m stocksense trading-export` | Traded value, past moves and worst fall of every main-board share, and how often shares rose by how much since 2011 → `data/trading.json` (`/stocks/{symbol}/trading`); rules in `trading.py` | Daily, after `ingest-corporate-actions` |
| `python -m stocksense sme-export` | The same few figures for shares on NSE's SME board, with their lots and NSE's watch lists → `data/sme.json` (`/stocks/sme/{symbol}`); rules in `sme.py` | Daily, after `ingest-watch` |
| `python -m stocksense sectors-export` | Each company's sector from its own filings, with what each source said, or none when they don't settle it → `data/sectors.json`, used only with `STOCKSENSE_NO_YAHOO` on; rules and precision in `docs/sectors-2026-12.md` | Weekly |
| `python -m stocksense business-export` | What each company does, where its sales come from, who buys and what it calls a risk, quoted from its filings → `data/business.json`; rules and checks in `docs/business-2026-12.md` | Weekly |
| `python -m stocksense etf-export` | Every ETF on NSE beside its AMFI scheme, matched by ISIN → `data/etfs.json` (`/etfs`); how it is worked out is at the top of `stocksense/etf.py` | Daily, after `mf-export` |
| `python -m stocksense themes-export` | Companies by theme, each with the filing that puts it there → `data/themes.json` (`/themes`); rules and checks in `docs/themes-2026-12.md` | Weekly |
| `python -m stocksense check-eod` | Data checks on the price history: gaps, thin days, duplicates, impossible prices, unexplained jumps | After each ingest |
| `python -m stocksense ingest-indices` | NSE closing values of every index (sector indices, VIX…), 2012 → today, into the lake | Daily, after ~18:00 IST |
| `python -m stocksense ingest-macro` | Full daily history of crude, gold, copper, gas, USD/INR, dollar index, US 10-year, S&P 500, VIX | Daily |
| `python -m stocksense ingest-gdelt` | GDELT world news events since Apr 2013 → daily aggregates + widely covered events, into the lake (`--workers N` for the build) | Daily |
| `python -m stocksense event-study` | Historical sector reactions to each event type → lake tables + `data/geo_analogues.json` (what the API serves) | Weekly, after the ingests |
| `python -m stocksense engine-daily` | Every lake source for the last 10 days (`--days N`), then the data checks; `--weekly` adds the event study, sector valuation and new quarterly results (100 largest companies). Logs to `<lake>/runs.jsonl`; non-zero exit on failures | Daily, after ~19:00 IST |
| `python -m stocksense check-lake` | Data checks on the index, macro, GDELT and F&O datasets (gaps, duplicates, impossible values, staleness) | After each ingest |
| `python -m stocksense ingest-fno` | NSE futures & options end-of-day file, 2010 → today: every contract plus a per-underlying summary (OI, put/call ratios, max-OI strikes) | Daily, after ~19:00 IST |
| `python -m stocksense ingest-filings` | NSE corporate announcements and insider trades since 2015 (monthly windows; the latest two months refetched), plus today's FII/DII cash flows | Daily |
| `python -m stocksense ingest-results` | Quarterly P&L history since 2005 from NSE filings (`--top N` largest companies, or `--symbols`); resumable. `--build-only`: rebuild the table from the saved filings, no requests | Weekly / after results season |
| `python -m stocksense ingest-insider` | Insider trades since May 2026 from NSE's XBRL filings: what is new, then a rebuild (`--build-only`: rebuild from the saved files, no requests) | Daily, inside `ingest-filings` |
| `python -m stocksense filings TCS` | A company's latest announcements and insider trades from the lake (`--since`, `--limit`) | Ad hoc |
| `python -m stocksense ask TCS "question" --reports --answer` | A written answer from the filing with its quote and page, by a language model on the engine PC (`llm.py`). Off unless `STOCKSENSE_FILINGS_ANSWERS=on`: too many are wrong when the filing doesn't have the answer (`ml/reports/filings-answers-2026-12-22.md`) | Ad hoc |
| `python -m stocksense spot-export --departed E:\stocksense\departed` | The rounds of `/spot-the-trouble`, written into the site itself (`frontend/lib/data/spotTheTrouble.json`): 13 real companies' figures as filed by a past day, how each ended, and how often each sign was followed by trouble over all companies. The rule is at the top of `stocksense/spot_trouble.py`; the endings and their sources are written by hand in `stocksense/spot_endings.py` | By hand; the days never change |
| `python -m stocksense concall-summaries --largest 50` | The latest earnings calls in 3 to 5 sentences, each with its quotes and pages, kept in the lake. `concalls-export` adds them only with `STOCKSENSE_CALL_SUMMARIES=on`, off until they pass their check (`ml/reports/concall-summaries-2026-12-22.md`) | After results season |

Jobs accept `--symbols INFY TCS` or `--limit 20` to work on a few stocks,
`--snapshot` to also write results to the JSON file, and `--no-db` to skip Supabase.

## Data lake (engine machine only)

Long histories (price history, GDELT, filings, features, model weights) are too big
for Supabase's free tier, so the engine machine keeps them in a local lake: Parquet
files plus a DuckDB catalogue. Only finished, publishable results go to Supabase.
The API and its container don't use the lake.

Set `STOCKSENSE_LAKE_DIR` in `backend/.env` to a folder **outside the repo** with a few
hundred GB free (college PC: `E:\stocksense\lake`). The layout:

```
<STOCKSENSE_LAKE_DIR>/
  raw/<source>/<YYYY-MM-DD>/…                       files exactly as downloaded (csv, zip, json, pdf)
  clean/<dataset>/date=<YYYY-MM-DD>/part-0.parquet  typed tables, one folder per day
  features/<name>/…                                 model inputs built from clean/
  models/<name>/<version>/…                         weights, metrics, eval reports
  catalog.duckdb                                    one DuckDB view per clean dataset
```

- **Rerunnable.** Writing a day again replaces that day's partition (atomically), so a
  job that crashed halfway can simply run again.
- **Typed date.** The `date=` folder becomes a `DATE` column in queries.
- **Schemas can grow.** Days written with extra columns read fine next to older days
  (missing values are `NULL`).
- **Names** of sources and datasets are lowercase `snake_case`; they become folder and
  view names.

From code (`stocksense/lake.py`):

```python
from stocksense.lake import Lake

lake = Lake.from_settings()                         # reads STOCKSENSE_LAKE_DIR
lake.write_parquet(df, "prices", day="2026-10-14")  # one day, e.g. a snapshot
lake.write_parquet(bars, "bars", date_col="ts")     # split by a timestamp column (UTC date)
lake.raw_dir("gdelt", "2026-10-14")                 # where to save raw downloads
lake.query("select * from prices where date = ?", [date(2026, 10, 14)])  # → DataFrame
```

From the shell, or the DuckDB CLI pointed at `catalog.duckdb`:

```bash
python -m stocksense lake-query "select date, count(*) as n, avg(change_pct) from prices group by date order by date"
```

The ML/GPU environment (`requirements-ml.txt`, PyTorch with CUDA) is separate from
this one so the API container stays small. See `docs/college-pc-setup.md`.

Reference tables that aren't split by day are stored whole as
`clean/<dataset>/data.parquet` (`lake.write_table(df, name)`). Jobs running side by
side wait for DuckDB's file lock instead of failing.

### Price history (M1.1)

| Dataset | What | Built by |
|---|---|---|
| `raw/nse_bhavcopy/<day>/` | NSE's daily bhavcopy zip, untouched (old `cm…bhav.csv` format until 5 Jul 2024, UDiFF after) | `ingest-bhavcopy` |
| `eod_prices` | Every security on the bhavcopy, **as traded**: open, high, low, close, last, prev_close, volume, turnover (₹), trades | `ingest-bhavcopy` |
| `board_meetings` | Notices of board meetings from 15 days back to 75 ahead: date, purpose, when filed, the letter | `ingest-calendar` |
| `market_holidays` | This year's days without trading, and days that trade but don't settle (`trading`) | `ingest-calendar` |
| `ipo_issues` | Public issues with open, close and listing dates and price band (NSE) | `ingest-calendar` |
| `corporate_actions` | Every NSE corporate action since 2010: kind (split, bonus, dividend, rights…), share multiplier, dividend per share | `ingest-corporate-actions` |
| `symbol_changes`, `symbol_map` | NSE's renames, resolved to today's symbol (chains followed; a reused symbol only maps its own period) | `ingest-corporate-actions` |
| `price_adjustments` | One row per split/bonus/consolidation: the multiplier used and how it was checked | `ingest-corporate-actions` |
| `price_breaks` | Days a price moved further than its band allows with nothing on record that explains it. Charts, past moves and the IPO record don't compare prices across one | `ingest-corporate-actions` |
| `insolvency_letters` | The text of each letter filed about an insolvency case in the last three years, or why it couldn't be read | `ingest-insolvency-letters` |
| `eod_adjusted` (view) | Prices adjusted for splits and bonuses, under today's symbol | `ingest-corporate-actions` |

**Adjustment.** A price before an ex-date is divided by the number of shares one old
share became (Bonus 1:1 → 2, split ₹10 → ₹1 → 10), compounded over every later action;
volume is multiplied by the same factor. The multiplier is read from NSE's wording of
the action and **checked against the exchange itself**: on the ex-date NSE quotes a
previous close already adjusted for the action, so (last close before) ÷ (ex-date
prev_close) is the exchange's own ratio. `price_adjustments.status` says what was used:
`confirmed` (the two agree within 3%), `exchange` (they disagree or nothing parsed —
the exchange's ratio wins), `parsed` (no prices around the ex-date) or `skipped`.
Rights issues and demergers are adjusted for too (`rights`, `demerger`); dividends are recorded but **not** adjusted for.

```python
from stocksense import eod
eod.adjusted_history(lake, ["TCS", "INFY"], start=date(2015, 1, 1))  # EQ series, adjusted OHLCV
```

### Index and macro series (M1.6, part)

| Dataset | What | Source |
|---|---|---|
| `index_prices` | Every NSE index each day: open, high, low, close, change %, volume, turnover (₹ cr), P/E, P/B, dividend yield. ~47 indices in 2015, ~165 now | NSE's daily `ind_close_all_<DDMMYYYY>.csv` |
| `macro_prices` | One table, all series: `BRENT`, `WTI`, `GOLD`, `COPPER`, `NATGAS`, `USDINR`, `DXY`, `US10Y`, `SP500`, `US_VIX`, `NIFTY50_YF` (cross-check) | Yahoo chart endpoint (internal use only, PLAN §4) |

- **Stable index codes.** NSE renamed its "CNX …" indices to "Nifty …" in late 2015;
  both map to one code (`CNX Bank`, `Nifty Bank` → `NIFTY_BANK`). See `sources/nse_indices.py`.
- **Why not Yahoo for sector indices:** Yahoo only has full history for NIFTY 50, SENSEX,
  Bank Nifty, India VIX, IT and Pharma; NSE's own files cover every index.
- **Futures are front-month continuous series**, so a contract roll can add a small jump.
- Still to do for M1.6: RBI policy rates, CPI, IIP and forex reserves, with release dates
  (no look-ahead).

```bash
python -m stocksense lake-query "select index, count(*) as days, min(date) as since from index_prices group by index order by since limit 20"
```

### Futures & options (M1.5)

| Dataset | What |
|---|---|
| `fno_prices` | Every F&O contract each day: instrument (`FUTIDX`, `FUTSTK`, `OPTIDX`, `OPTSTK`), symbol, expiry, strike, option type, OHLC, settlement, contracts, turnover, open interest and its change; underlying price and lot size from 8 Jul 2024 |
| `fno_summary` | One row per underlying per day: near-month future (expiry, close), total futures OI, call/put OI and volume, put/call ratio by OI and by volume (all expiries and the nearest), the nearest expiry's max-call-OI and max-put-OI strikes |

- **Units are the same across NSE's July 2024 format switch** (checked on the NIFTY
  July 2024 future): `contracts` = number of contracts, `open_interest` = shares/units,
  `turnover` = ₹ (the old file's ₹ lakh converted). Turnover is the notional value NSE
  reports, which for options is far larger than the premium paid.
- **Renames:** `fno_prices`/`fno_summary` keep the symbol as traded; the view `fno_summary_current`
  shows history under today's symbol (INFOSYSTCH → INFY, TATAMOTORS → TMPV) via M1.1's `symbol_map`.
- An option chain for any day is a query on `fno_prices`:

```bash
python -m stocksense lake-query "select strike, option_type, close, open_interest from fno_prices where date = '2026-10-16' and symbol = 'NIFTY' and expiry = (select min(expiry) from fno_prices where date = '2026-10-16' and symbol = 'NIFTY' and option_type = 'CE') order by strike, option_type"
```

### Quarterly results — fundamentals history (M1.2)

`clean/financial_results`: one row per company, quarter and basis (standalone and
consolidated) from the company's own NSE filings, back to 2005 for long-listed
companies. Amounts in ₹ crore: `revenue` (interest earned for banks), `net_revenue`
(banks: net interest income + other income; others: revenue), `other_income`,
`total_income`, `total_expenses`, `depreciation`, `finance_cost`, `profit_before_tax`,
`tax`, `net_profit` (owners' share, what EPS is based on), `eps`, `paid_up_capital`;
`kind` is company / bank / finance / insurance (the statement format filed). From Mar
2025, half-year and year-end rows also carry the balance sheet: `equity` (owners'),
`borrowings`, `total_assets`. `source` says which feed a row came from.

- **Two feeds, one table.** To Dec 2024, NSE's results endpoint serves old (pre-Ind-AS)
  and new filings in one structure (`sources/nse_results.py`). From Mar 2025, SEBI's
  integrated filing replaced it: NSE lists those filings separately, each with an XBRL
  file (Ind-AS, NBFC and banking taxonomies), parsed by `sources/nse_integrated.py`.
- **Never mix bases.** Many companies (banks especially) filed consolidated figures only
  some quarters. Annual and trailing sums use consolidated when all four quarters have it,
  else standalone — a 3 + 1 mix is how a first version got HDFC Bank's revenue 40% wrong.
- **Whole market, recent only:** `ingest-results --all --recent 5 --rests 8` fetches just the
  last five quarters from integrated filings (one basis per quarter) for every equity —
  enough for trailing margin, ROE and debt to equity in one night. Full history stays a
  top-N job (`--top 100`, also the weekly engine step).
- **Excise:** integrated filings list excise duty among "other expenses" by description;
  net revenue (and so the margin) takes it out — IOC FY2026 matches published revenue
  within 1.3% (was +14%). The old feed can't separate it, so growth and the five-year
  margin range use reported revenue throughout. Royalty-type "statutory levies" are not
  netted (a production cost, and netting overshot).
- `check-lake` flags duplicates, negative revenue and companies with no results for
  over 150 days (a missed filing).
- Verified by `ml/checks/results_spot_check.py`: FY2023–FY2026 sums against
  published annual results (FY2025 joins the two feeds).
- Purpose: point-in-time fundamentals for calibrating the score (which blend, which
  metrics identify companies that stay sound) without look-ahead.

**What isn't used.** `filing_faults.py` leaves out results that are another company's (NSE's feed for June 2022) or
hold more than one quarter, and readers go through its `readable`. `exceptional.py` says in words when a profit holds
a large exceptional item; until the lake is rebuilt with the `exceptional_items` column the export reads it from the raw
filings, which takes about six minutes. See decision 49.

**Serving them.** `python -m stocksense financials-export` writes
`backend/data/financials.json` (committed, like the valuation context) for
`GET /stocks/{symbol}/financials`; the weekly engine run refreshes it after new results.
Each company also gets its margin's place in its own five-year range and the market's
reaction to its last 8 results (`results_reaction.py`): the move against NIFTY 50 over 1
and 5 trading days from the last close before the market could react (a filing after
15:30 counts from that day's close), next to year-on-year revenue and profit growth.

The same command writes `data/earnings.json`: each company's profit over its last four quarters
and whether the rest of its filings back it. `earnings.py` turns that into the P/E the API shows
and scores when it reads the stocks (`pe_from`, `pe_to`, `pe_note`); Yahoo's P/E is the fallback.
See decision 36.

It also carries the revenue, equity and three-year growth behind each company's margin, ROE and sales
growth, and `holders-export` writes `data/promoters.json` with the latest filed promoter holding.
`filed.py` chooses between these and Yahoo's when the API reads the stocks, and says which in each score
part's `source_note` and in `missing_notes`. See decision 43.

Debt to equity and market value need more than the lake's columns: `balance.py` reads loans, leases and equity from the raw
half-year balance sheets, `share_count.py` the number of shares two filings agree on, and `earnings.json` carries both
(`sheets`, `counts`). With `STOCKSENSE_NO_YAHOO=on`, `own_data.py` empties what Yahoo and Screener.in wrote before anything
reads it. See decision 62.

`--metrics promoter` (or any of net_margin, cagr, roe, de) switches only those metrics;
on `--apply`, companies whose figures are over 200 days old keep their current values.
The case for switching promoter holding first: [`docs/promoter-holding-switch-2026-11.md`](../docs/promoter-holding-switch-2026-11.md).

**Scoring from filings.** `stocksense/filing_metrics.py` turns the latest four
consecutive quarters into net margin (trailing profit ÷ trailing net revenue) and 3-year
revenue CAGR, and the latest balance sheet into ROE (on average equity) and debt to
equity. `python -m stocksense rescore --fundamentals filings` prints Yahoo-based and
filing-based scores side by side and saves nothing unless `--apply` is given (and then
only if every filing figure is under 200 days old); the default stays Yahoo. Findings:
[`docs/fundamentals-from-filings-2026-11.md`](../docs/fundamentals-from-filings-2026-11.md).

### Shareholding and promoter pledges (M1.3)

| Dataset | What | Key |
|---|---|---|
| `shareholding` | Promoter & promoter-group %, public %, employee trusts % per quarter (about five years; revised patterns replace the original); from the latest full pattern on, FII %, DII %, mutual funds %, insurers %, small retail %, government % | symbol, quarter end |
| `pledges` | The promoters' pledged/encumbered shares as % of their stake and of all shares, plus every depository pledge by anyone (context only) | symbol, fetch day |

- `python -m stocksense ingest-shareholding` (50 largest; `--all` every equity, `--rests`
  for NSE's throttling). Two requests per company; raw responses saved per day.
- NSE serves only the current pledge position, so pledge history accumulates from the
  weekly snapshots.
- **Promoter holding is what Indian filings mean by it** — founders/parent and their group.
  Yahoo's "insiders", which the score has used, is off by more than 5 points for 13 of the
  50 largest companies (ITC: 29% against no promoter; Hindustan Zinc: 89% against 61%).
  `rescore --fundamentals filings` uses the filed figure (compare-only).
- **Pledges: read the right field.** `numSharesPledged` counts every depository pledge by
  any holder — ITC, with no promoter, shows 2% of its shares. Promoter pledges are
  `percPromoterShares` (% of the promoters' stake).
- The FII/DII split comes from each quarter's full pattern (XBRL, ~1 MB), read once per
  quarter; only the parsed categories are kept. History of the split starts now.
- `check-lake` flags patterns that don't add to 100% (summary and split), values out of
  range, duplicates and companies with no pattern for 120 days.
  `ml/checks/shareholding_spot_check.py` checks the summary's promoter holding against the
  filed pattern: 45 of 45 match exactly.
- Served: `holders-export` writes `data/holders.json` for `GET /stocks/{symbol}/holders`;
  the score breakdown's promoter metric shows the stake's one-year move (or a slow
  multi-year drift) and warns when promoters have pledged 10% or more of their stake.

### Mutual funds (M5.3)

| Dataset | What | Key |
|---|---|---|
| `mf_nav` | Every scheme's NAV: one day a week back to Dec 2016, every day from the first daily run, and the days exactly 1/3/5 years before the latest NAV | scheme code, date |
| `mf_schemes` | One row per AMFI scheme code as last published: name, AMC, open/close/interval, SEBI category and group, plan (direct/regular), option (growth/idcw/bonus), ISINs, side pockets and unclaimed-money plans flagged (`special`), launch date and minimum investment | scheme code |

- `python -m stocksense ingest-mf` (daily in the engine): AMFI's NAVAll, any of the last six weeks not on
  disk, and the 1/3/5-year anchor days; `--backfill-years N` goes back N years, one request per day with a
  2-second pause, resumable. Raw files are gzipped under `raw/amfi_nav/<day>/`. Liquid funds publish every
  calendar day, so a day without equity NAVs is a holiday (marked, not asked again).
- AMFI lists categories in two spellings while schemes move to SEBI's 2026 names; `sources/amfi.py` maps both
  to one (old debt names → new, e.g. Low Duration → Ultra Short to Short Term; sectoral and thematic together).
- `python -m stocksense mf-export` writes `data/mf.json` (`stocksense/mf.py`): direct-plan growth funds only;
  ETFs left out. Returns are point to point on the same dates as factsheets; a face-value change (NAV stepping
  by a power of ten) is undone.
- What a fund is compared with (`stocksense/mf_peers.py`): `averages` holds the average fund of each kind, and of the funds that
  track one index, as a weekly index from mid-2018. AMFI leaves the plan blank for closed and merged funds, so their direct growth
  plans are found by their NAVs and counted until they closed. `similar_drawdown` compares worst falls over the same weeks.
- Each fund carries its regular plan (`stocksense/mf_regular.py`): code, latest NAV, and how much less it earned a year over
  1, 3 and 5 years, from both NAVs on the same dates. One that can't be matched for certain is left out; the log counts why.
- `expense_ratio` (% a year, direct plan) and `expense_ratio_date` are null for every fund until a source is cleared
  for use (PLAN.md M5.4). `mf-export` reads them from the lake dataset `mf_expense_ratios` (`code`, `date`,
  `expense_ratio`), which doesn't exist yet: a source only has to fill it, one row per scheme code and date.

### Alerts (M2.4)

**Investor calendar.** `calendar-export` writes what is coming up: results (board-meeting notices),
ex-dates for dividends, splits, bonuses and rights, IPO open, close and listing dates, and RBI's rate
decisions. `GET /calendar?symbols=&kinds=&from=&to=&limit=` serves it, soonest first; `total` counts the
matches before `limit`.

- A notice for the same quarter's results filed by the earlier meeting's day moves the meeting; a
  cancellation removes it until a new letter comes. NSE's XBRL copy alone doesn't restore a date, because
  companies file it again to report the postponement.
- Ex-dates come from NSE's corporate actions. Before NSE lists one, the company's record-date filing gives
  it, marked `confirmed: false`. A share goes ex on its record date, or the session before when the market
  is shut or nothing settles that day (`TradingDays.ex_date`: right for all 1,547 share actions with a
  record date from June to December 2026).
- `last_day` is the last trading day before the ex-date. An IPO's listing day is three working days after it
  closes (`confirmed: false`) until NSE sets it.
- RBI's dates are a list in `calendar_export.py` (`RBI_DECISIONS`): add the new year's each March. The log
  warns once they have run out.

`python -m stocksense alerts --date 2023-01-27 --symbols ADANIENT TCS` lists what happened
to companies on a day, from the lake: a 5%+ move (with NIFTY 50's move), volume 3× the
previous 20 sessions' median, a quarterly result filed, an order/contract win, a new
shareholding pattern with the promoters' stake ±1 point, and pledges ±2 points of the
promoters' stake. Each alert has one sentence a beginner can read. Any past day replays:
`ml/checks/alerts_replay.py` checks the January 2023 Adani sell-off fires (and a quiet day
doesn't). Not yet delivered to the site — that needs a published store (e.g. a Supabase
table).

### Announcements, insider trades, FII/DII flows (M1.4)

| Dataset | What | Partitioned by |
|---|---|---|
| `announcements` | Every NSE filing since 2015 (1.37 M by Oct 2026): category ("Outcome of Board Meeting", "Bagging/Receiving of orders/contracts", "Press Release", …), one-line summary, PDF link, XBRL flag | broadcast date (IST) |
| `insider_trades` | SEBI PIT disclosures: person, role, buy/sell, mode (market, ESOP, …), quantity, value, holdings before/after | disclosure date — when the market could know |
| `fii_dii` | Provisional FII and DII cash-market buy / sell / net, ₹ crore | trading date |

- **Known gaps.** Insider trades run from Nov 2015 (SEBI's PIT regulations): to 2 May 2026
  from NSE's old endpoint, and from 3 May 2026 from the XBRL filings that replaced it
  (`ingest-insider`, part of `ingest-filings`). `check-lake` fails when the newest is over
  10 days old. Yearly insider counts fall from ~58k (2018) to ~14k (2025) as disclosure
  rules changed, so don't compare volumes across years naively. FII/DII history starts the day this
  job first ran, because NSE serves only the latest day. **Bulk and block deals** aren't
  ingested: NSE's historical deals API answers 503 outside a browser session (bot
  protection, PLAN §1.5).
- Searchable by symbol and date: `python -m stocksense filings ACMESOLAR --since 2026-09-01`,
  or SQL on the datasets above.

### The daily run (M0.4)

`engine-daily` is the one command a scheduler should call each evening. Steps run in
order and independently (a failing source doesn't stop the others); every step is
resumable, so `--days 30` catches up after the machine was off. Each run appends one
line to `<lake>/runs.jsonl`:

```json
{"started_at": "...", "seconds": 43.1, "weekly": false, "ok": true,
 "steps": [{"step": "bhavcopy", "ok": true, "seconds": 4.7}, ...], "problems": {"index_prices": [], ...}}
```

The exit code is non-zero when a step failed or a check found a problem, so a scheduler
can alert.

**Scheduled on the engine PC (M0.4, set up 26 Nov):** Windows Task Scheduler runs
`E:\stocksense\scripts\engine-daily.cmd` daily at 19:30 ("StockSense engine daily") and
with `--weekly` on Sundays ("StockSense engine weekly"); logs go to `E:\stocksense\logs\`.

- **The venvs must point at the real Python path.** Python was installed from inside the
  Claude desktop app, which is an MSIX package: its writes to `AppData\Roaming` land in
  `AppData\Local\Packages\Claude_…\LocalCache\Roaming`. Inside the app both paths work;
  Task Scheduler runs outside it and saw "No Python at …\Roaming\uv\python\…". So `home`
  in `backend\.venv\pyvenv.cfg` (and `.venv-ml`) names the `LocalCache` path. Recreating
  a venv from inside the app writes the virtual path again — fix `home` afterwards.
- Several jobs can share the lake: `Lake.connect` waits while another process holds
  `catalog.duckdb` (on Windows the error reads "being used by another process").

### News events (GDELT)

GDELT codes every news-reported event worldwide: who did what to whom (CAMEO codes),
where, how intense (Goldstein scale), how widely covered and in what tone. One file a
day since 1 Apr 2013 (~37 GB in `raw/gdelt/`).

| Dataset | What |
|---|---|
| `gdelt_daily` | Per day × country × CAMEO root × quad class × India involved: events, mentions, articles, mention-weighted Goldstein and tone |
| `gdelt_events` | Widely covered (≥10 articles) root events that are hostile (threats, protest, force posture, sanctions, coercion, violence) or involve India — with source URLs, for evidence links |

Everything is dated by the **file day** (when it was known), not the event's own date:
a day's file also reports older events. Note GDELT's daily file for day *t* is
published around 15:30 IST on *t*+1.

### Event study (M3.1)

`stocksense/event_study.py` answers "historically, after events like this, what did each
sector do versus NIFTY 50?" — no machine learning, every number with its sample size.

- **Event types** (`EVENT_TYPES`): crude spike / crash (Brent ±5% in a day), sharp rupee
  fall / rally (USD/INR ±1%), global risk-off (S&P 500 −3%), US volatility jump (VIX +30%),
  US yield jump (+0.15 pt), gold spike (+3%), and four news signals from GDELT — global
  conflict, India–Pakistan/China tension, Middle East conflict, sanctions — each a day when
  that topic's share of world coverage is 3σ above its previous 90 days. (The India signal
  counts hostile acts *between* India and Pakistan or China; checked against known crises
  in `docs/event-study-2026-10.md`.)
- **Sectors**: NSE sector indices; equal-weight baskets of today's constituents where NSE
  has no long-running index (Oil & Gas, Aviation, Defence, Paints — survivorship bias
  noted); gold in rupees.
- **Measurement**: sector return minus NIFTY 50's over the next 1, 3 and 10 trading days,
  from the last Indian close on or before the signal. Repeats within 10 trading days count
  once. 95% bootstrap CI of the mean; `notable` when the CI excludes the sector's average
  excess return over all days (its baseline). Cells with fewer than 5 events are left out.
  About 5% of cells would be notable by chance; `notable_share` in the output says how many
  are (12.5% at 1 day in the first run, mostly from crude, rupee and US-market events).
- **Publishing**: `event-study` writes `clean/geo_analogues`, `clean/geo_event_dates` and
  `backend/data/geo_analogues.json`. The API serves the JSON, so the public API never needs
  the engine machine; rerun the job and commit the JSON to update it.

Read results as historical tendencies, not forecasts or advice (PLAN §1.6).

## Code map

```
stocksense/
  __main__.py        CLI — every job and its options
  config.py          reads .env (the only file that touches environment variables)
  scoring.py         the score's fixed lines + weights, and the plain-language metric guide
  blend.py           the published score: 70% versus sector peers + 30% fixed lines
  filing_metrics.py  margin, growth, ROE, D/E from quarterly filings (M1.2), promoter from patterns
  earnings.py        the P/E from filings: export, choice against Yahoo, note
  balance.py         loans, leases and equity from the raw half-year balance sheets, and when to doubt them
  share_count.py     how many shares a company has, from two filings that agree
  own_data.py        STOCKSENSE_NO_YAHOO: the stocks without anything from Yahoo or Screener.in
  financials.py      company financials export for the API (data/financials.json)
  holders.py         promoter holding + pledges export, trend note, pledge warning (M1.3)
  results_reaction.py  the market's move after each quarterly result, vs NIFTY 50
  calendar_export.py what is coming up: results, ex-dates, IPOs, RBI decisions (/calendar)
  alerts.py          day alerts: moves, volume, results, orders, promoter stake, pledges (M2.4); 30 sessions kept, price and volume 10
  dividends.py       dividends by fiscal year, streak, yield note, capital actions export
  sectors.py         Yahoo sector/industry → StockSense sector code
  symbols.py         NSE equity list (EQUITY_L.csv), cached 24h in _nse_symbols_cache.json
  db.py              write side: Store saves rows to Supabase and/or a JSON snapshot
  lake.py            local data lake: Parquet layout, partitioned writes, DuckDB queries
  downloads.py       polite, resumable archive downloads into the lake's raw/ folder
  eod.py             price history: split/bonus adjustment, symbol continuity, data checks
  event_study.py     event detection + sector excess returns after each event type, with CIs
  lake_checks.py     data checks for the index, macro, GDELT, F&O and filings datasets
  market.py          read side: typed Stock/Quote objects, caching, snapshot fallback, staleness
  analytics.py       screener, movers, breadth, sector moves, search, peers, score breakdown
  benchmarks.py      metric context: sector-peer quartiles, company stage, guardrails
  valuation.py       sector P/E today vs its own history (layer 3)
  geo.py             news → topics → affected sectors → sector exposure
  ipo.py             IPO parsing, demand reading, recent-listing returns
  rhp.py             prospectus (DRHP/RHP) red-flag scanner
  quick_pdf.py       the letters of a PDF page without its layout, to tell which pages the scanner must read in full
  sources/
    yahoo.py         fundamentals, revenue CAGR, batch prices (yfinance, rate-limited)
    chart.py         price history from Yahoo's chart endpoint
    news.py          RSS headlines (Economic Times, Livemint, Business Standard, Google News)
    nse_ipo.py       NSE IPO endpoints
    bhavcopy.py      NSE end-of-day bhavcopy (both archive formats)
    nse_calendar.py  board meetings, holidays and IPO dates still to come
    nse_corporate.py NSE corporate actions and symbol changes; split/bonus ratio parsing
    nse_indices.py   NSE daily closing values of every index; stable codes across renames
    yahoo_history.py full daily history of global macro series (crude, gold, rupee, US markets)
    gdelt.py         GDELT 1.0 daily event files → daily aggregates and salient events
    fno_bhavcopy.py  NSE F&O bhavcopy (both formats) and the per-underlying summary
    nse_filings.py   NSE announcements, insider trades (PIT, to May 2026) and FII/DII flows
    nse_insider_xbrl.py  insider trades since May 2026 (PIT filings in XBRL)
    nse_results.py   NSE quarterly results (P&L) 2005 → Dec 2024, old and new formats
    nse_integrated.py  quarterly results from Mar 2025 (SEBI integrated filing, XBRL)
    nse_shareholding.py  shareholding patterns (promoter %) and promoter pledges
    screener.py      Screener.in scraping — fallback for promoter holding / sales growth
    fallbacks.py     hardcoded large-cap ownership values (last resort, goes stale)
    upstox.py        OAuth token storage, REST quotes, WebSocket URL
    upstox_feed.py   decoder for Upstox WebSocket (protobuf v3) messages
  jobs/              one module per pipeline job
  api/               FastAPI app (app.py) and response schemas (schemas.py)
tests/               pytest — `pytest` runs everything offline (~15 s); `ruff check stocksense tests` lints (CI runs both)
schema.sql           database tables, columns, and access rules
Dockerfile           API container
```

## Reading a metric (teach, don't tip)

StockSense exists to teach beginners how to judge a company, and there's no single
"healthy range" for a metric: median P/E runs from ~8 for energy companies to 50+ for
FMCG, and lenders carry far more debt than IT firms. So every metric in
`/stocks/{symbol}` is read in layers:

| Layer | Field | Source |
|---|---|---|
| What it means | `label`, `measures` | `scoring.GUIDE` |
| How it scores | `verdict`, `healthy_range` | the score's own lines (`scoring.lines`): the word is the range read out; `yardstick` says what it compares with |
| 1. Sector peers | `peers` (quartiles, `better_than_pct`, `standing`) | `benchmarks.py`, from every stock in the sector (whole market below 10 peers) |
| 2. Company stage | `score.stage`, `stage_note` (P/E ÷ growth for growing firms) | `benchmarks.stage` / `growth_adjusted_pe` |
| 3. Market and time | `market_note` (P/E) | `valuation.py` → `data/valuation_context.json`: the sector index's P/E today vs its median since Apr 2021 |
| Guardrails | `guardrail`, `note` | losses, heavy debt for non-lenders, lenders' leverage, one-off profits |

Where the lines come from, and how the words changed: `docs/cutoffs-2026-12.md`. The ones for margin
and P/E are worked out again with `python -m stocksense cutoffs` (by hand, about once a year).

Refresh the valuation layer weekly: `python -m stocksense valuation-context`.

## The score

Six metrics, weighted: P/E 20%, ROE 20%, net margin 20%, D/E 15%, revenue CAGR 15%,
promoter holding 10%. **Each metric's 0–100 sub-score is 70% "versus sector peers" + 30%
fixed lines** ([`stocksense/blend.py`](stocksense/blend.py), since 25 Nov 2026):

- *peer part* — the share of the company's sector peers it beats on that metric
  (direction-aware; the whole market when the sector has fewer than 10 values);
- *absolute part* — fixed lines ([`stocksense/scoring.py`](stocksense/scoring.py)): 40 points where weak ends,
  70 where strong begins. NBFCs and utilities are allowed more debt, new-age platforms aren't judged on P/E,
  a P/E below 4 (usually one-off profits) scores neutral, a loss-making P/E scores 0.

Why the blend: the first fixed curves alone misjudged whole sectors (NBFCs ~12 points too high,
industrials too low — `ml/reports/score-comparison-2026-11-24.md`); a purely relative
score would make every sector average ~50 and hide that some industries are better
businesses. Missing metrics are skipped and the other weights re-normalised; a stock
needs at least 4 metrics, including ROE or D/E, to be scored. Because each score depends
on all its peers, `rescore` recomputes the whole table (the fundamentals and ownership
jobs end with it). `GET /stocks/{symbol}` returns each metric's peer, absolute and
blended scores.

The golden UI doesn't compute scores itself; when its panels are wired to the API (M2.1)
they should show the API's scores rather than recompute them.

## Data units

`roe`, `net_margin`, `promoter_holding`, `revenue_cagr_3yr`, `*_change_pct` are
percentages (31.2 = 31.2%). `debt_equity` is a ratio (0.4 = 0.4×) — Yahoo reports it
as a percentage and `sources/yahoo.py` converts it. `market_cap` is in ₹ crore.
