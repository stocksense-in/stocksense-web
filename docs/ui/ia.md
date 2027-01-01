# Information architecture

## The idea

A beginner comes with a question, not a page name. The four we serve: **How do I start? What do I do with my money?
Is this company or fund any good? How am I doing?** Navigation should read like those questions.

## Five destinations, plus search

| Destination | Question | Opens | Second row (tabs under the title) |
|---|---|---|---|
| **Home** | What should I do next? | `/dashboard` | none |
| **Learn** | How does this work? | `/course` | Course · Exercises · Metrics |
| **Plan** | What do I do with my money? | `/invest` | My money · A goal · My profile |
| **Explore** | Is this any good? | `/screener` | Stocks · Funds · IPOs · Tip check · World news |
| **Portfolio** | How am I doing? | `/paper-trading` | Practice · What I own · Changes |

- **Desktop:** the five in the top bar, search in the middle, market status and a settings menu (theme, new or classic look) on the right.
  No drop-downs: the second row is always visible on the page, so nothing is hidden behind hover.
- **Phone:** the five as a bottom tab bar with icon and word. Search is a field at the top of Home and Explore, and an icon in the
  header elsewhere. **No "More" tab:** everything is reachable in two taps, and a junk drawer is where pages go to be forgotten.
- A destination always opens the same page. It doesn't remember your last tab: predictable beats clever.
- The current destination and tab are marked by weight and an underline as well as colour (`aria-current="page"`).

**Why "Portfolio" holds both practice and real holdings.** Both answer "how am I doing?", and a beginner has only the first. The risk is mixing
virtual with real money, so Practice always carries a "Virtual money" Badge beside every total, and the two are never added together.

**Why IPO documents move under IPOs.** Nobody goes looking for a scanner; they go to an IPO and wonder if it is safe.

## Where every page lives

