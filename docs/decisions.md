# Decision log

Major decisions taken while building StockSense: what was chosen, what else was possible, why, and how
to undo it. Newest first. Day-to-day choices stay in pull requests; milestones stay in `PLAN.md`.

"Needs the owner" marks what only the owner can settle.

## 2 January 2027

### 106. The prospectus check says what it read, and when it couldn't read
- **The problem:** fifteen prospectuses read by hand were compared with what we say of them ([the list](ui/prospectus-read-2027-01.md)). Of 180 answers 89 were right. A sale by existing owners was missed in two of every three prospectuses, and half of those called loss-making had made a profit in every period shown.
- **Facts come from the prospectus's own tables:** the cover for who sells, the statement of profit and loss for losses, the table of cases for cases. A sentence is used only where the table isn't found, and must be about the company itself.
- **A third answer, "couldn't be read",** beside a warning and nothing found. "Not found" for something we never saw is the worst thing this page could say to a beginner.
- **A case counts against whoever would pay it.** A director's case is told, but isn't measured against the company's net worth.
- **The latest period decides,** whichever way the table's columns run. When the heading doesn't tell which is the latest, no share of net worth is given, and a high level needs every period to be high. One odd year long past is told, not judged by.
- **The sale has a level only when the split is known.** If it waits for the price, the page gives both parts and says so.
- **The study of past IPOs was made again,** as its flags had changed. One of its findings changed with them: only past losses now go with a weaker first day.
- **Other options:** a language model to read each prospectus, which can't be checked or repeated and can't run on a stranger's file within our limits; to hide the checks that are often unread, which hides what a reader should look up.
- **Limits:** tables are laid out in many ways, so some stay unread. No SME prospectus was tested.
- **Undo:** `rhp_tables.py` and the rules that call it; the data files go back with the commit.

### 105. A page's first visit is in its HTML, and pages behind links wait their turn
- **The problem:** on a slow phone with mobile data, six pages (Funds, Stocks, A goal, What I own, Practice and Check a tip) showed a grey box for 3 to 4 seconds. Check a tip then froze for 1.5 seconds, and What I own jumped about as its checks came in.
- **Chosen:**
  - **The HTML of those six holds what a new visitor sees.** A script in the page's head looks whether something is saved here or the link asks for something, and then shows a placeholder instead. Words can be read after 1.2 to 1.5 seconds.
  - **Pages behind links are fetched after five seconds,** or at a touch. With the phone's data saver on, only at a touch.
  - **The tip reader names the signs between words** instead of every letter of every script, and short dates are written by hand.
  - **Practice keeps its notice of dividends and splits below the total,** so the total doesn't move when prices come.
- **Other options:** a server that draws each page for each person, which would have to be told what is saved in the browser; the same HTML for everybody, which shows somebody with ten holdings an empty page first; never fetching ahead, which makes every tap wait.
- **Limits:** somebody with something saved sees the title early, but their own figures hardly sooner. A tap in the first five seconds may wait for its page. What I own still moves, and its last checks come no sooner. The figures are from a slowed computer, not a phone: [ui/slow-phone-2027-01.md](ui/slow-phone-2027-01.md).
- **Undo:** each part is a commit of its own. A page goes back to waiting when its `FirstVisit` is taken out; the five seconds are in `components/next/ui/Link.tsx`.

### 107. All of someone's money is one picture, and new money goes by it
- **The problem:** What I own left out the money in goals, Your money left out What I own, and Money to invest split an amount as if it were all somebody had. A fund in the list and in a goal could be read as two.
- **Chosen:** `frontend/lib/whole.ts` adds up the list, the goals and what there is to invest, each rupee once. What I own, A goal and Money to invest all show its total, and its split into shares, bonds, gold and cash counts the goals.
- **When nobody has said,** money in a goal is counted as being in the list. So the total is the least it can be, the page writes "at least", and it asks. In one sheet somebody ticks which holdings are a goal's, or says it is other money. After something is added to the list, it asks again.
- **A goal goes by today's prices** of what is ticked for it. Its page says "On track" or "Not on track yet" from that, and from what can be put away each month after the goals before it.
- **The plan for the whole:** each goal's money by that goal's own date, the rest by the profile. Before, a house in two years was held to a ten-year plan.
- **New money goes where the whole has less than planned.** It never has more in shares than its own years allow, and money needed within three years has none. Nothing is ever to be sold. Two lines show the sum, and one press splits the amount on its own instead. A monthly amount looks a year ahead.
- **Checked** with 6,000 random people in `whole.test.ts`: the parts add up to the total, each rupee has one place, nothing is negative, and new money never goes over its limit. A journey compares the total on three pages.
- **Other options:** adding everything up and warning about overlap, which can show money nobody has; guessing from equal amounts, which would be wrong without a word; one store for it all, which would have to rewrite what people saved.
- **Limits:** a holding belongs to one goal as a whole, and so does the cash in the list. Payments to a followed goal are taken as made when planned. Money that isn't in the list is split as its goal's plan is, not as it really is. A plan saved as a goal shows the usual split for its years. The first SIP, Before you sell and the classic pages use a goal's last saved figure. The size limits of What I own and A goal grow by 1 kB, because the total is on screen from the start. No beginner has tried it.
- **Undo:** the pages can go back one by one. Goals saved since may hold `holds`, `away` and `looseIn`, which an older version ignores.

### 103. An end names what to change, and a sum on the screen adds up as it is shown
- **The problem:** one made-up beginner walked the paths the first read didn't reach ([the list](ui/beginner-read-2-2027-01.md)). Nothing was broken, but several ends gave a verdict without a way to act on it, and several sums couldn't be checked with the figures beside them.
- **Chosen, for every page that was walked:**
  - An end that finds something worth changing has a button to that step.
  - A gain or a loss is written out from the rounded figures on the screen. What is left over from rounding goes to the charges, so the sum may differ from the exact one by a rupee.
  - A yearly rate for less than a year's money is given in rupees.
  - A tip that names no company gets the questions and steps for a stranger, not those for a share.
- **Unused tax-free income** is mentioned beside each tax and not worked out. A small earner was told to set aside tax they may not owe. The rebate is named in the same breath, because it doesn't help and is easily taken for the same thing.
- **The front page can bring a copy in.** It is where a new phone starts, and it has no Settings.
- **Other options:** ask for income on the tax pages, which is one more private thing to type for a few rupees; send a new phone to Settings through another page, which is two more taps for somebody who is already lost; point the lessons on selling and tax away from Practice, which loses the practice.
- **Limits:** one reader, no real beginner. A time of day such as 9.15 after "today" is no longer read as a price, so a share that really costs ₹9.15 "today" loses that one comparison.
- **Undo:** each part is a commit of its own.

### 102. A niche is filled from what companies file about their own sales, and a lumped line says "at most"
- **Themes read the split of sales** filed with results, not only orders, annual-report tables and calls. 63 companies come into the ten themes, among them Syngene, Cohance and most cable makers, and one leaves. Each is quoted from its own filing, as before.
- **Six new themes:** electronics makers, speciality chemicals, sugar and ethanol, hospitals and blood tests, hotels, and exchanges, fund houses and wealth managers. Only filed sales and work count there, because an order for a hospital is mostly won by a builder.
- **A line that holds other things** ("motors, generators, transformers, 89%") gives the most a theme can be. The page says "at most", and the company isn't counted among those who state a share. Before, it said "at least".
- **Find by work tells a niche from the line around it.** 27 rows are new. Surgical gloves now find nobody, and say so, instead of a maker of leather gloves. 72 companies whose filings are too wide are classed by hand and marked as our word.
- **Money stands beside each company:** what one share costs, and how much of the sum typed that is. The sum isn't saved or sent.
- **The screener's ideas** leave out shares on NSE's watch lists. "Healthy across all six numbers" is gone, because a score is an average, and one idea for small companies is new.
- **Other options:** themes by Yahoo's industry, which is quick but can't be quoted and is often wrong; a figure split by guess inside a lumped line; hiding small or little-traded companies, which are the ones people came for. They are shown with that said.
- **Limits:** the rules are words, so some companies are missed, most of all where a filing says only "chemicals" or "engineering". Of 40 phrases written afterwards, 29 of 38 expected companies came.
- **Undo:** take `business` out of `themes.write()` and the six `filed=True` themes out of `THEMES`, then run the export; the rows at the top of `workWords.ts` and `_KNOWN` in `work.py` can go one by one. What was read: [ui/niche-read-2027-01.md](ui/niche-read-2027-01.md).

### 104. A quarter unlike its neighbours counts when its own filing bears it out
- **The problem:** a quarter with over four times, or under a quarter of, the sales around it was taken for a slip and left out. 1,888 were. Nath Bio-Genes sells its seed in June every year, so every June was missing, and decision 97's first version took its score away for resting on the quarter we had thrown out ourselves. Godrej Properties, S Chand, DLF and Bajaj Holdings lost quarters the same way.
- **Chosen:** decision 67's test for the lockdown quarter now holds for any quarter: depreciation as in the quarters around, EPS × the company's own shares = profit, and lines that add up. Where the same quarter a year away sold about as much, that is its season, and the depreciation has only to be less than a year's would be. 965 of the 1,888 stand, of 247 companies.
- **The other side of it:** a real quarter can still be the only one. SIL made ₹80 crore in June 2026 and lost money in every quarter around it, and would have had a strong return of 39%. Where one quarter that isn't the season made all of a year's profit, no figure of that year is called strong. Fair and weak words stay, so nobody misses a warning. 49 companies are like this, and five scores change.
- **Why now:** decision 67 left the others out because we knew too little about them. Since March 2025 a filing also gives the year so far, which the rule doesn't use. Of 215 quarters it lets stand that can be checked that way, the profits agree in 209 and the sales in 197. The others changed their sales later.
- **Other options:** keep only seasons, which leaves out real one-off sales, such as the flats handed over in one quarter; ask the year so far itself, which older filings don't give; raise "four times", which lets slips in.
- **What moved:** against the site before this and decision 97, 17 companies have no score any more, two gain one, and 18 move by more than 3 points.
- **Limits:** 923 stay out, and most of the recent ones are probably right too: the year so far agrees with 92 of 103. Their EPS or a line doesn't fit, so we don't say so. A slip that keeps all three would be let in.
- **Undo:** `borne_out` in `backend/stocksense/filing_faults.py`; then rebuild the results and run `financials-export`.

### 97. A figure that a company's own filings contradict has no word and no part in the score
- **The problem:** two made-up sceptics read 33 company pages and checked 57 figures against the filings ([the list](ui/company-read-2027-01.md)). What was copied was copied right. What the site made of it was sometimes the opposite of the truth: equity used up by losses was "missing data", shares tied up with lenders were "none pledged", and a company that filed losses in every quarter we have was "Strong" on a margin from Yahoo.
- **Chosen:**
  - **Yahoo's margin must be possible.** Where one or two of the last four quarters aren't filed, the filed ones say how good the missing ones would have to be. If that is 10 points above the best quarter the company ever filed, the figures from that profit are shown, marked unclear and left out of the score (`backend/stocksense/partial.py`). This extends decision 78 to gains nobody names.
  - **The same for a year's profit above a quarter of the company's value** (a P/E under 4), unless it is at most twice the best year before. Lenders and refineries that always earn this much keep their words.
  - **Used-up equity is an answer, not a gap,** and fails the question on debt. "None pledged" needs both of the filing's figures to be nil.
  - **After a demerger** there is no year's range and no yield for a year. The growth stays in the score, because without it scores rose by up to 12 points, and the page gives the reason beside it.
  - **Dividends are counted in today's shares.**
  - **No note says cheap or expensive,** and headlines with price targets or "stocks to buy" are left out.
- **Other options:** drop Yahoo's figures wherever a quarter is missing, which takes them from about 400 companies, most of them right; correct each company by hand; estimate growth without the part that left, which no filing gives; keep tips in the news with a warning, which still passes them on.
- **Limits:** 17 companies have no score now, and a few of them may have earned theirs. 10 points, twice and a quarter are judgements. The tip filter goes by words and will miss some. The classic pages use the same checks and notes, so their words change with these. What was found and not fixed is in the list.
- **Undo:** each part is a commit of its own. Without `partial` in `backend/data/earnings.json` the first rule does nothing, and the second doubts every P/E under 4.

### 101. A fund is compared only with funds like it, or with none
- **The problem:** two made-up sceptics read 33 fund pages and worked out 248 figures again from AMFI's files ([the list](ui/fund-read-2027-01.md)). The figures were right. What the site concluded was often not: a pharma fund was "ahead of similar funds 98% of the time" because the similar funds were banks.
- **Chosen:**
  - **Narrower kinds.** In categories that hold unlike things (sectoral, funds of funds, index funds of bonds), a fund is compared with those whose names say they hold the same, if there are five. Otherwise the page says there is nothing fair to compare it with. 479 funds lose a figure.
  - **A record survives a change of fund company** when the old values meet the new ones within days. 51 funds get their fall of 2020 back. The page says whose work it was.
  - **A gain that came in one week isn't a yearly return.** 14 funds, mostly written-off loans that paid back. Shown with and without, and judged without.
  - **A bond fund that once fell more than 5% isn't suggested** (liquid 1%, arbitrage 2%), however good its record since.
  - **A comparison says what it leaves out.** Averages can't start before July 2018 without counting survivors only. Funds that copy one index can, so theirs does.
- **Other options:** keep AMFI's categories and add a warning, which leaves a wrong number in large type; sort funds into kinds by hand, which goes stale; show no comparison for any sectoral fund, which hides 281 fair ones; start every average in 2016, which flatters the funds that closed.
- **Limits:** kinds and what a fund holds go by its name, as AMFI doesn't publish holdings. The limits (five funds, 5%, a jump far above every similar fund) are judgements. About nine funds that changed hands aren't matched. One fund's fall of 30% in 2019 is probably a slip in AMFI's file, and is shown as published.
- **Undo:** `MIXED` and `narrower` in `backend/stocksense/mf_kinds.py`, `moved` in `mf_peers.py`, `one_offs` in `mf.py`, `maxFallOf` in `frontend/lib/funds.ts`; then rebuild `backend/data/mf.json`.

### 100. An ETF somebody owns is counted as what it holds, and priced at what it would sell for
- **The gap:** the ETF pages were on their own. An ETF in a broker's list was named and left out, so the total was short, and Practice couldn't buy one.
- **A kind of holding of its own** (`etf`), beside shares and funds. Counting it as a share would have called NIFTYBEES "one company is 60% of everything"; counting it as a fund would have priced it at its NAV, which nobody is paid.
- **Worth = units at the market price.** The gap to the value is said beside it, and from 5% it is a finding, with the rupees that are only gap. Valuing at NAV would hide the gap from the person who has to sell through it.
- **Its place in the whole goes by what it holds:** shares, bonds or gold. It is never "one company". One industry's ETF adds to that industry, together with shares of it. An ETF by a theme with many industries in it (CPSE, consumption) adds to none, and the page says so.
- **Tax by kind:** Indian shares as shares; gold, silver and foreign ones 12 months, then 12.5% with no free part; bonds always at the income rate, but for units from before April 2023, which count as gold does (a debt fund of that age needs 24 months, an ETF is listed and needs 12). Two kinds aren't worked out, because what we hold doesn't tell: half shares and half bonds, and REITs. The page asks or says so. The holding period and the STT are two lines in the rules table (`lib/rules.ts`).
- **Old symbols** lead to today's ETF, and a list keeps the symbol it has, so a goal that follows it isn't lost.
- **Practice** charges STT as on an ETF: none on buying, 0.001% on selling one of Indian shares, none on the rest. It starts without a safety sale and asks for no reasons, as both are about companies; the habits and the look back on a sale leave ETFs out. We know the day units were split but not into how many, so the safety sale pauses then and the page says why.
- **In a plan,** one line under the NIFTY 50 index fund says that an ETF can copy the same index, and what differs. It leads to the list by index, never to one ETF.
- **Each rupee once:** `frontend/lib/countedOnce.test.ts` makes 5,600 lists of shares, ETFs, funds, cash and goals, and the total has to be the sum of the parts every time. It found an old fault: with both plans of a fund in two goals, selling one made both goals count the other. Mended.
- **Other options:** splitting a broad ETF into its companies, to find HDFC Bank twice. Funds aren't split either, and we hold no list of what ETFs own. An ETF tab of its own in the add sheet: people look for it among their shares, so one search finds both.
- **Limits:** payouts of the few ETFs that pay out aren't added in Practice. Prices are the last close. ETFs that trade only on BSE aren't known. No beginner has tried it.
- **Undo:** the commits stand alone, but lists saved since may hold `etf` holdings, which an older version drops. Keep `parse` in `lib/holdings.ts` reading them.

### 98. Every path is walked with the keyboard only, and the browser's text size is followed
- **The problem:** the audit of December looked at each page as it opens. Walking the paths by keyboard showed what it can't: the focus was lost at each step of Before you sell, after "No, thanks", "Keep them", "Try again" and the like; a whole panel of text was read out on every arrow key; a wrong password or price wasn't tied to its field. Text was fixed in px, so a larger size chosen in the browser did nothing.
- **Focus is looked after in one place.** `KeepFocus` in the shell acts only when the control somebody used has gone, and then goes to the nearest named part. Other option: a `focusOn` in every handler, which is right where the better place is known and is forgotten everywhere else.
- **Busy buttons stay enabled** and ignore the press. A disabled button drops the focus.
- **A message with Undo stays a minute** for somebody using the keyboard, twelve seconds otherwise, and waits while it has the focus or the pointer.
- **Text in rem.** The words in the header and the tab bar grow only as far as the bar allows, because they stand beside icons and five of them share a phone's width. Charts keep their size.
- **Tests:** the journeys run a second time in CI with the keyboard only (`journeys:keys`). At 200% text, 320px, in the dark and in high contrast they are run by hand (README), which keeps CI short.
- **Page weight:** the shared parts grew by about 1 kB on every page, within the limits of decision 95.
- **Limits:** the tests read what Chrome tells a screen reader. Nobody has listened to one, and no phone, Safari or Firefox was tried.
- **Undo:** take `KeepFocus` out of `Shell.tsx`; for the text size, put the px back in `--nx-t-*`.


### 96. One amount has one meaning, and the plan says how much of it is for single companies
- **The problem:** two made-up beginners were walked through the main path ([the list](ui/beginner-read-2027-01.md)). With ₹3 lakh, Money to invest put about ₹33,000 in three companies, while Fits my profile and every company's page put all of it in ten, ₹30,000 in each. Someone with ₹500 a month was told what ₹10,000 buys.
- **Why:** decision 40 kept two rules, because the profile asked how much could go into shares. Decision 86 then used the same answer as everything there is to invest.
- **Chosen:** the profile asks how much there is to invest, and `shareMoney` takes the part for companies from the plan. Fits my profile, My profile, company pages and Compare all use it, as Themes did already (decision 45). This ends the "other half" of decision 40.
- **With no part for companies** the list stays, to read and practise with, but without share counts. The page says why, and from what amount a plan holds any.
- **Also:** Money to invest opens on the plan of someone who has answered, and no longer fills in ₹30,000 as spending. A goal says what its saved money is counted as. A sale's money goes to a plan for that money. The tab is "A plan".
- **Other options:** ask for a second amount, only for shares, which is one more number to keep in step; size by all the money and explain it in small print, which is what was there; hide the list below the amount, which takes away something to learn from.
- **Limits:** the amount from which a plan holds companies is our rule, not a tested one. An amount saved under the old question is now read as everything there is. The classic pages keep their own sizes.
- **Undo:** `useShareMoney` in `frontend/lib/shareMoneyStore.ts` is the one place the pages ask.

### 95. Pages bring only what is seen first, and the rest comes when it is needed
- **The problem:** every feature added a little to the scripts a page loads before it can be used. Check what you own was at 248 kB and six more were over 210. About 139 kB of each is React, Next and what every page shares, and can't shrink.
- **Chosen:** sheets, later steps, charts below the fold and rules that read an answer load once the page has settled, with the first touch, or beside the answer they read. What is saved in the browser (a profile, goals, one lesson) is apart from the rules about it. The ten heaviest pages lost 10 to 59 kB each.
- **Kept in the page on purpose:**
  - The views of the course and the steps of the first order. Loaded late they weren't in the offline copy, and the course stopped working without a connection.
  - Check what you own once it is filled. It is what most people open that page for.
  - The profile's form on Fits my profile: it is the first thing tapped there.
- **Limits:** every page's is now about 5% above its weight, down from up to 20 kB of room. A new page may weigh as much as the heaviest one.
- **A late part that can't be had** says so and can be tried again. Before, a lost connection could take the whole page down.
- **Other options:** a second bundle for old phones, which is twice the testing; loading a part only when tapped, which makes the first tap wait on a slow connection; splitting further for a kB or two a page, which costs more in reading the code than it saves.
- **Undo:** the commits go page by page. The limits are in `frontend/scripts/page-size.mjs`.

## 1 January 2027

### 99. Tax rules live in one dated table, and the Budget gets a fold, not a page
- **The problem:** rates, tax-free amounts, holding periods, STT, stamp duty and cess were written in some 40 files, in sentences as well as sums. A Budget can change them overnight, as on 23 July 2024.
- **Chosen: `frontend/lib/rules.ts`.** Each entry has the day it begins and only what changes. A sale or a trade takes the rules of its own day, so old sales keep theirs. The tax-free amount, cess and slabs go by the last day of the financial year, as the larger exemption did for all of 2024-25.
- **Sentences take their figures from it,** in the lessons by a name in braces, in both languages. Those that can't ("within a year", a worked example) are listed with what they need, and a test fails when the table says otherwise. Another test fails on any tax figure typed into a page.
- **Written words follow the day of the build,** sums the day of the sale. Words that changed in the browser at midnight would differ from the page the server sent. So the site is built again on the day a rule begins.
- **A Hindi lesson isn't out of date because a rate changed.** Its mark is of the English with the rates of the day it was translated.
- **The Budget is a fold under the lesson on taxes** (`/course/taxes#budget`), linked from the calendar's card and from the rules on `/sell`. The day shows as expected until somebody sets `official`. Until `CHECKED` is after the Budget, the site says its rates are from before it.
- **The market on past Budget days** is a range and a count, with the sentence that it says nothing about the next one. Interim Budgets are left out, and so is a day younger than 30 days.
- **Other options:** a page or a menu entry for the Budget, out of place for eleven months a year; the rules in the backend, which every sum in the browser would have to wait for; a warning on each page that shows tax, which alarms without helping; keeping the day in the calendar's nightly file, a second place to correct.
- **Limits:** a rule of a new kind needs code. Gains typed on `/sell` have no dates. The fold is in English only. Sums years ahead use the last rules known.
- **Undo:** the fold is `BudgetDay.tsx`, `lib/budget.ts`, `lib/budgetSays.ts` and three links; the table can stay without it.

