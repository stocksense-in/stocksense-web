# UI research: how investing sites treat a beginner

Read on 22 Dec 2026: public pages only, signed out, desktop text plus a few phone screens (375px). We record
patterns and why they work; we don't copy wording, artwork, colours or a screen's exact layout.

**Seen:** Groww (home, a stock, a fund, the fund list, SIP calculator, IPO), Zerodha Varsity (home, modules, a
chapter), Coin and Kite (public product pages only: both apps need a login), INDmoney (a stock, SIP calculator),
Tickertape (a stock, screener), Screener.in (a company, screen library, one screen), Robinhood (home, a stock, Learn).
**Not seen:** anything behind a login, so nothing here describes order tickets or portfolio screens.

## Patterns worth using

| Pattern | Where | Why it helps a beginner | Where we use it |
|---|---|---|---|
| **One number, then the picture, then detail.** Name, price, change, chart, range buttons; everything else is below. | Groww, Robinhood | Answers "how is it doing?" before asking for any reading | Fund detail, paper trading |
| **One main action, always in reach on a phone** (a bar fixed to the bottom). | Groww stock page | Nobody hunts for the next step | Every page with a form or an order |
| **List rows, not tables, on phones:** name, one line of context, one figure with its period under it. | Groww fund list | Readable at 375px with no sideways scroll | Funds, screener, holdings, IPO |
| **A figure beside its comparison.** Company P/E next to its sector's; today's P/E on a line from its 5-year low to high. | Tickertape, INDmoney | "14.7" means nothing alone; "14.7, sector 21.5" does | `Meter` and `Stat` everywhere |
| **Risk said as a comparison:** how many times as much a stock swings as the index. | Tickertape | Turns a statistic into something you can picture | Fund volatility, stock checks |
| **A calculator that runs both ways:** a monthly amount to a future value, or a goal back to a monthly amount. | INDmoney | People arrive with one or the other | `/invest` and `/goals` link to each other with the numbers carried over |
| **What a SIP in this fund would have become**, over 1, 3, 5 and 10 years, for your amount. | Groww fund page | Rupees land better than percentages | Fund detail (from NAVs we hold) |
| **Definitions where the term is**, not in a glossary. | Tickertape | Help arrives at the moment of doubt | `InfoTip` on every term |
| **Starting points before filters:** named screens grouped by idea, each with one line. | Screener.in, Tickertape | A blank filter form assumes you know what to ask | Screener opens on ideas |
| **Removable filter chips with a live count.** | Tickertape | Shows what is narrowing the list and undoes it in one tap | Screener, funds |
| **Bottom tab bar with search in the middle.** | Screener.in on phones | The most common job is "look up a company" | App shell |
| **Learning with no sign-up,** in numbered modules with chapter counts. | Varsity | Trust, and a sense of how long it takes | `/course` |
| **Long text cut short with "read more".** | Groww, Robinhood, Screener.in | The page stays scannable and nothing is lost | Every explanation over two lines |

## What they do badly, and what we do instead

1. **Lists open on the highest return.** Groww's fund list opened on 3-year return, and the first seven were nearly
   all pharma, healthcare and defence theme funds. That teaches chasing last year's theme. **Ours does the same
   today:** `/funds` with no category starts with a FANG+ fund that once fell 41% and a gold-mining fund that fell 45%.
   We open on a choice of kind, never on a ranked list of everything.
2. **Screens hand beginners the riskiest companies.** Screener.in's "magic formula" results open with companies worth
   as little as ₹19 crore, one on a P/E of 0.1. A famous name on a list reads as approval. Our ready-made screens carry
   a size floor and a no-red-flags rule, both visible and removable.
3. **One growth line, no bad case.** Both SIP calculators show a single future value from a rate you type
   (INDmoney starts at 12%). No range, no year that lost money. We always show the lower case beside the main one, and
   what SIPs really returned (`SipHistory`).
4. **Total and yearly returns mixed.** One Groww fund page gives a 5-year SIP as +37% and the same fund as +12.5% a
   year, a few lines apart. We say "a year" or "in total" on every return, every time.
5. **Popularity as a signal.** INDmoney shows its users' search interest and trading rank on each stock; Tickertape
   shows the share of analysts saying buy. Neither says anything about the business. We show neither.
6. **Trading pushed at people who came to invest.** Futures, options and leverage sit in the main menu or on the home
   page at Groww and Robinhood; INDmoney labels stocks bullish or bearish from indicators. Its own page says users hold
   Infosys for 39 days on average. We have no intraday, F&O or signals, and we say why in the course.
7. **IPO tables that sell.** Groww's shows subscription multiples beside an Apply button, with nothing on the row about
   the company's risks. Our IPO rows lead with what the prospectus check found.
8. **Too much on one page.** Screener.in's company page is about 10,500px tall on a phone; INDmoney's has 21 sections in
   its page menu. We keep one question per screen and put the rest behind tabs.
9. **Learning as a library.** Varsity is generous and thorough, but module 2 is 22 chapters of technical analysis and
   chapter 1 opens with a 20-row table. Robinhood's Learn page starts with a free-stock offer. Our course stays at nine
   short lessons, each ending in something to do.
10. **Unexplained labels.** Most ratios on these pages carry no healthy range. That gap is StockSense's reason to exist,
    so the redesign must make the range **more** visible while cutting the words around it.

## What this means for us

- Our content is ahead of these sites: ranges, reasons, what would remove a pick. Our presentation is behind them:
  type size, order, and the number of things shown at once.
- So the work is mostly **subtraction and order**, not new features.
- Three rules come out of this and appear in every page spec: **answer first, reason on tap**; **a range beside every
  number**; **one obvious next step**.
