# Terms, privacy policy and disclaimer: drafts for the lawyer

**Drafts. No lawyer has read them, and nothing here says that the site follows any law.** Written from the code on 25 December 2026.
This file is made from `frontend/lib/legal.ts` by `npm run legal-review` (in `frontend`). Change the words there, not here.

- **Facts** about the site each name the files they rest on. If a file changes, its statement has to be read again.
- **Terms we suggest** are ours to propose and the lawyer's to change.
- **[OWNER: …]** and **[LAWYER: …]** are gaps that only they can fill. We made up no name, address, registration or legal claim.

To read them as pages: `npm run dev` in `frontend`, then open `/terms`, `/privacy` and `/disclaimer`. A public build answers those
addresses with "not found" until `NEXT_PUBLIC_LEGAL=approved` is set, and refuses to build with that setting while a gap is left.

## What the code can't tell

- **The hosts.** Vercel, Fly.io and Cloudflare are suggestions in `docs/launch-checklist.md`. Each keeps its own logs and may set its own
  cookies (Cloudflare does for some protections). The policy says that the site's *own code* sets none. Check again once they are chosen.
- **The server's log.** The request log is switched off (`--no-access-log` in `backend/Dockerfile`), because a request for someone's prices
  lists their shares. The hosts in front of the server may still log each request with the visitor's address: check their settings.
- **Upstox.** The price table can hold real-time prices from a personal Upstox account while the owner uses that job. They must be out
  before launch (`docs/launch-checklist.md`, step 2), and the drafts are written as if they were.
- **Supabase in the browser** is used only if `NEXT_PUBLIC_SUPABASE_URL` is set for the site. The launch checklist doesn't set it. If it stays unset, the
  second half of that statement can go.
- **The old sign-in form** in the classic look is hidden unless `NEXT_PUBLIC_ACCOUNTS=on`. It isn't connected to anything, and what is typed there goes nowhere.
  When accounts open, the privacy policy has to be written again.
- **The code is public** on GitHub, with the daily data files. They hold market data and nothing about visitors.

## To be filled in by the owner

- [ ] Full legal name, what kind of business it is, and its registered address (Terms of use, “Who we are”)
- [ ] Whether anything will be charged for later, and how the site pays its costs (Terms of use, “What the site is”)
- [ ] An address people can use (Terms of use, “Law, contact and changes”)
- [ ] Name of the grievance officer or contact person (Terms of use, “Law, contact and changes”)
- [ ] Date (Terms of use, “Law, contact and changes”)
- [ ] Full legal name of the person or company that runs StockSense, and its address (Privacy policy, “In short”)
- [ ] How long, at each company chosen to host the site and its server (Privacy policy, “What is sent to our server”)
- [ ] What for, such as finding faults and stopping abuse (Privacy policy, “What is sent to our server”)
- [ ] Names and countries of the hosts chosen for the site, the server and the network in front of it (Privacy policy, “Other companies that receive something”)
- [ ] Name of the grievance officer or contact person, and how to reach them (Privacy policy, “Your rights, and how to complain”)
- [ ] Date (Privacy policy, “Changes”)
- [ ] Whether the people who run StockSense own shares or funds shown on it, and how that is made known (Disclaimer, “Interests”)
- [ ] Date (Disclaimer, “Interests”)

## Questions for the lawyer

- [ ] Whether using the site is enough, or visitors must agree in some other way (Terms of use, “Who we are”)
- [ ] Whether any part of the site needs registration with SEBI, as an adviser or a research analyst; the pages to look at are listed in docs/launch-checklist.md, step 1 (Terms of use, “Not investment advice”)
- [ ] Whether prices less than thirty days old may be shown at all, under SEBI’s rule on price data for education (Terms of use, “The figures”)
- [ ] What visitors may copy and share, given the terms of NSE, AMFI, Yahoo and the news sites (Terms of use, “Using it fairly”)
- [ ] Whether NSE’s index names, company names and headlines may be used the way the site uses them (Terms of use, “Other people’s names and sites”)
- [ ] Limits on our responsibility, in words that hold under Indian law (Terms of use, “If something goes wrong”)
- [ ] Governing law, courts, and how disputes are settled (Terms of use, “Law, contact and changes”)
- [ ] The time the law asks for (Terms of use, “Law, contact and changes”)
- [ ] The notice, consent and rights that the Digital Personal Data Protection Act asks of a site like this one, given that hosts’ own logs may hold internet addresses beside names of shares (Privacy policy, “Your rights, and how to complain”)
- [ ] What applies to visitors under 18 (Privacy policy, “Your rights, and how to complain”)
- [ ] How visitors must be told about a change (Privacy policy, “Changes”)
- [ ] The exact words needed here, and whether registration is needed (Disclaimer, “For learning, not advice”)
- [ ] Any standard risk warning that SEBI or AMFI requires, word for word (Disclaimer, “You can lose money”)