### 94. Who may be suggested, and in what order, after reading every suggestion over a grid of people
- **The problem:** nobody had read the whole output. The lists held companies a year or less on NSE, prices of 100 times a year's profit for the most careful people, two government companies as a whole list, and shares that cost more than their part. Three in four of the companies that fit "Add more" could never be shown. Managed funds were ordered by past returns. The counts are in [suggestions-audit-2027-01.md](suggestions-audit-2027-01.md).
- **Chosen, for companies:**
  - **Left out for everyone** (`backend/stocksense/ideas.py`): under two years on NSE, no profit we can vouch for, results overdue, a quarter or more of the promoters' stake pledged, under ₹1 crore traded on a typical day. What we don't know leaves nobody out.
  - **At most 50 times a year's profit** for "Sell to stop the loss" and "Wait it out", without a one-off gain; a warning for "Add more".
  - **On a list:** one of a business group, the government as one; at most half small; none they own; none whose one share costs more than its part. The page names who was left out for the last two.
  - **Scores in the same block of five count as equal** and the larger company goes first, so that a point doesn't reshuffle the list.
  - **Each says what could go wrong,** and the index fund is a button beside them.
- **Chosen, for funds:** managed share funds are ordered by the longest record, then the smallest swings. How often a fund was ahead said nothing about what came next. It stays as a floor: behind most similar funds more than half the time is still out. Bond funds and index trackers keep their order, which mostly shows cost.
- **Other options:** a list that differs from person to person for variety, which would pretend to know something; no order at all, which a page can't show; the steadiest fund first whatever its record, which puts four-year-old funds on top; a limit on price for "Add more" too, which would take out about one in five of the companies that fit; dropping the floor for funds, which the evidence allows.
- **Limits:** the lines are judgements and weren't tested against returns. The classic pages share these rules, so their lists change too; their words don't. "Keep it in the index fund" isn't kept with a saved goal.
- **Undo:** each part is a commit of its own; `ideas.py` is used in one place in `/stocks`.

### 92. Selling gets a walkthrough of its own, which never says whether to sell
- **The gap:** buying was taught step by step, selling in one lesson. `/sell` goes through why, how much, what reaches the bank, the order and the money, from a holding, a followed goal or a company's page, or with typed numbers.
- **No answer, ever.** Each reason changes which question comes first, not the facts: results, debt, promoters and pledges, NSE's lists, the price beside NIFTY 50 and the sector, and the person's own note. A test fails if the words "sell it", "hold it" and the like come in.
- **A page, not a sheet in What I own.** People also own things they haven't listed here, and the link from a company's page needs somewhere to go. It has no tab: nobody looks for it until they are about to sell.
- **What someone is selling stays out of the address.** Links carry it after #, which a browser doesn't send.
- **No day known, two bills.** A lone purchase without a date shows the tax both ways. Guessing would have been wrong for some by all of the tax.
- **Exit loads are asked for.** We have none on file, and "1% in the first year" is common but not checked, so the page says where to look and doesn't count one until it is typed.
- **Selling in two tax years** is worked out at this year's rules with the Budget of 1 February 2027 named beside it, and always with the fall in price that would undo the saving.
- **Sector indices:** eight more of NSE's indices are in the charts file, only where the index fits the kind of company closely. Metals, telecom and industrials have none that does, so the page leaves the line out.
- **Other options:** a score or a traffic light for "reasons to sell", which would be advice; importing a broker's tax report, which is the better source of purchase dates but another job; the tax of shares given or inherited, which the page says it doesn't work out.
- **The last step has no amounts of its own.** It places what is left over what they said they need and what the emergency fund lacks, from `lib/money.ts` and the goals (decision 86). Money from a goal's holding stays that goal's: it doesn't fill the emergency fund. It changes no goal. A saved copy carries the sale.
- **Limits:** one sale at a time. Bank holidays that aren't the exchange's can add a day. A SIP filled in from weekly values can be a few days off. No beginner has tried it.
- **Undo:** remove the `sell` page from `lib/nav.ts` and the three links (`sellHref`); `SECTOR_INDICES` in `backend/stocksense/charts.py` works alone.

### 93. The known data faults are cleared by rule, and Yahoo's figures need a filing where one can speak
- **The problem:** a list of faults had grown: blank P/Es, a company without a page, merger partners without a name, margins of millions of percent. Going through every figure found three more classes, all Yahoo's: growth, price to book and dividend yield.
- **Chosen:** each is traced to the filing first, then fixed for its whole class. The table is in [data-faults-2027-01.md](data-faults-2027-01.md).
  - **One mistyped EPS no longer hides a profit.** All four quarters must add up line by line, and three of the four EPS must make the profit. Ten more P/Es show.
  - **No margin of 100% or more.** The profit didn't come from selling. A loss larger than the sales stays, because leaving it out would raise the score.
  - **Sales growth over 100% a year needs a filing.** Price to book comes from the filed balance sheet when Yahoo's is 1.5 times off, and the dividend yield from NSE's dividends.
  - **The list of companies is not refreshed yet.** 43 companies have no page. The fix is ready in PR 223, and waits because it writes them to the live database.
  - **A merger partner is named from any filing about the merger,** if it leads to one company. A stop for an insolvency plan isn't called a merger.
- **Other options:** correct each company by hand, which breaks at the next slip; trust Yahoo's EPS sums, which carry the slips; show every margin and growth rate with a warning, which a beginner reads past.
- **Limits:** 62 scores move by more than 3 points and 13 by more than 10, most of them down, because growth nobody can confirm no longer counts. Some of that growth may be real (NTPC Green, Jio Financial): we have no three years of filings to tell. 100%, 1.5 times and three of four are judgements. The partner of 34 old mergers stays unknown.
- **Undo:** each part is a commit of its own; `profit_proof.py`, `without_odd_margin` and `of_price` in `filed.py` each work alone.

### 91. The API's container is built and tried on GitHub, and two faults that only showed there are mended
- **Why:** the container had never been built, because this PC has no Docker. All that was known of it came from running the same program on Windows.
- **Chosen:** a job for pull requests that can change the container. It builds it, runs it with the planned server's 1 GB and one processor, and looks at it from outside. The database and the GitHub release are stand-ins on GitHub's
  computer, with 2,600 companies and every data file. The container can't reach the internet, so a run doesn't depend on NSE or a news site, and it also shows that the API bears their absence. No secret, no upload, read access only.
- **Found: on Linux no real prospectus could be read.** Anything that wasn't through to the reader in the first quarter of a second never arrived, and after 90 seconds the visitor was told that the PDF took too long. Python's own library stops sending after its first timeout
  there, and not on Windows; the tests' PDFs were too small to show it. The reader now gets the file itself, which also keeps a copy of up to 60 MB out of the API's memory.
- **Found: a new container with delayed prices on showed no prices for 15 minutes.** It reads the market before the evening's files have arrived, and kept what it had made of it. Newly arrived files now count at once. Without the switch, prices and figures from filings followed just as late after each deployment.
- **Smaller and quicker:** the packages' own tests are left out (410 MB before, 365 now), and Python's library and our code are compiled once in the image, not at every start and every prospectus: half a second less of processor time for a start (1.15 in place of 1.65 to load the program, six tries each) and a fifth of a second for a prospectus.
- **The server stays at 1 GB and one shared processor.** At most 704 MB were held. The catch is a shared processor's credit after a deployment: see the [launch checklist](launch-checklist.md), step 6.
- **When it fails:** only far from what was measured (45 seconds for the start, 820 MB, 80 seconds for a prospectus), as GitHub's computers differ in speed by a half.
- **New packages:** `requirements-api.txt` gives the lowest versions, so a container takes the newest. The kept layers are thrown away every week, so that a run soon meets what a launch would install.
- **Other options:** a ready-made action for building, one more outsider with access to the code, when the builder is already there; the real Supabase and a real release, which need secrets and publish files; fixed versions of every package, which would make the image the same each time but wants somebody to raise them.
- **Limits:** the prospectuses are made up and lighter than most real ones. Fly.io itself, Supabase from there, Cloudflare and the upload to a release are still untried.
- **Undo:** delete `.github/workflows/container.yml`. The two faults were mended in commits of their own.

### 90. Companies can be found by what they do, in their own words, with how much of the company it is
- **The problem:** someone curious who makes pumps, wagons or tea had no way in. Search knew names, and themes cover a few subjects.
- **Chosen:**
  - **A page of its own, "Find by work"** (`/find-by-work`), beside "Find by numbers", and a line in the search box: "Companies that make or do “pumps”". Themes link to it. It starts with ten examples.
  - **The filings come to the browser and are searched there.** About 200 kB when the page opens, and no word someone types is sent, saved or put in an address. So a search can't be shared as a link.
  - **A word list written by hand** from everyday English and Hindi to filing words, with tests. It can be read and corrected, and the page can say why a company is there.
  - **The order is how much of the company it is.** Not size, score or price. A line that holds other things too never gives its share to one of them.
  - **Every clean line of the annual report's products table is now kept** (`listed` in `business.json`, 312 companies): "sanitary napkins, 65%" where the results say only "hygiene and health care". It shows on the company's page too.
  - **Nothing found is said as that:** no filing we hold names hospital beds, which doesn't mean nobody makes them.
  - **Inside a group, the shares with the most trading come first,** and those on NSE's watch lists or in insolvency last. A to Z opened "software" with tiny shares that hardly trade. Size would read as a ranking; how easily a share is sold is a fact a beginner needs.
  - **A company whose filing names its customers or countries is found by the kind of business we hold for it,** in a group of its own and in our words ("We class it as..."). Of 446 companies with nothing to search, 85 now come by their own words and 143 by our class.
  - **In "batteries for cars" the battery is the thing.** A word as general as "test" is never what is left: finding nothing is better.
- **Other options:** searching on the server, which would send what people look for; a language model or embeddings, which can't say why and would need a download; more themes, each of which takes a day to check; a list ordered by size, which puts a giant with 2% in pumps above a pump maker.
- **Limits:** about one new question in five was answered wrongly on 40 fresh ones, and again on 30 more after the fixes ([find-by-work.md](find-by-work.md)). The word list needs a person when new kinds of business list.
- **Undo:** take `work` out of `lib/nav.ts`, `lib/commands.ts`, `SearchBox.tsx` and `NextApp.tsx`. `listed` does no harm in `business.json`.

### 87. ETFs get a list and a page each, built round one question: is the price near what it holds?
- **The problem:** many beginners buy NIFTYBEES or GOLDBEES with their demat account. Search didn't find them, the tip check couldn't name them, and some trade far above their value: on 30 December 2026 MONQ50 stood 72% above, MAFANG and
  MASPTOP50 37%, MAHKTECH 30% and MON100 10%. Nothing on the site warned of it.
- **Chosen:** `/etfs` and `/etfs/SYMBOL`, beside Mutual funds under the Funds tab. All 373 ETFs traded on NSE in the last month are in, matched to AMFI's schemes by ISIN. A page says what it follows, its price against its value, how easily it sells, when an
  index fund is simpler, what it has done with the bad stretches, and how it compares with others on the same index.
- **A gap needs a price and a NAV of the same date,** never the newest of each. From 2% it is noted, from 5% it is a warning with the number and what it would cost if it closed.
- **No list by return, and none is called good.** The orders are by traded value, by gap and by name. ETFs on one index are held against each other over the same days, not against the index: our index levels leave dividends out, so every
  ETF would seem to beat it.
