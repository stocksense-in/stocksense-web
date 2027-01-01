"""
StockSense pipeline CLI.

    python -m stocksense <job> [options]

Jobs
    fundamentals   price + P/E, ROE, D/E, margin → score         (daily, ~20 min for all stocks)
    ownership      promoter holding + revenue CAGR → re-score    (daily, slow)
    prices         latest prices for stocks and indices          (every few minutes in market hours)
    realtime       stream Upstox ticks into live_prices          (runs until stopped)
    upstox-login   sign in to Upstox and save today's token
    scheduler      run everything above on a market-hours timetable
    api            serve the REST API (docs at http://localhost:8000/docs)
    cleanup        list (or --apply delete) stocks no longer listed on NSE
    rescore        recompute every stored score after a scoring.py change (seconds, no Yahoo)
    snapshot       copy ~70 large caps from Supabase into backend/data/snapshot.json (API offline data)
    lake-prices    copy today's live_prices into the local data lake (STOCKSENSE_LAKE_DIR)  (daily)
    lake-query     run SQL against the data lake, e.g. "select date, count(*) from prices group by date"
    ingest-bhavcopy  NSE end-of-day prices for every security, 2010 → today, into the lake  (daily)
    ingest-corporate-actions  splits/bonuses/renames → adjusted price history (eod_adjusted)  (weekly)
    check-eod      data checks on the price history: gaps, duplicates, bad prices, unexplained jumps
    ingest-indices NSE index closes (every sector index), 2012 → today, into the lake  (daily)
    ingest-macro   crude, gold, rupee, US rates and equities — full daily history  (daily)
    ingest-gdelt   world news events (GDELT) since 2013 → daily aggregates + salient events  (daily)
    event-study    what sectors did after past crude spikes, rupee moves, conflict flare-ups…  (weekly)
    valuation-context  each sector's P/E today vs its own history → data/valuation_context.json  (weekly)
    financials-export  quarterly + yearly results from filings → data/financials.json  (weekly)
    data-publish       pack the data files for a deployed API (--apply uploads them)
    delayed-export     every price-derived file as it stood 30 days ago → data/delayed/  (daily, only when switched on)
    charts-export      daily (1 year) and weekly (5 years) closes for charts → data/charts.json  (daily)
    ipo-pipeline       RHPs filed with SEBI in the last 45 days, scanned → data/ipo_pipeline.json  (daily)
    holders-export     promoter holding over time + pledges → data/holders.json  (weekly)
    alerts-export      alerts over the last 30 sessions, every company → data/alerts.json  (daily)
    ingest-calendar    board meetings, market holidays and IPO dates from NSE → lake  (daily)
    calendar-export    results, ex-dates, IPOs and RBI decisions, 7 days back to 60 ahead → data/calendar.json  (daily)
    events-export      each company's notable announcements + insider trades → data/events.json  (daily)
    ingest-insolvency-letters  the letters behind insolvency filings, a few a day → lake  (daily)
    insolvency-export  companies in insolvency, each with the filing that says so → data/insolvency.json  (daily)
    ingest-watch       shares on NSE's extra-watch lists (ASM, GSM, ESM…), suspensions, price bands → lake  (daily)
    extra-watch-export  the same, for the API → data/extra_watch.json  (daily)
    economy-export     latest repo rate, inflation, output, reserves, bond yield → data/economy.json  (weekly)
    ingest-india-macro RBI repo rate, CPI, IIP, forex reserves, 10y yield (with release dates) → lake  (weekly)
    dividends-export   dividends by year + splits/bonuses → data/dividends.json  (weekly)
    share-actions-export  what a holder got on each ex-date, two years back → data/share_actions.json  (daily)
    share-names-export  earlier symbols, and the shares on the SME board → data/share_names.json  (daily)
    old-symbols-export  what renamed, split and merged companies became → data/old_symbols.json  (daily)
    trading-export     how much of each share is traded, its moves, and how often shares like it rose → data/trading.json  (daily)
    etf-export         ETFs on NSE beside their NAVs: gap, traded value, past stretches → data/etfs.json  (daily)
    sme-export         how much of each SME share is traded, its lot, moves and NSE's lists → data/sme.json  (daily)
    ingest-mf          mutual-fund NAVs from AMFI (daily; --backfill-years N: one day a week, N years back) → lake
    mf-export          direct-plan growth funds: returns, risk, category medians, weekly NAVs → data/mf.json  (daily)
    sip-history        what monthly SIPs into NIFTY 50 returned from every start month → data/sip_history.json  (weekly)
    ipo-record         how past IPOs did on the first day and after → data/ipo_record.json  (daily)
    crash-replay       past market falls, step by step, to live through → data/crash_replay.json  (weekly)
    bad-case           how badly can a plan go? prints the study's tables, from past SIPs in mixes (by hand)
    track-record       would the score have helped? rebuilds it on past dates, prints the study's tables (by hand; ~5 min)
    cutoffs            the lines for P/E and margin from ten years of filings, beside the ones in use (by hand; ~5 min)
    spot-export        real companies' figures on a past day, for "Could you have seen it coming?" → frontend/lib/data (by hand; ~3 min)
    budget-days        what NIFTY 50 did on past Budget days → frontend/lib/data (by hand, a month after a Budget)
    pick-replay        the companies suggested on each of the last evenings, for frontend/scripts/suggestions-churn.mjs (by hand; ~1 min)
    insider-record     did shares do better after promoters and directors bought? prints the study's tables (by hand; ~1 min)
    alerts         what happened to companies on a day: big moves, volume, results, orders, stakes, pledges
    ingest-results quarterly P&L history since 2005 from NSE filings (default: 20 largest companies)
    ingest-shareholding  promoter holding by quarter + promoter pledges (default: 50 largest; --all)
    ingest-transcripts   earnings-call transcripts filed with NSE: last 4 calls of the 500 largest → lake
    ingest-annual-reports  annual reports filed with NSE: the latest of the 500 largest → lake
    concall        a company's latest earnings call: results, guidance and what changed, quoted with pages
    concall-summaries    the latest calls in 3 to 5 sentences, each quoted (needs the local language model)
    concalls-export      every company's latest call, quoted → data/concalls.json  (weekly)
    sectors-export   each company's sector from its own filings, with what each source said → data/sectors.json  (weekly)
    business-export  what each company does, where its sales come from, its risks, quoted from filings → data/business.json  (weekly)
    themes-export  companies that work in defence, railways, water…, from their own filings → data/themes.json  (weekly)
    engine-daily   update every lake source for the last N days, check the data, log the run  (daily)
    check-lake     data checks on the index, macro and GDELT datasets
    ingest-fno     NSE futures & options end-of-day file, 2010 → today: OI, put/call ratios  (daily)
    ingest-filings NSE announcements + insider trades since 2015, today's FII/DII flows  (daily)
    ingest-insider insider trades since May 2026 from NSE's XBRL filings (part of ingest-filings)
    filings        a company's latest announcements and insider trades, e.g. `filings TCS`

Common options
    --symbols INFY TCS   only these stocks          --limit N    only the first N stocks
    --snapshot [PATH]    also write results to a JSON file (default: backend/data/snapshot.json)
    --no-db              skip Supabase (use with --snapshot to work offline)
"""