The wider questions (SEBI's 30-day rule, data licences, registration) are in `docs/launch-checklist.md`, step 1.

## Terms of use

What you can expect from StockSense, and what we ask of you.

### Who we are

| Statement | Rests on |
|---|---|
| StockSense is run by **[OWNER: full legal name, what kind of business it is, and its registered address]**. In these terms, “we” means them. | To be filled in |
| By using the site you accept these terms. **[LAWYER: whether using the site is enough, or visitors must agree in some other way]** | To be filled in |

### What the site is

| Statement | Rests on |
|---|---|
| StockSense is for learning about shares and mutual funds in India. It explains companies’ and funds’ figures, helps you plan, and lets you practise with virtual money. | `frontend/lib/nav.ts`<br>`frontend/lib/course.ts` |
| You can’t buy or sell anything here. No order leaves the site, and it never holds your money. Orders in Practice and in the rehearsals are pretend. | `frontend/lib/paper.ts`<br>`frontend/lib/firstOrder.ts`<br>`frontend/lib/firstSip.ts`<br>`backend/stocksense/api/app.py` |
| There is nothing to pay and no account to open. | `frontend/components/next/pages/LoginPage.tsx`<br>`backend/stocksense/api/app.py` |
| **[OWNER: whether anything will be charged for later, and how the site pays its costs]** | To be filled in |

### Not investment advice

| Statement | Rests on |
|---|---|
| Nothing here is a recommendation to buy, sell or hold anything. The disclaimer says more, and is part of these terms. | A term we suggest, not a fact about the site |
| StockSense isn’t a SEBI-registered investment adviser. **[LAWYER: whether any part of the site needs registration with SEBI, as an adviser or a research analyst; the pages to look at are listed in docs/launch-checklist.md, step 1]** | To be filled in |

### The figures

| Statement | Rests on |
|---|---|
| They come from NSE, SEBI, AMFI, Yahoo Finance, news sites and official statistics, and from the companies’ own filings. “How it works” says which is which and how old each can be. | `frontend/lib/howItWorks.ts` |
| They can be late, incomplete or wrong. We check some against each other, and leave out some that don’t agree. | `backend/stocksense/earnings.py`<br>`backend/stocksense/filed.py` |
| Check anything that matters at its source before you act on it. | A term we suggest, not a fact about the site |
| **[LAWYER: whether prices less than thirty days old may be shown at all, under SEBI’s rule on price data for education]** | To be filled in |

### Using it fairly

| Statement | Rests on |
|---|---|
| Please don’t copy the data in bulk, overload the site, try to break into it, or present its words as advice from us. | A term we suggest, not a fact about the site |
| An upload can be 60 MB at most, and each connection can have one at a time. A file that takes too long to read is refused. | `backend/stocksense/api/edge.py`<br>`backend/stocksense/scan_worker.py` |
| Upload only prospectuses and other public documents. | A term we suggest, not a fact about the site |
| **[LAWYER: what visitors may copy and share, given the terms of NSE, AMFI, Yahoo and the news sites]** | To be filled in |

### Other people’s names and sites

| Statement | Rests on |
|---|---|
| Company, fund and index names belong to their owners. We use them only to say what a figure is about. | A term we suggest, not a fact about the site |
| For news we show the headline, the name of the site that wrote it, and a link to it. We don’t copy the article. | `backend/stocksense/sources/news.py`<br>`frontend/components/next/pages/GeoPage.tsx` |
| We don’t run the sites we link to and aren’t responsible for them. | A term we suggest, not a fact about the site |
| **[LAWYER: whether NSE’s index names, company names and headlines may be used the way the site uses them]** | To be filled in |

### If something goes wrong

| Statement | Rests on |
|---|---|
| The site can be slow, unavailable or changed at any time. | A term we suggest, not a fact about the site |
| **[LAWYER: limits on our responsibility, in words that hold under Indian law]** | To be filled in |
| What you save is only in your browser, and we can’t recover it if it is lost. You can save a copy of it in Settings. Keeping that copy safe is up to you. | `frontend/lib/browserStorage.ts`<br>`frontend/lib/paperStore.ts`<br>`frontend/lib/savedCopy.ts` |

### Law, contact and changes

| Statement | Rests on |
|---|---|
| **[LAWYER: governing law, courts, and how disputes are settled]** | To be filled in |
| Write to us at **[OWNER: an address people can use]**. Complaints go to **[OWNER: name of the grievance officer or contact person]**, who answers within **[LAWYER: the time the law asks for]**. | To be filled in |
| Last changed on **[OWNER: date]**. | To be filled in |

## Privacy policy

What StockSense keeps, what it sends, and to whom.

### In short

| Statement | Rests on |
|---|---|
| There is no account and no sign-in. The site doesn’t ask for your name, e-mail address, phone number, PAN, or bank details. | `frontend/components/next/pages/LoginPage.tsx`<br>`frontend/components/classic/ClassicLogin.tsx` |
| What you save, such as goals, holdings and practice trades, is kept in your own browser. | `frontend/lib/goalsStore.ts`<br>`frontend/lib/holdingsStore.ts`<br>`frontend/lib/paperStore.ts` |
| To show prices and figures, the site asks our server about companies and funds by name. Our server keeps no list of these requests. | `frontend/lib/api.ts`<br>`backend/Dockerfile` |
| The site’s own code sets no cookies and has no analytics, adverts or trackers. | `frontend/app/layout.tsx`<br>`frontend/package.json`<br>`frontend/lib/headers.ts` |
| This policy is from **[OWNER: full legal name of the person or company that runs StockSense, and its address]**. In it, “we” means them. | To be filled in |

### What is kept in your browser

| Statement | Rests on |
|---|---|
| These are saved on your device, in the browser you used. There is no copy on our server, so we can’t see them, move them to another device or bring them back. You can do that yourself with a copy. | `frontend/lib/holdingsStore.ts`<br>`backend/stocksense/api/app.py` |
| “Save a copy”, in Settings, makes a file of them in your browser and gives it to you. We don’t receive it. It leaves out the chosen look, the answer about the home screen and the note about copies. “Bring a copy in” reads such a file in your browser, and isn’t an upload. If you share the file from your phone, it goes to the app you choose, under that app’s own rules. Deleting what is saved here doesn’t delete copies you have made. | `frontend/lib/savedCopy.ts`<br>`frontend/components/next/shell/copy/SaveCopy.tsx`<br>`frontend/components/next/shell/copy/BringCopy.tsx` |
| The file holds your amounts, what you own and your notes, and anyone who opens it can read them, unless you lock it with a password. The password is used only in your browser and isn’t kept or sent, so we can’t open a locked copy or replace a forgotten password. | `frontend/lib/copyLock.ts`<br>`frontend/components/next/shell/copy/SaveCopy.tsx` |
| They stay until you delete them. “Delete everything saved here”, in Settings, deletes all of it at once, and so does clearing this site’s data in your browser. | `frontend/components/next/shell/DeleteSaved.tsx`<br>`frontend/lib/savedHere.ts` |
| The browser also keeps a copy of some of the site itself, so that the lessons, the crash exercise and the order rehearsal open without a connection: their pages and scripts, and the past market falls the exercise plays. It holds no prices of today and nothing about you. The browser fetches it from our site and server in the background, and a new version of the site replaces it. “Delete everything saved here” removes it too, until you next open one of those pages. | `frontend/components/next/shell/DeleteSaved.tsx`<br>`frontend/offline/worker.js`<br>`frontend/lib/offline.ts` |
| Anyone who uses the same browser can see them. On a shared computer, clear the site’s data when you finish. Some browsers clear saved data by themselves after a time, and a private window forgets it when it closes. | A term we suggest, not a fact about the site |

| Saved in the browser | Name | File |
|---|---|---|
| Lessons finished in the first course, best quiz scores, and the lesson opened last | `stocksense.course` | `frontend/lib/courseStore.ts` |
| The same for the second course | `stocksense.course.after` | `frontend/lib/courseStore.ts` |
| The language chosen for the lessons: English or Hindi | `stocksense.course.lang` | `frontend/lib/courseLangStore.ts` |
| Looking back at finished lessons: when each comes back, which questions were asked and which was missed, and when you pressed “Not now” | `stocksense.recall` | `frontend/lib/recallStore.ts` |
| The profile: the amount to invest, for how long, comfort with risk, and chosen sectors | `stocksense.profile` | `frontend/lib/profileStore.ts` |
| Goals: names, amounts, years, savings, what you can put away a month, what you have outside them, which of your holdings belong to each, and the updates entered while following one | `stocksense.goals` | `frontend/lib/goalsStore.ts` |
| Shares, ETFs, funds and cash entered in “What I own”: quantities, prices paid, dates, and notes on why | `stocksense.holdings` | `frontend/lib/holdingsStore.ts` |
| Whether Home shows the path for people who already own shares, and which of its checks were read | `stocksense.owner` | `frontend/lib/ownerStore.ts` |
| The practice portfolio: virtual cash, holdings, every practice trade, notes on why, and how those reasons stood at a sale | `stocksense.paper` | `frontend/lib/paperStore.ts` |
| Companies on the watchlist | `stocksense.watchlist` | `frontend/lib/watchlist.ts` |
| Saved stock filters and their names | `stocksense.screens` | `frontend/lib/screensStore.ts` |
| When “What changed” was last opened, and how each company’s checks stood then | `stocksense.changes` | `frontend/lib/changesStore.ts` |
| The income tax slab chosen for the tax estimate | `stocksense.tax.slab` | `frontend/lib/taxStore.ts` |
| Games played on “Live through a crash” | `stocksense.crash` | `frontend/lib/crashStore.ts` |
| Companies read on “Could you have seen it coming?”, and the lines marked in each | `stocksense.spot` | `frontend/lib/spotStore.ts` |
| Order rehearsals, and the ticks on the list for real money | `stocksense.firstOrder` | `frontend/lib/firstOrderStore.ts` |
| The SIP rehearsal, and the ticks on the list for real money | `stocksense.firstSip` | `frontend/lib/firstSipStore.ts` |
| The sale being thought through on “Before you sell”: what it is, each purchase, why, how much, and other gains this year | `stocksense.sell` | `frontend/lib/sellStore.ts` |
| The chosen look: new or classic | `stocksense.ui` | `frontend/lib/uiVersion.ts` |
| Light, dark or the device’s own setting | `stocksense.theme` | `frontend/lib/uiVersion.ts` |
| That you said no to putting StockSense on the home screen, so that it isn’t offered again | `stocksense.install` | `frontend/lib/install.ts` |
| How many messages you have had checked on “Check a tip”, up to four, to offer the home screen to people who do it often. Nothing of the messages | `stocksense.tips` | `frontend/lib/tipCountStore.ts` |
| When you last saved a copy of all this, or that you don’t want to be reminded to | `stocksense.copy` | `frontend/lib/copyStore.ts` |
| Written and removed at once, to see whether the browser allows saving | `stocksense.check` | `frontend/lib/browserStorage.ts` |

### What is sent to our server

| Statement | Rests on |
|---|---|
| The companies, ETFs and funds you look at. A page about what you own, practise with or watch asks for all of them, so one request can hold your whole list. It holds names only: never quantities, amounts, prices paid or notes. | `frontend/components/next/pages/checkup/useChecks.ts`<br>`frontend/components/next/pages/HomePage.tsx`<br>`frontend/components/next/pages/changes/useChanges.ts` |
| A broker’s file or a table you bring into “What I own” is read in your browser, and isn’t sent. We skip people’s names and account numbers. The shares, ETFs and funds you then add are asked about by name, as above. | `frontend/lib/sheetFile.ts`<br>`frontend/lib/bringIn.ts`<br>`frontend/components/next/pages/checkup/BringIn.tsx` |
| A message you paste on “Check a tip” is read in your browser, and isn’t sent. The same goes for one you share with StockSense from another app, as long as the site’s own helper is running in your browser. If it isn’t, as on a first start, the message reaches our server once, which drops it without opening, keeping or logging it, and the page tells you. | `frontend/lib/tipMessage.ts`<br>`frontend/offline/worker.js`<br>`frontend/app/tip-check/shared/route.ts` |
| In Practice, also the date you first bought one of the shares you still hold there. It is used to look up splits, bonuses and dividends since. | `frontend/lib/practiceActions.ts` |
| What you type in a search box, while you type. | `frontend/components/next/shell/SearchBox.tsx`<br>`frontend/components/next/pages/checkup/AddSheet.tsx` |
| In “Fits my profile”, the sectors you chose and the limits that follow from your risk level. The amount isn’t sent. | `frontend/lib/profile.ts`<br>`frontend/components/next/pages/PremiumPage.tsx` |
| Which kinds of fund a plan or goal needs. Its amounts, dates and name aren’t sent. | `frontend/lib/fundLoader.ts`<br>`frontend/lib/funds.ts` |
| What every website receives: your internet (IP) address, the kind of browser you use, and the address of the page. | `backend/Dockerfile`<br>`backend/stocksense/api/edge.py` |
| Our server doesn’t write down who asked for what. It sees your internet address while it answers, uses it to allow one prospectus upload at a time from each address, and doesn’t save it. | `backend/Dockerfile`<br>`backend/stocksense/log.py` |
| Logs are kept for **[OWNER: how long, at each company chosen to host the site and its server]**, and used only for **[OWNER: what for, such as finding faults and stopping abuse]**. | To be filled in |

### If you upload a prospectus

| Statement | Rests on |
|---|---|
| “Check a prospectus” sends the PDF you choose to our server, up to 60 MB. A program reads it for red flags and sends the result back to your page. | `backend/stocksense/api/app.py`<br>`frontend/components/next/pages/RHPPage.tsx` |
| We don’t keep the file or the result. While it is being read the file is held in the server’s memory, or in a temporary file that is deleted when the request ends. Your internet address is held in memory for as long, so that each connection sends one file at a time. | `backend/stocksense/api/app.py`<br>`backend/stocksense/api/edge.py`<br>`backend/stocksense/scan_worker.py` |
| If a file can’t be read, a short technical message about the failure may stay in the log. | `backend/stocksense/scan_worker.py` |
| It is meant for prospectuses, which are public. Please don’t upload anything private. | A term we suggest, not a fact about the site |

### Other companies that receive something

| Statement | Rests on |
|---|---|
| The companies that carry the site to you see your internet address and what you ask for: **[OWNER: names and countries of the hosts chosen for the site, the server and the network in front of it]**. | To be filled in |
| Google, only in the classic look: it loads its typefaces from Google’s servers, which see your internet address and browser. The new look doesn’t. | `frontend/components/classic/ClassicFonts.tsx`<br>`frontend/components/classic/ClassicLogin.tsx`<br>`frontend/app/layout.tsx` |
| Supabase keeps our market data. Our server reads it there and passes on nothing about you. If our server doesn’t answer, your browser may ask Supabase for the index levels itself, and Supabase then sees your internet address. | `backend/stocksense/market.py`<br>`frontend/lib/indices.ts`<br>`frontend/components/sections/DashboardPage.tsx`<br>`frontend/lib/supabase.ts` |
| Yahoo Finance, Google News and NSE: our server asks them for some charts, headlines and IPO lists, by company. They see our server, not you. | `backend/stocksense/sources/chart.py`<br>`backend/stocksense/sources/news.py`<br>`backend/stocksense/sources/nse_ipo.py` |
| Sites you open from ours, such as a filing or a news story. They see what any site sees when you visit it, and at most that you came from StockSense, not from which page. | `frontend/lib/headers.ts` |
| The site has nothing that passes what you save or look at to advertisers or to companies that sell data. | `frontend/lib/headers.ts`<br>`frontend/package.json` |

### Your rights, and how to complain

| Statement | Rests on |
|---|---|
| **[LAWYER: the notice, consent and rights that the Digital Personal Data Protection Act asks of a site like this one, given that hosts’ own logs may hold internet addresses beside names of shares]** | To be filled in |
| **[LAWYER: what applies to visitors under 18]** | To be filled in |
| To ask or complain about your data, write to **[OWNER: name of the grievance officer or contact person, and how to reach them]**. | To be filled in |

### Changes

| Statement | Rests on |
|---|---|
| Last changed on **[OWNER: date]**. **[LAWYER: how visitors must be told about a change]** | To be filled in |

## Disclaimer

What StockSense can’t do for you. Please read it before you use a figure from here with real money.

### For learning, not advice

| Statement | Rests on |
|---|---|
| StockSense isn’t a SEBI-registered investment adviser. **[LAWYER: the exact words needed here, and whether registration is needed]** | To be filled in |
| Nothing on the site tells you to buy, sell or hold anything, even where a company or fund is named beside your amount, goal or profile. | A term we suggest, not a fact about the site |
| We don’t know your full situation: only what you type in, and its amounts never leave your browser. | `frontend/lib/profileStore.ts`<br>`frontend/lib/goalsStore.ts` |
| For advice about your own money, speak to an adviser registered with SEBI, and check the registration on SEBI’s site. | A term we suggest, not a fact about the site |

### You can lose money

| Statement | Rests on |
|---|---|
| Shares and mutual funds can fall in value, and you can get back less than you put in. Past returns don’t tell you future ones. | A term we suggest, not a fact about the site |
| **[LAWYER: any standard risk warning that SEBI or AMFI requires, word for word]** | To be filled in |

### The score, the checks and the red flags

| Statement | Rests on |
|---|---|
| The score sums up a company’s figures today. When we tested past scores, we couldn’t show that they tell you how a share will do. | `ml/reports/score-track-record-2026-12.md`<br>`backend/stocksense/blend.py` |
| “Strong”, “Fair” and “Weak” describe the figures, not the share. “Passes our checks” means that a company or fund met fixed limits, which are the same for everybody who picks the same options. | `backend/stocksense/api/app.py`<br>`frontend/lib/funds.ts`<br>`frontend/lib/profile.ts` |
| A clean prospectus check doesn’t mean an IPO is safe. The program looks for a fixed list of signs, and can miss them or misread a page. | `backend/stocksense/rhp.py`<br>`ml/reports/ipo-flags-2026-11-29.md` |
| What followed past events, falls or insider trades is history. It is not a forecast. | `docs/event-study-2026-10.md`<br>`ml/reports/insider-buying-2026-12.md` |

### Plans and practice

| Statement | Rests on |
|---|---|
| Plans and goals use growth rates we chose: 11% a year for shares, 7% for bonds and 8% for gold, with prices rising 6%. Real returns will differ, and some years will be negative. | `frontend/lib/goals.ts` |
| Practice trades are filled at the last price we have, with no effect on it. Real orders can fill at a worse price or not at all. | `frontend/lib/paper.ts` |
| Tax and charges are estimates. They leave things out, and the pages say what. | `frontend/lib/tax.ts`<br>`frontend/lib/paper.ts`<br>`docs/course-sources.md` |

### The figures

| Statement | Rests on |
|---|---|
| Prices are not live. Some figures come from filings that can be months old, and any figure can be wrong. | `frontend/lib/howItWorks.ts`<br>`backend/stocksense/market.py` |
| What funds charge and what they own isn’t shown. Shares listed only on BSE or on the boards for small companies have no page or score. | `docs/publishable-layer-2026-11.md`<br>`backend/stocksense/symbols.py` |
| Lists such as themes and warnings are made by rules that read filings, and some entries will be wrong or late. | `docs/themes-2026-12.md`<br>`docs/insolvency-2026-12.md`<br>`docs/extra-watch-2026-12.md` |

### Interests

| Statement | Rests on |
|---|---|
| No company, fund house or broker can pay to be shown on StockSense or to be shown higher. The site has no place for it. | `backend/stocksense/api/app.py`<br>`frontend/lib/funds.ts`<br>`backend/stocksense/analytics.py` |
| **[OWNER: whether the people who run StockSense own shares or funds shown on it, and how that is made known]** | To be filled in |
| Last changed on **[OWNER: date]**. | To be filled in |
