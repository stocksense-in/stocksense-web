# ETFs (`/etfs`, `/etfs/NIFTYBEES`)

**For:** someone with a demat account who has heard of NIFTYBEES or GOLDBEES, or was sent a tip on one. **Question:** what is inside, am I paying a fair price for it, and can I sell it again?
**In a minute they can:** see whether the price is near what it holds, and whether an index fund would be simpler.

New look only: the classic look shows `NewLookOnly`. Lives under Explore › Funds, beside Mutual funds. Shared rules: [README](README.md). Why it is so: decision 87.

## Layout

**The list.**

1. **ETFs that trade far from what they hold** (5% or more), in the alert tone, with the number and what a buyer would lose if the widest gap closed. Left out when there are none.
2. **Every ETF on NSE.** Search by symbol, name, index or fund house; kinds (whole market, mid and small, one industry, by a rule, gold, silver, bonds, overnight, foreign shares); three orders: most traded, furthest from value, by name. No order by
   return. Both the kind and the words are in the address (`?kind=gold&q=`). Columns: price against value, traded a day, what it holds over one year, worst fall. Thirty, then "Show more".
3. **How this works, and what is missing**, closed: the sources, no expense ratio, no payouts, and the ETFs that closed in the last three years.

**One ETF**, in this order:

1. **Its price against what it holds.** The heading is the answer: "Its price is close to what it holds", "Buyers paid 72% more than it holds". Price, value and gap of the same day, then a year of gaps in words and a chart. From 2% a note, from 5% the alert
   tone with the reason where we know it (foreign shares).
2. **How easily it sells.** The typical day's trade, days with under ₹1 lakh, and a tenth of a day as the most to sell at once.
3. **When an index fund is simpler**, with the list of such funds where ours are marked, and otherwise a search for the index among the funds.
4. **What it has done.** One, three and five years, the worst fall and how long it took, how often a year ended lower. When the price rose far more than what it holds, a sentence says so.
5. **Others that follow the same thing**, this one first, then by traded value. They are held against each other, not the index.
6. **Before you place an order:** iNAV, compare, limit order, yearly cost at the fund house. Links to the order rehearsal.
7. **Facts**, and how this works, closed.

Under it, in the page the server draws: what it is, why there are two prices, and when a fund is simpler. No price or value, because that text is kept for hours.

## States

| State | What people see |
|---|---|
| Loading | Skeleton rows, then "Still loading…" after five seconds |
| API away | One error with **Try again** |
| Unknown symbol | "We don't have that ETF" and a link to the list. An earlier symbol leads to today's |
| No value for the day | "We can't compare its price with what it holds", the last price, and where to see the iNAV |
| Too new | "Too new" in place of a return, and a sentence on what its record hasn't been through |
| Pays out what it earns | No return, and why |

## Elsewhere

- **Search** finds ETFs after companies and funds. **Tip check** names one and gives its gap. **What I own**, goals, **Before you sell** and **Practice** count one as what it holds (decision 100). The sheets of a plan say once, under the NIFTY 50 index fund, that an ETF can copy the same index.
- Only ETFs with a gap and at least 52 days to compare are offered to search engines (`enough` in `backend/stocksense/etf.py`); the others say `noindex`.
