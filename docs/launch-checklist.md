# Launch checklist

What the owner has to do to open StockSense to the public, in order. Written 25 December 2026. Nothing here has been
done: no account made, nothing deployed, nothing sent. Prices and limits were read on 25 December 2026 on the pages
linked, in US dollars without tax; **not confirmed** marks what couldn't be read there.

**Steps 1 and 2 decide whether there is a public launch at all. Don't pay for hosting before them.**

## 1. Ask a lawyer who knows SEBI's rules

Cost: the lawyer's fee. Done when: written answers to the questions below.

**The 30-day rule for prices.** SEBI's circular of 8 May 2026 (HO/47/17/12(11)2025-MRD-POD3/I/11107/2026) lets market
price data be shared for investor education only with a lag of thirty days, and says a person engaged solely in
education shouldn't use the prices of the last thirty days, nor indicate a future price, nor advise. SEBI repeated it
in [press release 48/2026, 17 August 2026](https://www.sebi.gov.in/sebi_data/attachdocs/aug-2026/1786977152255.pdf).
We read both, the circular [on SEBI's site](https://www.sebi.gov.in/sebi_data/attachdocs/may-2026/1778242522289.pdf). What the lawyer may want to know about it:

- It applies from 1 July 2026. It is addressed to exchanges, clearing corporations, depositories, registered intermediaries and BSE as
  the body supervising advisers and analysts, not to websites.
- The sharing it allows is without monetary incentive, 30 days late, and under a legal agreement with the exchange or intermediary, with an audit trail.
- It speaks of the price data of securities. It doesn't mention indices, mutual funds or NAVs.

StockSense calls itself educational and shows today's or yesterday's prices on nearly every page.

1. Does the 30-day rule bind StockSense? If so, which pages may show what? Prices are on the home page, company pages and
   charts, stocks list, compare, practice portfolio, check-up, first order, tip check, what changed, themes, ETFs, and IPO listings.
   P/E, market value, the score's valuation part and the price and volume alerts are worked out from them.
2. Do we need a data licence from NSE for end-of-day prices taken from its public files, with or without the lag? The circular
   speaks of an agreement with whoever shares the data, and we have none.
   Do mutual fund NAVs fall under the lag? An index fund's NAV follows its index day by day. Does it cover levels of NSE's indices?
3. Is any of this "research" or "investment advice" that needs registration, even with the disclaimers? The places
   to show the lawyer:
   - `/premium`, "Stocks that fit your profile": named shares for one person's risk level, sectors and amount.
   - `/invest`: named funds, and shares with a number to buy, for an amount someone types in.
   - `/goals` and the fund sheet: named funds that "pass our checks" for a goal.
   - The score out of 100 with its words Strong, Fair and Weak, and lists sorted by it (home page, stocks list).
   - `/ipo` and `/rhp-analyser`: findings about a public offer, and how past IPOs with the same flags did.
   - `/tip-check`: an answer about one named share that somebody is thinking of buying.
   - `/checkup`: remarks about the shares and funds a person owns.
4. AMFI's terms for mutual fund data: `docs/amfi-permission-request.md` is drafted, not sent. The data is already in this public repository.
5. The words of: terms of use, privacy policy, disclaimer, who runs the site and how to reach them, and how to complain.
   **Drafts exist and no lawyer has read them.** Give the lawyer [`docs/legal-review.md`](legal-review.md): every statement with the files
   it rests on, what the owner has to fill in, and the questions only a lawyer can answer. Visitors can't see the drafts (step 8).
   The classic sign-in page still names "Privacy" and "Terms" without linking to anything.
6. May the site use companies' names, NSE's index names and headlines with links the way it does?

If the answer is that prices must be 30 days old, that is built and switched off: see "Turning on delayed prices" at the end. Whether
it is enough is for the lawyer to say; "What the switch can't cover" there is the list to show them. The other way is to license prices.

## 2. Settle the sources (`docs/publishable-layer-2026-11.md`)

Cost: none. These write to Supabase, so they wait for the owner.

- [ ] Prices in Supabase from the exchange's end-of-day file, never from Upstox.
- [ ] Leave out Yahoo Finance and Screener.in, the one-day chart and SENSEX included. Built and switched off: see "Leaving out Yahoo" at the end.
      It doesn't write to Supabase. Read what it costs there first.
- [ ] IPO page from SEBI's filings only. NSE's own site is asked for the open and upcoming list today, which its terms may not allow
      and which often refuses cloud servers; the page then says it couldn't load. What happened to past IPOs (`ipo_record.json`) and the closes
      beside recent ones are worked out from NSE's own files, so they need the same permission as other prices.

## 3. Close what is open

Cost: none. About an hour.

- [ ] Replace the old Upstox token and the Superdesign key (open since October, `PLAN.md` §2).
- [ ] Supabase → SQL Editor: run `backend/schema.sql`, then
      `select tablename, rowsecurity from pg_tables where schemaname = 'public';`
      Every row must say `true`, or anyone with the public key can change the data.
      Then `select tablename, policyname, cmd from pg_policies where schemaname = 'public';` must list only `SELECT`.
      We couldn't check the live project from the code.
- [ ] GitHub → the repository → Settings: secret scanning and push protection on; two-factor sign-in on every account used here.

## 4. A name

- [ ] Buy a domain, at any registrar (`.in` is usually under ₹1,000 a year; **not confirmed**). Check: you can edit its DNS.
- [ ] Add it to a free [Cloudflare](https://www.cloudflare.com/plans/free/) account and point the domain's name servers there.
      Below, `example.in` is the site and `api.example.in` the API.

## 5. The daily data files

`backend/data/*.json` is rewritten every evening on the college PC only. The copies in the repository are old (company filings
stop at 27 November), so an API deployed from it alone would serve old filings, fund returns and charts.
The way out is built and switched off: the PC uploads all 30 files as one zip (10 MB) to a GitHub release, and the API fetches it
when it changes. Tried in the container on GitHub with a stand-in for the release, which sends it on to another address as GitHub does: the real packing code, all 30 files fetched,
unpacked by the container's own user and in use within 8 seconds of the start, old files named in `/health` before and none after. With the delayed files too.
**Not tried:** the upload itself and the real release, because that would publish the files.

| Way | Cost | Why, or why not |
|---|---|---|
| **GitHub release, overwritten daily** (chosen) | Free; [no limit on size or traffic, 2 GB a file](https://docs.github.com/en/repositories/releasing-projects-on-github/about-releases) | No new account, no key on the server, the repository doesn't grow. The files are public, as they are today |
| Data branch | Free | Every day adds about 10 MB of history until someone cleans it, and each push asks CI and hosts to rebuild |
| Cloudflare R2 | Free at this size (**not confirmed**), needs a card | Good later, if files must not be public |
| Supabase Storage | In the [free plan: 1 GB, 50 MB a file](https://supabase.com/pricing) | Shares the 5 GB of monthly traffic with the database, and goes down with it |

- [ ] After steps 1 and 2 only (AMFI's data and prices are in the zip). On the college PC, once:
      `gh release create data -R stocksense-in/stocksense-web --title "Daily data" --notes "Overwritten every evening." --latest=false`
- [ ] In `backend`: `python -m stocksense data-publish` lists the files and names any that are too old; then add `--apply`.
      Check: `https://github.com/stocksense-in/stocksense-web/releases/download/data/manifest.json` opens and shows today.
- [ ] In the PC's `backend/.env`: `STOCKSENSE_PUBLISH_DATA=on`. Check the next evening: the last step of the daily run is `data_publish`.

The prices themselves are in Supabase, not in the zip. `.github/workflows/pipeline.yml` writes them on weekdays without the PC, once
the `SUPABASE_URL` and `SUPABASE_SERVICE_KEY` secrets are added to the repository, but from Yahoo. With "Leaving out Yahoo" on, the API doesn't use them.

## 6. The API

It needs 1 GB of memory and shouldn't sleep. Measured in the container on GitHub's computers, 1 January 2027, with 2,600 companies, every data file and a limit of 1 GB and one processor:

| | |
|---|---|
| Image | 365 MB, 118 MB to download |
| Start | `/health` answers after 2 to 3 seconds; the whole market and the evening's files are in place after 7 to 9 |
| Memory | 360 to 390 MB after the start, 400 after 1,500 requests, **up to 704 MB** with two large prospectuses (600 and 1,000 pages) read at once. So 512 MB is too little, and a second process (`WEB_CONCURRENCY=2`) doesn't fit in 1 GB |
| Memory with both switches at the end of this page on | 335 MB after the start |
| A prospectus of 600 pages, 29 MB, made up | 6 to 10 seconds beside one of 1,000 pages, which took 8 to 13. Other visitors' answers took 50 ms meanwhile |
| 1,500 requests at once from one visitor | about 700 answered, the rest told to wait (429), in 3 to 4 seconds; 4 to 6 ms of processor time each. Another visitor waited 0.3 seconds at most |
| Told to stop | ended by itself, after it had finished the prospectus being read |

`.github/workflows/container.yml` repeats this on every pull request that can change it. Open a run to see its numbers.

**One shared processor is enough, with one catch.** On Fly.io a shared one may use [a sixteenth of a processor](https://docs.fly.io/machines/cpu-performance) all the time, and more only from credit saved while idle: 5 seconds' worth on a new machine, 500 at most.
Tried with that limit: the start uses up those 5 seconds, pages then still answer in under half a second, but the made-up prospectus took 45 to 73 seconds, and it is a light one. Real ones need two to three times as much, so they would be **refused at 90 seconds
in the first few minutes after each deployment**. After about 5 idle minutes there is credit for a large one, after 2 hours for some 50. If people are refused at other times, take two shared processors with 2 GB ($13.39 in the US).

| Host | Cost a month | Free tier |
|---|---|---|
| [Fly.io](https://docs.fly.io/about/pricing) | 1 shared CPU, 1 GB: $6.70 in the US; Mumbai's price **not confirmed**. Traffic from India $0.12 a GB | $5 of use a month, card needed: would carry most of this |
| [Railway](https://docs.railway.com/reference/pricing/plans) | $5, which includes $5 of use; $10 a GB of memory, $20 a CPU, $0.05 a GB. About $5–10 here | None for this. An Asian region is **not confirmed** |
| [Render](https://render.com/docs/free) | Paid plans **not confirmed** | 512 MB, a tenth of a CPU, sleeps after 15 minutes and takes a minute to wake. Render says not to use it for a real site, and it is too small for the prospectus reader |

Suggested: Fly.io in Mumbai, near the visitors.

- [ ] Make the account, install its command line, and from `backend/` create the app from the `Dockerfile` (one machine, 1 GB, always on; health check `GET /health`).
      `fly launch --no-deploy` writes a `fly.toml`. Put this in it ([what it means](https://docs.fly.io/reference/configuration); **not tried on Fly.io**). Without `kill_timeout` a machine gets 5 seconds to stop, and a prospectus being read is lost:

      ```toml
      kill_timeout = 30

      [[vm]]
        cpu_kind = "shared"
        cpus = 1
        memory = "1gb"

      [http_service]
        internal_port = 8000
        force_https = true
        auto_stop_machines = "off"

        [[http_service.checks]]
          path = "/health"
          grace_period = "30s"
          interval = "30s"
          timeout = "10s"
      ```
- [ ] Settings on the host: `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `API_CORS_ORIGINS=https://example.in,https://www.example.in` and
      `STOCKSENSE_DATA_URL=https://github.com/stocksense-in/stocksense-web/releases/download/data`.
      **Never `SUPABASE_SERVICE_KEY`:** it can change the data, and the API only reads.
- [ ] On Fly.io also `APP_ADDRESS`: the app's own public addresses (`fly ips list`), separated by commas. Fly [writes them at the end](https://docs.fly.io/networking/request-headers)
      of the header that names the visitor. Without it all visitors count as one: only one prospectus is read at a time, and everybody shares one visitor's requests (step 7).
      Check: start a large upload on `/rhp-analyser` from two phones, one of them on mobile data. Both are read.
- [ ] Check: `/health` says `"status":"ok"`, `"data_source":"supabase"`, about 2,600 stocks, and an empty `old_files`.
      The container is built and tried on GitHub (the table above), with a stand-in for Supabase. **Not tried:** the real host, and Supabase from there.
- [ ] Upload the largest prospectus you can find on `/rhp-analyser`. A 600-page one takes about 8 seconds on the college PC, one of
      1,083 pages about 15. Wait 10 minutes after a deployment first (the catch above); reading stops at 90 seconds with a message.

## 7. Cloudflare in front of the API

Free. This is what makes a busy day cheap: the API already tells it how long each answer may be kept.

- [ ] DNS: `api.example.in` to the host, proxied (orange cloud).
- [ ] Caching → Cache Rules: for host `api.example.in`, "Eligible for cache", edge time from the origin's header.
      [JSON isn't kept without this](https://developers.cloudflare.com/cache/concepts/default-cache-behavior/).
      Check: open `https://api.example.in/market/overview` twice; the second answer's `cf-cache-status` header is `HIT`.
- [ ] Security → [rate limiting](https://developers.cloudflare.com/waf/rate-limiting-rules/): the free plan has one rule, counting by address over 10 seconds.
      Use 100 requests in 10 seconds: many phones in India share an address, and one page makes up to about 15.
- [ ] The API has a limit of its own behind this one, for what Cloudflare doesn't answer from its copies: 600 requests at once from one visitor, then 30 a second.
      `STOCKSENSE_REQUESTS_PER_SECOND` on the host changes it (20 times as many are allowed at once); `0` turns it off. `/health` is never limited.
      If the site says that data can't be reached while `/health` is fine, look here first: `APP_ADDRESS` (step 6) may be missing.
- [ ] The host's own address stays reachable around Cloudflare. To close it, make up a long random text and keep it in a password manager, never in the repository. Then, in this order:
      1. Cloudflare → Rules → [Transform Rules → Modify Request Header](https://developers.cloudflare.com/rules/transform/request-header-modification/): for host `api.example.in`,
         *Set static* `X-Edge-Key` to that text.
      2. On the host, as a secret: `STOCKSENSE_EDGE_KEY` with the same text, at least 16 characters, then restart.

      Check: `https://api.example.in/sectors` answers as before, the host's own address followed by `/sectors` says "Not available at this address", and `/health` answers at both, for the host's health check.
      To change it, set the new and the old one on the host, separated by a comma, then change the rule, then take the old one away. The site needs nothing: its server asks through Cloudflare too.
      Off when empty. Not tried with a real Cloudflare account.
- [ ] The site's own server also asks the API: up to 4 requests the first time a company's page is opened, then none for 6 hours. While Google reads
      2,200 companies that can meet the limit above. Nothing breaks (the site waits a moment and asks once more; if that fails too, the page answers an error once and Google returns), but if Security → Events shows it, let the site's requests through.

## 8. The site

- [ ] [Vercel](https://vercel.com/docs/plans/hobby): new project from the repository, root folder `frontend`.
      The free plan is [for personal, non-commercial use only](https://vercel.com/legal/terms). With adverts, fees or a company behind the site it must be Pro, $20 a month for each developer.
- [ ] Production settings: `NEXT_PUBLIC_API_URL=https://api.example.in`, `NEXT_PUBLIC_SITE_URL=https://example.in`. The build stops if either is missing.
      Put the API online first, in a version that answers `/addresses`: without it an unknown company answers an error instead of "not found", and the sitemaps are missing.
      Leave out `NEXT_PUBLIC_ACCOUNTS`. Nothing whose name starts with `NEXT_PUBLIC_` is secret: it ends up in every visitor's browser.
- [ ] Check: every page opens with the college PC switched off; `/no-such-page` shows our own page; `/sitemap.xml` has the real domain;
      a link sent on WhatsApp shows the StockSense picture.
- [ ] Check the pages search engines read: `https://example.in/stocks/INFY`, one fund, one lesson and one theme sent on WhatsApp each show their own name and picture;
      `/stocks/NOSUCH` answers 404; `/stocks/infy` and a fund's number without its name lead to the full address; `/stocks/sitemap.xml` lists over 2,000 companies; `/analysis?s=INFY` leads to `/stocks/INFY`. Browsers remember that last step for good, so settle the addresses before launch.
- [ ] Before telling anyone the address, publish the terms, privacy policy and disclaimer. Put the lawyer's words and the owner's answers in
      `frontend/lib/legal.ts` (each gap is `{owner: …}` or `{lawyer: …}`), run `npm run legal-review` in `frontend`, then set
      `NEXT_PUBLIC_LEGAL=approved` for production and build again. The build stops while a gap is left. Without the setting the three
      addresses say "not found". To read the drafts: `npm run dev`, then `/terms`, `/privacy`, `/disclaimer`.
      Check: all three open, are linked in the footer and are in `/sitemap.xml`.
- [ ] The Hindi lessons, when somebody who grew up with Hindi has read them: they work through `docs/hindi-review.md` and correct `frontend/lib/courseHindi.ts`. Then set `NEXT_PUBLIC_HINDI=checked` for production and build
      again. The build stops if a lesson no longer matches its English. Without the setting `/course/hi` says "not found" and the lessons offer no choice of language, so this can wait until after launch.
      Check: `/course/buying` offers हिन्दी, `/course/hi/buying` opens, and `/sitemap.xml` lists ten addresses under `/course/hi`.
- [ ] Fill in the two marked gaps on `/about`: how StockSense makes money, and who runs it (`MONEY` and `WHO` in
      `frontend/components/next/pages/AboutPage.tsx`). The page is public, and visitors see the marks until then.
- [ ] Once the hosts are chosen, read the privacy draft again: which logs they keep and for how long, and which cookies they set.

### How updates reach people, and the off switch

Browsers keep a copy of the lessons, the crash exercise and the order rehearsal, so that they open without a connection
(`frontend/offline/worker.js`, a service worker served as `/sw.js`). It keeps no price, score or fund figure: the only answer of the API it
holds is `/learn/crashes`, history that ended years ago.

- **Who gets it:** the first visit to the course, `/crash` or `/first-order` starts it, 30 to 50 requests in the background, most of them small, and about 25 after each new build. They count towards the host's limit (last table). Someone who only looks up a company isn't sent the lessons.
- **An update needs nothing from you.** Every build gives `/sw.js` a new version. Browsers ask for that file each time a page is loaded, and the site asks when it is brought back after an
  hour. The new worker keeps the new lessons first, then throws the whole old copy away. Pages always come from the network when it answers within 2 seconds, so most people see the new version at once.
  On a very slow line, or none, someone sees the lessons from their last visit until the update has come through. A page left open loads itself again once unused for 10 minutes.
- **Delayed prices** (decision 47): when they are switched on, build the site again too, even if nothing in it changed. That throws out every kept script that doesn't know about them.
  The kept crash history has no say in which day the site's prices are from (`lib/api.ts`): it may have been kept on another day.
- **To switch it off for everybody:** set `NEXT_PUBLIC_OFFLINE=off` for production and build again. `/sw.js` then holds a worker that deletes the copy and removes itself, and pages do the same. Each browser
  is cleaned on its next visit with a connection; nobody can be reached before that. Leave the setting for some months: people who come rarely need it too. Remove it to switch offline use on again.
- **Going back to an older version** with Promote is safe if that version has `/sw.js`. One from before this feature hasn't: people who already have the worker keep it, and it goes on asking the network
  first. To clean up then, switch it off from a newer build instead.
- **Never** put `/sw.js` behind a long cache: it is sent with `no-cache` (`next.config.ts`), and Cloudflare must not override that if the site is ever put behind it.
- [ ] After the first deployment: open a lesson on a phone, wait ten seconds, switch on flight mode, and open another lesson. Then deploy again and check that `/sw.js` starts with a new `version`.
- The same worker takes messages shared from other apps on Android (decision 89). When it is off, such a message reaches `/tip-check/shared` in the body of a post, which the site doesn't open. **Don't let the host log request bodies.**
- To test all of it here, off switch included: `frontend/scripts/offline-check.mjs` (how is at its top).

## 9. Know when it breaks

- [ ] [UptimeRobot](https://uptimerobot.com/pricing/), free: 50 monitors every 5 minutes, keyword checks included. One for the site;
      one for `https://api.example.in/health` that alerts when the page does **not** contain `"status":"ok"`.
      `degraded` means the database can't be read or a data file is late; the answer names it.
- [ ] Supabase: check that usage e-mails reach you.

## 10. Open slowly

- [ ] Give the address to 20 people for a week, then 200. Watch `/health`, the host's memory and Supabase's traffic.
- [ ] Google Search Console: add the domain and hand in `/sitemap.xml`, `/stocks/sitemap.xml`, `/funds/sitemap.xml`, `/etfs/sitemap.xml` and `/themes/sitemap.xml`. After two weeks look at Pages:
      companies "crawled, not indexed" in large numbers mean Google finds them too alike.
- To take the site down in a hurry: Vercel → Deployments → the last good one → Promote; or pause the Cloudflare record.

## What the free tiers would carry

For 3,000 visits a day, assuming 3 pages a visit. Estimates from our own measurements, not promises.

| Service | Free limit | What we would use | Enough? |
|---|---|---|---|
| Vercel | 100 GB and 1,000,000 CDN requests a month |  0.35 MB for a first visit, so about 35–50 GB; at about 40 requests a visit (18 to 25 a page were counted, some of them kept by the browser), about 3,600,000 | **No** for requests at 3,000 a day every day; yes up to about 800. A site over the limit can be paused |
| Supabase | [500 MB of data, 5 GB of traffic a month; paused after a week unused](https://supabase.com/pricing) | About 2 GB with one API process, however many visitors. Each further process adds as much | Yes with one or two. Pro is $25 a month and adds daily backups |
| Cloudflare | No traffic limit found on the pages read (**not confirmed**) | Most API requests | Yes |
| API host | See step 6 | 170 answers a second from one process here, before any CDN | A free, sleeping server no; about $7 yes |

About $7 a month plus the domain while the site is free and small; about $50 with Vercel Pro and Supabase Pro.

## Leaving out Yahoo

One setting, off by default. With it on, no figure from Yahoo Finance or Screener.in leaves the API on any address, and nothing is asked from Yahoo while a visitor waits.
P/E, returns, margins, growth, debt and market value then come from the companies' filings and NSE's closes, or are blank and say why. The reasons are in [decision 62](decisions.md), the counts in [yahoo-figures-2026-12.md](yahoo-figures-2026-12.md).

**What it costs, counted on 25 December 2026:** 644 of 2,513 companies lose their score, 13 of the 117 worth over ₹1 lakh crore among them (ICICI Bank, LIC, Hindustan Unilever, Bajaj Finserv, Siemens).
Sales growth stays for 904 of 2,609 companies, P/E for 1,607 of 2,237. Nobody has an industry, and 1,623 companies are in the sector "Other". SENSEX and the one-day chart are gone.

- [ ] College PC, `backend/.env`: `STOCKSENSE_NO_YAHOO=on`. The evening run then leaves Yahoo's part of the geopolitics study out of the published files. `python -m stocksense data-publish --apply` puts them up at once.
- [ ] The API's host: the same `STOCKSENSE_NO_YAHOO=on`, then restart. Any other word than `off`, `0`, `no`, `false` or nothing counts as on.
- [ ] Build the site again, and Cloudflare → Caching → Purge everything. Pages the server draws are otherwise kept for up to 6 hours with the older figures.
- [ ] Check: `/health` says `"no_yahoo":true`. "How it works" doesn't name Yahoo. `/stocks/TCS/history?range=1d` has no points, and `/market/indices` no SENSEX.
- [ ] Change three fixed sentences that name Yahoo: the one under the figures on the home page (`LandingPage.tsx`), and in `frontend/lib/legal.ts` what our server asks others for and where figures come from.
- [ ] Together with delayed prices, set both the same way on both machines. That switch decides which day's prices are used, this one whose figures.

What it can't cover:

- **Supabase.** `stocks` and `live_prices` still hold Yahoo's figures and can be read by anyone with the public key. Leave `NEXT_PUBLIC_SUPABASE_URL` out of the site's build, or it reads index prices from there when the API is down.
- **What is public already:** `geo_analogues.json` in this repository and its history.
- **Two things worked out with Yahoo's help,** for the lawyer: the bad cases for goals use its NIFTY 50 from before February 2012, and the companies in themes were sorted with its names of industries. No figure of Yahoo's is shown.

To turn it off: set both back, publish and restart.

## Turning on delayed prices

One switch, off by default. With it on, no share price, index level or figure worked out from them that is newer than 30 whole days
leaves the API, on any address. All of them are from one evening. It takes about half an hour, most of it waiting.
Every page then says which day the prices are from, and practice orders fill at that day's close.
It applies a lag of thirty days. **Whether that makes the site lawful is the lawyer's to say.**

- [ ] College PC, `backend/.env`: `STOCKSENSE_DELAYED_PRICES=on`. The evening run then makes the delayed files and publishes those in place of the newer ones.
- [ ] In `backend`: `python -m stocksense delayed-export` (about 5 minutes on a busy PC). It prints the day the prices are from.
- [ ] `python -m stocksense data-publish` lists the files. Every file with prices in it must be under `delayed/`. Then add `--apply`.
      The new zip replaces the old one on the release.
- [ ] The API's host: the same `STOCKSENSE_DELAYED_PRICES=on`, then restart. Any other word than `off`, `0`, `no`, `false` or nothing counts as on.
- [ ] Cloudflare → Caching → Purge everything, before the site is built: its server would otherwise draw from answers kept there. A browser may show what it kept once more, for up to
      5 hours, until the first new answer arrives. The page is then drawn again.
- [ ] The site: `NEXT_PUBLIC_DELAYED_PRICES=on`, leave out `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and build again.
      The API decides what is shown. This only keeps "today" off the page in the first second, and stops the site from reading prices straight from Supabase when the API is down.
      The build also lets go of the company, fund and theme pages the server kept. They never hold a price, but which similar companies they name goes by market value.
- [ ] Check: `curl -sI https://api.example.in/market/indices` has `x-prices-as-of:` with a day at least 31 days back, and `/health` has
      `delayed/prices.json` under `files` and not under `old_files`. `none` in the header means the files are missing or too new, and no price is shown.
- [ ] Check: the home page, a company, its chart and Practice all name that day.

To turn it off: set all three back, publish, restart and build. Nothing people saved in their browsers changes.

### What the switch can't cover

- **Words of others.** Headlines, filings and earnings calls can quote a newer price. We show them as published.
- **Mutual fund NAVs.** Left as they are: the circular doesn't mention them, and guessing would be deciding for the lawyer. Index funds show nearly the level of NIFTY 50 up to yesterday.
  That goes for the fund pages, their words and pictures, and the rehearsed first SIP (`/first-sip`).
- **What is public already.** `backend/data/*.json` in this repository and its history hold newer prices up to the day they were committed, and so do copies others made.
  To take them out, stop committing the files in `PRICED` (`backend/stocksense/delayed.py`), and decide with the lawyer about the history.
- **Supabase.** The tables with live prices can be read by anyone with the public key, which was in earlier builds of the site. For `live_prices`, which the API doesn't read with the switch on:
  `drop policy "public read" on public.live_prices;` (running `schema.sql` again brings it back). `stocks` holds prices too, and the API reads it with that same
  key, so it can only be closed once the API has a read-only key of its own. **Not built.**
- **NSE's extra-watch lists.** They name shares today because of how their price moved lately, but hold no price.
- **IPOs.** Issue prices, price bands and bids so far stay current. They are what the company asks, not what a market pays.
- **What people saved.** A practice order from before the switch keeps the price it was made at, and gains on it read oddly until the delayed prices pass that day. The page says so.
- **Studies written into the code.** The bad case of a plan (`ml/reports/bad-case-2026-12.md`, prices to December 2026) and the results on `/how-it-works` hold no price, only what past
  prices did. A study is more than 30 days old by itself a month after it was run: don't launch with one that is newer.
- **An agreement with an exchange,** with the audit trail the circular describes. No setting makes one.