from __future__ import annotations

import argparse
from datetime import date
from pathlib import Path

from .config import SNAPSHOT_PATH, get_settings
from .db import Store


def _add_selection(parser: argparse.ArgumentParser) -> None:
    parser.add_argument("--symbols", nargs="+", metavar="SYM", help="only these NSE symbols")
    parser.add_argument("--limit", type=int, metavar="N", help="only the first N symbols")
    parser.add_argument("--refresh-symbols", action="store_true",
                        help="re-download the NSE list; the saved one stands if NSE refuses (GitHub Actions needs this: a fresh checkout looks new)")


def _add_storage(parser: argparse.ArgumentParser) -> None:
    parser.add_argument(
        "--snapshot",
        nargs="?",
        const=str(SNAPSHOT_PATH),
        metavar="PATH",
        help="also merge results into a JSON snapshot file",
    )
    parser.add_argument("--no-db", action="store_true", help="don't write to Supabase")


def _build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(prog="python -m stocksense", description=__doc__,
                                     formatter_class=argparse.RawDescriptionHelpFormatter)
    jobs = parser.add_subparsers(dest="job", required=True, metavar="job")

    p = jobs.add_parser("fundamentals", help="fetch fundamentals and score stocks")
    _add_selection(p)
    _add_storage(p)
    p.add_argument("--workers", type=int, default=4)

    p = jobs.add_parser("ownership", help="fetch promoter holding and revenue CAGR")
    _add_selection(p)
    _add_storage(p)
    p.add_argument("--workers", type=int, default=4)

    p = jobs.add_parser("prices", help="fetch latest prices")
    _add_selection(p)
    _add_storage(p)
    p.add_argument("--source", choices=["yahoo", "upstox"], default="yahoo")

    p = jobs.add_parser("realtime", help="stream Upstox prices")
    _add_selection(p)
    _add_storage(p)

    p = jobs.add_parser("upstox-login", help="sign in to Upstox")
    p.add_argument("--status", action="store_true", help="only show the saved token's age")

    p = jobs.add_parser("scheduler", help="run jobs on a timetable")
    _add_storage(p)

    p = jobs.add_parser("api", help="serve the REST API")
    p.add_argument("--host", default="127.0.0.1", help="0.0.0.0 to accept outside connections")
    p.add_argument("--port", type=int, default=8000)
    p.add_argument("--reload", action="store_true", help="restart on code changes (development)")

    p = jobs.add_parser("cleanup", help="find delisted/renamed stocks")
    p.add_argument("--apply", action="store_true", help="actually delete them")

    p = jobs.add_parser("rescore", help="recompute stored scores without refetching")
    p.add_argument("--fundamentals", choices=["yahoo", "filings"], default="yahoo",
                   help="where margin, growth, ROE and D/E come from (filings: compare only unless --apply)")
    p.add_argument("--apply", action="store_true", help="with --fundamentals filings: save the scores")
    p.add_argument("--metrics", nargs="+", choices=["net_margin", "cagr", "roe", "de", "promoter"],
                   help="with --fundamentals filings: switch only these metrics (e.g. promoter)")
    _add_storage(p)

    p = jobs.add_parser("snapshot", help="refresh the frontend's offline data file")
    p.add_argument("--symbols", nargs="+", metavar="SYM", help="instead of the default large caps")

    jobs.add_parser("lake-prices", help="copy today's live_prices into the data lake")

    p = jobs.add_parser("lake-query", help="run SQL against the data lake")
    p.add_argument("sql", help="each clean dataset is a view, e.g. prices")

    p = jobs.add_parser("ingest-bhavcopy", help="NSE end-of-day prices into the lake")
    _add_range(p)
    p.add_argument("--download-only", action="store_true", help="only fill raw/, don't build clean/")
    p.add_argument("--build-only", action="store_true", help="only build clean/ from files already downloaded")
    p.add_argument("--rebuild", action="store_true", help="rebuild days already in clean/")

    jobs.add_parser("ingest-corporate-actions", help="corporate actions → adjusted price history")
    jobs.add_parser("check-eod", help="data checks on the price history")

    p = jobs.add_parser("ingest-indices", help="NSE index closes into the lake")
    _add_range(p)
    p.add_argument("--rebuild", action="store_true", help="rebuild days already in clean/")
    jobs.add_parser("ingest-macro", help="global macro series into the lake")

    p = jobs.add_parser("ingest-gdelt", help="GDELT world news events into the lake")
    _add_range(p)
    p.add_argument("--download-only", action="store_true", help="only fill raw/, don't build clean/")
    p.add_argument("--build-only", action="store_true", help="only build clean/ from files already downloaded")
    p.add_argument("--rebuild", action="store_true", help="rebuild days already in clean/")
    p.add_argument("--workers", type=int, default=8, help="parallel processes for the build")

    jobs.add_parser("event-study", help="historical sector reactions to event types")
    jobs.add_parser("valuation-context", help="sector valuations vs their history, for the API")
    jobs.add_parser("financials-export", help="company financials from filings, for the API")
    p = jobs.add_parser("data-publish", help="put the data files where a deployed API fetches them")
    p.add_argument("--apply", action="store_true", help="upload them; otherwise only list them")
    jobs.add_parser("delayed-export", help="every price-derived file as it stood 30 days ago, for STOCKSENSE_DELAYED_PRICES")
    jobs.add_parser("charts-export", help="price charts from our EOD history, for the API")
    p = jobs.add_parser("ipo-pipeline", help="upcoming IPOs from SEBI's RHP register, each prospectus scanned")
    p.add_argument("--no-download", action="store_true", help="rescan RHPs already on disk")
    jobs.add_parser("holders-export", help="promoter holding and pledges, for the API")
    jobs.add_parser("alerts-export", help="alerts over the last 30 sessions (price and volume: 10), for the API")
    jobs.add_parser("ingest-calendar", help="board meetings, market holidays and IPO dates from NSE")
    jobs.add_parser("calendar-export", help="what is coming up for companies, for the API")
    jobs.add_parser("events-export", help="notable announcements and insider trades per company, for the API")
    p = jobs.add_parser("ingest-insolvency-letters", help="the letters behind insolvency filings, read by insolvency-export")
    p.add_argument("--most", type=int, default=600, help="files to fetch at most, one a second")
    jobs.add_parser("insolvency-export", help="companies in insolvency by their own filings, for the API")
    p = jobs.add_parser("ingest-watch", help="NSE's extra-watch lists, suspensions and price bands")
    p.add_argument("--start", type=date.fromisoformat, help="fill in the days from here; default: the last ten")
    jobs.add_parser("extra-watch-export", help="shares on NSE's extra-watch lists, for the API")
    jobs.add_parser("economy-export", help="India macro at a glance, for the API")
    jobs.add_parser("ingest-india-macro", help="RBI repo rate, CPI, IIP, forex reserves, 10y yield, with release dates")
    jobs.add_parser("dividends-export", help="dividends and capital actions, for the API")
    jobs.add_parser("share-actions-export", help="splits, bonuses and dividends by ex-date, for practice portfolios")
    jobs.add_parser("share-names-export", help="earlier symbols and SME shares, for reading a pasted tip")
    jobs.add_parser("old-symbols-export", help="what renamed, split and merged companies became")
    jobs.add_parser("trading-export", help="traded value, past moves and how often shares rose, for checking a tip")
    jobs.add_parser("sme-export", help="lots, traded value, past moves and NSE's lists for shares on the SME board, for checking a tip")
    jobs.add_parser("etf-export", help="ETFs on NSE: market price beside NAV, traded value and past stretches, for the API")
    jobs.add_parser("sip-history", help="what monthly SIPs into NIFTY 50 returned, for the API")
    jobs.add_parser("ipo-record", help="how past IPOs did on the first day and after, for the API")
    jobs.add_parser("crash-replay", help="past market falls, step by step, for the API")
    jobs.add_parser("bad-case", help="how badly can a plan go? prints the tables of the study (reads the lake only)")
    p = jobs.add_parser("spot-export", help="real companies' figures on a past day, for /spot-the-trouble (reads the lake only)")
    p.add_argument("--departed", metavar="DIR", required=True, help="results fetched for companies that have left the exchange")
    jobs.add_parser("budget-days", help="what NIFTY 50 did on past Budget days, for the lesson on taxes (reads the lake only)")
    jobs.add_parser("cutoffs", help="work out the lines for P/E and margin again from the filings (reads the lake only)")

    p = jobs.add_parser("track-record", help="would the score have helped? prints the tables of the study (reads the lake only)")
    p.add_argument("--departed", metavar="DIR", help="also results fetched for companies that have left the exchange")
    p = jobs.add_parser("pick-replay", help="the companies suggested on each of the last evenings: how much do the lists change? (reads the lake only)")
    p.add_argument("answers", type=Path, help="what frontend/scripts/suggestions-audit.mjs --save wrote")
    p.add_argument("out", type=Path, metavar="DIR", help="one file for each evening goes here")
    p.add_argument("--evenings", type=int, default=11)
    jobs.add_parser("insider-record", help="did shares do better after insiders bought? prints the tables of the study (reads the lake only)")
    p = jobs.add_parser("alerts", help="alerts for a day (any past day replays)")
    p.add_argument("--date", help="YYYY-MM-DD (default: today)")
    p.add_argument("--symbols", nargs="+", metavar="SYM", help="only these companies (a watchlist)")

    p = jobs.add_parser("ingest-results", help="quarterly P&L history from NSE filings")
    p.add_argument("--symbols", nargs="+", metavar="SYM", help="these companies (default: the largest by market cap)")
    p.add_argument("--top", type=int, default=20, help="how many of the largest companies")
    p.add_argument("--rests", type=int, default=0,
                   help="when NSE stops answering, rest 15 min and resume, up to this many times")
    p.add_argument("--all", action="store_true", help="every NSE equity (use with --recent)")
    p.add_argument("--from", dest="start", metavar="SYM", help="start at this symbol (resume a run NSE cut short)")
    p.add_argument("--checkpoint", type=Path, metavar="FILE",
                   help="skip companies listed here, add each one fetched in full (a backfill survives reboots)")
    p.add_argument("--largest-first", action="store_true",
                   help="largest companies first (a multi-night --all backfill covers what matters most early)")
    p.add_argument("--recent", type=int, metavar="N",
                   help="only the last N quarters from integrated filings, one basis each (fast, whole market)")
    p.add_argument("--build-only", action="store_true", help="rebuild the table from the saved filings, without fetching")

    p = jobs.add_parser("ingest-shareholding", help="promoter holding by quarter and promoter pledges")
    p.add_argument("--symbols", nargs="+", metavar="SYM", help="these companies")
    p.add_argument("--top", type=int, default=50, help="how many of the largest companies")
    p.add_argument("--all", action="store_true", help="every NSE equity")
    p.add_argument("--rests", type=int, default=0,
                   help="when NSE stops answering, rest 15 min and resume, up to this many times")
    p.add_argument("--history", type=int, default=0, metavar="N",
                   help="read the last N quarters' full patterns (FII/DII split history) from the saved lists")

    p = jobs.add_parser("ingest-transcripts", help="earnings-call transcripts filed with NSE (M3.5, M3.6)")
    p.add_argument("--symbols", nargs="+", metavar="SYM", help="these companies")
    p.add_argument("--top", type=int, default=500, help="how many of the largest companies")
    p.add_argument("--calls", type=int, default=4, help="how many of each company's latest calls")
    p.add_argument("--rests", type=int, default=0,
                   help="when NSE stops answering, rest 15 min and resume, up to this many times")
    p.add_argument("--workers", type=int, default=4, help="processes extracting PDF text")

    p = jobs.add_parser("ingest-annual-reports", help="annual reports filed with NSE: the latest of the 500 largest (M3.5)")
    p.add_argument("--symbols", nargs="+", metavar="SYM", help="these companies")
    p.add_argument("--top", type=int, default=500, help="how many of the largest companies")
    p.add_argument("--years", type=int, default=1, help="how many of each company's latest reports")
    p.add_argument("--rests", type=int, default=0,
                   help="when NSE stops answering, rest 15 min and resume, up to this many times")
    p.add_argument("--workers", type=int, default=4, help="processes extracting PDF text")

    p = jobs.add_parser("engine-daily", help="update the whole lake and check it")
    p.add_argument("--days", type=int, default=10, help="how many recent days to fetch (catch-up after downtime)")
    p.add_argument("--weekly", action="store_true", help="also corporate actions and the event study")
    jobs.add_parser("check-lake", help="data checks on the index, macro and GDELT datasets")

    p = jobs.add_parser("ingest-rhp", help="every mainboard IPO's prospectus from SEBI, scanned with the RHP rules (M3.7)")
    p.add_argument("--since", default="2015-06-01", help="oldest filing to list (YYYY-MM-DD)")
    p.add_argument("--no-download", action="store_true", help="rescan the prospectuses already on disk")
    p.add_argument("--workers", type=int, default=6, help="parallel text extraction")

    p = jobs.add_parser("ingest-mf", help="mutual-fund NAVs from AMFI: today's, recent weeks, and a scheme master")
    p.add_argument("--backfill-years", type=int, metavar="N", help="also one day a week going back N years (resumable)")
    p.add_argument("--build-only", action="store_true", help="only build clean/ from files already downloaded")
    p.add_argument("--rebuild", action="store_true", help="rebuild days already in clean/")
    jobs.add_parser("mf-export", help="fund returns, risk and category medians from the NAV history, for the API")

    jobs.add_parser("concalls-export", help="every company's latest earnings call, quoted, for the API")
    jobs.add_parser("sectors-export", help="each company's sector from its own filings, with what each source said")
    jobs.add_parser("business-export", help="what each company does and where its sales come from, quoted from its filings, for the API")
    jobs.add_parser("themes-export", help="companies by theme, each with its own filing as evidence, for the API")
    p = jobs.add_parser("concall-summaries", help="write the latest calls' summaries with the local language model (M3.6)")
    p.add_argument("symbols", nargs="*", help="NSE symbols (default: every company with a call)")
    p.add_argument("--largest", type=int, metavar="N", help="only the N largest companies with a call")
    p = jobs.add_parser("concall", help="a company's latest earnings call: highlights, guidance, changes (M3.6)")
    p.add_argument("symbol", help="NSE symbol of a company whose transcripts `ingest-transcripts` has read")

    p = jobs.add_parser("ask", help="the prospectus pages that answer a question about a company (M3.5)")
    p.add_argument("symbol", help="NSE symbol of a company whose prospectus `ingest-rhp` has read")
    p.add_argument("question", help="the question, in quotes")
    p.add_argument("-k", type=int, default=5, help="how many pages to show")
    p.add_argument("--answer", action="store_true",
                   help="have the local language model read the pages and answer, with the page it's on "
                        "(only with STOCKSENSE_FILINGS_ANSWERS=on)")
    p.add_argument("--calls", action="store_true", help="search the latest earnings-call transcript instead")
    p.add_argument("--reports", action="store_true", help="search the latest annual report instead")
    p.add_argument("--last", type=int, default=1, metavar="N",
                   help="with --calls or --reports: search the last N calls or reports")

    p = jobs.add_parser("backup", help="copy what's new in the lake to a backup folder, then test a restore")
    p.add_argument("--dest", help="backup folder (default: STOCKSENSE_BACKUP_DIR)")
    p.add_argument("--no-check", action="store_true", help="skip the restore test after copying")
    p.add_argument("--check", action="store_true", help="only the restore test (sampled datasets)")
    p.add_argument("--datasets", nargs="+", metavar="NAME", help="with --check: these datasets instead of a sample")
    p.add_argument("--restore-to", metavar="DIR", help="rebuild a whole lake from the backup in this folder")

    p = jobs.add_parser("ingest-fno", help="NSE F&O end-of-day prices and OI into the lake")
    _add_range(p)
    p.add_argument("--download-only", action="store_true", help="only fill raw/, don't build clean/")
    p.add_argument("--build-only", action="store_true", help="only build clean/ from files already downloaded")
    p.add_argument("--rebuild", action="store_true", help="rebuild days already in clean/")
    p.add_argument("--workers", type=int, default=8, help="parallel processes for the build")

    p = jobs.add_parser("ingest-filings", help="NSE announcements, insider trades and FII/DII flows")
    _add_range(p)

    p = jobs.add_parser("ingest-insider", help="insider trades since May 2026, from NSE's XBRL filings")
    p.add_argument("--build-only", action="store_true", help="rebuild the clean rows from the saved files, without any request")
    p.add_argument("--rests", type=int, default=0, metavar="N", help="when NSE stops answering, wait 15 minutes and go on, up to N times")

    p = jobs.add_parser("filings", help="a company's latest announcements and insider trades")
    p.add_argument("symbol")
    p.add_argument("--since", type=date.fromisoformat, metavar="YYYY-MM-DD", help="default: a year ago")
    p.add_argument("--limit", type=int, default=20)
    return parser