**One company, fund, ETF, lesson or theme has an address of its own** (decision 58): `/stocks/INFY` (`?tab=holders` for a tab), `/funds/122639-parag-parikh-flexi-cap`,
`/course/buying` (in Hindi `/course/hi/buying`, with `hindiHref`; decision 64), `/themes/railways`, `/etfs/NIFTYBEES` (decision 87; a symbol it had before leads to today's). Make them with `companyHref`, `fundHref`, `etfHref`, `lessonHref` and `themeHref`, never by hand. The older `/analysis?s=&tab=`, `/funds?code=`,
`/course?lesson=` and `/themes?t=` lead there for good (`frontend/proxy.ts`). `/analysis` alone shows the example company.

No other address changes, and every other query string keeps working (`/funds?…` for a list, `/screener?…`, `/paper-trading?s=&q=`, `/compare?s=INFY,TCS`). Only names and places change. The classic look keeps its sidebar and its names.

| Address | Today's name | New name | Lives in |
|---|---|---|---|
| `/` | Landing | StockSense | outside the app |
| `/dashboard` | Dashboard | Home | Home |
| `/course` | Start Here | Course | Learn |
| `/learn` | Learn the Metrics | Metrics | Learn |
| `/learn/pe-ratio` and five more | none (the classic look shows its Metrics page) | What is a good P/E ratio? | Learn › Metrics |
| `/crash` | none (new look only) | Live through a crash | Learn › Exercises |
| `/spot-the-trouble` | none (new look only) | Could you have seen it coming? | Learn › Exercises |
| `/first-order` | none (new look only) | Your first real order | Learn › Exercises |
| `/first-sip` | none (new look only) | Your first SIP, rehearsed | Learn › Exercises |
| `/sell` | none (new look only) | Before you sell | Portfolio › What I own (no tab; a holding, a followed goal and a company's page lead to it) |
| `/invest` | Invest an Amount | Money to invest (tab: My money) | Plan |
| `/goals` | Goals & Mutual Funds | A goal | Plan |
| `/profile` | Investment Profile | My profile | Plan |
| `/screener` | Screener | Stocks: Find by numbers | Explore › Stocks |
| `/premium` | Niche Stocks · PRO | Stocks: Fits my profile | Explore › Stocks |
| `/find-by-work` | none (new look only) | Stocks: Find by work | Explore › Stocks |
| `/themes` | none (new look only) | Stocks: Themes | Explore › Stocks |
| `/compare` | (new) | Stocks: Compare | Explore › Stocks |
| `/analysis` | Stock Analysis | the company's name | Explore › Stocks |
| `/funds` | Mutual Funds | Funds: Mutual funds | Explore › Funds |
| `/etfs`, `/etfs/NIFTYBEES` | none (new look only) | Funds: ETFs | Explore › Funds |
| `/ipo` | IPO Analyser | IPOs: Open and coming | Explore › IPOs |
| `/rhp-analyser` | RHP Scanner | IPOs: Check a prospectus | Explore › IPOs |
| `/tip-check` | none (new look only) | Tip check | Explore › Tip check |
| `/geopolitics-engine` | Geopolitics Engine | World news | Explore › World news |
| `/paper-trading` | Paper Trading | Practice | Portfolio |
| `/checkup` | Portfolio Check-up | What I own | Portfolio |
| `/what-changed` | none (new look only) | What changed | Portfolio |
| `/how-it-works` | none (new look only) | How it works | the footer |
| `/about` | none (new look only) | About | the footer |
| `/terms`, `/privacy`, `/disclaimer` | the same text, plainly set | Terms, Privacy, Disclaimer | the footer, once approved (decision 52) |
| `/login` | Sign in | Sign in | Settings menu, once accounts exist |

Stocks holds four pages, Exercises four (a new exercise goes there), Funds two and IPOs two: a `Segmented control` under the tabs switches between them. It is a link to the other
address, not a state change, so back and sharing work.

**Drop:** the PRO tag (nothing is paid), the words Engine, Analyser and Scanner, and the section names Core and Intelligence.

### In the code

`DESTINATIONS` in `lib/nav.ts` holds all of this, and `lib/nav.test.ts` checks every page has exactly one place. The pages about the site itself are in `SITE_PAGES`, for the footer. The second row and the
switch between two pages sit under the header (`shell/SubNav.tsx`), so pages don't draw them. Page titles and search names are in `lib/commands.ts`.
On phones, theme and the way back to the classic look are behind the settings icon in the header.

## Search

One field finds companies, funds, pages and words.

- **Order of results:** exact symbol, companies (`api.search`), funds (`api.mfFunds({ q })`), metric names (each to its own page), pages. At most four of each, under small headings.
- **Empty field:** the last five opened, then "Try: Infosys · Nifty 50 index fund · P/E".
- Terminal codes (`INFY FA`) keep working for people who know them, but they leave the placeholder. New placeholder: **"Search a company, fund or word"**.
- **No match:** "Nothing found for 'xyz'. Try the company's full name, or browse stocks or funds." with both links.
- `/` and `Ctrl K` open it. It is a combobox: arrows move, Enter opens, Esc closes, and the result count is announced.

## Main journeys

Each names its first screen, the one thing to press on each, and where people are likely to drop off.

### 1. First visit to first paper trade (target: under 10 minutes, no account)

| Step | Screen | They press | Risk of losing them | What the design does |
|---|---|---|---|---|
| 1 | `/` | **Start learning** | "Is this selling me something?" | The button opens lesson 1, with its minutes and "Free, no account" under it. Four questions below it are for people who came with something else |
| 3 | A lesson | **Check my answers** | Wall of text | One idea per screen part; the takeaway stays in view |
| 4 | "Try it", after the quiz | **Try it now** | Leaves and never returns | The next page shows a slim "Lesson 4 of 9: back to the course" bar |
| 5 | `/paper-trading` | **Buy with virtual money** | "Which stock? How many?" | Three well-known companies to start from, labelled as examples, not picks; quantity filled in for about ₹10,000 |
| 6 | The order review | **Place practice order** | Fear of a real order | "Virtual money" Badge, and charges in plain words |
| 7 | Confirmation | **See my portfolio** | "Now what?" | One line on what to watch, and the next lesson |

People who skip the course can still trade: Practice asks "New to this? Take lesson 4 first (5 min)" once, and never blocks.

### 2. "I have ₹X" to a plan (target: 2 minutes)

`/` **I have some money to invest**, or Home's **Make a plan** → `/invest` asks one thing at a time: how much, when you need it, how you'd feel about a fall, emergency fund and
costly debt → **See my plan** → the plan as a short list of parts in rupees → open a part to see the funds that pass and why → **Save this plan**, which stays on the plan →
**Practise this plan** with virtual money. The things to do outside StockSense are under it.
*Drop-off risk:* the fund names look like orders. Every one carries "passes the checks", never "recommended", and links to its page.

### 3. Check a stock before buying (target: 3 minutes)

Search from anywhere → `/stocks/X` (foundation session) → **Before you buy** checks → either **Practise buying** (`/paper-trading?s=X&q=n`) or **Compare similar
companies** (`/screener?sector=…`). *Drop-off risk:* a tip from a friend and a hurry. The seven checks must be readable without opening anything.

### 4. Review what I own (target: 5 minutes the first time, 1 minute after)

Portfolio › **What I own** → **Add a holding** (one at a time, or bring in practice positions) → "Three things worth a look", worst first → open one for the reason and range →
the plan's mix (`/invest` or `/goals`). *Drop-off risk:* typing in holdings. Show a useful result after the first one, not after the tenth.

## The path

`lib/journey.ts` holds the beginner's five steps: learn, make a plan, practise, rehearse a real order, shortlist companies. `usePath()` (`components/next/path/usePath.ts`) reads them from what the
browser has saved. Home, `/`, the course and the last lesson all ask it, so they name the same next step. A page that ends something should ask it too, and not send people back to a list.
Someone with a plan rehearses buying a fund (`/first-sip`), because that is what the plan starts with; without one it is an order for a share. Either counts. The classic look keeps its own steps.

## Links between pages

| After | Offer |
|---|---|
| A lesson | the next lesson; its "Try it" page |
| The last lesson | the next step on the path |
| A plan (`/invest`) | save it, then practise it; the goal it was saved as |
| A goal | how to set it up, then following it; the funds that pass, one kind at a time |
| A tip whose message asks for money or promises a return | the lesson on tips, before the company's page |
| A fund | others of its kind; the goal planner |
| A screen | open a company; save the screen |
| A practice trade | the lesson left open or the next one, or the next habit to try |
| The practice page | rehearsing a real order |
| A rehearsed order | the same purchase in Practice; once they have practised, the company's Before-you-buy checks |
| Fits my profile | what An amount does with the same money |
| Every step done | the list to go through before using real money |
| What I own, a stock | its Before-you-buy checks |
| An IPO | its prospectus check |

## Asked once, used everywhere

Amount, time and risk live in the profile (`lib/profileStore.ts`). Pages that need them show one line, "Balanced risk · 5+ years · **Change**", which opens the same Sheet.
Years stay exact on `/invest` and `/goals` because the mix depends on them (`mix(years, risk)`), and they start from `yearsFor(profile.horizon)`.

## How we'll know it works

Without analytics today, test with five beginners: can each (a) say what the site is for after 10 seconds on `/`, (b) reach a paper trade unaided, (c) get a plan for ₹50,000 and explain why it
has a debt fund in it, (d) find Infosys and say one thing to watch? Fix whatever fewer than four of five manage.