- **Not a part of `/funds`:** that list holds direct-plan growth funds and sorts by figures that ETFs don't have; the questions here are about a price on an exchange.
- **The tip check** names an ETF from its symbol or its name and gives the gap. "Gold ETF" alone stays unnamed: about 26 follow gold, so the page asks which. 28 symbols that are ordinary words (IT, ALPHA, SILVER) count only with more of the name.
- **What I own** names an ETF in a list that is brought in and links to its page, and still doesn't count it. Counting it would touch the mix, the check-up and the tax lines.
- **Splits** of units are found from the prices, because NSE's feed of corporate actions has none for ETFs. Days near a split don't count in the gap. Symbols that shared an ISIN are one ETF (SETFGOLD became SBIGOLD).
- **Other options:** NSE's own iNAV, which is live, not in our data and not ours to show; tracking error against the index, which needs index levels with dividends.
- **Limits:** no expense ratios (AMFI's permission is pending) and no payouts, both said on the page. What it follows is read from its name. Until 10 December 2026 we hold one NAV a week, so a year's gaps rest on about 63 days. AMFI dates
  LIC's gold ETF a working day ahead, so it shows no gap. The limits of 2%, 5%, ₹1 lakh and ₹1 crore are judgements. What it says about the overseas limit comes from two articles and not from SEBI's text (`docs/course-sources.md`).
- **Checked:** 22 ETFs by hand against NSE's raw files and AMFI's, all equal.
- **Undo:** `app/etfs`, `EtfPage.tsx` and `pages/etfs/`, the `etf` lines in `nav.ts`, `proxy.ts` and `findShare.ts`; `etf_export` in `engine_daily.py`.

### 86. A person's money adds up in one place, and two amounts that disagree are asked about
- **The problem:** A goal, Money to invest, My profile and the rehearsals each asked for amounts or kept their own. The same ₹5,000 a month could go to a goal and to a new plan, and the plan said nothing. ₹1 lakh in the profile and ₹1 lakh in a goal could be one lakh or two, and no page asked.
- **Chosen:**
  - **A card at the top of A goal, "Your money".** What can be put away each month and what there is now, each over the emergency fund, goals with a date, long-term goals and what is in no goal. It replaces the line with the total. A goal is where money is promised, and its list is right below.
  - **One sheet to change both,** opened from A goal, Money to invest and My profile. It has every goal with its monthly part and what it holds, and a last line that is the sum.
  - **The stores stay.** The monthly amount was with the goals already, the sum in the profile. One small thing is new: what someone said is in no goal (`loose`). The map is in `docs/ui/one-money.md`.
  - **Nothing is settled for them.** The profile's amount is left out of the sum until they say whether the goals hold it. Another monthly amount on Money to invest offers "Use ₹5,000 here" and "Make it ₹8,000 everywhere", and does neither by itself. Saving a plan that goes over says so first.
  - **When goals ask for too much:** the one goal that could be later or smaller so that all fit; else a part for each; or more a month; or one after another. Each is worked out with the planner's own sums, changes only what is pressed, and can be undone.
- **Two limits on what is offered:** an emergency fund may take longer but is never made smaller, and no goal alone is asked to shrink below a quarter of its target. ₹1.5 lakh in place of ₹80 lakh for a retirement would fit, and be no retirement.
- **Other options:** a page of its own with a new form, which is one more place to keep up to date; one new store for all amounts, which has to rewrite what people have saved; taking the profile's amount and the goals' savings as the same money, or as different, which is wrong for half of them without a word.
- **Limits:** money moved into a goal by typing "Saved so far" isn't taken from what is in no goal, because we can't know where it came from; the sheet says to lower it. What I own isn't added, for the same reason. Amounts in the rehearsals count for nothing. The classic look shows its own pages as before, over the same saved amounts.
- **Undo:** `components/next/pages/money/`, `invest/MoneyHint.tsx`, `profile/MoneyLine.tsx` and their uses; `loose` in saved goals does no harm.

### 88. Someone can save a copy of everything in a file of their own, and bring it in on another device
- **Why:** goals, holdings, practice trades, notes and lessons live in one browser. A lost phone, a cleared browser or a new laptop lost them all, and we have no copy to give back.
- **Chosen:** "Save a copy" and "Bring a copy in" in Settings, above "Delete everything saved here". The file is made and read in the browser. No account, no server, no upload.
- **What is in it:** everything that deletion covers, with a format number and the moment it was made. Left out: the look (a copy can only be made in the new one), the no to the home screen (about that device), the note about copies, and the
  test the browser is given. The names are a fixed list, so a sign-in token or another site's data can't get in. A test compares that list with the one in the privacy policy, so a new saved thing has to be added or left out on purpose.
- **When something is here already:** each kind is shown side by side, what is in the file and what is here, and the person chooses. *Replace* makes the work here what the file says, and removes the rest. *Keep both* adds only what isn't here; where both
  have the same thing, the one here stays. So two practice portfolios are never joined (their cash can't be), nor two entries for one share added up (nobody can tell whether it is the same purchase). What someone said is in no goal (decision 86) was said of the goals they had, so it is asked again when goals are added. Nothing is chosen beforehand, and it can be undone until the window is closed.
- **All or nothing:** every part goes through the reader its own page uses, and is built up again from what that reader knows. If a figure or an entry would come out other than it went in, the whole file is refused and the part is named. Details
  this page doesn't know are left out and said so. When the browser runs out of room halfway, what was there is put back, and when another tab changed something meanwhile, nothing is done.
- **Other versions:** a higher format number, or a kind of thing this page doesn't know, asks the person to load the page again. Raise `FORMAT` in `lib/savedCopy.ts` when an older page would misread the file, and go on reading every earlier number: a file of
  1 January 2027 is kept in the tests for that.
- **A password, optional and off at first:** the file holds someone's money, and people will send it to themselves by chat or e-mail. The browser does all of it (PBKDF2 with 600,000 rounds, the figure in OWASP's Password Storage Cheat Sheet on
  1 January 2027, then AES-GCM), in about fifty lines with no package. It can't be recovered, which the page says in bold before the file is made. Off at first because forgetting it loses the copy, which for most is the greater risk.
- **A .txt file,** because browsers let a page share only some kinds of file and plain text is one of them (whether .json would work wasn't tried on a phone). Phones that can share files get a Share button beside Save.
- **The reminder:** a card on Home once goals and holdings come to four, on one day only. Answered or not, it doesn't come back.
- **Other options:** an account (needs a server that holds people's money details, which we don't want yet); a code to scan (too much for one code); joining everything by itself (it would guess); a checksum (it would also refuse a file whose line
  endings a mail program changed, and every part is checked anyway: a digit altered by hand into another sensible figure isn't noticed without a password).
- **Undo:** take `KeepCopy` out of `Display.tsx` and `CopyCard` out of `HomePage.tsx`. Files already made stay with their owners.

### 89. A message shared from another app opens the tip check, by way of the phone's own worker and never by an address
- **The problem:** tips arrive in chat apps, and checking one took copying, opening the site and pasting.
- **Chosen:** the installed site is in Android's Share list (`share_target` in `app/manifest.ts`). The phone posts the message to `/tip-check/shared`. The service worker of decision 59 answers that itself, holds the text in its memory,
  and sends the browser to `/tip-check#shared`, where the page asks for it once. So it is in no address, no storage and no request. A worker that is holding a message isn't replaced by a newer one until it has handed it over, or after two minutes.
- **Without the worker** (a first start, or the off switch) the phone's post does reach our server; no site can prevent that. `app/tip-check/shared/route.ts` isn't even given the request: it answers "303, go to the tip check" before the message has
  arrived, and the page says what happened and asks for the message again. What a host in front of us could see is a request's address and size. With the off switch on, the manifest no longer asks for messages, and phones learn that from it within some days.
- **The worker also starts when the site is installed or opened as an app,** not only on a lesson. It brings the lessons with it (30 to 50 requests).
- **The home screen is offered with the second to the fourth tip somebody checks,** below the answer, and never after a no, which counts for the lessons' offer too. The browser keeps the number of tips up to four (`stocksense.tips`).
- **An iPhone can't do this:** Safari has no share target (WebKit bug 194593, still open when read on 1 January 2027). It gets the steps for the home screen and is told that copying stays. A **Paste** button makes that one tap less, there and everywhere.
- **Not every chat app has Share for a text message,** and the offer says so. For those, copy and "Paste" is the way.
- **An answer for the group** is written from what the page found, never from the message's own words: at most four things it leaves out or gets wrong, the day, and whether the sender owns the share. It says neither to buy nor to sell, and nothing
  about the sender. It is shown and can be changed first, and leaves by Share or Copy only.
- **Hindi and Hinglish:** 65 new tips and 70 everyday messages were written first and counted once. In the first 45 tips the rules found 41 of 89 signs, and raised 8 false alarms in 45 everyday messages. After work on those, a new set gave 14 of 34, with 3 false
  alarms in 25. So on new wording they still miss more than half, and the page says so (112 of 250 over all sets). Today 128 of these 135 are read as written down; the other seven are named in `lib/tipMessage.test.ts`.
- **Other options:** a share target that uses a get, which needs no worker but puts the message in our address and logs; keeping the message in the browser's cache between the two steps, which survives a worker that is stopped but writes it to the phone's disk;
  a link that opens WhatsApp with the answer, which would put it in an address.
- **Limits:** a phone that is very short of memory can stop the worker in the second between the two steps; the page then asks for the message again. Not tried on a real phone: a browser was made to post the form that Android's Share list posts.
  The Hindi was written by us and not read by somebody who gets such messages. The answer is in English only.
- **Undo:** take `share_target` out of the manifest; the rest can stay. The offer, the answer and the new patterns are commits of their own.

## 23 December 2026

### 31. No "How has our score done?" page: the test can't be made fair yet
- **Chosen:** a written study (`ml/reports/score-track-record-2026-12.md`) and the command that repeats it, and no page on the site.
- **What it found:** among companies still listed, Strong and Weak did about the same: +1.5 points over one year and −3.5 over three, neither clear of
  zero. None of the three profile screens did clearly better than taking every company of its size.
- **Why no page:** the lake has results only for companies listed today. About one tradable share in eleven has left since, and none can be scored.
  Counted as Strong or as Weak, they turn the answer round. A rule set before any return was looked at said not to publish in that case.
- **Other options:** show it with warnings. But every group, Weak included, appears to beat the NIFTY 500, and that is what a beginner would
  remember. Or say on the site only that we can't tell; that belongs beside the score itself, and is suggested in the report.
- **Limits:** return on equity and debt weren't on file before March 2025, so past scores use the other four figures. Where both exist they agree well.
- **To undo:** collect results for the companies that left (379), run `python -m stocksense track-record` again with the same rules, and
  build the page if the answer keeps its sign.
- **Done on 25 December, and the answer stands.** With 260 departed companies added, Strong minus Weak is +1.0 points over one year (−2.7 to +4.8) and −1.6 over three (−14.4 to +11.1). About one tradable share in twenty
  still can't be scored, and still turns the sign: −7.0 to +4.7 and −29.1 to +11.6. So by the rule there is no page.
- **Left off the site on purpose:** fewer Strong companies than Weak ones lost half their value (4.7% against 7.0% after a year, 10.1% against 15.2% after three). Among the companies we could score that is clear, but the missing ones could turn it
  round (+2.8 and +6.4 points if all were Strong), Fair did as well as Strong, and there is no such gap among the 100 largest. People would read it as "Strong is safe", when one in ten lost half in three years.
- **Also not quoted:** that Strong beat the NIFTY 500. So did Fair and Weak.
- **To revisit now:** when the gaps in the departed companies' filings are filled, from annual reports or BSE.

## 22 December 2026

### 1. The new interface is built beside the classic one, not over it
- **Chosen:** new components in `frontend/components/next/`, with all logic shared in `frontend/lib/`, and
  a visible switch between the two. The classic look is also tagged `ui-classic-2026-12-22`.
- **Other options:** restyle the classic components in place; or keep the new design on a long-lived branch.
- **Why:** two earlier redesigns were rejected, so going back has to be easy. Restyling in place would
  change the classic look too. A long branch drifts from `main` and can't be tried next to the old one.
- **Cost:** two sets of components until one is chosen.
- **To undo:** use the switch, set `NEXT_PUBLIC_UI=classic`, or delete `components/next/`.

### 2. Light by default, ink and brass, with green and red only for gains and losses
- **Chosen:** a light theme with an equally complete dark one, larger text (14 to 16 px, never below 12),
  top navigation on desktop and a bottom bar on phones.
- **Other options:** keep dark and gold as the only theme; or a green brand colour, as several Indian
  brokers use.
- **Why:** today's 9 to 11 px text is hard to read, and beginners expect the clarity of mainstream
  investing apps. A green brand colour would blur with "price went up" and look like someone else's
  product. Brass keeps the link to today's gold.
- **To undo:** the colours are tokens in one file.

### 3. No AMFI expense ratios until AMFI gives permission
- **Chosen:** build the field, the sorting and the ranking, and leave every cost empty. Draft a request to
  AMFI for the owner to send.
- **Other options:** collect and publish the data anyway; or wait and build nothing.
- **Why:** AMFI's [terms of use](https://www.amfiindia.com/terms-of-use) (read 22 December) allow personal,
  non-commercial use, and bar publishing the content or storing a significant part of it without written
  approval. This repository is public, and `PLAN.md` rule 5 requires data that is legal for its use.
- **To undo:** once permission arrives, connect the source; nothing else has to change.
- **Needs the owner:** review and send the request.

### 4. The fund prices already in use stay for now
- **Chosen:** leave the AMFI NAV data (`data/mf.json`) and its nightly update as they are, and include NAVs
  in the same permission request.
- **Other options:** remove the data now, which would empty the fund explorer, the goal planner's picks and
  most of `/invest`; or do nothing and not mention it.
- **Why:** the NAV files come from a different AMFI address where no separate terms were found, so whether
  the same terms apply is unclear. The site isn't deployed. Removing working features on an unclear reading
  would cost a lot, but it must be settled before a public launch.
- **Needs the owner:** AMFI's answer, before launch (M4.3).

### 5. GPU work uses the language models already on this PC
- **Chosen:** run the filings answers and call summaries on models already in `E:\ollama-models`, through a
  local server that listens only on this machine and stops when the work is done.
- **Other options:** download other models; or a paid API.
- **Why:** nothing to download or pay for, and filings never leave the PC. Other projects' GPU jobs always
  come first.
- **To undo:** nothing persists; the models are only read.

### 6. Limits on the work itself
- **Chosen:** sessions stop at 65% of each 5-hour window, and work continues after each reset up to 85 to
  90% of the week.
- **Why:** the owner asked for about 30% of each window to stay free for exams on 22 and 23 December.

### 7. Left for the owner, even with leave to decide
- Writing new scores or promoter holdings to Supabase, deploying, sending anything outside, and permanently
  deleting files. These are hard to undo or act in the owner's name, and none of them blocks the current work.

### 8. The new look is what people see first
- **Chosen:** the new interface is the default. Pages not rebuilt yet show their classic version, recoloured,
  inside the new frame.
- **Other options:** keep classic as the default until every page is rebuilt; or hide unfinished pages.
- **Why:** it can only be judged by using it, nothing goes missing meanwhile, and the site isn't public yet.
- **To undo:** "Switch to the classic look" in the display settings, or `NEXT_PUBLIC_UI=classic` for everyone
  who hasn't picked one.

### 9. Five questions as the navigation
- **Chosen:** Home, Learn, Plan, Explore and Portfolio (`docs/ui/ia.md`), the same five on desktop and phones, with
  the pages of each always visible in a second row. Done before the remaining pages are rebuilt.
- **Other options:** keep the drop-down menus that shipped first (Home, Markets, Plan, Research, Learn; on phones
  Home, Stocks, Invest, Learn, More).
- **Why:** beginners arrive with a question, not a page name, and a "More" tab hides pages. Changing it after the
  pages are built would mean redoing their links. Every address stays the same, and search still finds the old names.
- **To undo:** revert the pull request; the places themselves are data in `lib/nav.ts`.

### 10. Corporate actions are fetched every night, not weekly
- **Chosen:** daily, before charts and alerts are built.
- **Other options:** stay weekly; or a small extra request for the calendar alone.
- **Why:** the investor calendar needs fresh ex-dates, and prices are adjusted on the day of a split. It costs about
  95 seconds a night.
- **To undo:** move the step back and set `weekly=True` in `jobs/engine_daily.py`.

### 11. IPO dates come partly from NSE's website
- **Chosen:** NSE's dates where it lists the issue, otherwise the prospectus. Dates not yet official are marked as
  expected.
- **Other options:** prospectuses only, which miss small-company issues and listing dates.
- **Why:** complete dates matter more while the site is a prototype, which is what `PLAN.md` §4 allows NSE's site for.
- **Needs the owner:** a licensed source, or prospectuses only, before a public launch.

### 12. Every plan names its funds straight away
- **Chosen:** "An amount" lists, under the split, one fund per part that passes the checks and fits the money. Why it
  passes, what would remove it and the others that pass open from there.
- **Other options:** as the page spec had it, fund names only inside each part's panel.
- **Why:** sized, explained picks are the point of the product, and people shouldn't have to guess that a row opens.
  The wording stays "passes our checks", never "recommended".
- **To undo:** remove `PlanFunds` from `components/next/pages/InvestPage.tsx`.

### 13. Growth estimates sit beside what a bad year does
- **Chosen:** the range is titled "if growth is near our estimate", with the rupees a one-third fall in shares would
  take from this plan written beside it.
- **Other options:** the range alone, with "it can also fall" in small print.
- **Why:** the range runs from 9% to 11% a year for shares, which isn't a worst case and shouldn't read like one.

### 14. Smaller companies come with their risks first
- **Chosen:** "Fits my profile" shows the same companies as before, smaller ones first, under four plain risks. Figures
  too good to take at face value get a "look closer" note.
- **Other options:** one list by score; or risks behind a link.
- **Why:** these are the companies beginners know least about, and where a bad pick hurts most.

### 15. A price keeps its own date, and a refused pipeline run fails
- **Chosen:** `price_at` beside each price, overnight and weekend prices dated to the last weekday's close, and an
  error when Yahoo refuses over half of the fundamentals run.
- **Other options:** hide the dates; or let the run pass with a warning, as it did on 21 December for 2,552 stocks.
- **Why:** a wrong date makes a right price look wrong, and nobody reads the log of a run marked as successful.
- **Needs the owner:** a source for fundamentals that doesn't depend on Yahoo before a public launch.
- **Corrected the same day:** dating the prices wasn't enough. 93% of 1,500 prices checked on 22 December were Friday's close saved after
  Monday's session, because Yahoo ran a day behind. The API now shows the exchange's own close from our lake until the next
  session opens, and the price job stamps each price with the day it belongs to, not the time it was saved.

### 16. The front page shows one real number explained
- **Chosen:** a real company's P/E on a ruler with similar companies around it, two ways in ("Start learning", "I have
  money to invest"), and what we don't do. If live figures fail, an example marked as an example.
- **Other options:** screenshots of the product; or the usual rows of features, user counts and testimonials.
- **Why:** it shows the product's idea in one look, and we have no user counts or testimonials to show honestly.
- **To undo:** "Switch to the classic look" brings the old front page back.

### 17. A second course, beside the first and not after a lock
- **Chosen:** "After your first buy", seven lessons on results, reviewing, selling, funds, small companies, IPOs and scams.
  Anyone can open it. It moves to the top of the Course page once the first is finished. Each course keeps its own
  progress, and "the course" on the home and front pages still means the first nine.
- **Other options:** one course of sixteen lessons, which would have un-finished it for people who had finished; or
  locking the second.
- **Why:** nobody loses progress, and someone who already owns shares can start where they need to.
- **Facts:** every rule and figure is listed with its source in `docs/course-sources.md`.

### 18. Comparing companies never names a winner
- **Chosen:** `/compare` marks a company as ahead on one figure at a time, and only where that figure means the same for
  all of them: margins, debt and P/E within a sector, return on equity and sales growth outside lenders or among them.
  There is no total, a missing figure is left out, and one or two sentences say what the real trade-off is.
- **Other options:** a points total or a "winner"; or bare figures with no reading at all.
- **Why:** a total hides that a bank's figures and a factory's don't measure the same thing, and reads like a tip.
- **Also:** sales growth is worked out from the results each company filed, in rupees. The ready-made figure behind the
  score comes from Yahoo and can be far off (Infosys 3.4% a year against 6.8% filed, most likely from its dollar accounts),
  which would have put the wrong company ahead.

### 19. A crash to live through, including one where holding was wrong
- **Chosen:** `/crash` replays four real falls with no dates or names until the end, and Hold, Sell and Put in more
  drawn as equals. One of them, government-owned banks from 2014 to 2019, never recovers in time: selling early did
  better, and the page says so.
- **Other options:** a chart of past crashes with a lesson beside it; or only falls that bounced back.
- **Why:** selling at the bottom is learnt by feeling it, and "it always comes back" is not true.
- **Limits:** index closes only. Dividends, interest on cash, charges and tax are left out, and the page says so.

### 20. A whole plan can be practised, with funds at a dated NAV
- **Chosen:** practice funds are bought by amount at the latest NAV, kept in their own lists beside the shares, and compared
  with NIFTY 50 only up to the day they are valued. A plan is placed whole, scaled to the cash, or in a new portfolio.
- **Other options:** put funds in the same list as shares; or compare today's total with today's NIFTY 50; or an automatic
  practice SIP.
- **Why:** a separate list leaves old saves and the classic page as they were. NAVs arrive a day or more after share prices,
  so comparing today with today credits funds with a fall they haven't shown. The API has one NAV a week, so a SIP would
  have to guess the price of most due dates.
- **Not counted:** exit load and tax, which aren't in the data. The order says so.
- **To undo:** remove the buttons; saved funds do no harm where they aren't shown.

### 21. "What changed" tells owners what happened, and says when nothing did
- **Chosen:** `/what-changed` and a card on Home list results, changed checks, dividend and bonus dates, stake changes and
  filings since the last day someone looked, each with what it usually means and whether anything needs doing. Price moves
  are one line beside NIFTY 50. "Nothing new, and that's normal" is a finished page, not an empty one.
- **Other options:** a feed of price alerts; a badge with a count; or a new endpoint that works it all out on the server.
- **Why:** alerts and counts bring people back by worrying them, and worried beginners trade. What is held and what was
  seen exist only in the browser, and the API already serves the rest, so the server has nothing to add.
- **Careful with:** a promoter's smaller percentage is not called a sale, because new shares lower it too; a results day
  that has passed is not called a result until the filing is there; no price move is given a reason.
- **Limits:** the first 20 companies and 10 funds are checked in full. Stake changes and big trades go back ten trading
  days, so after a longer break the owners are compared by quarter. A changed check is dated "between then and today".

### 22. Companies' own unit errors are put right only when the filing proves them
- **Chosen:** a figure filed a power of ten too big or small is corrected when independent evidence names the same power:
  EPS × shares, the company's usual paid-up capital, its size in nearby quarters, and sums within the filing. The clean
  table says what was changed and by how much (`corrections`), so the filed figure can always be got back.
- **Other options:** dropping every odd filing, which loses good quarters; or correcting on size alone, which would have
  "corrected" real mergers and ten-for-one share issues.
- **When it can't be proved:** a whole filing that doesn't fit is marked suspect and left out. A profit or EPS that doesn't
  fit an otherwise sound filing is left blank, and the rest of that filing is still used.
- **Limits:** ten times out is the hardest case, because real changes can be that large, so it needs a return to normal
  before and after. Some real ten-times errors stay uncorrected.

### 23. Practice shares get their bonuses, splits and dividends
- **Chosen:** on each ex-date, practice holdings get what a real holder would: more shares after a split or bonus, cash
  for a part share, and the dividend. The trade log keeps what was really ordered.
- **Other options:** leave them out and say so, as before; or use split-adjusted prices for old purchases.
- **Why:** a 1:1 bonus looked like a 50% loss, and a safety sale would have sold on it. That teaches the opposite of the
  truth. Choice International's bonus on 18 December was the first real case.
- **Careful with:** a safety sale waits when the ex-dates don't load, or when a business was split off and its value can't be
  worked out. Better a late safety sale than a false one.
- **Limits:** dividends arrive on the ex-date (really weeks later) and before tax. Rights issues aren't offered.

### 24. Goals are followed, against the plan they started with
- **Chosen:** starting a goal keeps its plan. Each update is one line (day, put in, worth), and the page says ahead, on course or
  behind, splits the gap into what was put in and what the market did, and shows what would close it.
- **What counts as on course:** between the path at the planning rates and the path with returns 2% a year lower, give or take one
  monthly payment. Under 60 days it is too early to tell.
- **Every plan now counts the move from shares to bonds as the date nears**, on the goal cards, An amount, the front page and both
  looks. They used today's mix until the end, which asked for 3 to 12% too little a month on the starting goals: someone doing everything right
  would have drifted behind in the last years. Goals already saved show a slightly higher monthly figure. The other option, keeping the
  old figure and explaining the difference when someone starts following, would have shown two answers to one question.
- **Other options:** compare with the target in a straight line, which calls every early year a failure; update the value by itself
  from Check-up, which can't know what was put in; or send reminders.
- **Why:** a goal nobody looks at again teaches nothing, and a beginner who reads a fall as a mistake sells. Keeping the two causes apart
  shows which one is theirs to change.
- **Limits:** money put in between two updates is spread evenly over the months, because the days aren't known. Tax and fund costs are left out.
- **To undo:** take the followed view off the page; the saved `track` does no harm where it isn't shown.

### 25. A first real order, rehearsed, on a made-up market with stated rules
- **Chosen:** `/first-order` shows a plain broker's order screen for a real company at its real last price. Everyone else's
  orders and the rest of the day are made up by fixed rules that the page states. People pick the market (busy, quiet, evening,
  at its daily limit) and the order; the page plays it out, then gives the contract note, the break-even price and the same order
  placed other ways. A list for real money is kept in the browser.
- **Other options:** screenshots of real brokers' apps; real market depth; random days; or adding order types to Practice.
- **Why:** real screens change and would look like an endorsement, and we have no depth data. Random days can't be tested or
  explained. Practice is for holding shares over weeks, and filling at the last price keeps it simple.
- **Careful with:** rising and falling days are mirror images and take turns, so no choice always wins. Nothing warns against a
  choice before it is made. A quiet market is something people switch on, never a claim about the company.
- **Changed for this:** the beginner's path has a sixth step after practice, in the new look only. People who had finished all five
  see one more.
- **Limits:** no brokerage, no broker's fee for selling intraday shares, and no closing auction in the rehearsal. Pay later is
  explained, not offered.

### 26. Themes list companies by their own filings, not by a label
- **Chosen:** nine themes, each explained with what usually goes wrong. A company is in one only when its own filing shows
  work won or done there, or states the share of sales. The page quotes, dates and links it. Smallest come first, which is
  said to be an order and not a ranking, and the risks stand above the small companies (decision 14).
- **Other options:** industry labels, which put suppliers and conglomerates in the wrong place; lists from the news or
  brokers, which can't be checked; or a language model as judge, which can't be repeated exactly.
- **Why:** niche companies are a main reason to come here, and also where stories mislead people most. A filing can be
  opened and checked. The rules were right for 77 of 80 pairs in a fresh sample (`docs/themes-2026-12.md`).
- **Also decided:** semiconductors, electronics manufacturing and speciality chemicals are left out until more can be proved.
  The list is rebuilt weekly, because filings that change it are few. Prices, scores and P/E are added when the page is asked for.
- **Careful with:** a conglomerate must not look like a pure play, so the share of sales is shown, or "not stated". Each theme's
  typical P/E stands beside the market's, because a popular theme's price often already carries the hope.
- **Limits:** companies that file orders without saying for what are missed. About one in twenty-five may be wrong.

### 27. Why I bought it, written before buying and read beside today's figures later
- **Chosen:** an optional note on each share in Practice and What I own: reasons to press, each tied to a figure we already show, their own
  words, and what would make them sell. The figures of that day are saved with it. Later the holding shows both and says what still holds, what
  changed and what can't be checked. When selling, one tap says what led to it; after three such sales a short record gives counts and rupees.
- **Other options:** a blank box only, which most people leave empty and nothing can check; making the note compulsory, which teaches people to
  press anything; scoring the reasons, or saying which kind made money, which a handful of trades can't show.
- **Why:** writing down why, and checking it, is what separates an investor from someone following tips. A price fall feels like being wrong
  and a rise like being right; keeping the price apart from the reasons shows that they are different things.
- **Judged by the site's own checks**, so the note never disagrees with a company's Before you buy tab. A reason that isn't so is said before
  the order and never blocks it. "Someone told me about it" is offered because it is often the truth, and answered kindly.
- **Careful with:** a figure that differs with no new results behind it is called a correction, not a change in the company. Different accounts
  (consolidated or standalone), another sector, and dividends across a split aren't compared. A missing figure never is.
- **Limits:** a note written after buying has that day's figures, and says so. If our source for a figure changes in the same quarter as new
  results come out, we can't tell the two apart. Buying more keeps the first note. Funds have none yet.
- **To undo:** take the parts in `pages/notes/` off the pages; the saved `note` and `why` do no harm where they aren't shown.

### 28. What you'd keep after tax, shown but never taken from practice cash
- **What:** selling in Practice leads with what is left after charges and tax, worked out by purchase, and says what waiting for long-term would change. Practice and What I own
  each have one card for the financial year. The rules are in `lib/tax.ts`, with sources in `docs/course-sources.md`.
- **Other options:** take the tax from practice cash at each sale; keep a separate "set aside" balance; one flat tax rate; a tax calculator page.
- **Why:** nobody takes this tax at a real sale: people pay it later, often after forgetting it. Taking it would teach the opposite, and would change the totals of
  portfolios people already have. A separate balance is one more thing to explain. A flat rate hides the one lesson that matters, the purchase date.
- **Careful with:** waiting is always shown beside the fall in price that would cost as much, and the text says tax isn't a reason to stay. A loss shows no saving as cash.
- **The slab:** asked only when something is taxed at it. It starts at 30%, the highest, so a guess never makes the tax look too small.
- **Not guessed:** funds whose tax depends on what they hold, holdings with trades missing from the log, and splits or bonuses saved before the kind was kept (filled in
  when the ex-dates load again). What I own needs a purchase date, and works out nothing without one.
- **Limits:** no surcharge, exit loads, losses from earlier years or unused tax-free income. Shares that came from a demerger keep their old cost, as in the rest of Practice.

### 29. Companies in insolvency say so first, by their own filings
- **Chosen:** a company whose filings show an insolvency manager or its lenders' committee at work carries a warning above everything else on its
  page, with the filing, and a mark on every list. It isn't in "Fits my profile", the plan's shares or a theme's main list. In Practice the
  warning comes before the order and doesn't block it. The screener and search still find it.
- **No score in insolvency:** it is withheld with the reason. The score reads past profits and debts, which no longer decide what the shares are
  worth. Gensol had 44 of 100, "weak" but ordinary. The other option, showing it under the warning, puts a number next to the thing it can't see.
- **Other options:** trust NSE's insolvency category, which would have marked Polycab and Vikram Solar; keep a list by hand, which
  goes stale; or hide such companies, which leaves their owners uninformed.
- **Why:** shareholders are paid last and often get nothing. A false warning on a sound company is worse than a late one, so every doubt
  is shown as what was filed and never as a verdict.
- **Careful with:** cases on hold, reported but not yet running, or gone quiet are called an open case and kept out of suggestions too. A
  company that has recovered without saying so in words (probably Gayatri Projects) stays there until it does or the case is three years old.
- **Limits:** only the filings' short texts are read, not the attachments. Read by hand: no false "in insolvency" in 39, two probably
  understated (`docs/insolvency-2026-12.md`). Trading suspensions aren't covered.

## 23 December 2026

### 30. A tip is checked by its message first, then its share, and never judged
- **Chosen:** "Check a tip" asks what the message said and asked for. Money, a login, an app or a sure return get a warning above everything else, whatever the
  share is. Then come the share's figures, and it ends with what is known and what isn't. It never says whether to buy or calls anything a scam.
- **Other options:** a risk score or a red, amber and green answer, which people would read as "safe to buy" when it came out green; or
  only general advice, which the lesson on tips already gives.
- **Why:** the tip's sender and motive can't be seen in any data, so a verdict would claim more than we know. The message is
  often the clearest sign, and a beginner can judge it without figures.
- **How often a target was reached:** counted from every month-end since 2011, with companies that later stopped trading, and prices adjusted for splits and the like.
  Shares are compared with those **traded about as much**, not with those of the same market value, because we don't have past market values.
  Of the 100 most traded, 15 in 100 rose 50% or more in a year and 43 in 100 ended lower.
- **New daily file:** `trading.json` (rupees traded, moves beside the NIFTY 500, worst fall, these counts), served at `/stocks/{symbol}/trading`.
- **Careful with:** the lines we draw ourselves (₹1 crore a day is little traded, a tenth of a day's trading can be sold quietly). The page says they
  are ours. The month-ends overlap, so 17,900 cases aren't 17,900 separate events, and the page calls them counts, not chances.
- **Limits:** only NSE's main board. No list of shares under extra watch when this was written; see 39. No bulk deals. Insider trades ended in May 2026 when this was written; see 34.
  A company that stopped trading counts at its last price, which flatters it. Results that newer ones should have replaced are called old, as with Gensol.
- **Undo:** take `tip` out of `lib/nav.ts` and the two links to it. Nothing is saved in the browser.

### 32. What a regular plan costs is measured from its own record, not quoted
- **Chosen:** each direct plan in the fund data now carries its regular plan: code, latest NAV, and how much less it earned a year over 1, 3 and 5
  years, from both NAVs on the same dates. What I own takes regular plans, at their own value, with the yearly cost in rupees. Each fund's page shows
  the gap and a small calculator, and a lesson says how to tell the plans apart and what moving means.
- **Other options:** AMFI's expense ratios, which wait for permission (decision 3); one typical figure for every fund, when gaps run from nothing to 2.4%
  a year; or taking the regular plan's value from the direct one, which is wrong by years of commission.
- **Why:** many beginners who bought through a bank hold regular plans and don't know it. Their own fund's gap, on their own amount, says more than a warning.
- **How a pair is made:** same fund house, name, category and share class, by AMFI's full names. The two NAVs must also move together, and the direct
  plan must have done at least as well. 1,713 of 1,760 are matched, and the rest get no figure. Of the 47 left out, 22 have no regular plan under the same
  name (15 of them direct-only funds from Zerodha), 15 are too new, 7 are mislabelled plans and 3 have two candidates that can't be told apart.
- **Fair to advisers:** the page says what the commission pays for, and that it can be worth it. It never says to switch. New SIPs in the direct plan
  come first, because they sell nothing.
- **Exit load:** we expected to warn about it. Funds stopped charging it for this move in April 2025, so the page says so. Tax and the three-year ELSS lock remain.
- **A saved holding keeps the direct plan's code** and a mark for regular. Lists saved before stay direct plans, and a button puts a wrong one right.
- **Limits:** growth options only, since dividend options pay part of the return out. The gap is the whole difference in cost, most of it commission. The 10 and
  20-year figures are estimates at the goal planner's rates. Practice and goals still use direct plans only.

### 34. Insider trades come from the filings again, and a value that can't be right is estimated
- **Chosen:** since May 2026 NSE takes these disclosures as XBRL files at a new address, and its old one answers with nothing. We read the files. The old
  rows stay as they were, and the new ones use the same columns and words.
- **"Promoter and Director" counts as Promoters.** The old feed gave each person one role, and the new form lets a company tick both.
- **A value typed wrong** (in lakh, per share, a "1") is checked against the number of shares times that day's price, for trades on the market only.
  If a unit explains it, it is put right. If not, and the holdings before and after confirm the number of shares, shares times price stands in. Otherwise it is left blank.
  `value_filed` keeps what the company typed and `value_check` says what was done.
- **Other options:** leaving out every such trade, which would show a large sale as nothing, or keeping the typed figure, which is what the old rows do.
- **A revision** names no original we can look up, so it replaces the earlier filing by the same people that agrees on at least five of nine figures. The
  same form sent twice counts once.
- **So it can't go quiet again:** the nightly checks fail when the newest insider trade is over 10 days old. Since 2019 the longest gap was 4 days.
- **Undo:** delete the days from 3 May 2026 in `clean/insider_trades` and take `ingest_insider` out of `run_insider`.

### 35. The score says what it can't do, right where it is shown
- **Chosen:** the stock page and the stocks list now say that the score describes the company's figures today, and that a test on past years couldn't show
  it tells you how a share will do. The score itself, its weights and its bands stay as they are.
- **Other options:** say nothing until the study can be done fairly (decision 31), which leaves "Strong" to be read as advice; take the score away, though
  it still sums up a company's figures fairly for someone learning to read them; or tune it until past results look good, which proves nothing.
- **Why:** people will act on this number with their own money. On companies still listed, Strong and Weak did about the same.
- **To revisit:** when results for the companies that left the exchange are in the lake and the same test has been run again.
- **Revisited on 25 December:** the test was run again with 260 of them (decision 31), by the same rules. It still couldn't show it, so the sentence stays word for word. "How it works" now has the new figures, and tests tie them to the
  report. A check added after the rules were fixed, without the 2,639 filings that decision 49 leaves out, changes nothing that matters.
- **Why the score isn't changed either:** higher scores went with slightly better returns (rank correlation 0.07 to 0.08). In a pair of companies the higher score did better 52 or 53 times in 100, which is no use to someone choosing ten.

### 36. The P/E comes from the company's own filings, and Yahoo's is the fallback
- **Chosen:** market value divided by the owners' profit over the last four quarters filed, when all four are there, in a row and under 200 days old.
  It is worked out when the API reads the stocks, from `data/earnings.json`. The score, sector medians, peers, screener, compare and themes use the same figure.
- **Why:** Yahoo's P/E agreed for 93% of companies, and was badly wrong for the rest: IndiGo at 55 times a profit when its last four quarters add up to a loss,
  or an EPS from before a bonus beside a price from after it (Choice International). About a third of the wrong ones match an older four quarters.
- **Filings aren't trusted blindly.** Where the two are more than 1.5 times apart, the filing's EPS, tax and share count must back its profit and our market value, with no demerger in
  the period. If they don't, no P/E is shown ("Sources disagree"): 31 companies, among them LIC, whose market value from Yahoo missed its 2026 bonus (put right in decision 37).
- **A gain from selling or separating a business** is left out where Yahoo leaves it out too: 8 companies. Hindustan Unilever would otherwise look a third cheaper.
- **A loss gives no P/E, and scores 0 for it.** The score's rules already said so, but Yahoo sends nothing for a loss, so it was skipped and the other measures filled the gap.
  A loss-maker can't score better than before. New-age companies aren't judged on P/E, so theirs stays out.
- **Other options:** correct only the clear errors, which leaves two kinds of P/E on one page; write it to Supabase, which the nightly Yahoo job would overwrite; or leave losses out
  of the score, which would have raised loss-makers that had a P/E.
- **What moved (22 December):** 486 of 2,633 P/Es by over 5%, or to none. 770 scores moved, 241 by 3 points or more, and 42 changed band. Five loss-makers have a score for the first time.
- **Limits:** a one-time write-down counts as a loss (Crompton). 415 companies keep Yahoo's figure. The file is refreshed weekly with the financials. Scores saved in Supabase
  still use Yahoo's P/E; only the API's are shown.
- **Undo:** delete `backend/data/earnings.json` and take `write_earnings` out of `financials.py`.

### 37. A market value that missed a split or bonus is put right from the filed share count
- **Chosen:** when Yahoo's market value is out by exactly what a recent split or bonus would do, and the share count in the company's filing shows it, the site uses price times filed shares.
  Three companies on 23 December: LIC (shown at half its value for seven months), Avro India (a tenth) and Le Merite Exports (a fifth).
- **Other options:** use filed shares for every company, which would bring in filings with capital in the wrong unit (Bajaj Finserv would be worth almost nothing); or wait for Yahoo.
- **Why so narrow:** 47 values differ from the filings by more than a third. Most are slips in the filings, and for the rest we can't tell which side is wrong, so they stay as they are.
- **Undo:** take `true_value` out of `stocksense/earnings.py`.

## 26 December 2026

### 83. Check a tip answers for shares on NSE's SME board, and says plainly that it has nothing on BSE
- **The problem:** tips in chat groups are often about very small companies, and for those the page said "we don't cover it", which helps nobody who is about to pay.
- **Chosen:** an SME share is found in a pasted message by symbol, by name or by how its name begins. Tapped, it gets what our own data can answer: that it is an SME share and what that means, its lot in rupees, a day's trading counted
  in lots, how far the price has moved, its worst fall, and NSE's watch lists. No score, no judging word, no page of its own.
- **On both boards is a question.** "Buy ARIHANT" could be Arihant Foundations or Arihant Academy, so the page asks. It doesn't ask when the word is the whole name or symbol of one of the 300 largest companies and only the beginning of the small one's.
  Tried with all 588 SME and 2,670 main-board companies: every SME share is found by its name and by its symbol (26 of those as a question), and 8 messages about main-board companies now ask first. None of the 167 sample messages reads differently.
- **The lot is NSE's own,** from a column of its daily price file we had never read. On 24 December every SME share's traded amount was a whole number of these lots.
- **Insolvency is only a mark on NSE's list** (3 SME shares). The announcements we collect are the main board's, so an SME company's own filings aren't in the lake, and the page says that it can't check more. The same goes for results and owners.
- **BSE only:** we have no data and say so. The page lists what to look at on BSE's own site, by the names used there, and shows a BSE number back without guessing the company.
- **SEBI decided on 22 December 2026** that single shares will trade and that market makers won't be required, from days it still has to name. The page says both. When the circulars come, change `SME_WORDS` in `lib/tipCheck.ts` and the lot question.
- **The file:** `backend/data/sme.json`, 256 kB for 587 shares, made in 15 seconds by `sme-export` in the evening run. With delayed prices on, its 30-day-old twin is served, with today's lots and lists. A share listed since then shows no price figures.
- **Put right on the way:** 24 SME shares had no name in `share_names.json` and now have the one in NSE's price file, which is cut short for long names; 4 rights entitlements were listed as shares and are gone.
- **Other options:** full pages for SME shares, which need results, owners and filings we don't collect; collecting BSE's data, a source we have no agreement on; the count of past rises for them, which is worked out for the main board only.
- **Limits:** a misspelt SME name isn't matched to the right one. The usual search still finds main-board companies only; the search box on this page finds both.
- **To revisit:** collect NSE's SME announcements (the same address with another index), and the insolvency and news answers can become real ones.
- **Undo:** revert the pull request. `sme_export` is one line in `jobs/engine_daily.py`, and nothing else reads its file.

### 81. The same data gives the same page: what comes first among equals, and how halves round
- **Why:** with no new data, about 1,900 values changed from one export to the next, because the lake returns ties in no fixed order. A page that changes with no reason costs trust, and hides the changes that have one.
- **Insider trades:** a page lists six. Of one day's trades the largest now come first; before, it was chance. In one run the page of VIP Industries left out the largest sale of the seven disclosed on 1 January 2026, ₹565 crore by a company of the Piramal family.
- **Money is added from the figures as they are written, and a half goes up.** IRB's dividends of the year are ₹0.185, shown as ₹0.18 or ₹0.19 by the order of the rows. It is now ₹0.19 (`stocksense/exact.py`).
- **Two dividends on one day** are the last dividend together: Nestlé India paid ₹5 and ₹2 on 10 July 2026, so ₹7.
- **A split and a bonus on one day** (Bosch): either can be the one that Yahoo's share count leaves out, so both are looked for. Before, it was the one that happened to come first.
- **Elsewhere:** filings of the same minute, the graver first; news under a past event, the most mentioned first and then those that name both sides; of two transcripts of one day, the fuller; of a buyer and a seller of the same shares, an alert tells of the seller; of a closed fund's plans that grew alike, the one with the longer record.
- **Other options:** sort by a meaningless key only, which is steady but still shows a small trade and leaves out a large one; list more trades, which makes a long page longer.
- **Limits:** where NSE lists one dividend twice in different words, it still counts twice, as it did in the yearly figures (Pioneer Embroideries, July 2022, may be one).
- **Undo:** each part is a commit of its own. `tests/test_steady_order.py` mixes the rows of every table and wants the same files.

### 84. The prospectus reader reads the words of every page, and works out the layout of one page in twenty
- **Why:** real prospectuses took 40 seconds to over a minute of processor time here, and Lenskart's 1,083 pages up to 195 seconds when the PC was busy. A small server would have refused them after 90, and nobody waits that long.
- **Where the time went:** not in opening the file or its fonts. pypdf reads every number of every line and drawing on a page (more than half of the time), then works out from the position of each piece of text where a word or a line ends (most of the rest).
- **Chosen:** `quick_pdf.py` first picks only the text out of each page's instructions, with one regular expression. Which letter a code stands for still comes from pypdf. That gives the page's letters in their order, without spaces. Each rule's pattern is
  asked of them without its spaces too, so a page it could match can't be missed. Only those pages, about one in twenty, are laid out by pypdf as before, and the rules read them. Whatever is unusual on a page sends it the long way.
- **No page is skipped,** so the result's "checks of 577 pages" stays true. The site only says "a minute or two" where it said "a few minutes".
- **Checked on every prospectus on the college PC:** the 498 that can be read, about 255,000 pages, gave the same findings, sentences and page numbers as the whole text
  saved earlier, and the quick letters were the same as that text on every page. 49 pages needed the long way because of something unusual. The other three files (a scan, two with a password) are refused with the same words. A test asks each pattern of its own sentence, broken over lines in different ways.
- **Speed, one at a time, middle of three, processor time:** Lenskart 139 seconds before and 14.5 now, RITES (678 pages) 57 and 6, Urban Company (577 pages) 45 and 8. Over all files the middle is 9.4 and the longest
  about 30, with nine read side by side. Memory is no higher: 236 MB before and 208 now for Lenskart, 97 and 90 for RITES. Hostile files took no more memory than before.
- **The limits stay:** 90 seconds, 25 for a page, 400 MB, a process of its own. The early "this can't be done in time" now judges each of the two rounds by itself and counts the three slowest pages once, because a cover full of drawings made a good file look
  hopeless. At a speed at which each of the real files would just take 85 seconds, none is refused. The quick round has bounds of its own for what a hostile page can make it hold.
- **One page with very many drawings no longer spoils a file.** The pypdf a new container takes refuses such a page, and with it all of CDSL's prospectus. The page, its cover, holds one word that no rule looks for, and is now passed.
- **Other options:** only the chapters named in the table of contents: a rule may match anywhere, so findings would be lost. Stopping early: the same. pypdf has no setting that leaves out drawings or positions. pypdfium2 (BSD and Apache licences) wasn't tried: it is a
  compiled reader of several MB to keep safe beside pypdf, and it places spaces by its own rules, so quotes and findings would change. PyMuPDF's licence (AGPL) doesn't suit us. Reading pages side by side gains nothing on a server with one processor.
- **Limits:** it leans on one inner function of pypdf, for the letters of a font. If a new version moves it, every page goes the long way, slower but right, and a test fails. The nightly job still lays out every page, because other studies use the whole text.
- **Undo:** `scan_pdf` without `may_matter` lays out every page again. Nothing was added to the container.

### 85. The emergency fund shows its first mark, one month of expenses, and a small one-time amount holds some shares
- **The problem:** ₹1,000 a month against ₹20,000 of expenses puts ₹500 a month in the emergency fund. All six months take about 40 years at that amount, and that was the only date on the page.
- **Chosen:** one month of expenses is the first mark, shown as the next thing to reach: when it is reached at this amount, what it covers (a late salary, a repair, a doctor's bill, without a card), and that the fund goes on to six. In the example it is 3 years 8 months, or 1 year 9 months if all ₹1,000 goes there first.
  It is on Money to invest, on an emergency goal, planned or followed, and in "What to do first". Both dates count rising prices.
- **A slow fund says what a yearly raise does:** 10% more each year brings the 40 years to about 15. Shown when the fund takes over five years or never fills.
- **The split doesn't change at the mark.** Rules weighed, for ₹1,000 a month and ₹20,000 of expenses (six cases in `docs/ui/one-split.md`):

  | rule | first mark | all six months | invested after 3 years | bad months of the first 60 covered by the fund, and with what is invested |
  |---|---|---|---|---|
  | Half to the fund until it is full (kept) | 3 years 8 months | 40 years | ₹18,000 | 17, 38 |
  | All to the fund until one month, then half | 1 year 9 months | 33 years | ₹7,500 | 40, 40 |
  | Half until one month, then a quarter | 3 years 8 months | never | ₹18,000 | 17, 38 |
  | All to the fund until it is full | 1 year 9 months | 14 years | ₹0 | 40, 40 |

  - **All until one month** gets there twice as fast, but nobody with a small amount would invest anything for the first year or two, which is the part that discourages. What is invested can be sold in a bad month too, even after shares fall by a third, so it covers 2 months more of 60, not 23. The page gives that date, so whoever prefers it can choose it.
  - **A quarter after one month** would say that one month is nearly enough, and the full fund then never fills.
- **One-time amounts follow decision 79.** That decision went by the least for a one-time purchase, which is the figure our data has: of 16 NIFTY 50 index funds that pass, 3 take ₹100 and 6 take ₹500; of 10 Banking and PSU funds, 1 takes ₹10 and 2 take ₹500. So ₹1,000 once for 7 years is ₹500 in shares and ₹500 in bonds. It was all bonds.
  - Under ₹1,000 no fund that holds both can be bought at once, so a long plan of ₹900 is two funds, not one that takes no such amount.
  - Over ₹100 to ₹4,000 once, 4 to 25 years and three risk choices (2,640 cases), those with nothing in shares fall from 626 to 77, and the distance from the aim from 15.2 points to 7.3. None is over the limit.
- **What stays:** costly debt first; nothing in shares for money needed within three years; shares rounded down; the same split on every page, because all of them ask `splitMoney`.
- **Changes without being asked:** a goal made since decision 68 whose money is there already, under ₹4,000 or so, shows the new split. A goal from before keeps its own and is offered this one.
- **Limits:** under ₹1,000 a month all of it still goes to the fund until it is full, because half is too little for most liquid funds. The bad months are worked out at our planning rates, not from history. Selling in a fall makes the loss real. "What it covers" is a judgement: one month won't pay for every repair or bill.
- **Evidence:** `node frontend/scripts/first-month.mjs`; 240,000 random cases in `frontend/lib/split.test.ts`, half of them one-time, and 20,000 in `frontend/lib/firstMark.test.ts`.
- **Undo:** `components/next/pages/plan/FirstMark.tsx` and its three uses; `SMALL_PART.once` back to 1,000. Nothing new is saved in the browser.

### 74. Strong, fair and weak go by lines with a meaning, and by a kind of business's own ten years where there is none
- **What was wrong:** the cut-offs came with the first sample interface, without a source. The range called 81% of companies weak on return on equity, and the word beside it followed another rule, so a card could contradict itself.
- **Chosen:** the word is always the range read out. Return on equity, growth, debt and promoter holding have one pair of lines with a plain meaning (a bank deposit, rising prices, owing more than the owners have, a blocking share). Margin and P/E have lines for each kind of business, from 2017 to 2026,
  with limits: under 2% margin, or a P/E over 50, is always weak. NBFCs and utilities have their own debt lines; a bank's debt isn't judged. Each number says what it is compared with, and when it is right beside a line.
- **What moves:** scores rise by 4 on average (−3 to +12) in nearly the same order. 449 of 2,513 overall words change, almost all upwards: Strong goes from 15% to 26% of companies.
- **Other options:** every number by its kind's history, which calls loss-makers fair and companies with little debt weak; only today's peers, where a quarter are always strong and a word can change because others did. Tables in `docs/cutoffs-2026-12.md`.
- **Not better:** words change about as often from quarter to quarter as before.
- **Limits:** the lines are judgements. No share return was looked at, and nothing says the new score foretells one better than the old, which didn't (decision 31).
- **Worth the owner's look:** the overall words still begin at 65 and 45. One company in four is now Strong.
- **To undo:** `CUTOFFS = "curves"` in `backend/stocksense/scoring.py` and a `rescore`. The new sentences then disappear, but `/how-it-works` and `/learn` describe the new lines and would need their old text.

## 25 December 2026

### 72. Each of the six numbers has a page of its own, with what is usual from our own data and not from our fixed cut-offs
- **What was wrong:** all six shared `/learn`, whose served page held four words: "Loading the page …". Nobody who searches "what is a good PE ratio" could land on an answer.
- **Chosen:** `/learn/pe-ratio` and five more. Each says what the number is, works a sum with a made-up company, shows what is usual in the whole market and in each kind of business with ten companies or more, gives three or four cases where it misleads, and names what to read beside it. The server writes the words.
- **"Usual" is the middle half of our companies,** with how many there are, the date of most accounts, the day we read them, and how many figures companies filed themselves. The page says that usual isn't the same as good.
- **The P/E's figures aren't in the served page.** A P/E holds a price, so by decision 58 the browser asks for it, and by decision 47 it says which day's prices it is from. With the 30-day switch on, the API works it out from the old prices. The served page says why the figures are missing. The other five come from filings and don't move with prices; a test holds that.
- **Our fixed cut-offs aren't on these pages, because they look wrong beside the data.** Share of companies they call strong and weak, on 25 December:

  | Number | Strong | Weak | Where it goes wrong |
  |---|---|---|---|
  | Return on equity | 5% | 81% | No bank is strong; 95% of banks and NBFCs are weak |
  | Net profit margin | 10% | 78% | 80% of IT and 92% of car companies are weak, 70% of NBFCs strong |
  | Revenue growth | 9% | 77% | No bank is strong, 95% are weak |
  | P/E | 45% | 31% | 84% of defence companies are weak, 85% of banks strong |
  | Debt to equity | 88% | 4% | It hardly tells companies apart |
  | Promoter holding | 56% | 9% | |

  They are 30% of a score. **Needs the owner:** changing them moves every company's score, so they are as they were, there and on `/learn`. Settled by decision 74.
- **When the API is down,** the server uses the last answer it had, up to a month old, with its date. If it has none, the page goes out without figures and is kept for a minute, not six hours.
- **Links lead there** from the score's explanations on a company's page, the notes on what a figure measures, two lessons and the search. `/learn?sector=it#roe` works as before.
- **Other options:** sections on one long page, which gives a search engine one title for six questions; a "good" range of our own, which would be a tip without a source; the P/E's figures in the page with a date, which would stay in search results and caches after the 30-day rule says they must not be there.
- **Limits:** "usual" is of companies on NSE that we follow, and each counts once, whatever its size. The part from Yahoo is stated, not left out. The pages are in English; the Hindi lessons don't link to them. The cases that name a company (IndiGo, Hindustan Unilever, HDFC Bank) carry their date and don't renew themselves.
- **Undo:** remove `frontend/app/learn/[metric]`, its lines in `sitemap.ts`, and the links to `metricHref`.

### 38. Old price histories are put right by rule, not company by company
- **Chosen:** three rules, after a scan of every overnight move of more than 35% since 2010. The exchange's short forms ("Fv Splt Frm Rs 10 To Rs 2", "Int Div-Rs.3/-") are read.
  When a demerger day opens more than 25% away from where it closes, the close is used, because the first trade was still at the old price. Fund units that drop to about a tenth,
  fiftieth or hundredth overnight are taken as split.
- **What moved:** 46 price histories (22 shares and 24 fund-unit splits) and 262 dividends. Adani Enterprises no longer shows an 82% fall in June 2015, nor Indo Count one of 81% in
  November 2016. Genesys's ₹125 dividend of 2019 is the 1¼ paise it was filed as.
- **Other options:** fix only the three companies already known, which leaves the same faults in the others; or treat every large drop as an adjustment, which would hide real crashes
  such as GTL, Core Education and Infibeam's 70% in a day.
- **Limits:** on a demerger day the share's own move can't be told from the step down, so that day counts as no change. Large special dividends still show as a fall in price. (Marked on the chart since decision 49.)
- **Undo:** the rules are in `spell_out` (`sources/nse_corporate.py`), `observed_ratios` and `infer_splits` (`eod.py`); then run `ingest-corporate-actions`.

### 39. Shares under NSE's extra watch are marked everywhere, and never suggested
- **Chosen:** a notice near the top of a share's page and in "Check a tip", a small tag on lists and in the search, a warning before a practice order, and a filter
  to leave such shares out. It says what changes for a buyer or seller first, and NSE's name and stage last.
- **Never suggested:** "Fits my profile" and the picks in a plan leave them out at every stage, and say how many and which ones would have passed. Someone buying a first
  share shouldn't start with one they may not be able to sell.
- **Which lists:** GSM, ASM (long and short), ESM, NSE's lists for insolvency and lenders' agreements, series BE and BZ, suspended or weekly trading, and notices of a suspension or a move to the Z
  category that is still ahead. ESM was added because it holds the most small companies, about 100.
- **Not an accusation:** NSE says so itself for ASM and ESM. The page says what the exchange does, and that being listed doesn't mean the company did something wrong.
- **Stage 0 and the first short-term stage count too,** although they change little. The page says that they do.
- **Not knowing is never shown as "on no list".** Without a file from the last five days, nothing is marked and the pages that suggest companies say they couldn't check.
- **Other options:** NSE's list pages, which hold today only and need a browser session, so one file a day with every list was simpler; or marking only the strict stages, which would
  hide that a share is one step away.
- **How it is read, and its limits:** `docs/extra-watch-2026-12.md`.
- **Undo:** delete `backend/data/extra_watch.json`. Every notice, tag and filter then says nothing or that it couldn't check.

### 40. A plan shows the split it will have next week, and says why it holds no single companies
- **Chosen:** a goal exactly three, five or eight years away gets the split of the shorter side from the start, because it is on that side the day after money goes in.
  A five-year goal at balanced risk shows 35% in shares both before and after it is followed. It used to show 55%, then 35% the moment it was followed.
- **It follows** that a three-year plan holds no shares, which is what the page already said about money needed within three years.
- **The other half** (ended by decision 96)**:** Fits my profile sizes companies you pick yourself, while An amount puts all of ₹50,000 in funds. Both rules stay. Each page now says what the other does
  and why, instead of leaving two answers side by side.
- **Other options:** let a followed goal keep the larger share until it is well under five years, which holds more in shares as the date gets close; or have one page hide what the
  other says.
- **Limits:** the classic look keeps its old splits on its own pages. The same amount can still be planned on both pages; nothing adds them up.
- **Undo:** `startYears` in `frontend/lib/goals.ts`.

### 41. Insider buying is described by what followed it, with the catch in the same breath
- **Chosen:** a test on 18 dates since 2016, its rules fixed first (`ml/reports/insider-buying-2026-12.md`). After insiders bought, shares did about 7 points better over a year than
  others their size, and lost money just as often (45 in 100). The stock page says both. The site now looks back one year, the window that held up, and not two.
- **Other options:** keep "one of the clearer signals of confidence", which nothing supported; take the sentence out, which loses something true and worth learning; or give insider
  buying points in the score, which one study over nine mostly good years doesn't justify.
- **To revisit:** once a full market fall is in the period.
- **Undo:** `INSIDER_DAYS` and `insider_note` in `backend/stocksense/events.py`.

### 42. How a public StockSense would run: one small server behind a CDN, its data files from a GitHub release
- **Chosen:** (a) the evening's data files go up as one 8 MB zip on a GitHub release that is overwritten each day, and a deployed API fetches it when it changes (`backend/stocksense/published.py`).
  Free, no new account, no keys on the server, and the history of the code doesn't grow. It is built and switched off. (b) One API process with old data served while new data loads, and a CDN in front:
  nothing new to run. (c) Any website may read the API's answers in a browser, because a CDN keeps one copy for everybody and there is nothing private in them; uploads stay limited to our own site.
  (d) `/health` says `degraded` when a data file is older than it should be, so stale data is noticed by a monitor and not by a visitor.
- **Other options:** for (a), a data branch (the same cost, but every day's 40 MB stays in the repository until it is cleaned), Cloudflare R2 (free at this size, needs an account with a card), Supabase Storage
  (free at this size, but shares its 5 GB of monthly traffic and its outages with the database), or a new deploy every evening. For (b), Redis or several servers, not needed for a few thousand visitors a day.
- **To revisit:** when accounts open (answers would no longer be the same for everybody), or if a prospectus takes longer than 90 seconds on the chosen host.
- **Undo:** leave `STOCKSENSE_PUBLISH_DATA` and `STOCKSENSE_DATA_URL` empty; the rest is `backend/stocksense/api/edge.py`.

### 43. Margin, return on equity, growth and promoter holding come from filings too; debt stays Yahoo's
- **Chosen,** figure by figure, with the rules fixed before any score was looked at. The API applies them when it reads the stocks, as in decision 36. Supabase isn't written to.
  - **Promoter holding:** the shareholding pattern filed in the last 200 days, or nothing. Yahoo counts "insiders", another thing: 1,143 of 2,221 were over 5 points out.
    Without a promoter group the measure doesn't apply. Without a recent pattern (258 companies) it is left blank, not filled with Yahoo's.
  - **Net margin and return on equity:** the same four quarters of profit as the P/E. Where the two sources are far apart, the filings must back their own profit. If only the
    parent's own accounts can be used for a group, Yahoo's group figure stands, for the P/E as well. A margin of exactly 0 is Yahoo's blank: 25 of the 26 we could check weren't 0.
  - **Sales growth:** the last fiscal year against three years before, which is what Yahoo measures too (middle gap 0.04 points). The filed one is used unless it shows a fault: a quarter
    holding several quarters' sales, a business that left, or excise that moved. The trailing figure we had worked out covers other years, so it isn't used.
- **Debt to equity doesn't switch.** *(It does since decision 62: the leases are filed, in lines companies name themselves.)* The filed format has no line for lease debt: IndiGo pays ₹5,636 crore on leases in six months, and would show 0.46 instead of 17.4. Our filed figure also
  sets a group's borrowings against the owners' part of its equity (Godrej Industries 5.0; on all of it, 2.5, as Yahoo says). Yahoo's is right on both counts.
- **Where nothing recent is filed,** Yahoo's figure is the fallback if it measures the same thing. A lender's margin isn't the same thing, so it is left out (13 NBFCs).
  Banks' return on equity stays Yahoo's, because their results carry no balance sheet. When losses have used up the owners' money there is no return on equity (74 companies).
- **Coverage (2,633 companies on 25 December):** from filings now: promoters 2,375 (51 of them with no group), margin 2,102, return on equity 2,004, growth 1,023. Growth is low because
  685 companies' first results come after June 2022, 579 miss a quarter in one of the two years, 228 have no results on file, and 118 filings show a fault.
- **What moved:** by more than 1 point: promoters 1,804, margin 244, return on equity 228, growth 128. 1,872 scores moved: 649 by 3 or more, 32 by 10 or more, 810 up and 1,062 down.
  154 changed band, 66 up and 88 down. 11 companies are scored for the first time and 19 no longer are, because without Yahoo's
  insiders they have too few figures. Three of the 19 are worth over ₹2,700 crore (IGL Spirits, Grand Oak, Deccan Gold), the rest under ₹100 crore.
- **Checked by hand against the raw filings,** read separately from our own tables: FACT (90% government-owned; Yahoo says 0), Bosch (70.5%; 14), ICICI Bank (no promoters; 3.7), Greaves Cotton
  (return on equity 5.7; −1.0), Sammaan Capital (a loss; 0), BLAL (margin about −2; 108), Optiemus (growth 14.6; 814), Hindustan Unilever (margin 15.5 without the ice cream gain; 22.0). In
  the other two Yahoo was right and the rules keep it: Tega (the group lost money, the parent didn't) and Shree Cement (its June 2022 filing shows about ₹11,058 crore, beside quarters of ₹4,000: another company's, see decision 49).
- **One figure everywhere:** the Financials tab, comparisons and notes worked out their own growth, margin or debt, and now show the score's. The Score tab says where each figure comes from,
  or why there is none, so the "score still uses" sentence is gone.
- **Also fixed:** a share's rise over a year started from different closes on the chart and the trading page (116.3% and 118%). 1,984 of 2,220 companies disagreed; now 1 does.
- **Other options:** switch everything, which would hide lease debt; wait until every company has filings, when some never will; or fill promoter gaps with Yahoo's figure, which is wrong half the time.
- **Limits:** ownership after a change of control can be filed as public. For eight companies the margin card of the Financials tab still counts a one-off gain, and says so.
- **Undo:** delete `backend/data/promoters.json`, and take the call to `others.choose` out of `settle` in `stocksense/earnings.py`.

### 44. A plan's money belongs to one goal, its funds take the amount, and "small" means one thing
- **One sum, one goal.** Saving a plan from An amount always made a new goal, so rupees already in a followed goal were counted in both. Someone who has goals is now asked whether this
  money is for one of them. "Yes" saves nothing and opens that goal; "No, it's separate money" adds a goal as before. Nothing is chosen for them. An emergency fund the plan adds to is
  shown before and after. A Goals page with money in two goals says that each counts its own.
- **Not touched:** goals saved before. We can't tell whether two of them hold the same rupees, so the page says how to put it right instead of guessing.
- **A plan's monthly amount becomes the budget only when no other goal wants money.** It used to stand for all of them. What I own, Home and Practice add up no goals, so they needed nothing.
- **Other options:** add the plan to the goal by itself, which counts the money twice when it is already in there; or only a line saying that the two are separate, which is easy to miss.
- **Minimums:** AMFI's list has them for 1,732 of 1,753 funds, for a one-time purchase. A fund that asks for more than a part of the plan is left out and counted: "9 more funds pass the
  checks but ask for more than ₹3,700". ₹3,700 for bonds used to be offered a fund that starts at ₹15,000. On 25 December every kind had a fund that passes and takes ₹1,000, the smallest one-time part.
- **SIP minimums aren't in the data,** and are often lower. Monthly plans use the same rule, because those funds surely take the amount, and say so. When none fits, the one that asks for the least
  is shown with its minimum. A fund whose minimum isn't known stays in, marked.
- **A goal's monthly split** says when a part is under ₹500, too little for a fund of its own.
- **Size:** large from ₹1 lakh crore, mid-sized from ₹30,000 crore, small below that (`sizeOf` in `frontend/lib/screens.ts`, the API's `cap`). Fits my profile called everything under ₹1 lakh crore "smaller",
  so a company was mid-sized in one line and small in the heading above it. The heading now names the sizes in its list. "Very small", under ₹5,000 crore, stays as a part of small in the checklist.
- **Fund houses go by rank** (100th and 250th largest). On 25 December those were worth ₹1.12 lakh crore and ₹35,500 crore, close to our lines, and the lesson now gives both.
- **Limits:** the checklist and Compare still hold the same lines as numbers of their own, since tested files don't import each other. A test fails if the checklist's or a profile's move. The classic look
  keeps its fund picks and its "Large cap" labels.
- **Undo:** the question is in `SaveDialog` (`InvestPage.tsx`), the minimums in `picksFor` (`frontend/lib/funds.ts`).

### 45. A theme says how much of each company it really is, and what one of them could be of your money
- **The problem,** found by reading Defence as someone with ₹20,000 who heard it is "hot": the first of 40 companies was a textile maker with one order for winter suits. Nothing said that only 6 of the 40
  state how much of their sales is defence, or that ₹20,000 is too little for any of them.
- **How much is the theme:** four groups, from "half their sales or more" to "mainly in another industry", counted on the page and used for the order inside each size. Never guessed: 222 of 250 places say
  "not stated". A quoted order with one clear value is set beside a year of the company's sales, and is never called the theme's share.
- **Your own money:** no new rule. `inCompanies` (`lib/goals.ts`) says what a whole plan puts in companies, `sizing` and `RULES` (`lib/profile.ts`) split it and say who gets small ones. So ₹20,000 gets
  nothing, ₹5 lakh for over five years gets nothing in small companies at balanced risk, and at most about ₹15,000 (3%) in one for someone who'd add more in a fall. Fits my profile would put
  ₹10,000 of ₹20,000 in one company, because it sizes only money meant for shares; this page asks about all of it.
- **Side by side:** a table of facts that the reader sorts. It has no score, no total and no suggested order.
- **What went wrong before:** how many of the theme's small companies have halved in five years (22 of 31 in Defence), and what three years did to the least traded shares since 2011 (17 in 100 lost half or more; 9 in 100
  of the most traded). Traded value stands in for size, which the lake doesn't have for past dates.
- **Themes:** roads and highways added. Drones, space, nuclear power and ethanol were tried and left out, and the page says why.
- **Other options:** drop companies without a stated share, which would leave 28 places; estimate the share from orders, which would invent figures; a fixed limit such as 2% in one company, which would be a third
  sizing rule beside the two we have; or sort by score, which reads as a ranking.
- **Limits:** "close industry" is Yahoo's label and is broad for some themes, such as data centres. Annual report shares are "at least". Falls count only companies still listed, and the page says so.
- **Undo:** `partOf`, `moneyAnswer` and `fallWords` in `frontend/lib/themes.ts`; `sized_order` and `quiet_and_busy` in `backend/stocksense/themes.py`; `roads` in `THEMES`.

### 46. A fund is shown by all its past stretches, beside an average that counts the funds that closed
- **Three people tried the page first.** A newcomer found no word on what a fund is. Someone told to buy "Parag Parikh Flexi Cap Fund Direct Growth" searched for that and got nothing. Someone with a SIP had
  nowhere to ask whether it is doing well. All three saw a "typical" worst fall that was too mild.
- **Closed funds were missing, although the code said they counted.** AMFI leaves the plan blank once a scheme closes or merges, so asking for direct growth plans kept the survivors. A closed fund's
  direct growth plan is the one whose value grew most over the same dates. Tried on 1,621 open funds, where the answer is known, that is within 0.02 points a year for 1,618. It finds 205 closed funds.
- **What moved:** "beat similar funds" by 3 points or more for 135 of 1,107 funds. Of the planner's eleven lists, one swaps a fund (Banking and PSU) and two change order (mid and small cap).
- **The average fund:** money spread evenly over every fund of a kind, closed ones until they closed, from July 2018. Funds that closed earlier have no category on file, so an older average would
  be of survivors again. Index funds and funds of funds mix too much for one, so trackers are compared with others of the same index.
- **Worst falls are compared over the same weeks.** The middle small cap fund showed a 27% fall, because half of them opened after 2020. Those that were open fell 41%. A fund opened since says so beside its figure.
- **On a fund's page:** every past 1, 3, 5 or 7 years, all at once or monthly, with the worst start first; your own SIP beside the same payments in the average and in NIFTY 50 index funds; and what to settle
  before buying, with what we don't have (yearly cost, holdings, exit load, risk label, manager) and where it is published.
- **Side by side:** two or three funds over the dates they share. No winner, as in decision 18. How closely their values moved together stands in for holdings, and the page says so.
- **Other options:** the latest return beside the category's, which is one starting date's luck; the middle fund's return for every stretch, which leaves out any fund that closed inside it and can't follow a
  SIP; or guessing at holdings and costs.
- **Limits:** week-end values, so a fall inside a week isn't seen. Ten years hold two separate stretches of five and one deep crash, and the page says that. A merged fund's money goes to the average, not to the
  fund it joined. 22 closed funds whose plans can't be told apart stay out, and so do 101 closed schemes that share a
  name with an open fund: nearly all look like its old share classes, but a merged namesake would be missed. The classic look gets the corrected figures but none of the new parts.
- **Undo:** `load_closed` in `backend/stocksense/mf.py` and `mf_peers.py` for the figures; `funds/Held.tsx`, `Sides.tsx` and `BeforeYouBuy.tsx` for the page.

### 47. If prices must be 30 days old, one switch makes every figure stand on one evening
- **Why now:** SEBI's circular of 8 May 2026 lets price data be used for education only 30 days late. A lawyer will say whether it binds this site. `STOCKSENSE_DELAYED_PRICES=on` applies it the same day. It is off, and off changes nothing.
- **One day for everything:** the last session whose 15:30 close is 30 whole days old, so today minus 31. The engine runs its usual exports on a lake whose prices end there and writes them to `data/delayed/`.
  Prices, charts, market values, P/E, yields, scores, sector ranges and studies are then all of that evening.
- **It is done where data leaves, not where it is shown.** With the switch on the API has no way to the newer files, Supabase's prices or Yahoo's charts. If the old prices are missing, undated or too new, it shows none.
- **P/E is the value then over profit filed by then.** NSE gives no filing time for 1 row in 20. The time of the company's other filing for that quarter stands in, or 75 days after the quarter. Where only Yahoo has a P/E (429 of 2,626 companies, SBI Life
  and Bajaj Holdings among the largest), we can't tell which profits are in it, so none is shown. P/B is left out for the same reason.
- **Margin, return on equity, growth, debt and shareholding stay the newest filed.** They aren't prices, and a beginner should see the newest accounts. So a score mixes that day's P/E with today's accounts.
- **Prices are in today's shares.** A split since then is allowed for, as on any chart. The API says up to which day (`X-Prices-As-Of: 2026-11-23; shares=2026-12-24`), and a practice portfolio gets its split on the real date.
- **Practice fills at the delayed close and says so** in the form, the review and the receipt. The comparison with NIFTY 50 starts from the day of the price. A price from before a purchase can't set off its safety sale.
- **The API's header decides the words.** Pages say "on 23 Nov" where they said "today", and the badge says "Delayed prices", never open or closed. Both looks do it.
- **Answers from two days are never put together.** Seen on the way: after a change of the switch, a price kept by the browser stood under the other day's date. With it on, answers are kept for a minute at most, and one that
  names another day is asked for again. If the day has changed, the pages are drawn again.
- **Pages the server keeps hold nothing that moves with prices** (decision 58). They can be shown long after they were drawn, so the switch can't reach them. Their similar companies stood
  largest first, an order that comes from prices; it is the alphabet now, with the switch off too. A site built with the switch on also doesn't draw from API answers it kept before. A new page of this kind fails a test until it is checked.
- **Mutual fund NAVs aren't touched,** on the fund pages, their pictures or `/first-sip`. The circular speaks of securities' price data and names neither funds nor NAVs. Index funds follow the index to the day, so it is on the lawyer's list.
- **A test asks every route** with every newer price changed, and a second one builds two lakes that differ only after the cut-off. A route or file nobody has classified fails.
- **Other options:** a cut-off in each page or route, which one forgotten place defeats; keeping only a price history and working figures out in the API, which can't redo the studies; a second Supabase table, which leaves the first one readable.
- **Limits:** the number of shares is today's, so a value then is off for a company that issued many since. SENSEX has no source of ours and shows none. The export adds about 5 minutes to the evening run (decision 70; it was over 20). What it can't reach is in the launch checklist:
  headlines, NAVs, files already in this public repository, and Supabase's own tables. We don't claim it makes the site compliant.
- **Undo:** set the switch to `off`. To remove it: `stocksense/delayed.py`, `DelayedMarket` in `market.py` and `lib/pricesAsOf.ts`, and what uses them.

### 70. The exports are faster because they stopped doing the same work twice, not because they use more of the PC
- **Measured on 26 December,** old and new code side by side on the same lake, on a busy PC: results and profits from 12 minutes to 2½, the 30-day-old copy of everything from 23 minutes to 5, the other nine
  exports from 5 minutes to a little over 3. Memory at its highest is the same as before (1.2, 3.3 and 2.9 GB).
- **Where the time went:** tables were cut up company by company, 2,600 times, and some of it again for every quarter. Now each is gone through once. On the lake as it stood 30 days ago, every question opened all ten price
  tables, thousands of files each; now it opens only those it reads. A question that names a view gets every table that view is made of, so a newer price can't come in that way, and a test holds that.
- **No figure moved.** Every field of every file was compared: live, delayed, and as published without Yahoo. Where the lake gives rows in no fixed order (below), both were given the same order first.
  A made-up market with the awkward cases in it is kept as a test, with the figures the old code gave.
- **Other options:** several processes at once, on a PC that others use; or a cache of past answers, which is one more thing that can be out of date. Neither was needed.
- **Limits:** three things change from one run to the next with no new data, before this and after it. They are left for a change of their own, because putting them right does change what is shown: which insider trades of the same
  day come first on a company's page (and so which are listed), which of several equally covered news links stands under a past event, and a dividend total that ends on half a paisa (IRB, ₹0.18 or ₹0.19).
  Reading the balance sheets' XML and the announcements' JSON is as slow as before: about a minute, once a week.
- **Undo:** each export was made faster in a commit of its own and can be put back alone. `Lake.query` and `_LakeUpTo` in `lake.py` hold the part about the price tables.

### 49. Faults in filed figures are left out or told in words, and never adjusted quietly
- **Another company's results.** For June 2022 NSE's feed answers 86 requests (60 companies) with somebody else's figures. Shree Cement's says ₹11,058 crore of sales and an EPS of ₹3.01, where its profit
  and 3.6 crore shares make ₹224; Dhampur Sugar's and Dixon's are the same to the rupee. This corrects decision 43, which took it for several quarters in one. All 86 lack the paid-up capital and face
  value those companies give in every other filing, and that is the rule. The lake had flagged 47 of them.
- **More than one quarter in one.** 20 filings hold the year so far (Maruti, September 2017). Sales, costs and depreciation must all equal the year's earlier quarters plus one ordinary one, and fall back
  in the next quarter and in the same quarter a year away, so a season isn't mistaken for it (Dhanuka).
- **No total is built on either.** 23 yearly bars go, one each in 23 companies: 21 held another company's June 2022 (Dr Reddy's, Colgate, Jubilant FoodWorks), two a year so far. The bar's place stays empty and a line says why. That line now also explains gaps
  that were silent: a quarter never filed, or one the lake calls out of line. Growth moved to Yahoo's figure for 13 companies.
- **Exceptional items are said in words.** Filings name them, and three lines must add up before we say anything. When they come to a tenth or more of the profit before them, the Financials tab, the P/E, the
  margin and the return on equity say how much and what the profit was without them. 1,505 quarters in 847 companies, two in three of them costs; in 130 quarters the cost turned a profit into a loss. Crompton
  made ₹232 crore before tax in March 2026 and lost ₹484 crore after a ₹716 crore cost. The profit isn't changed: some companies have an "exceptional" cost every year.
- **Large dividends are marked, not adjusted for.** On the price chart a ring and a note show each dividend of 3% of the price or more: 261 in five years, in 137 companies. The note gives the change with and
  without the cash. TV Today paid ₹67 when the price was ₹308. The prices stay the ones people paid.
- **Number of shares.** Yahoo's market value now gives way when it is over a quarter out and two filings, the results and the shareholding pattern, agree on the number of shares. Five companies: MSP Steel
  ₹1,037 crore to 1,653, Uniphos Enterprises 1,409 to 705, and three under ₹35 crore. For Gujarat Themis and Radhika Jeweltech Yahoo was right and our count wrong: one typed its EPS as the face
  value, the other filed its number of shares as its capital. Both are now read correctly, and so are some twenty others.
- **Names and lost characters.** Insiders' names filed in capitals are made readable (1,331 of 3,681 shown before, none now). A "?" becomes "₹" only before an amount in crore, lakh or "/-", and "’"
  only before an s. "? 800 kV" stays as filed, because we can't know what it was.
- **What moved:** 27 scores: Uniphos by 12 (70 to 58), MSP Steel by 7, Arihant Capital by 5, the rest by 3 or less.
- **Other options:** guess the missing quarter, or take it from Yahoo; show profit without exceptional items, which lets a company decide what counts; draw a chart with dividends put back, whose prices
  nobody ever paid.
- **Limits:** the newest quarter can't be judged for "more than one quarter", and a few older slips are too small or too odd for the rule (Sejal Glass, December 2025). A real collapse can be called out of
  line: 108 of those lines are about June 2020, the lockdown quarter, so the line says we can't tell. Exceptional items are read from March 2025 on, until the lake is rebuilt. "Check a tip" and the comparison
  chart still count price alone; the chart says so.
- **Undo:** `backend/stocksense/filing_faults.py`, `exceptional.py`, `large` in `dividends.py`, `patterns` in `earnings.py` and `person_name` in `events.py`, each on its own; then export again.

### 50. A practice buy is looked back on in two halves, and a rise is never called a good decision
- **Tried first,** as someone with three lessons done and two practice buys six weeks old. The notes from decision 27 were there, but nothing asked for them for 90 days. A company bought "because it has been going
  up" and now 4.4% higher only said "Can't be checked", so the gain was the only lesson. No company was compared with the market. After a sale the reasons were never seen again.
- **Chosen:** *How you decided* reads only what was written and known when buying. *How it turned out* reads only prices, beside the same rupees in NIFTY 50 on the same days. A last part sets them side by side, and
  a test checks that the price can't change a word of the first half. It shows under a note after a week, after each sale, and for every past sale.
- **One lesson, or none:** the gap that matters most picks it. A tip leads to "Is it research, or a tip?", a rising price or a worried sale to "Common mistakes", an untrue reason to "Reading a company", over a
  quarter of the money to "How much to put in one stock", and no reason or no plan for selling to "When to sell".
- **Sooner and optional:** the first reading is asked for after a month, then every three. "What would make you sell?" is asked in the open once a reason is chosen. Nothing blocks an order.
- **Written later is said to be later.** Reasons added after buying don't count as how someone decided, and neither does a plan for selling added afterwards.
- **No push to trade:** the habit "Finish a trade", which asked for a sale, gave way to "Know your reasons" in the new look. "Next: hold a second company" is gone from the end of an order, and the lessons on size, mistakes and tax
  can be tried without placing one.
- **Other options:** a score or a badge for good decisions, which rewards trading more; asking "would you do it again?", which people answer from the price; showing the price since a sale, which teaches regret more than judgement; or a
  new lesson, when a paragraph in "Common mistakes" and one in "Reading a company" cover it.
- **Limits:** we can only judge reasons that a figure speaks to; for the person's own words the page asks instead. The size is of the starting money, not of the portfolio on that day. Dividends are left out on both sides. A
  portfolio that has dropped its oldest trades (over 500) can't be compared. Funds have no notes. What I own shows the note without the look back, because it doesn't know the days someone bought.
- **Undo:** take `LookBack` out of `PaperTradingPage.tsx` and `OrderSheet.tsx`. `sellAt` and `stood` are optional in saved data, and nothing else reads them.

### 51. A followed goal is looked after for years: a yearly look, new money before selling, and calm after a fall
- **What was wrong,** using it as someone with a house in five years and a retirement in 25, who comes back later:
  - Two years on, after shares fell 25%, the house goal said all of it was now out of shares. It didn't say that about a third might still be there, or how to move it.
  - The retirement goal, 23 years away, met the same fall with "Behind the plan" and three ways to pay more.
  - "Aim for less" offered ₹21,49,000 to someone who had typed ₹20,00,000, without saying that the same home costs ₹22,47,000 by now. No way to close a gap could be taken, and none had its cost.
  - Where a goal leads was one number. In the last month, ₹1.3 lakh short was "On course". Nothing asked about a raise, or came back after a year.
- **Chosen:**
  - **A yearly look** with two questions, what it costs today and what they can put in a month. It shows the range that leads to. Leaving both as they are is a fine answer.
  - **A range everywhere,** from returns 2% a year lower up to the planning rates, set against the cost. The page says that a bad stretch can do worse.
  - **Each way to close a gap has its cost in rupees** and can be tried. An amount a month of one's own is kept.
  - **After a big fall,** a goal with years left is told that nothing has to be done today. One near its step out of shares is shown the real choice: move in parts, move the date, or take the bet.
  - **Drift:** new money to the short side for as many months as it takes, up to a year. Selling comes after that, with the most it could cost in tax and exit load.
  - **Steps out of shares in parts:** the planner's own steps, days and mixes stay. New money goes to bonds for the year before; the rest moves in up to four parts, or three monthly ones once the step has passed.
- **The part in shares is asked for,** optional, with an update. Without it, the page goes by the plan around a step, and says so.
- **Changing a plan keeps its own risk** unless they switch to the profile's. It used to take the profile's without saying, which could move a five-year goal from 35% to 50% in shares.
- **Also fixed:** a plan changed on the day of an update asked for that day's payment twice, so "Put in more" and the changed plan gave different amounts.
- **Not changed, but worth a look:**
  - The low end is close to the high one for money in shares. Of 142 three-year SIPs in the NIFTY 50 since 2012, 30% returned under 9% a year, the low end's rate, before dividends of about 1.3%. A tenth were
    under 3.4%. Over ten years 1 in 58 was under 9%. The middle result was 12 to 13%, so 11% before fund costs isn't out of line.
  - A retirement goal is out of shares three years before the date, as if all of it were needed that day. The planner has no idea of spending a sum over 25 years.
- **Other options:** move the mix by selling each year, which costs tax for little; a sliding mix without steps, which changes every plan already saved; or a yearly rise built into the plan, which asks people to promise a raise.
- **Limits:** the most tax assumes that all of the goal's gain is in what is sold, because we don't know each purchase. Exit load is taken as the common 1% within a year. Neither is in the figures of the plan. The page can't remind anyone who
  doesn't open it.
- **Undo:** the sections are in `goals/Care.tsx` and `goals/YearlyLook.tsx`, their sums in `lib/goalMix.ts`. `shares` and `looked` in a saved goal are optional, and older code ignores them.

### 52. The site says how it works and what it couldn't show; its legal pages stay hidden until one setting says they are approved
- **How it works** (`/how-it-works`) opens with the least flattering fact: we tested whether the score tells how a share will do, and couldn't show it. Then what the score is made of, where each figure
  comes from and how old it can be, five tests with links to the studies, and what is missing. The dates our data runs to are read from `/health`; without the API the rest still works.
- **About** (`/about`) says what the site is for and that nobody can pay to be shown. How it makes money and who runs it are left as marked gaps, visible to anyone, because an invented or a quietly missing answer is worse.
- **Both are in the footer and the search,** not in a tab: they answer no question a beginner comes with, and the five destinations are full.
- **Terms, privacy policy and disclaimer are drafts.** They are written from the code, and each clause is a fact with the files it rests on, a term we suggest, or a gap. `docs/legal-review.md` is that list for the lawyer.
- **One setting,** `NEXT_PUBLIC_LEGAL=approved`, puts them in the footer and the sitemap. Without it a public build answers "not found", and the words aren't in anything it sends. With it, the build stops while a gap is left.
- **Tests hold the words to the code:** weights and limits are read from the backend, and a new stored name, request, outside host or browser package fails a test until the privacy draft mentions it.
- **Put right on the way:** What I own said that nothing typed is sent to us, but prices are asked for by name. The menu promised "every listed stock", when we cover NSE's main board. The second course has eight lessons, not seven.
- **Other options:** public drafts with a "draft" banner, which people would still read as our terms; keeping them in a document only, where nobody sees how they read; asking the owner first, which stops the lawyer from starting.
- **Limits:** the tests can't tell whether a sentence is fair, only whether its facts moved. What the hosts log is unknown until they are chosen. The classic look shows the legal pages plainly but has no footer to link them from,
  and still says "every company listed on NSE" in places. The server's request log is switched off, because a request for prices names the shares someone owns.
- **Undo:** remove `SITE_PAGES` from `frontend/lib/nav.ts` and the two routes. The drafts vanish from public builds by leaving the setting out.

### 53. The stock page says what a company does only in its own filed words, and says so when it has none
- **What was missing:** the page had scores and figures, and nothing on what the company sells. That is the first thing to know before buying a share.
- **Chosen:** one sentence under the company's name, then a card, "How it earns its money": each part's share of a year's sales, exports, who buys, and up to two
  risks it names. Everything is a quote or a filed figure with its date and a link, at the right page for a report.
- **Who writes the words:** nobody here, and no language model. Rules pick sentences. A sales table shows only if it adds up, both in itself and to the sales in the accounts.
- **How much there is:** of 2,633 companies, 378 have the sentence, 850 a split of sales, and 1,309 name the one business they report. For 442 there is none of the three. Those pages say
  so and link to the annual report. Among the 500 largest, 200 have the sentence and 275 the split.
- **How right it is,** on 48 companies drawn by size and sector and read once, after the last rule change: of 11 sentences, 10 right and 1 clumsy; none of 29 sales
  tables looked wrong, and 13 checked against the raw filings all matched; of 16 single businesses, 1 junk name, since left out. Method and misses: `docs/business-2026-12.md`.
- **A parent doesn't speak for its group.** "The Company is in the business of mining services" is true of Adani Enterprises alone, not of the group with the airports.
  Such a sentence is dropped unless it covers every large part of the group's sales. Four that no rule catches are left out by hand.
- **Two risks at most.** Reports list dozens, mostly the same in every company. The card says that rules picked them and that there are more.
- **Other options:** a description by a language model, which reads better and can be wrong without anyone noticing; a data vendor's profile, which we can't check or link;
  or quotes for every company, which would bring back the wrong ones.
- **Limits:** a sentence can be dull or legal in tone. Annual reports cover 465 companies, so smaller ones mostly show just a business name. Some names are vague ("Finance") or have
  the company's own typing errors. Export shares are for the Indian company, without its businesses abroad.
- **Undo:** remove `BusinessLead` and `BusinessCard` from `StockPage.tsx`. The engine step is `business_export`.

### 54. A pasted tip is read by rules in the browser, never sent, and never called safe
- **Chosen:** "Check a tip" takes the whole message. It shows each claim and each push in the message's own words, with why it matters, and fills in the questions, which stay as the second way in.
- **The share is always confirmed by a tap,** even when only one fits. So pasting sends nothing, and choosing sends the symbol alone. Unclear and misspelt names give choices. It says so when a message names several companies,
  one on NSE's small-firm board, or one we can't find.
- **The text can't leave the page.** The list of names (`/stocks/names`, 2,633 companies, 611 earlier symbols, 592 small-firm shares) comes to the browser, the same for everybody. A test reads the source of the files that
  hold the text, and runs all samples with network, storage and console trapped.
- **Rules, not a language model:** they can be read and tested, cost nothing, and need no server.
- **They miss more than half of the signs in new wording,** and the page says so. Four sets of new messages, 90 in all, were counted before the rules were worked on with them: 13 of 28, 17 of 37, 14 of 34 and 11 of 26 signs, 55 of 125,
  with 4 wrong ones. Today 164 of the 167 samples are read wholly right, which only shows that the rules fit them. The samples are made up by us; real messages will differ.
- **A promise gets the same count as a target:** "double in a month" beside how often shares traded about as much did that. "5% daily" is worked out for a month. Without a figure or our counts there is none.
- **A registration number is never judged.** The page tells how to look it up. An option or a future gets SEBI's count of who lost money, because our figures are about shares.
- **Reporting:** 1930 and cybercrime.gov.in first, then Chakshu, SEBI's market intelligence site and SCORES, each opened on 25 December 2026.
- **Other options:** a model on our server, which would read more and see private messages; a small model in the browser, a download of hundreds of megabytes on a phone; choosing the share by ourselves when sure, which would send a
  symbol nobody asked us to send.
- **Limits:** pictures aren't read. Hindi and Hinglish are covered by common wordings only. A browser extension or a phone's keyboard can still see what is pasted. A test can't prove that no future browser feature sends it.
- **Undo:** remove `Paste`, `WhichShare` and `read` from `TipPage.tsx`; the form works without them. `share_names_export` in the daily job and `/stocks/names` can go too.

### 55. The IPO page counts what happened to every past IPO, losers first, and never says whether to apply
- **For whom:** someone with ₹15,000 and a message saying "40% listing gain, sure". The page had no answer to that message. Its advice before applying was four closed lines, and the first IPO it opened was often an SME one, which ₹15,000 can't buy.
- **The count comes first.** Of 582 main board IPOs on NSE since February 2016, 161 (28%) ended the first day below the issue price and 113 (19%) ended it 40% or more above. A card at the top says so. Below, each result is shown
  as what ₹15,000 became for the worst tenth, the middle and the best tenth, on the first day and after six months, one year and three years, beside the NIFTY 500 over the same dates.
- **Two buyers, kept apart:** one who got shares at the issue price, and one who bought at the first day's close. A year on, 163 of 448 of the first were below what they paid and 192 behind the index; of the second, 219 and 252. **SME issues** are
  counted separately, with ₹2 lakh.
- **Companies that left are in it.** NSE's list keeps them. We checked it against the daily files: of 833 shares that began trading on the SME board since 2016, 12 aren't in the list. The 41 that no longer trade stay at their last price, which flatters
  the result, and the page says so beside the figures.
- **How applying works** is open, with the issue's own amounts and dates: smallest application, cut-off price, the UPI request, the draw, money back, first trade.
- **The prospectus check is grouped under five questions** (who gets the money, profit, debts, court cases, accounts), each with the chapter to read. An unread prospectus shows the questions without answers. We say that we don't add up loans.
- **Grey market premium** is explained and not shown, because SEBI asked in November 2026 for it not to be published.
- **Put right on the way:** 9 of 86 "recent IPOs" were moves from the SME board or other lines of a listed company, and are gone. Recent SME listings had no price; they now have the exchange's close.
- **Other options:** the average alone (20% on the first day, which a few winners make); a score or forecast for an IPO, which our own test couldn't support (see How it works); showing the premium with a warning, which still spreads it.
- **Limits:** prices only, without dividends, costs or tax. IPOs only on BSE are missing, and 32 on NSE's list are left out as not new or traded elsewhere first. We hold no record of how many applicants got shares, so nobody's true average can be
  worked out. The chance beside the bids is the least it can be, not a forecast. NSE's splits feed misses SME companies, so the step finds those splits itself from the prices.
- **Undo:** remove `PastIpos`, `SureGain` and `Apply` from the IPO page and the `ipo_record` step from `jobs/engine_daily.py`.

### 56. A whole list comes in from a broker's file, read only in the browser; the check-up says each problem once, with what it costs
- **Bringing it in:** a CSV or Excel file from any broker, or a pasted table, on What I own. Columns are recognised by what they mean. ISIN first, then the NSE symbol, then the full name.
- **Nothing is guessed.** A name that is only close, an old ISIN, a fund without its plan, pledged shares and a missing price are asked about. What isn't found says why. All of it is shown before anything is saved.
- **Add or replace** is asked with nothing chosen beforehand, and so is what to do with holdings that are in both. Undo stays on the page until the list changes. Notes, cash and purchase dates survive where they still hold true.
- **Privacy:** the file is never sent. To match it, the browser fetches `/directory`, one list of every company and fund that is the same for everybody (95 KB compressed). Sending the file's symbols to be looked up would have been
  smaller, but would tell the server what someone owns before they decided to save it. Afterwards the page asks for prices by name, as it always has, and says so.
- **Excel without a package:** an .xlsx is a zip of XML, and browsers can unpack it. Our reader has limits on size, unpacked size, rows and columns, and takes a formula's saved result as text.
- **The check-up:** the most serious thing first, with what people usually do about it on the page itself. A sector that only repeats "two companies are 58%" is left to "All checks". New: shares under NSE's extra watch, funds that do the same
  job, and what leaving would cost in tax and exit load. It never says to buy or sell.
- **The limit is 100 holdings,** up from 50, because a broker's file can easily hold more than fifty.
- **Other options:** a reader for each broker, which breaks when one renames a column; reading the file on the server, which is easier to fix and worse for the person; the CAS statement, which has everything but is locked with a password that is often the PAN.
- **Limits:** brokers don't publish their columns, so the layouts come from public code that reads them and no real export has been tried. ETFs, bonds, gold bonds and shares only on BSE aren't covered, and are named as left out. The ISINs are as old
  as `backend/_nse_symbols_cache.json` at the last deploy. Exit loads aren't in our data, so we give SEBI's ceiling of 3% and point to the fund's page.
- **Undo:** remove the "Whole list" tab from `AddSheet.tsx` and `/directory` from the API. Saved holdings have the same shape as before; an older version keeps only the first 50.

### 69. Without Yahoo, a company's sector comes from its own filings, and stays open when they don't settle it
- **Why:** with decision 62's switch on, 1,623 companies were "Other", and every broker and holding company counted as a lender.
- **Chosen:** fixed words read in what the lake already holds: the form and business of the results, annual reports, prospectuses, NSE's old labels and the name. Each is worth points, a sector needs enough of them, and every answer keeps its evidence.
  A company is a lender only if it files as a finance company and loans are at least half of what it owns.
- **Result:** 1,959 of 2,633 companies have a sector (1,010 before), about 97% of them right by our own reading, even if every arguable one counts as wrong. All 41 banks and every insurer are right. **No score comes back:** the 644 lost ones lack figures, not a sector.
- **Only with the switch on.** Today's sectors stay as they are, and where Yahoo is shown to be wrong it is listed in [sectors-2026-12.md](sectors-2026-12.md), not changed.
- **Other options:** NSE's own classification, whose terms we haven't read; a language model, whose answers can't be traced to a rule; giving everyone the likeliest sector, which would mislabel lenders.
- **Limits:** 674 stay "Other", some large (Reliance, Larsen & Toubro). A company that changes its business is noticed with its next results.
- **Undo:** delete `backend/data/sectors.json`, take `sectors_export` out of the weekly run and run `financials-export`: the old rule applies again.

### 68. The same money gets the same split wherever it is asked for, in few funds, and small parts go to bonds
- **The problem:** Money to invest and A goal each had a rule of their own. ₹5,000 for 7 years was 56/44 in two funds on one and 56/34/10 on the other, with ₹500 for gold that no fund takes. Over 18 amounts, once and monthly, 1 to 30 years and three risk choices
  (3,240 cases) they differed in 1,226. Up to ₹7,500 once and ₹3,000 a month every case with shares in it differed by 5 points or more, 60 at worst. ₹1,000 a month went 100% into shares on one page.
- **Both old rules went over their own limit for shares:** Money to invest in 1,315 cases, by up to 45 points, because it folded a small part into the largest one; A goal in 686, by up to 10, from rounding. A goal also showed a part that no fund would take in 1,160.
- **Chosen:** one function, `splitMoney` in `frontend/lib/invest.ts`, for both pages, a followed goal and the first SIP.
  - Shares are never above the rule for those years and that risk, rounded down.
  - A part under what a fund asks for (₹1,000 once, ₹500 a month) goes to bonds, never into shares. Bonds take whatever is left. (Since decision 79 a monthly part in shares may be ₹100.)
  - When the aim is 70% or more in shares and the money can't be two funds, it goes into one Aggressive Hybrid fund, which by SEBI's rule keeps 65% to 80% in shares.
  - One index fund for shares until a second would hold ₹25,000, or ₹2,500 a month.
- **What it does to the bad case** (decision 57's figures, a bad first year, then a bad to a normal end):
  - ₹5,000 once, 7 years, balanced: −2.5% before on both pages, −2.1% now; ₹7,369 to ₹8,607 at the end against ₹7,380 to ₹8,636.
  - ₹1,000 a month, 10 years, balanced: −11.0% before on Money to invest, −5.2% now; ₹1,63,479 to ₹1,81,936 against ₹1,63,344 to ₹1,82,571.
  - ₹5,000 once, 15 years, aggressive: −7.8% and −11.0% before, −6.8% now; ₹14,183 to ₹19,121 against ₹14,258 to ₹19,468 and ₹14,307 to ₹20,126.
  - In none of the 3,240 cases is a bad first year worse than under the rule for those years.
- **What still differs, on purpose, and is said on the page:** Money to invest fills an emergency fund first; an emergency goal holds no shares; a followed goal is split by the years it has left, so it moves out of shares near its date.
- **Goals saved before** keep the split they were made with. They hear of the newer one only when a part of theirs is too small for a fund or 5% or more of the money would move, and change on a press, with Undo.
- **Other options:** each page keeps its rule and explains the difference, which leaves someone to choose between two answers; the small part goes to the largest one, which raised the risk of the smallest sums the most; small parts stay, which nobody can buy; small parts to bonds and nothing more, which leaves
  15-year plans of ₹5,000 with no shares, ending at ₹11,167 to ₹15,519; a Balanced Advantage fund as the one fund, whose part in shares can be anything; every kind of share fund from the first rupee, which is five funds for ₹5,000 a month.
- **Limits:** a small plan can hold less in shares than the aim (5 points or more in 426 of the 3,240 cases), and the page says so and from what amount it needn't. A goal's monthly amount is still worked out for the aim, so a very small SIP held in bonds can end 1% to 2% short. A fund's own minimum
  isn't in our data. The classic look keeps its old rules (decision 40).
- **With it, two mistakes about companies:**
  - **A symbol that no longer trades says what became of it.** TATAMOTORS showed an empty page. `backend/stocksense/old_symbols.py` works out each night what was renamed (NSE's list of changes), split (a demerger on NSE's list next to a new symbol) or merged (NSE's notice that trading stops). A company that came
    out of it is named only when a filing by a company in it says so by its full name; otherwise the page says we don't know. The page, search, the tip check and the bring-in of holdings lead there. A new name is followed at once. A split asks and a merger explains, because how many new shares someone got isn't in our data.
  - **A school isn't FMCG.** Yahoo's broad sectors were used as our labels. JARO and 20 other education companies and two supermarket chains were "FMCG", 19 makers and sellers of televisions, computers and instruments were "IT Services", and 38 packaging companies "Consumer Discretionary". The industry decides for these
    80 now. A score compares a company with its sector, so on 25 December’s figures 353 scores moved: 12 by 5 to 10 points, all among the 80, and the rest by less.
- **Evidence:** `docs/ui/one-split.md`, from `node frontend/scripts/split-grid.mjs`; `frontend/lib/split.test.ts` holds the rule over the grid.
- **Undo:** `splitMoney`; `split` in saved goals does no harm. `old_symbols_export` in the daily job and `became` in the API. The last eight lines of `_INDUSTRY_CODES` in `backend/stocksense/sectors.py`.

### 79. A small monthly amount holds some shares: a part of ₹100 may stand
- **The problem:** ₹500 a month for 7 years went into bonds alone, while lesson 7 says that shares suit long goals. Decision 68 let no part be under ₹500. Of 1,320 cases (₹100 to ₹2,000 a month, 4 to 25 years, three risk choices) 302 had nothing in shares.
  Someone who would sell in a fall had none up to ₹1,200 a month for 7 years, and up to ₹2,400 for 4.
- **What our data says:** of 16 NIFTY 50 index funds that pass the checks, 3 take ₹100 and 6 take ₹500. Of 10 Banking and PSU funds, 1 takes ₹10 and 2 take ₹500. No corporate bond fund and no aggressive hybrid fund takes less than ₹1,000. These are AMFI's figures for a one-time purchase; we don't have SIP minimums.
- **Chosen:** a monthly part in shares stands from ₹100, in one index fund. ₹500 for 7 years is ₹200 in shares and ₹300 in bonds. A bond part under ₹500 goes to a Banking and PSU fund, the kind where a fund that takes so little passes.
- **What stays from decision 68:** shares are rounded down and never above the limit for those years and that risk, so low risk gets no exception. Three years or less, none. The emergency fund and costly debt first. One fund that holds both where the aim is 70% or more. Gold from ₹500.
- **The result:** 40 cases still have nothing in shares, all of ₹400 a month or less. The distance from the aim falls from 15.1 points to 7.4 on average. ₹500 for 7 years, balanced: ₹49,933 to ₹54,637 before, ₹50,912 to ₹54,958 now. A bad first year goes from +4.5% to +0.1%, against −2.3% for the aim itself.
- **The page says it in one sentence:** what we'd aim for, what this holds, why, and from what amount it comes close.
- **Other options, over the same cases:**
  - One fund, the one nearest the aim: over the limit for shares in 262 cases, by up to 35 points, and by 30 for low risk.
  - The index fund now and bonds when the amount allows: over in 302, by up to 80.
  - One fund that holds both for everyone: over in 302, by up to 50. A Balanced Hybrid fund (40% to 60% in shares) would fit better, but there are five, the oldest is three years old and none has the history our checks ask for.
  - Shares one month and bonds the next: closer (6.0 points) and never over, but two SIPs that take turns are hard to set up and to follow.
- **Also put right:** with an emergency fund to fill, ₹1,050 a month invested nothing while ₹1,000 invested ₹500. From ₹1,000 a month on, at least ₹500 is invested.
- **Changes without being asked:** a goal made since decision 68 that needs under ₹2,500 a month shows the new split at once. A goal from before keeps its own and is offered this one.
- **Limits:** few funds take ₹100 or ₹200, and in bonds only one. If they stop passing, the page shows a fund with its minimum. Two small SIPs are more to look after than one. Rounding to ₹100 leaves ₹500 at 40% where the aim is 55%.
  A few rupees more can put up to ₹100 less in shares, from rounding. One-time amounts were left as before (until decision 85).
- **Evidence:** `docs/ui/one-split.md`, from `node frontend/scripts/small-amounts.mjs --funds`; 120,000 random cases in `frontend/lib/split.test.ts`.
- **Undo:** `SMALL_PART.monthly` in `frontend/lib/invest.ts` back to 500, with the tests of this decision.

### 57. The bad case comes from past stretches as long as the money is in, and a retirement goal says what it could pay
- **The problem:** every lower figure was the planning rate less 2 points a year, so 9% for shares over any time. Since October 2007, with dividends where known, 1 in 10 three-year SIPs in the NIFTY 50 returned under 3.7%, and
  the worst lost 15.3% a year. A year into a long goal the past stood under the plan's range 41% of the time, so an ordinary market could read as "Behind the plan".
- **Chosen:** a small table of points under the planning rate, by years in shares and the part in shares, from past SIPs in the planner's own mixes: what 1 in 10 did worse than. For shares alone it is 22 points for one year, 8.5 for three, 5.5
  for five and 3 from nine on. A plan that holds shares for two years and bonds for three is a two-year risk. One figure is used on goals, An amount, the yearly look, following, the front page and the classic look.
- **Fixed first, with one exception:** the rule was committed before any goal was looked at. Afterwards one point was added, that a longer stretch never loses less in all than a shorter one, because a plan that went as planned saw its bad case sink. It only makes the bad case worse.
- **Never milder than before,** and level past nine years, the longest time our 19 years hold twice. The page says how many separate stretches there are, and calls it a careful guess past nine years.
- **What moved:** little on the date, because plans leave shares before it (a seven-year balanced goal: ₹26,400 to ₹26,700 a month). Much on the way: a year in, the range is 8% wide, not 1%.
- **On course** is still inside the range, but payments that leave it over 5% under the path are behind however wide it is. A wider range would have hidden them.
- **Saved goals** load unchanged. A note, shown once, says what changed and gives the old and new figure of each goal it touches.
- **The planning rates stay:** the middle SIP made 13% in shares and 7.1% in bonds, and gold between 8.7% and 10.8%. Nothing is clearly against 11, 7 and 8.
- **Retirement:** each month's money is treated as a goal of its own, as far away as that month, with the rules we already have. ₹1.5 crore in today's money pays about ₹56,100 a month for 25 years, or ₹44,300 in a bad stretch, all in bonds; part in shares,
  ₹68,300 or ₹55,000. By the same rules about 55% could still be in shares on the date.
- **The plan still leaves shares before that date.** The page says so, and where someone could stop instead. Changing it would lower the monthly amount of every saved retirement goal and make the sum on the date less sure, on 15 years of evidence that hold barely one separate stretch.
- **Other options:** each plan replayed through every past month in the browser, which jumps about from one year to the next and has nothing for 20 years; made-up histories from shuffled months, which can't be called what happened; the worst case instead of 1 in 10, which is one date; a rule
  such as "4% a year", which comes from another country.
- **Limits:** one index stands for all share funds, and mid and small caps fall further. Before July 2018 the repo rate stands in for bond funds. In the first months the past went under the figure about 1 time in 5. Fund costs, tax and a pension aren't counted. The page of
  past SIPs starts in 2012 without dividends, so its figures differ.
- **Evidence:** `ml/reports/bad-case-2026-12.md`, from `python -m stocksense bad-case`.
- **Undo:** `BAD_POINTS` in `frontend/lib/goals.ts` (all 2s is the old rule), `goals/Spending.tsx` and `goals/BadChanged.tsx`. `toldBad` in saved goals does no harm.

### 71. A finished lesson comes back as one question, after longer and longer gaps
- **The problem:** a lesson ended with its quiz, and nothing brought it back. Weeks later, when someone has money to invest, the lesson is long gone.
- **Chosen:**
  - **When:** two days after a lesson is finished, then a week, three weeks and two months after each right answer, and then no more. A question missed comes back in two days, before the others, and its lesson starts over. The gaps are a choice, not a measurement of our readers.
  - **How much:** one question a lesson, five in a day at most, and a day off between rounds. Someone who finished all 17 lessons long ago gets five questions, not 17. When they finished was never saved, so those lessons count from the first visit.
  - **What:** 51 new questions, three a lesson, each a small made-up case to work out. They use only what the lesson says. Each names a phrase of the paragraph that explains it, and links there. If the phrase goes, a test fails, so a changed lesson gets its questions read again.
  - **Where:** one plain card under the next step on Home, and one under the first course in the list, only on a day something is due. The questions are at `/course/recall`, without a tab, a search entry or a place in search engines. It ends with the same one next step as every other page.
  - **"Not now"** holds for a week, then three weeks, then two months if it is pressed again. So somebody who never wants it sees a card a few times a year, and needs no setting to turn it off.
  - **No score, streak, points or reminder.** An answer counts at once, so a round can be left halfway. "Not sure, show me" is there, because a lucky guess would send the question away for a week.
- **The right answer isn't given away:** a test keeps the three places even and stops the right one from standing out as the longest or the shortest. The first draft had it shortest in 38 of 51.
- **Days are Indian ones,** as elsewhere here, so travelling moves nothing. A date still to come means the device's clock was ahead when it was saved. It becomes today, or the lesson might not return for years.
- **Saved** under a key of its own, `stocksense.recall`. The course's own progress keeps its shape, so older progress loads as it was.
- **Other options:** the lesson's quiz again, which tests remembering the quiz; a date for each lesson inside the course's progress, which a tab running older code would drop; questions inside the next step, which would push the next step away; an exercise in the Exercises tab, which nobody would think to open on the right day.
- **Limits:** nobody has measured whether people remember more. The questions were written and checked by us, not tried on beginners. **Hindi readers don't get it:** the questions are only in English. In the classic look its address says it is in the new look.
- **To revisit:** Hindi questions, once the Hindi lessons have been read by somebody who speaks it.
- **Undo:** remove `RecallCard` from `HomePage.tsx` and `course/LessonList.tsx`, and `app/course/recall`. `stocksense.recall` in a browser does no harm.

### 66. The finished site is walked through in a real browser on every pull request, by what is written on the screen
- **What was wrong:** many branches are merged in a day, each checked by hand on the pages it touched. The unit tests can't see a button that does nothing, saved work that is lost, or a link to nowhere.
- **Chosen:** `npm run journeys` (`frontend/scripts/journeys.mjs`): 19 journeys with everything working, one of which loses its connection on the way, and 11 with the API stopped, in a headless Chrome at 375 px, side by side, in about two minutes. Each fails on a step that can't be done, a console error, a failed request, or
  a link to one of our own pages that doesn't answer 200. It is a job of its own in CI.
- **By role and name,** as Chrome gives them to a screen reader, never by class. So reordering a page breaks nothing, rewording a button does, and a control with no name can't be used here either. A press is a real one, at the control's place on the screen: it waits until the
  control is still, has its script, and isn't covered by something else. Nothing waits for a fixed time.
- **No new package.** It uses the driver the UI audit has (`scripts/browser.mjs`). Playwright would bring its own browsers and a second way of doing the same thing.
- **An API of its own** (`backend/tests/journeys_api.py`): the real one over `backend/data`, with made-up news, closes and an empty IPO list in place of what it asks other sites for. No secrets, no lake, no network, the same answer every time. It knows the 69 companies of the
  snapshot, which is also what the site falls back to when the database is down.
- **What it found and we fixed:** Home and the calendar linked to companies listed in the last days, which have no page yet (404); the API now says which ones it `known`s. The privacy policy said that what is saved can be deleted "on its page", which wasn't so for crash games, rehearsals,
  companies read, the tax slab and the last visit; Settings now has "Delete everything saved here". Two links in a row said "Start lesson 1" for different courses. A number's own page had an empty table when no kind of business has ten companies, as in the snapshot.
  Without a connection, pressing Search on a lesson replaced the lesson with "This page stopped working"; and when the connection came back just as someone pressed a link on the page that says it needs one, that page loaded again and took them back.
  Beside another fund, the list of names made a phone's page 515 px wide. Every journey now fails when a page is wider than the screen.
- **Other options:** Playwright; comparing pictures of pages, which fails on every intended change; running against the live API, whose figures change daily.
- **Limits:** one width, the new look only, Chrome only. It doesn't sign in. An error that shows only with all 2,684 companies isn't seen. Words from the daily data (a fund that passes the checks) are matched loosely, but a day when the snapshot loses Infosys would fail it.
- **Undo:** remove the `journeys` job from `.github/workflows/ci.yml`, the script in `package.json`, `frontend/scripts/journeys*` and `backend/tests/journeys_api.py`. The fixes stand on their own.

### 65. A cheap phone on a weak line is the measure, and every page has a weight limit
- **The problem:** many features were added in a few days and nobody had measured them. On an imitated cheap phone (processor 4 times slower, slow 4G) a main page brought 361 to 466 kB in 28 to 62 requests. Of that, the course's texts came with pages
  that only name a lesson, a 36 kB font came for the ₹ sign, the classic look's styles came with every page, and a link to Practice brought the seven questions' rules with it.
- **Chosen:**
  - **Light modules beside heavy ones.** What other pages need from a page's rules (its links, saved data, names, dates) has a file of its own, and the old file passes it on. Nothing was rewritten, so tests and callers stay as they were.
  - **What nobody sees at first loads after the page has opened:** a company's other tabs, the plan's sheets, a fund's calculators, Home's cards for someone with holdings or goals. They are fetched after 2.5 seconds, or at once when pressed.
  - **The ₹ sign has a 1 kB font file of its own,** cut from the same typeface. It looks the same.
  - **The API is asked before the scripts have run,** by a small script in the page's head that knows the first questions of five pages. The HTML stays the same for everyone and holds no price.
  - **A page left open in the background** no longer asks Home's and What I own's prices again and again. Practice still does, because its orders fill at the prices it sees.
  - **Limits** on scripts, styles, fonts and HTML for every page, about 6% above today (styles 20%). CI fails with the page, the figure and where to look. It needs no browser or API.
- **Left as it is:** links on screen are still fetched ahead, 31 to 61 kB a page. It comes last and makes the next page open at once, which is worth more on a slow line than the data. Links with a question in their address, and those in the footer, wait for a press.
- **Other options:** pages drawn by the server without React, which is a rewrite; Turbopack's own splitting of modules (`turbopackModuleFragments`), which broke the build; another typeface or the system's, which changes the look; limits on times, which fail at random on a busy computer.
- **Limits:** measured in Chrome made slow on a shared computer, not on a real ₹8,000 phone. About 140 kB of each page is React and Next. Practice (239 kB of scripts) and What I own (244 kB) are the heaviest now, and their order sheets and notes could load late too.
- **Undo:** remove `aheadScript` from `app/layout.tsx`, and `npm run sizes` from the CI file. The split files can stay.

### 64. The first course is also in Hindi, at addresses of its own, and stays out of public builds until somebody who speaks it has read it
- **Why:** most people in India who have never invested read Hindi more easily than English, and the lessons are the heart of the site.
- **Chosen:**
  - **The words:** the nine lessons of "Your first trade", their questions and reasons, and every line around them. Spoken Hindi in Devanagari. What an app shows (SIP, demat account, NAV, limit order) stays in English letters, with a short
    explanation the first time. `docs/hindi-glossary.md` fixes one word for each thing, and a test reads its "don't write" column.
  - **Addresses:** `/course/hi` and `/course/hi/buying`. A Hindi lesson can then be shared and found by itself, and a search engine wants a page per language. Under `/course`, whatever covers the course covers them too. They name each other (hreflang) once public.
  - **The choice** is two links, English and हिन्दी, over the list and over each lesson. It is remembered in the browser, and links from the rest of the site then go on to the Hindi page. Someone who first arrives at a Hindi address is taken to have chosen Hindi.
    A choice already made isn't changed by opening a link in the other language. It says that only these lessons are in Hindi.
  - **Progress is one:** it was always kept by lesson, so nothing saved had to change.
  - **Loaded only when wanted:** the server hands a page the words of its one lesson. No script in the browser holds the Hindi, and a test keeps it so.
  - **The typeface** is the one each device has for Devanagari (Noto on Android, Kohinoor on Apple, Nirmala on Windows), beside ours for Latin letters and figures. Slightly larger, with more room between lines. Nothing more to download.
- **It is a draft.** No native speaker has read it. `NEXT_PUBLIC_HINDI=checked` publishes it; without that a public build answers "not found", offers no choice and holds none of the text. In development it shows, marked as a draft. `docs/hindi-review.md` has both languages
  side by side for whoever checks it.
- **Tests hold it to the English:** the same parts, the same number of answers, the same right one, and the same figures in every paragraph, whether written "6" or "six". Each lesson keeps a hash of the English it was made from, so a change in English fails a test that says which
  Hindi to read again. A build with the switch on stops for the same reasons.
- **Other options:** a query (`?lang=hi`), which search engines fold into one page; the whole site in Hindi, which is far more text than one person can check; a machine translation in the browser, which nobody could correct; downloading Anek Devanagari, the sister of our typeface, which looks
  better beside it and costs a phone on a slow line another file; a "beta" label in public, when a wrong sentence about money or tax does harm with a label too.
- **Limits:** the tests can't tell whether a sentence means the same, or sounds right. The pages that "Try it" opens are in English. The picture of a shared Hindi lesson is the English one, because the image maker can't join Devanagari letters. In the classic look a Hindi address shows the English
  lesson. With Hindi chosen, an English address opened from outside shows English for a moment first.
- **To revisit:** the second course, once the first has been read and used.
- **Undo:** leave the switch out. To remove it: `app/course/hi`, `lib/courseHindi.ts`, and `LanguageChoice` in the list and the lesson. `stocksense.course.lang` in a browser does no harm.

### 63. One path with one next step, and a phone shows less at first
- **The problem:** each new page was good alone, but a student with ₹5,000 went past 377 choices and 77 phone screens from the landing page to the last step (now 226 and 55), met two "Start lesson 1" buttons, and was sent back to the start after the last lesson. Four walks were counted by a script before and after: `docs/ui/beginner-path.md`.
- **Chosen:**
  - **One path, asked for in one place.** `usePath()` gives Home, the landing page, the course and the last quiz the same next step. Five steps: learn, make a plan, practise, rehearse, shortlist. The profile is no longer its own step, because the plan asks the same things.
  - **What people rehearse follows their plan:** a fund, at `/first-sip`, for anyone with a goal or plan; a share order for the others. Either counts, and following a goal does too. The SIP rehearsal now takes money paid once, so a ₹5,000 plan starts with its own numbers.
  - **The landing page** has one button, to lesson 1, and four questions under it: money to invest, something to save for, a tip, shares already owned.
  - **Home** starts with the next step (after what changed, for someone who entered holdings), then what is theirs, then the market, folded on phones and not fetched until opened.
  - **Learn** has three tabs: Course, Exercises, Metrics. The four exercises share one tab, which fits a phone without scrolling sideways. A new exercise goes in that list.
  - **The tip check answers first** and shows the figures after. When the message asks for money or promises a return, the main button is the lesson on tips and not the company.
  - **A company's page:** a shorter chart on phones, a button to the seven questions, and the score said twice, not three times.
- **Folded, not removed.** Everything is where it was in search and by address, and wide screens show nearly all of it open. No figure changed. Saved data loads as before; a rehearsal finished earlier counts. The classic look keeps its steps.
- **Other options:** a guided mode that hides the rest of the site, which someone has to find and then leave; hiding pages until lessons are done, which locks out the person with a tip in hand; a separate beginner's Home, which makes two of everything.
- **Limits:** counted by a script, not watched with beginners. The list of hard words is ours. Money to invest and A goal still split the same money by different rules (put right in decision 68). What the server writes on a company's page is folded in part, but still in the HTML.
- **To revisit:** after five beginners have tried it (`docs/ui/ia.md`, the last section).
- **Undo:** `lib/journey.ts` and `components/next/path/usePath.ts` hold the steps, `lib/nav.ts` the tabs. `Fold` shows its content to everyone if its button is hidden and the rule in `app/next.css` is removed.

### 61. A first SIP is rehearsed with someone's own numbers, and the wrong choices are open
- **The problem:** the site took people as far as a kind of fund and a monthly amount, then left them in front of a fund app they had never seen.
- **Chosen:** `/first-sip`, in the order the real thing happens: KYC, where to buy, which of four look-alike names, date and mandate, which day's NAV, then the years after. Every answer can be picked, and says what follows from it only afterwards.
- **One fund, not the whole plan.** A goal's plan has several parts. The rehearsal takes the largest kind of fund in whatever most of the money goes into, because a first SIP is one fund.
- **A real fund's name and unit value,** the first that passes the checks everyone's plan uses, called an example. A made-up fund would hide the thing the step teaches: which words to look for in the name.
- **The cost of a regular plan is the fund's own,** measured from unit values. For funds without a measured pair it is the middle one of similar funds, and says so.
- **Kinds of places, no apps.** MF Central is the one name, as an example of a site for all fund houses.
- **An example exit load,** 1% within 12 months, because we hold none. It is labelled each time.
- **The bad first year** uses the figure from decision 57 for one year. Nothing new was counted.
- **Other options:** a longer lesson, which explains and doesn't ask; one more scene in `/first-order`, which would mix two different ways of buying; a checklist only, which nobody needs until they know why.
- **Limits:** rules differ between fund houses in pausing, dates and raising, so those are examples from two of them. Holidays are the share market's, and a bank holiday can move a date by a day. What couldn't be confirmed is listed in `docs/course-sources.md`.
- **Undo:** remove `sip` from `PATHS`, the tab in `lib/nav.ts`, and the four links to it. The saved rehearsal does no harm.

### 60. Reading a real company before its name: rounds drawn by a rule, and "you couldn't have seen it" said plainly
- **Chosen:** `/spot-the-trouble` shows a real company's filed figures as they stood on 30 June 2013, 2014 or 2015, without its name. The reader marks the lines that worry them, gets the arithmetic of six signs (a loss, thin interest cover, short of cash, falling
  sales, one-off profit, pledged shares), then the name, what happened with dates and sources, and what ₹10,000 became.
- **The rule came first.** Days, signs, lines and the draw were committed before any outcome was looked at. 13 rounds: 4 that ended in trouble with three signs or more, 3 with none, 3 that showed three or more and came through, 3 ordinary ones, each taken from the top of a fixed
  hash. No company was passed over. "Trouble" is an official event (a tribunal case, or removal by the exchange), never a price.
- **What the signs were worth,** over 1,645 readings of 784 companies: 120 were followed by trouble within five years (7 in 100). With three signs or more it was 50 of 212, with none 28 of 1,001. Five signs went with trouble. **One-off profit didn't** (17 of 211 against 103 of 1,434), and the page says so.
- **Not a forecast of prices.** On 30 June 2020 and 2021 the signs went with trouble again (13 of 171 with three or more, 1 of 890 with none), but the middle company did about as well with them (₹20,490) as without (₹21,610). The page says both.
- **Changed after the first look, and written down in the code:** 31 insolvency cases that were somebody else's or undone at once no longer count, and three removals the filings had missed do; the second look lost 2018 and 2019, where interest is missing from the filings. After the draw, Orbit
  Corporation's signs turned out to be read from the group's figures while its table showed the company alone, so a round's signs now come from its own table. The same 13 companies stayed.
- **Old prices are exempt from the 30-day switch** (decision 47): they stop in June 2020 at the latest, and a test holds them there.
- **In the site, not the API:** one file of 66 KB, so it works with the API down and needs no account. Marks are saved in the browser.
- **Other options:** picking well-known failures by hand, which flatters the lesson; only failures, which teaches that every bad year is the end; asking whether the price rose, which is a guessing game.
- **Limits:** quarterly results held no balance sheet or cash flow then, so debt shows only by its interest, and "cash left" is profit plus depreciation. The page says both. Banks and lenders are left out. The mix is ours, so trouble is far commoner here than in life; the page says that too.
  Gujarat NRE Coke's liquidation order is sourced from the insolvency board's list, because the filing's title doesn't name it. Four notices by NSE have no file to link to.
- **Undo:** remove `spot` from `frontend/lib/nav.ts` and `frontend/lib/seo.ts`, the route, and the three links (two lessons, the stock checklist). `stocksense.spot` in the browser does no harm.

### 58. Every company, fund, lesson and theme has an address of its own, with words the server writes and no price in them
- **What was wrong:** all companies shared `/analysis?s=…`. To a search engine or WhatsApp each was the same page, with the same title and picture and four words: "Loading the page …". An unknown symbol answered "all is well".
- **Chosen:**
  - **Addresses:** `/stocks/INFY`, `/funds/122639-parag-parikh-flexi-cap` (the number decides), `/course/buying`, `/themes/railways`. The older ones lead there with a permanent redirect. A fund's number without its name, or a symbol in small
    letters, shows the same page, which names its right address (canonical). Next sends the address of such a redirect twice, and some readers of links then get "not found". A tab stays in the query.
  - **What the server writes:** the name, and "in plain words": is it profitable, what does it owe, who owns it, does it pay a dividend, and what its score is made of. Fixed rules, each figure with its date. The interactive page
    is the one we had, and the words stay under it for everyone.
  - **No price, and nothing worked out from one,** in the HTML, titles or pictures: no P/E, market value, dividend yield or score. These pages are kept for 6 hours, where the switch of decision 47 couldn't reach them. A test holds it.
  - **Drawn when first asked for,** then kept for 6 hours. A build makes only the lessons and never asks the API.
  - **When the API is down** a kept page stays up; one that isn't kept answers 500, which nothing stores, and the browser tries by itself. "Not found" is said only when the API can list the other companies and this one isn't there.
  - **Only pages with something to say are offered to search engines:** 2,247 of 2,684 companies (four quarters of results, and still trading) and 1,177 of 1,753 funds (three years old). The rest open but ask not to be listed. The API's `/addresses` decides for the sitemaps.
  - **Structured data:** the trail (breadcrumbs) only. Google's course list wants a named teacher and at least three courses; we have two that nobody leads.
  - **A year carried by one quarter** (Vodafone Idea's ₹34,552 crore) is explained on the page and left out of the description and the picture, which are too short to explain it.
- **Other options:** drawing all 4,000 pages at build time, which calls the API thousands of times and ties a build to it; the whole page drawn by the server on each visit, which puts prices in the HTML and makes every visit wait for the API; `/stocks/infosys`, which
  breaks when a company changes its name; leaving the old addresses with a "canonical" hint, which keeps two of everything.
- **Limits:** the words are alike from one company to the next, and Google may list only some. A company listed today can answer "not found" for up to 6 hours if someone asked before. In the classic look the server's words are in the HTML and not on the page.
  Opening a company asks our server first, so on a slow line a thin bar shows at the top until it answers.
- **To revisit:** the words could say what a company does, once we have that; the index rule, after Search Console has a month of figures.
- **Undo:** remove `app/stocks`, `app/funds/[fund]`, `app/course/[lesson]` and `app/themes/[theme]`, turn `companyHref`, `fundHref`, `lessonHref` and `themeHref` back, and make `proxy.ts` redirect the other way for as long as links are out there.

### 62. Debt and market value come from filings too, and one setting leaves Yahoo out altogether
- **Why:** Yahoo's terms don't allow republishing, and it refuses requests without warning. A public site can't rest on it. What still did, field by field, is in [yahoo-figures-2026-12.md](yahoo-figures-2026-12.md).
- **Debt to equity:** loans and what is still owed on leases, over all of the equity, from the raw half-year balance sheets. This corrects decision 43: leases are there, in lines companies name themselves (IndiGo: 17.39, Yahoo 17.4).
  A sheet that contradicts itself is doubted: interest too high for the debt, rent on leases that aren't named, debt that vanished without being repaid. The filed figure is used when Yahoo's is near or the sheet raises no doubt.
  Of 2,135 companies with both, 2,055 are within 0.1. Where they are far apart and we use the filing, the raw filings bear it out. Where the shop and restaurant chains don't name their leases, Yahoo's stays.
- **Market value:** the exchange's close × filed shares, when two filings agree on the number, plus what was allotted since. Within 2% of Yahoo's for 2,026 of 2,129. A share issue without a number, a buyback, warrants or a
  listing since the quarter make the count open, and it isn't used.
- **Banks' return on equity:** from the capital and reserves on their own sheet. HDFC Bank is 14.0%, not Yahoo's 11.0%. Banks and insurers still have no debt to equity.
- **The rules came before the comparison, with exceptions we name:** loans in other lines, when equity counts as used up, how many years of rent a lease may be, and four reasons to call a share count open were settled after it. One rule for shares was dropped, because it was wrong half the time.
- **What moved:** of 2,510 companies scored before and after, 637 moved, 514 of them by one point; 84 by 3 or more, 21 by 10 or more, 34 to another band. 180 went up and 457 down. Most of the large moves are companies with hardly any debt,
  for which Yahoo has a blank: the filing's 0 earns the points the blank had cost. Six lose their score because losses have used up the equity, and three gain one. The largest were read by hand in the raw filings; the report lists them.
- **The switch,** `STOCKSENSE_NO_YAHOO`, off by default. With it on, the API empties every column Yahoo or Screener.in wrote before anything reads it, and fills what filings and the exchange give. It is done there and not at each
  figure, because one forgotten figure would defeat it. Price to book, dividend yield and the year's range have their own sources too, used only then: they aren't scored, and changing them now would gain nothing.
- **Per field, with the switch off,** Yahoo's still fills the gaps, and each figure says so. With it on, a gap stays blank and says why.
- **What it would cost:** 644 of 2,513 companies lose their score, 13 of the 117 worth over ₹1 lakh crore among them (ICICI Bank, LIC, Hindustan Unilever, Bajaj Finserv, Siemens). That is too much to switch on today, and enough to know what to mend first: a sector for every company, because without Yahoo's 1,623 are "Other".
- **With decision 47's switch** (prices 30 days old) it works together, and a test asks every route with both on: that one decides which day, this one whose figures. Both act where data leaves the API.
- **Also fixed:** the dividends of the last twelve months are counted in today's shares. Angel One's yield was shown as 7.2% after its 10-for-1 split; it is 1.7%.
  A company in plain words said "the debt figure is from Yahoo Finance" of every company. It now names the figures that are, and only those.
- **Other options:** NSE's daily file of market values, which would settle the share counts, but we haven't seen its terms or its content; filling gaps with our own estimates, which a beginner couldn't tell from filed figures; removing Yahoo without a switch, which would cost
  those scores today for a site that isn't public yet.
- **Limits:** balance sheets come twice a year, so debt can be eight months old. The bad cases of decision 57 use Yahoo's NIFTY 50 before February 2012, and themes were sorted with its names of industries: neither shows a figure of its own. Supabase's tables
  and the files already in this repository aren't covered by any switch.
- **Undo:** set the switch to `off`. For debt and market value, delete `sheets` and `counts` from `backend/data/earnings.json`: Yahoo's figures stand again.

### 59. The lessons work without a connection, no price is ever kept, and one setting switches it all off
- **Why:** most learners will be on a cheap Android phone with a patchy line. Without a connection the site showed the browser's own error page.
- **Chosen:**
  - **A service worker written by hand** (`frontend/offline/worker.js`, about 130 lines, no package). It keeps every lesson with its quiz, `/crash` and `/first-order`, reading from each page which files it needs, so there is
    no list to keep up. The first visit to one of those pages starts it; someone who only looks up a company isn't sent the lessons.
  - **The network first, and what is kept after 2 seconds or a failure.** Showing the kept copy first would be quicker, but would show an old version once after every update.
  - **No answer of the API is kept, but one:** the falls that `/crash` plays, which ended years ago and carry their dates. Every other page gives way to one that says it needs a connection, with ways to what works.
    When the phone knows it is offline, the site also stops reusing answers the browser holds by itself.
    With delayed prices on, every answer names their day; the kept one is not listened to, because it may be from an earlier day.
  - **The order rehearsal can start with a made-up company at ₹500,** named as such, because a real last price can't be had offline. A saved rehearsal now calls its price the "last price when you began".
  - **Each build is a new version** that throws the old copy away whole, so no old script outlives the switch for delayed prices (decision 47). A page left open loads itself again once nobody has used it for 10 minutes.
  - **The Hindi lessons** (decision 64) are kept too, but only in a build with `NEXT_PUBLIC_HINDI=checked`. Their new lines here are part of the same unread draft.
  - **The off switch** is `NEXT_PUBLIC_OFFLINE=off` and a new build (`docs/launch-checklist.md`, step 8).
  - **The home screen is offered under a finished lesson,** once the lessons really are on the device, and never again after a no. An iPhone gets the steps in words, and is told that the app there starts with its own progress.
    The icon opens the course, because that opens with or without a connection.
- **Checked** with a real Chrome, both servers gone (`frontend/scripts/offline-check.mjs`): offline, on a line that answers nothing, across an update, and with the off switch. Until a lesson can be read, on slow 4G with a slow
  processor: the first visit is often half a second slower with the worker (1.5 to 2.0 seconds; without it mostly 1.5 to 1.6), the second takes about 0.8 with it or without, and on a line that answers nothing 2.1 to 2.5. Without a connection it was never; now mostly 0.1 to 0.4.
- **Other options:** Serwist or Workbox, a package for what a page of code does; keeping prices with their date, which people would still read as today's; the browser's own install pop-up on arrival.
- **Limits:** 30 to 50 more requests on the first visit to a lesson, and about 25 after each update, which count towards the host's limit. An iPhone clears what a site keeps if it isn't opened for some weeks. Nobody can be reached by the off switch
  before their next visit with a connection. Not tried on a real phone. `/first-sip` and `/spot-the-trouble` came later and need a connection.
- **Undo:** set the off switch, leave it for some months, then remove the files.

### 76. A company is measured by the form it files on, and without Yahoo its filings fill what they soundly can
- **Why:** one old filing on the finance form gave 28 companies a lender's margin for good, and SG Finserve, which lends, was judged like a factory. And with decision 62's switch on, 633 companies lost their score for want of figures.
- **The form:** the kind of most of the last four quarters counts, not any filing ever. Whether a company lends is asked of its balance sheet where the sector and the filings disagree. This changes answers today: about 30 companies' figures and a point or so for 70 others.
- **The filling:** each filing also holds the half-year, nine months or year so far. They complete missing quarters, settle doubtful ones and give insurers' figures. 197 of the 633 have a score again, ICICI Bank, LIC and Hindustan Unilever among them.
  The parent's own results stand in for a group's only where the two are nearly the same, and never in one figure with them. Anything but the usual four quarters is said in the note under the figure.
- **Only with the switch on.** The new figures are parts of their own in `earnings.json` (`more_companies`, `more_counts`, `more_sheets`, `more_one_offs`), which nobody reads otherwise.
- **Checked:** 327 of 362 filled margins and returns agree with a second reader of the raw files, 43 of 44 growth figures and 31 of 32 debts, and all were compared with Yahoo's. The tables with every difference are in [yahoo-figures-2026-12.md](yahoo-figures-2026-12.md) and [sectors-2026-12.md](sectors-2026-12.md).
- **Growth may run to September** where a quarter of three years ago is missing. It answers a slightly different question, and is over 5 points from Yahoo's in three cases of ten. The note names the two years. Leaving it out would cost 510 companies the figure.
- **Other options:** last year's full year where this one is incomplete, which would show old figures as today's; the parent for every group, which is wrong for holding companies; Yahoo's figure with a note, which the switch exists to avoid.
- **Limits:** 436 stay without a score. 203 list only on BSE, whose results we don't fetch; 124 are too new. `financials-export` takes three to four minutes longer.
- **Undo:** the filling: delete the four `more_` parts from `backend/data/earnings.json`, and the call of `own_figures.export` in `financials.py`. The form: revert its commit, then run `ingest-results --build-only` and `financials-export`.

### 75. Before the launch: each visitor gets a fair share, and every page has one address
- **Why:** decision 73 left the counting of requests to Cloudflare. The API should look after itself too, and nobody should have to wait because of somebody else.
- **The prospectus reader.** Up to 12 files may arrive at once, still one from each connection, and two are read. A file must keep coming: 15 seconds without anything, or less than 32 KB a second on average after the
  first 20 seconds, and it is cut off with words that say so. A page that takes over 25 seconds, or a file that would clearly need more than twice the 90 seconds, is given up early: of eight real prospectuses the estimate
  was never more than 1.6 times the real time. Each connection has 270 seconds of reading, three of the longest files, and gets 18 back each minute. When a visitor leaves, the reading stops within a second. "Busy" comes at once, or after five seconds when the file is already here.
- **Requests.** One visitor may make 600 at once and 30 a second after that. We counted 2 to 17 for a page, 2 for a search and 4 for a company page our own server draws, so a class of 35 behind one address can open the heaviest page together.
  The address is the one of decision 73. A visitor's mark is forgotten when his share is whole again, and there are never more than 20,000. `/health` has no limit and is worked out every five seconds.
- **A key for our CDN** (`STOCKSENSE_EDGE_KEY`, off): with it, the API answers only what came through Cloudflare, except `/health`. The steps are in the launch checklist.
- **One address for each page.** `/stocks/infy`, or a fund's number with an old name or none, now leads to the one true address before anything is drawn, with the rest of the query kept. Until now such pages were drawn under each
  address, and only the canonical link named the right one. What doesn't exist shows the same "not found" as before, kept once for all. The site reads the API's `/addresses` every half hour for this; without it, pages are drawn as before and nothing is said to be missing.
- **Charts from Yahoo,** which are the one-day ones and those of the few shares our files don't chart: 60 questions at once and 1,800 an hour for everybody, 20 at once and 12 a minute for one visitor. All share one answer. Without a turn, the last chart is
  given, or an empty one that isn't kept. The site itself shows no one-day chart.
- **Other options:** a limiter in Redis, which is one more service to pay for and to fail; stopping the slowest upload when all places are taken, which would hit people on slow phones; a permanent redirect for funds, which browsers would keep after a fund gets an old name back (it is kept for an hour).
- **Limits:** the counts are kept in each process, so two workers allow twice as much. Many phones behind one address share one allowance. The redirects run on the site's server for each visit to these pages, which counts towards the host's free tier.
- **Checked:** 122 answers of main and this version are the same to the byte, headers included. On a local copy, five uploads that hardly moved kept main's reader busy; now another visitor's prospectus is read in under half a second. 900 made-up addresses stored no page.
- **Undo:** each part is a commit of its own. The limit and the key are settings, `proxy.ts` holds the redirects.

### 73. Before the launch: what a stranger, a crowd or a source that is down can do to the API
- **Why:** the API is about to be open to anyone. It was tried with 3,000 odd requests, broken and hostile PDFs, slow sources and damaged saves, on a local copy only. No odd request made it fail, and every answer stayed under a quarter of a second. What did need mending:
- **Whose upload it is.** One prospectus at a time from each connection. The address is now the one the proxies in front of us saw, read past their known ranges, and never one written into the request. Over IPv6 a whole /64 is one connection.
- **A slow source.** At most 16 of the 40 threads may wait for the first answer of NSE, Yahoo or Google News. The rest are told within a fifth of a second that it isn't there, so the other pages go on working.
- **An empty answer because something is down** is marked "don't keep". An answer that is empty for a good reason is kept as before.
- **The snapshot of 70 companies** stands in when the database hasn't answered since the start. The API then says that it can't tell whether another company exists (503), instead of "not found", which the site and search engines keep. What it does say is kept for a minute at most.
- **The prospectus reader:** a file waits on the disk until its turn. If memory runs out, Linux ends the reading and not the API. The log gets the kind of a failure and nothing from the file.
- **Packages:** the web server and the PDF reader have floors without known holes that matter here. `npm audit` finds nothing. pypdf 7, which a new container takes, puts some spaces elsewhere in quotes than the 6 on the college PC: of five prospectuses, the findings were the same
  in four, and in one the pages that mention legal proceedings were counted as 20 instead of 18.
- **The site:** a damaged practice portfolio starts fresh, like every other damaged save, where it used to stop the page. A stray `%` in a company's address is "not found".
- **Other options:** believing the host's own header for the visitor's address (Fly-Client-IP), which names Cloudflare once that is in front; a request limit inside the API, which Cloudflare's rule does before a request costs us anything.
- **Limits:** the ranges of Cloudflare are written into the `Dockerfile`. If it adds one, visitors through it count as one connection until the list is updated. A host that adds the app's own address needs `APP_ADDRESS` (launch checklist, step 6).
- **Checked:** 122 answers before and after are the same to the byte, with the same instructions for keeping them.
- **Undo:** each part is a commit of its own.

### 80. Someone who already owns shares gets a short path of their own, and a plan with funds only ends with the plan
- **The problem:** Home's path was written for a person who has never bought anything. Someone who holds four shares from a tip and is worried was sent to lesson 1. And whoever had a plan of funds only was told, as the last step, to shortlist stocks.
- **Chosen:**
  - **One quiet button in the next-step card, "I already own shares".** It gives five steps from pages that were there: list what you own, see what the checks say, check how much is in one company, know what to do when one is down (the lesson on selling), split the rest of the money.
    The same button then reads "Show the beginner's path", so one press takes it back.
  - **Without asking** for anyone with a real share on their list. Practice shares and funds don't count: a first index fund makes nobody a worried owner, and practice belongs to the usual path. Whoever goes back to the usual path keeps it.
  - **A step is done by what the browser holds.** Two had no trace, so the check-up notes that its checks, and the sheet on the biggest company, were on screen. With one or two holdings the step on one company asks for the rest of the list first, because the check-up judges nothing before that.
  - **At its end** it leads to the usual path's next step. The landing page, the course and the quizzes ask the same place, so they follow. After the lesson on selling, an owner goes on with their path and not to the next lesson.
  - **A plan with funds only** ends with "Follow your plan", done once the goal is followed. It is funds only when no goal's split shows a part in companies, the rule the goals page uses (`fundsOnly` in `lib/goals.ts`). Whoever watches a company keeps the step they had.
- **No more words on Home** for someone who presses nothing: the card says "0 of 5 done" without "Your next step" (the page's title says that), and the lines under the steps are shorter. On a phone the card is a line taller.
- **Kept as** `stocksense.owner`: the choice, only when it differs from what they would get anyway, and the two notes. It is on the privacy page's list, and starts with the name everything of ours starts with, so deleting everything saved takes it along.
- **Other options:** a question when Home first opens, which everybody would have to answer; a page of its own, which repeats the check-up; owners' steps mixed into the usual path, which makes it longer for everyone.
- **Limits:** no owner has tried it. "Read" means it was on the screen. The checks need the server, so without it the second and third step wait, and the others open.
- **Undo:** `lib/owner.ts`, `lib/ownerStore.ts` and what `usePath.ts` does with them; `follow` in `lib/journey.ts`. The saved entry does no harm.

### 82. Education gets no price rise of its own, and a plan in bonds answers "why not a fixed deposit?"
- **Fees, chosen:** goals for education keep the 6% a year of every other goal. Only the note beside the future cost is longer: official education costs rose about as fast as all prices, one college can be faster, so ask what it charged a few years ago.
- **Why:** MoSPI's consumer prices (2012 = 100, rural and urban together) stood at 196.0 for education and 198.0 for everything in December 2025, about 5.1% and 5.2% a year. To December 2019 education was ahead (155.7 against 150.4), and since then behind.
  In the new series (2024 = 100) education services rose 3.86% in the year to November 2026, higher education 2.04% and everything 6.17%. A higher figure for fees would have no official ground.
- **What the figures don't show:** they average what households pay at every kind of school and college, government ones included. They say nothing about one private college. MoSPI's household survey can't fill that: its 2025 round covers school education only and says it isn't comparable with 2017-18.
- **Deposits, chosen:** one closed line, "Why not a fixed deposit?", under the split on Money to invest and A goal (planned or followed) when more than half of the money is in bonds or cash. It compares what each is, whether it can fall, insurance, leaving early and tax,
  and says that a deposit is a fine choice for many. The words are in `lib/deposits.ts` only, and a test holds the tax line to `lib/tax.ts`.
- **No deposit rate is quoted**, and no bank named. The one rate shown is the plan's own 7% for bonds, called an estimate, with the advice to look up what your bank pays.
- **More than half** leaves out one short plan: three to five years for someone who would add more in a fall, which is half in shares.
- **Other options:** a deposit as a part of the split, which would need rates we don't have; a higher yearly rise for fees, for which no official source was found.
- **Left out, because no official text could be read:** the five-year lock-in of tax-saving deposits (the page says "ordinary deposits"), and in which year interest paid only at the end is taxed.
- **Undo:** two commits, one for each part.

### 78. A one-off gain stays in the figure, and out of the word and the score
- **The problem:** selling land or being let off a debt lifts a year's profit, so margin, return on equity and P/E looked strong. Vodafone Idea's margin read "strong" at 80%, and Alfred Herbert scored 96.
- **Chosen:** the filed figure stays. The word and the score go by the profit without the gain the company files as exceptional or as a business it left. The tax on it isn't filed, so both possible ends are tried: one word at both stands, two make it "unclear".
  A gain in another line is only ever "unclear", because the filing doesn't say whether it comes again. A sentence gives the amount and the quarter.
- **What changed:** 263 words and 150 scores at 230 companies; 31 have no score now. No score rises, and no other company changes. The tables are in [one-off-gains-2026-12.md](one-off-gains-2026-12.md).
- **A one-off cost changes nothing.** Companies choose what they call exceptional, and taking costs out would make one look better than what it earned. The text still says what the profit was before it.
- **Other options:** a guessed tax of 25%, which makes up a word where the filing leaves two; no word for every such figure, which hides what the filing settles; an average of three years, which changed 1,325 companies.
- **Filters and sorting** by P/E and return on equity go by what is left, so selling land doesn't put a company on top of a list.
- **Limits:** a tenth, twice and 35% are judgements. The filings' notes are in the data for only some companies, and scanned PDFs weren't opened.
- **Undo:** delete `one_offs` from `backend/data/earnings.json` and the call to `gains()` in `financials.py`; the limits of that are in the document.

### 77. What four beginners would trip over, and the small faults left on phones
- **How it was read:** a script and I went through the running site at 375px as a student with ₹500 a month, somebody with a tip from WhatsApp, a parent with ₹2 lakh for a fee in four years, and an owner of 12 shares who is down 15%. No real beginner took part.
- **An emergency fund that fills slowly.** The plan said "about 360 months", and the goal saved from it asked for more a month than the plan put in. Both now count rising prices: the plan says years, the goal gets the years in which the monthly amount fills it
  (`fundYears()` in `lib/goals.ts`), and past five years the plan asks whether the spending figure is only what you pay yourself. The split and "emergency fund first" are as before (decision 68).
- **A date that comes near.** The steps after a plan with shares, and after a goal, now say to move the shares part to bonds by the time three years are left. Before, only a followed goal said so.
- **Down 15%.** A holding 10% or more below its price says what that does and doesn't mean, warns about buying more only because it is cheaper, and links to the lesson on selling. It doesn't say what to do.
- **A tip's own price.** "Now at 480" is held against the last price, and a difference of 15% or more is said. "My friend works there" counts as inside news, but only when a share is spoken of.
- **One figure for pledged shares.** The pledge list and the shareholding filing can differ (19 of 1,418 companies by a point or more). The later of the two is used everywhere; the API leaves the older one out.
- **"Not found" pages in the classic look** were blank, and lost the dark theme in both looks: React redraws `<html>` there and the theme script doesn't run again. `lib/uiStore.ts` now sets both when the page wakes up.
- **The audit** also covers every lesson, metric page and "not found" page, and looks for blank pages in the classic look. A link on a line of its own takes the class `nx-alone`: 44px high on a phone.
- **Other options:** letting ₹500 a month reach an index fund on a long plan, which reopens decision 68 (done since, in decision 79); telling an owner who is down to hold or sell, which would be advice.
- **Limits:** 15% and 10% are judgements, not measured. Prices in a message are read by fixed patterns, so some are missed.
- **Undo:** each part is a commit of its own.

### 67. Three faults in filed data are put right at their source, and what can't be confirmed is marked, not guessed
- **Insolvency is read from the letter, not from NSE's short line.** Hundreds of these filings say nothing in that line but the category's name. The letters of the last three years (2,651) are now kept as text, and "in insolvency"
  needs one that names this company as the one in the process, or that its manager signs. 15 marks change on the site: ABAN, AGSTRA and ANKITMETAL are now "in insolvency", ANSALAPI no longer is (only some of its projects are),
  and GAYAPROJ's case has ended. "Stop" goes from 24 companies to 26. All were read, and all are on NSE's own list, which the rule doesn't use. The table is in [insolvency-2026-12.md](insolvency-2026-12.md).
- **Someone else's case is no red flag:** a filing about a subsidiary's or a customer's insolvency is filed under legal matters.
- **Splits and bonuses of the SME board** come from NSE's own list for that board, which we had never asked for. 195 adjustments are new, nearly all of them there: 161 splits and bonuses, 30 rights issues and 4 demergers. Falls that no price band allows drop from 142 to 1 in SME shares.
  The IPO record had guessed these bonuses from the size of the fall; NSE's list gives almost the same figures, so the guess is gone.
- **Rights issues at a premium** are worked out from the full price, face value included: VHL's earlier prices had been divided by 1.62 instead of 1.095.
- **A move nothing explains is marked.** Nine days are left on which a price moved further than NSE lets it, with no action, filing or price of the exchange's to explain it (Mask Investments, 28 October 2024; DTIL, 5 August 2021).
  The chart starts there and says why. Past moves, worst falls and the IPO record don't count across such a day.
- **The lockdown quarter counts when its own filing bears it out.** 222 quarters to June 2020 were left out as "out of line". 186 now stand, because three things hold in them that a slip breaks: depreciation as in the quarters
  around, EPS × the company's own shares = profit, and lines that add up. 84 companies get their year to March 2021 back, Maruti, IndiGo and PVR Inox among them. The other 36 stay out.
- **Decision 49's faults stay out:** the same 86 filings with another company's figures and the same 20 with more than one quarter. A 21st joins them, Sejal Glass's December 2025: the rule looked four rows back for the same quarter a year
  before, and one of Sejal's quarters is missing. It now looks by date.
- **With decision 47's switch** (prices 30 days old) a day marked after the cut-off is left out as well, so the older chart keeps its history.
- **Other options:** guess a missing split from the size of the fall, which would hide a real crash; show the old prices with a warning, which still leaves a wrong five-year return on the page; let every low quarter stand if it is
  consistent, which would bring back hundreds about which we know less than about the lockdown.
- **Limits:** hotels and cinemas were still shut in September 2020: those quarters stay out of line. A letter that is a scan (70) isn't read, and a company whose only proof is one shows less than it could. The charts cover the main
  board, so an SME share's corrected prices show only once it moves there. A bonus on NSE's list that the price doesn't clearly show counts as "likely" (Alcodis, 14 October 2024). The study of past scores wasn't run again.
- **Undo:** `insolvency_letters` (the table), `price_breaks` (the table), `BOARDS` in `sources/nse_corporate.py` and `lockdown` in `filing_faults.py` each work alone; then run the export again.