def _add_range(parser: argparse.ArgumentParser) -> None:
    parser.add_argument("--start", type=date.fromisoformat, metavar="YYYY-MM-DD", help="first day")
    parser.add_argument("--end", type=date.fromisoformat, metavar="YYYY-MM-DD", help="last day (default today)")


def _answer(lake, args: argparse.Namespace) -> None:
    from . import filings_answer, filings_qa
    from .llm import Llm, LlmError

    if args.calls:
        kind, source = "call", filings_qa.calls_source(lake, args.symbol, args.last)
    elif args.reports:
        kind, source = "report", filings_qa.reports_source(lake, args.symbol, args.last)
    else:
        kind, source = "prospectus", filings_qa.prospectus_source(lake, args.symbol)
    try:
        a = filings_answer.answer(Llm.from_settings(), source, args.question, kind)
    except LlmError as exc:
        raise SystemExit(str(exc)) from None
    if a.found:
        where = f"{a.document}, page {a.page}" if a.document else f"page {a.page}"
        print(f"{a.text}\n  {where}: \"{a.quote}\"\n  ({a.model})")
    else:
        print(f"No answer found in the pages read ({', '.join(map(str, a.pages_read))}): {a.why_not}.")


def _store(args: argparse.Namespace) -> Store:
    use_db = not args.no_db
    if use_db and not get_settings().has_supabase:
        raise SystemExit(
            "Supabase isn't configured (SUPABASE_URL / SUPABASE_SERVICE_KEY).\n"
            "Add them to backend/.env, or run with --no-db --snapshot to write a local file."
        )
    snapshot = Path(args.snapshot) if args.snapshot else None
    if not use_db and not snapshot:
        raise SystemExit("--no-db needs --snapshot, otherwise results go nowhere.")
    return Store(use_db=use_db, snapshot_path=snapshot)


def main() -> None:
    args = _build_parser().parse_args()

    if args.job == "api":
        import uvicorn

        uvicorn.run("stocksense.api:app", host=args.host, port=args.port, reload=args.reload)
        return

    if args.job == "cleanup":
        from .jobs import cleanup

        cleanup.run(apply=args.apply)
        return

    if args.job == "snapshot":
        from .jobs import snapshot

        snapshot.run(args.symbols)
        return

    if args.job == "upstox-login":
        from .jobs import upstox_login

        upstox_login.run(show_status=args.status)
        return

    if args.job == "lake-prices":
        from .jobs import lake_prices

        lake_prices.run()
        return

    if args.job == "lake-query":
        from .jobs import lake_prices

        lake_prices.query(args.sql)
        return

    if args.job == "ingest-bhavcopy":
        from .jobs import ingest_bhavcopy

        ingest_bhavcopy.run(args.start, args.end, download_only=args.download_only,
                            build_only=args.build_only, rebuild=args.rebuild)
        return

    if args.job in ("ingest-corporate-actions", "check-eod"):
        from .jobs import ingest_corporate_actions

        if args.job == "check-eod":
            ingest_corporate_actions.check()
        else:
            ingest_corporate_actions.run()
        return

    if args.job in ("ingest-indices", "ingest-macro"):
        from .jobs import ingest_market

        if args.job == "ingest-indices":
            ingest_market.run_indices(args.start, args.end, rebuild=args.rebuild)
        else:
            ingest_market.run_macro()
        return

    if args.job == "ingest-gdelt":
        from .jobs import ingest_gdelt

        ingest_gdelt.run(args.start, args.end, download_only=args.download_only, build_only=args.build_only,
                         rebuild=args.rebuild, workers=args.workers)
        return

    if args.job == "ingest-shareholding":
        from .jobs import ingest_shareholding

        ingest_shareholding.run(args.symbols, args.top, everything=args.all, rests=args.rests, history=args.history)
        return

    if args.job == "ingest-transcripts":
        from .jobs import ingest_transcripts

        ingest_transcripts.run(args.symbols, args.top, calls=args.calls, rests=args.rests, workers=args.workers)
        return

    if args.job == "ingest-annual-reports":
        from .jobs import ingest_annual_reports

        ingest_annual_reports.run(args.symbols, args.top, years=args.years, rests=args.rests, workers=args.workers)
        return

    if args.job == "ingest-results":
        from .jobs import ingest_results

        if args.build_only:
            from .lake import Lake

            ingest_results.build(Lake.from_settings())
            return
        ingest_results.run(args.symbols, args.top, rests=args.rests, everything=args.all, recent=args.recent,
                           start=args.start, by_size=args.largest_first, checkpoint=args.checkpoint)
        return

    if args.job == "alerts":
        from datetime import date as _date

        from . import alerts
        from .lake import Lake

        day = _date.fromisoformat(args.date) if args.date else _date.today()
        found = alerts.for_day(Lake.from_settings(), day, args.symbols)
        for a in found:
            print(f"{a['symbol']:<12} {a['kind']:<15} {a['text']}")
        print(f"{len(found)} alerts for {day}")
        return

    if args.job == "share-actions-export":
        from . import share_actions
        from .lake import Lake

        doc = share_actions.write(Lake.from_settings())
        print(f"Wrote ex-dates for {len(doc['symbols'])} companies to {share_actions.OUTPUT}")
        return

    if args.job == "share-names-export":
        from . import share_names
        from .lake import Lake

        doc = share_names.write(Lake.from_settings())
        print(f"Wrote {len(doc['was'])} earlier symbols and {len(doc['sme'])} SME shares to {share_names.OUTPUT}")
        return

    if args.job == "old-symbols-export":
        from . import old_symbols
        from .lake import Lake

        doc = old_symbols.write(Lake.from_settings())
        print(f"Wrote what became of {len(doc['symbols'])} earlier symbols to {old_symbols.OUTPUT}")
        return

    if args.job == "sme-export":
        from . import sme
        from .lake import Lake

        doc = sme.write(Lake.from_settings())
        print(f"Wrote {len(doc['companies'])} SME shares to {doc['as_of']}, {sme.OUTPUT.stat().st_size / 1000:.0f} kB, to {sme.OUTPUT}")
        return

    if args.job == "etf-export":
        from . import etf
        from .lake import Lake

        doc = etf.write(Lake.from_settings())
        print(f"Wrote {len(doc['etfs'])} ETFs, prices to {doc['as_of']} and NAVs to {doc['nav_to']}, {etf.OUTPUT.stat().st_size / 1000:.0f} kB, to {etf.OUTPUT}")
        return

    if args.job == "trading-export":
        from . import trading
        from .lake import Lake

        doc = trading.write(Lake.from_settings())
        print(f"Wrote {len(doc['companies'])} companies to {doc['as_of']}, and rises since {doc['study']['since']}, to {trading.OUTPUT}")
        return

    if args.job == "dividends-export":
        from . import dividends
        from .lake import Lake

        doc = dividends.write(Lake.from_settings())
        print(f"Wrote dividends for {len(doc['companies'])} companies to {dividends.OUTPUT}")
        return

    if args.job == "ingest-india-macro":
        from .jobs import ingest_india_macro

        df = ingest_india_macro.run()
        print(df.groupby("series")["period"].agg(["min", "max", "count"]).to_string())
        return

    if args.job == "alerts-export":
        from . import alerts
        from .lake import Lake

        doc = alerts.write(Lake.from_settings())
        print(f"Wrote {len(doc['alerts'])} alerts over {len(doc['days'])} sessions to {alerts.OUTPUT}")
        return

    if args.job == "economy-export":
        from . import economy
        from .lake import Lake

        doc = economy.write_from_lake(Lake.from_settings())
        print(f"Wrote {len(doc['series'])} series to {economy.OUTPUT}")
        return

    if args.job == "ingest-calendar":
        from .jobs import ingest_calendar

        print(ingest_calendar.run())
        return

    if args.job == "calendar-export":
        from . import calendar_export
        from .lake import Lake

        doc = calendar_export.write(Lake.from_settings())
        print(f"Wrote {len(doc['events'])} events from {doc['start']} to {doc['end']} to {calendar_export.OUTPUT}")
        return

    if args.job == "events-export":
        from . import events
        from .lake import Lake

        doc = events.write(Lake.from_settings())
        print(f"Wrote events for {len(doc['companies'])} companies to {events.OUTPUT}")
        return

    if args.job == "ingest-insolvency-letters":
        from .jobs import ingest_insolvency_letters

        print(f"Read {ingest_insolvency_letters.run(most=args.most)} letters")
        return

    if args.job == "insolvency-export":
        from . import insolvency
        from .lake import Lake

        doc = insolvency.write(Lake.from_settings())
        stop = sum(c["level"] == insolvency.STOP for c in doc["companies"].values())
        print(f"Wrote {len(doc['companies'])} companies, {stop} in insolvency or liquidation, to {insolvency.OUTPUT}")
        return

    if args.job == "ingest-watch":
        from .jobs import ingest_watch

        print(ingest_watch.run(args.start))
        return

    if args.job == "extra-watch-export":
        from . import extra_watch
        from .lake import Lake

        doc = extra_watch.write(Lake.from_settings())
        print(f"Wrote {len(doc['companies'])} shares under extra watch and {len(doc['clear'])} on no list, by NSE's file of "
              f"{doc['as_of']}, to {extra_watch.OUTPUT}")
        return

    if args.job == "holders-export":
        from . import holders
        from .lake import Lake

        doc = holders.write(Lake.from_settings())
        print(f"Wrote holders for {len(doc['companies'])} companies to {holders.OUTPUT}")
        return

    if args.job == "ipo-pipeline":
        from .jobs import ipo_pipeline

        doc = ipo_pipeline.run(download_new=not args.no_download)
        flagged = sum(1 for i in doc["issues"] if i["flags"])
        print(f"{len(doc['issues'])} RHPs in the last {doc['window_days']} days, {flagged} with flags -> {ipo_pipeline.EXPORT}")
        return

    if args.job == "sip-history":
        from . import sip_history
        from .lake import Lake

        doc = sip_history.write(Lake.from_settings())
        spans = ", ".join(f"{p['years']}y: {p['count']} starts, median {p['median_xirr']:.1%}" for p in doc["periods"])
        print(f"SIPs from {doc['first_month']}, valued to {doc['valued_to']} ({spans}) -> {sip_history.OUTPUT}")
        return

    if args.job == "ipo-record":
        from . import ipo_record
        from .lake import Lake

        doc = ipo_record.write(Lake.from_settings())
        print(f"{ipo_record.summary(doc)} -> {ipo_record.OUTPUT}")
        return

    if args.job == "crash-replay":
        from . import crash_replay
        from .lake import Lake

        doc = crash_replay.write(Lake.from_settings())
        falls = ", ".join(f"{e['index']} {e['start'][:4]}-{e['end'][:4]}: {len(e['steps'])} steps, {e['fall']['pct']:.0%}" for e in doc["episodes"])
        print(f"{falls} -> {crash_replay.OUTPUT}")
        return

    if args.job == "bad-case":
        from . import bad_case
        from .lake import Lake

        print(bad_case.run(Lake.from_settings()))
        return

    if args.job == "spot-export":
        from pathlib import Path

        from . import spot_trouble
        from .lake import Lake

        doc = spot_trouble.write(Lake.from_settings(), Path(args.departed))
        print(f"{len(doc['rounds'])} rounds, drawn from {doc['drawn_from']}; {doc['rates']['all']} -> {spot_trouble.OUTPUT}")
        return

    if args.job == "budget-days":
        from . import budget_days
        from .lake import Lake

        doc = budget_days.write(Lake.from_settings())
        print(f"{doc['budget']} on Budget days, {doc['other']} on the others -> {budget_days.OUTPUT}")
        return

    if args.job == "cutoffs":
        from . import cutoffs
        cutoffs.run()
        return

    if args.job == "track-record":
        from . import track_record
        from .lake import Lake

        print(track_record.run(Lake.from_settings(), extra=Path(args.departed) if args.departed else None))
        return

    if args.job == "pick-replay":
        from . import pick_replay
        from .lake import Lake

        print(*pick_replay.run(Lake.from_settings(), args.answers, args.out, args.evenings))
        return

    if args.job == "insider-record":
        from . import insider_record
        from .lake import Lake

        print(insider_record.run(Lake.from_settings()))
        return

    if args.job == "data-publish":
        from . import published

        manifest = published.publish() if args.apply else published.pack()[1]
        old = published.too_old(manifest["files"], date.today(), get_settings().delayed_prices)
        for name, day in sorted(manifest["files"].items()):
            print(f"  {day}  {name}{'  TOO OLD' if name in old else ''}")
        print(f"{len(manifest['files'])} files, {manifest['bytes'] / 1e6:.1f} MB. " +
              ("Uploaded." if args.apply else "Nothing uploaded; add --apply for that."))
        return

    if args.job == "delayed-export":
        from . import delayed
        from .lake import Lake

        doc = delayed.write(Lake.from_settings())
        print(f"{len(doc['stocks'])} shares at their prices of {doc['as_of']} -> {delayed.OUTPUT}")
        return

    if args.job == "charts-export":
        from . import charts
        from .lake import Lake

        doc = charts.write(Lake.from_settings())
        print(f"{len(doc['symbols'])} symbols, closes to {doc['as_of']} -> {charts.OUTPUT}")
        return

    if args.job == "financials-export":
        from . import financials
        from .lake import Lake

        doc = financials.write(Lake.from_settings())
        print(f"Wrote financials for {len(doc['companies'])} companies to {financials.OUTPUT}")
        return

    if args.job == "valuation-context":
        from . import valuation
        from .lake import Lake

        doc = valuation.write(Lake.from_settings())
        print(f"Wrote {len(doc['indices'])} index valuations to {valuation.OUTPUT}")
        return

    if args.job == "event-study":
        from .jobs import event_study

        event_study.run()
        return

    if args.job == "ingest-insider":
        from .jobs import ingest_insider

        ingest_insider.run(build_only=args.build_only, rests=args.rests)
        return

    if args.job in ("ingest-filings", "filings"):
        from .jobs import ingest_filings

        if args.job == "filings":
            ingest_filings.show(args.symbol, args.since, args.limit)
        else:
            ingest_filings.run(args.start, args.end)
        return

    if args.job == "ingest-fno":
        from .jobs import ingest_fno

        ingest_fno.run(args.start, args.end, download_only=args.download_only, build_only=args.build_only,
                       rebuild=args.rebuild, workers=args.workers)
        return

    if args.job == "engine-daily":
        from .jobs import engine_daily

        raise SystemExit(engine_daily.run(days=args.days, weekly=args.weekly))

    if args.job == "ingest-rhp":
        from .jobs import ingest_rhp

        ingest_rhp.run(since=date.fromisoformat(args.since), download_new=not args.no_download, workers=args.workers)
        return

    if args.job == "ingest-mf":
        from .jobs import ingest_mf

        stats = ingest_mf.run(backfill_years=args.backfill_years, build_only=args.build_only, rebuild=args.rebuild)
        print(f"latest NAVs {stats['latest']}; {stats['weeks']} weeks on disk, {stats['weeks_missing']} without a "
              f"trading day, {stats['failed']} failed; {stats['built']} day(s) built")
        return

    if args.job == "mf-export":
        from . import mf
        from .lake import Lake

        doc = mf.write(Lake.from_settings())
        print(f"{len(doc['funds'])} funds in {len(doc['categories'])} categories, NAVs to {doc['as_of']} -> {mf.OUTPUT}")
        return

    if args.job == "concalls-export":
        from . import concalls
        from .lake import Lake

        doc = concalls.write(Lake.from_settings())
        print(f"Wrote calls for {len(doc['companies'])} companies to {concalls.OUTPUT}")
        return

    if args.job == "sectors-export":
        from . import filed_sector
        from .lake import Lake

        doc = filed_sector.write(Lake.from_settings())
        print(f"Settled {sum(c['code'] is not None for c in doc['companies'].values())} of {len(doc['companies'])} companies in {filed_sector.OUTPUT}")
        return

    if args.job == "business-export":
        from . import business
        from .lake import Lake

        doc = business.write(Lake.from_settings())
        found = doc["companies"].values()
        print(", ".join(f"{sum(k in c for c in found)} with {k}" for k in ("about", "sales", "only", "customers", "exports", "risks")))
        print(f"Wrote {len(found)} companies to {business.OUTPUT}")
        return

    if args.job == "themes-export":
        from . import themes
        from .lake import Lake

        doc = themes.write(Lake.from_settings())
        for t in doc["themes"]:
            print(f"{t['name']:32} {len(t['companies']):3} companies")
        print(f"Wrote {len(doc['themes'])} themes to {themes.OUTPUT}")
        return

    if args.job == "concall-summaries":
        from . import concall_summary
        from .lake import Lake
        from .llm import Llm

        lake = Lake.from_settings()
        symbols = [s.upper() for s in args.symbols] or None
        if args.largest:
            symbols = concall_summary.largest(lake, args.largest)
        counts = concall_summary.run(lake, Llm.from_settings(context=concall_summary.CONTEXT), symbols)
        print(", ".join(f"{k}: {n}" for k, n in counts.items()))
        return

    if args.job == "concall":
        from . import concalls
        from .lake import Lake

        try:
            doc = concalls.call(Lake.from_settings(), args.symbol)
        except LookupError as exc:
            raise SystemExit(str(exc)) from None
        print(f"{doc['symbol']} — call transcript filed {doc['filed']}\n{doc['source']}\n\nWhat they reported:")
        for q in doc["highlights"]:
            print(f"  p{q['page']:<3} {q['text']}")
        print("\nWhat they expect:" if doc["guidance"] else "\nNo forward-looking figures found.")
        for q in doc["guidance"]:
            print(f"  p{q['page']:<3} [{q['topic']}] {q['text']}")
        if doc["changes"]:
            print(f"\nAgainst the call filed {doc['previous_filed']}:")
            for c in doc["changes"]:
                now, before = c["now"], c["before"]
                print(f"  {c['topic']}: {c['status']}")
                if before:
                    print(f"    before p{before['page']}: {before['text']}")
                if now:
                    print(f"    now    p{now['page']}: {now['text']}")
        return

    if args.job == "ask":
        from . import filings_qa
        from .lake import Lake

        try:
            lake = Lake.from_settings()
            if args.answer:
                if not get_settings().filings_answers:
                    raise SystemExit("Written answers are switched off: too many are wrong when the filing doesn't have the "
                                     "answer.\nLeave out --answer to see the pages, or set STOCKSENSE_FILINGS_ANSWERS=on to "
                                     "try them.")
                _answer(lake, args)
                return
            if args.calls:
                hits = filings_qa.ask_calls(lake, args.symbol, args.question, k=args.k, calls=args.last)
            elif args.reports:
                hits = filings_qa.ask_reports(lake, args.symbol, args.question, k=args.k, years=args.last)
            else:
                hits = filings_qa.ask(lake, args.symbol, args.question, k=args.k)
        except LookupError as exc:
            raise SystemExit(str(exc)) from None
        for h in hits:
            where = (f"annual report {h.document}, " if args.reports else f"call filed {h.document}, ") if h.document else ""
            print(f"{where}page {h.page}  (score {h.score:g})\n  {h.snippet}\n")
        if not hits:
            print("No page mentions those words.")
        return

    if args.job == "backup":

        from .jobs import backup
        from .lake import Lake

        dest = backup.backup_dir(args.dest)
        if args.restore_to:
            backup.restore(dest, Path(args.restore_to))
        elif args.check:
            results = backup.check(Lake.from_settings(), dest, args.datasets)
            if not all(r["match"] for r in results):
                raise SystemExit("Restore check failed: see the lines marked DIFFERENT")
        else:
            manifest = backup.run(str(dest), check_after=not args.no_check)
            if manifest["failed_count"] or not all(r["match"] for r in manifest.get("check", [])):
                raise SystemExit("Backup incomplete or restore check failed: see the log")
        return

    if args.job == "check-lake":
        import json

        from . import lake_checks
        from .lake import Lake

        print(json.dumps(lake_checks.check_all(Lake.from_settings()), indent=1, ensure_ascii=False))
        return

    store = _store(args)
    if args.job == "fundamentals":
        from .jobs import fundamentals

        fundamentals.run(store, args.symbols, args.limit, args.workers,
                         refresh_symbols=args.refresh_symbols)
    elif args.job == "ownership":
        from .jobs import ownership

        ownership.run(store, args.symbols, args.limit, args.workers, refresh_symbols=args.refresh_symbols)
    elif args.job == "prices":
        from .jobs import prices

        prices.run(store, args.symbols, args.limit, source=args.source, refresh_symbols=args.refresh_symbols)
    elif args.job == "realtime":
        from .jobs import realtime

        realtime.run(store, args.symbols, args.limit)
    elif args.job == "rescore":
        from .jobs import rescore

        rescore.run(store, args.fundamentals, args.apply, args.metrics)
    elif args.job == "scheduler":
        from .jobs import scheduler

        scheduler.run(store)


if __name__ == "__main__":
    main()
