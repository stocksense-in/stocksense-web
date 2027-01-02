# Where the course's facts come from

Checked on **22 December 2026** (Regular or direct: 23 December). Rules change: when one does, fix the lesson in `frontend/lib/course.ts` and the row here.
"Read" means the document's own text was read. "Search text" means the site refused our reader, so the passage was
read as quoted by a web search of that official site.

## After your first buy

| Lesson | What it says | Source | How |
|---|---|---|---|
| Results | 45 days for a quarter, 60 days for the year and its last quarter; six-monthly on SME boards; limited review | NSE, *FAQs on submission of financial results (Reg. 33)*, 17 Nov 2025; NSE compliance calendars | Search text |
| Results | Half-year results carry the balance sheet and cash flow | SEBI, *FAQs for LODR Regulations*, Apr 2025 | Search text |
| Checking | One statement of demat and fund holdings, monthly after a transaction and otherwise half-yearly | SEBI circular SEBI/HO/MRD/PoD1/CIR/P/2025/16, 14 Feb 2025; CDSL CAS FAQ | Search text |
| Selling | 20% within 12 months; 12.5% above ₹1.25 lakh after that | Income-tax Act 2025 as amended by the Finance Act 2026, s. 196 and s. 198 and First Schedule, incometaxindia.gov.in | Search text |
| Choosing a fund | Over 70% of active funds behind their index in every category, ten years to 30 June 2026 | S&P Dow Jones Indices, SPIVA India Scorecard, Mid-Year 2026 (S&P Global's summary) | Search text |
| Choosing a fund | Base expense ratio, and total = base + brokerage and transaction costs + levies, from 1 Apr 2026 | AMFI, *Understanding Mutual Funds* booklet, citing SEBI's Master Circular of 20 Mar 2026 | Read |
| Choosing a fund | Direct plans pay no distributor commission | The same AMFI booklet | Read |
| Choosing a fund | Exit load can be 3% at most (5% before) | SEBI (Mutual Funds) Regulations 2026, amended to 7 July 2026; SEBI Annual Report 2025-26, ch. 5: https://www.sebi.gov.in/reports-and-statistics/publications/aug-2026/Chapter%2005.pdf | Read in the annual report, 25 Dec 2026. The Master Circular of 20 Mar 2026 still has an old line on 95% of NAV |
| Small companies | Large 1–100, mid 101–250, small from 251 by market value | Scheme documents on AMFI's site, citing SEBI's Master Circular of 20 Mar 2026 | Search text |
| Small companies | A small-cap fund keeps at least 65% in small companies | AMFI booklet, as above | Read |
| Small companies | NIFTY Smallcap 250: 7,568.30 (15 Jan 2018) to 2,967.45 (24 Mar 2020), −61%; above that high on 10 May 2021. NIFTY 50: 11,130.40 (29 Jan 2018) to 7,610.25 (23 Mar 2020), −32%; above that high on 21 July 2020 | NSE's daily index closes, price only, in our lake (`clean/index_prices`) | Worked out |
| Small companies | Daily price limits of up to 20% for shares without derivatives | NSE, *Price Bands*; SEBI Master Circular, ch. 1 (Oct 2023) | Search text |
| IPOs | Smallest main board application ₹10,000–15,000 | SEBI (ICDR) Regulations 2018 | Search text |
| IPOs | SME board: at least two lots, above ₹2 lakh | SEBI, *Consultation Paper on … ICDR*, Oct 2026, para 5.5.1 (states the present rule) | Read |
| IPOs | Money blocked, not taken; a draw when there are too few lots | SEBI investor site, *How to invest in an IPO*, Feb 2025; SEBI ICDR FAQs, May 2025, 11.6 | Read |
| IPOs | UPI request approved by 5 pm on closing day; trading on T+3 | SEBI ICDR FAQs, May 2025; SEBI Master Circular, Feb 2026 | Search text |
| IPOs | Individual investors sold 50.2% by value within a week, 144 IPOs, Apr 2021 – Dec 2023 | SEBI study, 2 Sept 2024 | Read |
| Tips | Advisers and research analysts must be registered; how to look them up | SEBI investor site; SEBI list of recognised intermediaries | Search text |
| Tips | Guaranteed returns are illegal; 1930, cybercrime.gov.in, SCORES | SEBI investor site, *Fake trading app scam*; NSE and exchanges, 23 Aug 2024 | Search text |
| Regular or direct | The direct plan is for money not routed through a distributor; it leaves out distribution expenses and commission, pays none, and has its own NAV | SEBI circular CIR/IMD/DF/21/2012, 13 Sept 2012, part D: https://www.sebi.gov.in/sebi_data/attachdocs/1347547815927.pdf | Read |
| Regular or direct | A move to the direct plan is a redemption and a fresh purchase, so capital gains tax can apply; staying put doesn't | Mutual Funds Sahi Hai (AMFI's investor site): https://www.mutualfundssahihai.com/en/invested-mutual-funds-2013-heres-something-you-may-want-check | Read, through a reader that summarises |
| Regular or direct | No exit load on a move from regular to direct in the same fund, since AMFI's communication of 9 Apr 2025. A later sale still counts from the first purchase | Two scheme documents filed with SEBI: Tata Multi Sector Passive FoF, June 2026 (https://www.sebi.gov.in/sebi_data/mutualfundfile/jun-2026/1781686645928.pdf), and one of Oct 2025 (https://www.sebi.gov.in/sebi_data/attachdocs/oct-2025/1760416117037.pdf). AMFI's own letter wasn't found | Read |
| Regular or direct | ELSS units can't be sold or switched for three years from allotment | ELSS scheme documents on AMFI's and SEBI's sites (Tata, Invesco, Sundaram) | Search text |
| Regular or direct | The middle gap, 1.2% a year for large cap and 0.6% for share index funds, three years to 21 Dec 2026; one regular plan in five (315 of 1,713) without the word in its name, against 3 direct plans without theirs | Our own count from AMFI's NAVs and scheme master (`backend/stocksense/mf_regular.py`) | Worked out |
| Tips | Groups posing as registered firms, fake apps, third-party accounts | SEBI press release 76/2026, Nov 2026 | Read |
| Tips | SEBI Check; "@valid" UPI IDs | SEBI circular 2025/86, 11 June 2025; sebi.gov.in; AMFI booklet | Search text; booklet read |

**Watch these.** SEBI's board agreed on 22 December 2026 to cut the SME minimum to ₹1 lakh, in four lots (see the IPO page below). When it is in force,
change the IPO lesson, and on the IPO page the two SME notes, the first step of "How applying works" and the ₹2,00,000 in `ipo/Record.tsx`.

**Left out because we couldn't confirm it:** typical exit loads (the 1% is an example), how often AMFI redraws the size lists, and registration number prefixes.

## Opening a demat and trading account

Checked on 26 December 2026.

| What it says | Source | How |
|---|---|---|
| A demat account is optional for mutual fund units, except for ETFs | AMFI, *Myths and facts about mutual funds*: https://www.amfiindia.com/investor/knowledge-center-info?zoneName=MythsAndFactsAboutMutualFunds | Read |

## Questions for looking back (`/course/recall`)

They bring in no facts of their own. Each rests on the paragraph of the lesson that its `from` names in `frontend/lib/recallQuestions.ts`, so the rows for that lesson are its sources. The people, funds and companies are made up, and so are their figures.
When one of these changes, change the question too: the insured ₹5 lakh (`opt-1`), T+1 (`buy-2`), tax rates and the ₹1.25 lakh (`tax-1`, `tax-3`), what losses count against (`tax-2`), three years for ELSS (`reg-1`), and this site's line for small companies (`sma-2`).

## Your first real order (`/first-order`)

Checked on 22 December 2026. The page's list for real money, its order screen and "When the market is open" rest on these.

| Where | What it says | Source | How |
|---|---|---|---|
| Market hours | Orders collected 9:00–9:15 am and matched at one price, since 7 Sept 2026 | SEBI circular HO/47/11/11(3)2025-MRD-POD2/I/2765/2026, 16 Jan 2026, para 5: https://www.sebi.gov.in/sebi_data/attachdocs/jan-2026/1768576287344.pdf | Read |
| Market hours | Continuous trading to 3:30 pm, then a closing auction to 3:40 pm, since 7 Dec 2026 | SEBI circular HO/47/11/11(3)2025-MRD-POD2/I/23843/2026, 15 Oct 2026, paras 4.2 and 6: https://www.sebi.gov.in/sebi_data/attachdocs/oct-2026/1792079571420.pdf | Read |
| Market hours | The auction is only for shares that have derivatives | The January circular, para 4.1 | Read |
| Order screen | Price steps: 1 paisa under ₹250, 5 to ₹1,000, 10 to ₹5,000, 50 to ₹10,000, ₹1 to ₹20,000 and ₹5 above, since 15 Apr 2025 | NSE circular CMTR67133, 13 Mar 2025: https://nsearchives.nseindia.com/content/circulars/CMTR67133.pdf | Search text |
| Order screen | Daily limits of 2%, 5%, 10% and 20%; shares with derivatives have a moving 10% band instead | NSE, *Price Bands*: https://www.nseindia.com/static/products-services/equity-market-price-bands | Search text |
| Order screen | Pay later (MTF): you pay a margin and the broker lends the rest; the shares are pledged | SEBI, *FAQs on Stock Broker*, Sept 2024, Q22: https://www.sebi.gov.in/sebi_data/faqfiles/sep-2024/1727418208774.pdf; pledge from NSE's MTF FAQ | Read; pledge search text |
| Order screen | The broker sells intraday shares before the close, at a time it sets, often for a fee | Brokers' help pages (3:10 to 3:25 pm). No rule sets the time, so 3:15 pm is the rehearsal's own | Search text |
| Charges | Same-day trades: STT 0.025% on the sale only | NSE, *SEBI Turnover Fees, STT and Other Levies*: https://www.nseindia.com/static/invest/first-time-investor-sebi-turnover-fees-stt-other-levies | Search text |
| Charges | Same-day trades: stamp duty 0.003%, paid by the buyer | NSE, *Stamp duty charges*: https://www.nseindia.com/static/invest/first-time-investor-stamp-duty-charges-taxes | Search text |
| After buying | Contract note within 24 hours; a list of charges when the account is opened; messages from the exchange on days you trade | SEBI, *FAQs on Stock Broker*, Q17, Q20 and Q23 | Read |
| After buying | Shares go straight to the buyer's own demat account | SEBI's direct payout rule, as given in NSE and CDSL circulars, 2024–25 | Search text |
| Real money | SEBI's list of registered brokers | https://www.sebi.gov.in/sebiweb/other/OtherAction.do?doRecognised=yes | Read |
| Real money | Up to three nominees; a new single account needs one or a signed opt-out, since 1 Sept 2026 | SEBI circular SEBI/HO/OIAE/OIAE_IAD-3/P/CIR/2026/12676, June 2026, paras 4, 5 and 13: https://www.sebi.gov.in/sebi_data/attachdocs/jun-2026/1780397706130.pdf | Read |
| Real money | Two proofs at every login | NSE circulars COMP/52623 (June 2022) and COMP/68635 (June 2025) | Search text |
| Real money | Money only from the client's own bank account, never cash | SEBI circulars as quoted in its orders; SEBI, *Do's and Don'ts*: https://investor.sebi.gov.in/securities-dos_and_donts.html | Search text; no cash read |
| Real money | SEBI Check looks up a UPI ID or bank account | https://siportal.sebi.gov.in/intermediary/sebi-check, described on sebi.gov.in | Search text |
| Real money | Never share a password or OTP; brokers may not offer fixed or guaranteed returns | SEBI, *FAQs on Stock Broker*, Q23 (l), (o), (p) | Read |

**Not promised on the page:** a message from CDSL or NSDL when shares arrive. CDSL's current papers promise one for every debit, not for every
credit, so the list says to log in and look.

**Watch these.** From 8 February 2027 hidden-quantity orders carry into the closing auction too; nothing on the page changes. When the auction
reaches shares without derivatives, change "When the market is open".

## Your first SIP, rehearsed (`/first-sip`)

Checked on 25 December 2026. MC is SEBI, *Master Circular for Mutual Funds*, 20 Mar 2026: https://www.sebi.gov.in/sebi_data/attachdocs/mar-2026/1774024028162.pdf. Letters is SEBI, *Policy related letters and emails as on 20 March 2026*:
https://www.sebi.gov.in/sebi_data/commondocs/mar-2026/Policy%20related%20Letters%20and%20Emails%20issued%20by%20SEBI%20as%20on%20March%2020%202026_p.pdf. "Read, summarised" means a tool read the page and gave its text in short.

| Where | What it says | Source | How |
|---|---|---|---|
| KYC | Validated: any fund house. Registered: only where you already invest, until KYC is done again with Aadhaar. On hold or Rejected: nothing goes through, and the usual reasons | Karvy KRA, *Q & A*: https://www.karvykra.com/KARVYKRA_Q_&_A.html | Read, summarised |
| KYC | On hold or Rejected holds up every transaction | Letters 145.3 | Read |
| KYC | Done once, for every fund house; a new fund house needs Validated | Statements of additional information (SAI): TRUST, 10 Dec 2026, https://portal.amfiindia.com/spages/sai72.pdf, and HDFC, 30 June 2026, https://portal.amfiindia.com/spages/sai9.pdf | Read |
| KYC, list | A nominee or a signed opt-out | MC 15.14.1 | Read |
| Where | No entry load; direct plans aren't sold through a distributor and cost less | MC 11.7.1 and 3.4 | Read |
| Where | Execution-only platforms offer direct plans. A stockbroker's may charge a flat fee, never a percentage | MC ch. 19, 19.5 | Read |
| Where | A platform may not pool investors' money | MC 17.3 | Read |
| Where | MF Central is run by the record keepers CAMS and KFintech for all fund houses; folios can be locked there | The two SAIs; MC 15.20 | Read |
| Where | MF Central charges nothing | We found no fee stated, and no statement that there is none. The page says "nothing that we could find" | **Not confirmed** |
| Fund | One regular plan in five has no "Regular" in its name (315 of 1,713) | Our own count from AMFI's list, 21 Dec 2026, as in the course | Worked out |
| Fund | IDCW can pay out your own capital, and the NAV falls by what is paid | MC 12.1, 12.2 and 12.4 | Read |
| Fund | IDCW is taxed at the slab rate | TRUST SAI, on section 92 of the Income-tax Act 2025 | Read |
| Fund | No exit load on moving from regular to direct in one fund | MC 11.7.3 | Read |
| Payment | A SIP date on a holiday moves to the next working day | The two SAIs | Read |
| Payment | One fund house: 3 working days to register a mandate online, 21 on paper | UTI Long Term Fund, scheme information document, Nov 2026, on sebi.gov.in | Read |
| Payment | A raise above the mandate's limit is turned down and the SIP goes on at the old amount; changing a raise can mean starting again | TRUST SAI | Read |
| Payment | UPI: up to ₹1,00,000 for mutual funds without asking again, 24 hours' notice, cancel any time | RBI, *Digital Payments: E-mandate Framework, 2026*, 21 Apr 2026: https://www.rbi.org.in/Scripts/BS_ViewMasDirections.aspx?id=13374 | Read, summarised |
| Payment | UPI: set up with the PIN; notice, pause and cancel | NPCI, *UPI Consolidated Circular*, Sept 2026, s. 14: https://www.npci.org.in/uploads/UPI_Consolidated_Circular_f9c023a0ef.pdf | Read |
| Payment | A SIP can be as low as ₹250 to ₹500 a month | AMFI, *Understanding Mutual Funds*: https://www.amfiindia.com/uploads/AMFI_Understanding_Mutual_Funds_IAP_Booklet_Final_Website_version_860a5b77aa.pdf | Read |
| First month | The NAV of the day both the order and the money are in by 3 pm, whatever the amount. Liquid and overnight funds: by 1:30 pm, the NAV of the day before | MC 9.4.2(e) and 9.4.3(a) | Read |
| First month | The NAV is published by 11 pm, or by 10 am the next working day for funds of funds and funds mostly overseas | MC 9.3.4 | Read |
| First month | Units and a message about them within 5 working days | MC 15.7.1 | Read |
| First month | Stamp duty is 0.005% of a purchase, SIPs included (₹5 on ₹1,00,000) | HDFC SAI | Read |
| First month | Consolidated statement by the 15th of the next month, by email by the 12th; half-yearly ones in April and October show the commission paid | MC 15.7.4 and its table of reporting dates | Read |
| Later | Three failed monthly payments in a row cancel the SIP; the fund house writes after the first | Letters 132.1a; both SAIs | Read |
| Later | A SIP ends within 2 working days of asking | Both SAIs | Read |
| Later | Pausing: up to 3 instalments at one fund house, 1 to 6 months with 15 days' notice at another | HDFC and TRUST SAIs | Read |
| Later | 1 in 10 one-year SIPs in the NIFTY 50 since October 2007 did worse than −10.9% a year, the worst −65.5% (219 start months) | `ml/reports/bad-case-2026-12.md` | Worked out |
| Later | Selling by 3 pm gets that day's NAV; the money within 3 working days, 5 for funds with 80% or more overseas; 15% a year if late | MC 9.4.3(b), 15.3.1 and 15.4.1 | Read |
| Later | An exit load is 3% at most | As under "After your first buy" | Read |
| Later | Oldest units are sold first | HDFC SAI | Read |
| Later | Tax | As under "What you'd keep after tax" | |
| List | Payments from someone else's bank account are refused | Both SAIs | Read |

**Couldn't be confirmed, and said so on the page or left out:** the highest amount a bank mandate (NACH) allows, where sources give both ₹10 lakh and ₹1 crore; what a bank charges for a failed payment; whether any one app is free; exit loads,
dates and the smallest SIP of each fund.

**Watch these.** SEBI's cut-off times, the three failed payments, and the ₹1,00,000 limit for UPI. Change `lib/firstSip.ts` or the step in `components/next/pages/sip/`, and this table.

## Your first trade

Only the tax lesson was checked again. Its rates, the 12-month line, the ₹1.25 lakh exemption and the eight-year carry-forward (s. 111)
still stand. One sentence was added: the new Income-tax Act, in force since 1 April 2026, kept them.

## Who owns a company (`/premium` and `/invest`)

Opened 1 January 2027. Used for one thing: companies run by the central government count as one owner on a list (`STATE_RUN` in `frontend/lib/groups.ts`). Look again once a year.

| What it says | Source | How |
|---|---|---|
| The central government's companies | Wikipedia, *List of public sector undertakings in India*: https://en.wikipedia.org/wiki/List_of_public_sector_undertakings_in_India | Read; not an official list |
| The twelve public sector banks | Wikipedia, *Public sector banks in India*, stakes at 27 May 2026: https://en.wikipedia.org/wiki/Public_sector_banks_in_India | Read; not an official list |

## What you'd keep after tax

The rules in `frontend/lib/rules.ts`, for the financial year 2026-27, checked on 22 December 2026. incometaxindia.gov.in and indiabudget.gov.in refuse
our reader, so their rows are search text. "Read" rows are documents whose text we read ourselves. The scheme document is a fund house's own
account of the law, filed with AMFI: it isn't the law.

SAI: *Statement of Additional Information*, TRUST Mutual Fund, 10 Dec 2026, https://portal.amfiindia.com/spages/sai72.pdf.
Act: *Income-tax Act 2025 as amended by the Finance Act 2026*, https://www.incometaxindia.gov.in/documents/d/guest/income_tax_act_2025_as_amended_by_fa_act_2026-pdf.

| Rule | What it says | Source | How |
|---|---|---|---|
| Listed shares and equity funds, up to 12 months | 20% (s. 196), when STT was paid | SAI; PIB, *FAQs on FIIs exemption*, Jun 2026, https://static.pib.gov.in/WriteReadData/specificdocs/documents/2026/jun/doc202665884001.pdf (about foreign investors, but it states the rates of s. 196 and s. 198) | Read |
| The same, longer | 12.5% above ₹1,25,000 a year, no indexation (s. 198) | SAI; the same PIB document | Read |
| No change by Budget 2026 | The rates and the exemption stay for 2026-27; buybacks became capital gains | Act, s. 196 and s. 198; news reports | Search text |
| How long is long | More than 12 months for equity funds, 24 for other funds (s. 2(101)) | SAI | Read |
| How long, for listed shares | More than 12 months | Act and the department's page on short-term gains; the PIB document says it of listed government securities | Search text |
| Debt funds | Bought since 1 Apr 2023, more than 65% in debt: always short-term, at the slab rate (s. 76) | SAI | Read |
| Gold and overseas funds | Not covered by s. 76 since 2025-26, so 24 months, then 12.5%; slab rate before that | SAI, from the 65% definition and its rates for "other than equity oriented" funds | Read; that gold funds fall there is our reading, and the document’s table prints 30% rather than "slab rate" |
| Oldest first | Demat shares: cost and holding period by first in, first out | Act (the depository rule) | Search text |
| Oldest first, fund units | Units allotted first are redeemed first | SAI | Read |
| Bonus shares | Cost nil; the holding period starts on allotment | Income Tax Department, *Special provision for sale of shares*, https://www.incometaxindia.gov.in (describes the 1961 Act); commentary says the 2025 Act kept it | Search text; not seen in the new Act |
| Splits | The cost is spread over the new shares, and the first purchase date stays | Commentary only | Search text |
| STT | Can't be deducted (s. 72(3)); other costs of the sale can | SAI | Read |
| Losses | Short-term against any gain, long-term only against long-term (s. 108); eight years (s. 111), with a return on time (s. 121) | incometaxindia.gov.in, section pages | Search text |
| Rebate | Doesn't cover gains taxed at special rates in the new regime, nor s. 198 in either | PIB, *No income tax up to ₹12 lakh*, PRID 2098406; s. 198 text | Search text |
| Cess | 4% on the tax | SAI | Read |
| Unused basic exemption | A resident's unused tax-free income can lower long-term gains | SAI | Read; not counted, and said so |
| The same, for short-term gains | For a resident whose other income is under the amount not chargeable to tax, the gain is lowered by the shortfall and only the rest is taxed at 20% (s. 196(2)) | The section's text as two publishers print it: https://www.aubsp.com/income-tax-act-2025-section-196/ and https://www.caclubindia.com/acts/33599-tax-on-short-term-capital-gains-in-certain-cases-income-tax-act-2025.asp, 2 Jan 2027 | Read; not counted, and said so |

**Our choices where the sources are silent or differ.** Long-term starts the day after the 12 or 24 months end, the careful reading of "more than". A bonus share's
clock starts on the ex-date, a few days before allotment. Balanced advantage, multi asset, retirement, life cycle and most domestic funds of funds aren't worked out:
how they're taxed depends on what they hold. **Not confirmed:** whether the old rule for shares bought before February 2018 is unchanged; it is left out, and the page says so.

The tax lesson, the selling lesson and the arbitrage note in the goal planner were checked against these. None needed changing.

## Before you sell (`/sell`)

Checked on 1 January 2027. The tax rules are the ones under "What you'd keep after tax", looked at again that day; only what was checked anew is listed. incometaxindia.gov.in refuses our reader, so what it says is search text.

| Where | What it says | Source | How |
|---|---|---|---|
| Tax | 20% on short-term and 12.5% on long-term gains above ₹1,25,000 (ss. 196 and 198 of the 2025 Act) | Press Information Bureau, *FAQs on FIIs*, 5 June 2026, Q4 and Q9–11: https://static.pib.gov.in/WriteReadData/specificdocs/documents/2026/jun/doc202665884001.pdf | Read |
| Tax | STT isn't a cost (s. 72(3)); bond funds at the income rate (s. 76); cess 4%; units first in, first out | TRUST Mutual Fund, *Statement of Additional Information*, pp. 60–66: https://portal.amfiindia.com/spages/sai72.pdf | Read |
| Tax | STT of 0.001% when units of a share fund are sold back to the fund | The same, p. 64 | Read |
| Tax | Losses go forward eight years if the return is on time; a long-term loss only against long-term gains (ss. 108 and 111) | Income Tax Department | Search text |
| Tax | Advance tax from ₹10,000, by 15 June, September, December and March; tax on a gain goes into the parts still to come (s. 404) | Income Tax Department | Search text |
| Tax | From April 2027: nothing decided. Tax on gains is under review, and the Budget on 1 February 2027 will tell | The head of the CBDT on 16–17 November 2026, in goodreturns.in and taxscan.in | Read |
| Days | The broker has the money by 1:30 pm on the working day after the sale | SEBI, *Settlement*, December 2024, p. 4: https://www.sebi.gov.in/sebi_data/commondocs/dec-2024/RE_Chapter%203%20-%20Settlement%20FINAL_p.pdf | Read |
| Days | The broker pays within one working day of that, unless you let it keep the money, and then at least once a quarter | SEBI, *FAQs on Stock Broker*, September 2024, Q15 and Q23(h): https://www.sebi.gov.in/sebi_data/faqfiles/sep-2024/1727418208774.pdf | Read |
| Days | Funds: 3 working days, 5 for mostly overseas ones, interest if late; that day's value before 3 pm | As under "Your first SIP, rehearsed" | Read |
| Order | A sale needs a DDPI, or your approval each time | The SEBI FAQs above, Q12 and Q23(i) | Read |
| Order | That approval is a PIN and a code, and lasts one day | Zerodha's help page on CDSL's TPIN: https://support.zerodha.com/category/trading-and-markets/trading-faqs/general/articles/tpin-preauthorisation | Read |
| Order | Daily limits of 2, 5, 10 and 20% | NSE, price bands | Search text |
| Fund | No exit load above 3%; a SIP ends within 2 working days of asking; tax-saving units are kept three years | As under "After your first buy" and "Your first SIP, rehearsed" | Read; the three years are search text |

**Our choices.** The days count weekends and the exchange's holidays; a bank's own holiday can add one. The charges paid when buying aren't asked for, so the tax comes out a little high, never low. A sale split over 31 March is worked out by this year's rules, and the page says a Budget may change them.

**Left out because we couldn't confirm it:** typical exit loads, and what a broker's own charge is.

## Why not a fixed deposit? (`/invest` and `/goals`)

Checked on **26 December 2026**. The words are in `frontend/lib/deposits.ts`.

| What it says | Source | How |
|---|---|---|
| ₹5 lakh for each person at each bank, interest included; branches added together, banks counted apart | DICGC, *FAQ*: https://www.dicgc.org.in/FAQs | Read |
| Deposits with finance companies aren't insured | RBI, *All you wanted to know about NBFCs*, updated 11 Nov 2026: https://www.rbi.org.in/commonman/Upload/English/FAQs/PDFs/ALLNBFC23042025.pdf | Read |
| Banks must allow leaving early for people's deposits of ₹1 crore and below; the rate is that of the time it stayed; a penalty only if it was made clear at the start | RBI (Commercial Banks – Interest Rate on Deposits) Directions, 2025, updated to 1 Oct 2026, paras 10(3), 11 and 23: https://rbi.org.in/scripts/NotificationUser.aspx?Id=13157&Mode=0 | Read. Small finance, regional and co-operative banks have directions of their own, which we didn't read |
| Interest on bank deposits is income from other sources, at the rates that apply to the person | Income Tax Department, *Income from other sources*: https://wm.incometaxindia.gov.in/w/income-from-other-sources-2 | Read. The page still cites the sections of the 1961 Act |
| A bank deducts tax once a year's interest passes ₹50,000, or ₹1,00,000 for a senior citizen (60 or older) | Income-tax Act 2025, s. 393(1), table, serial 5(ii): https://wm.incometaxindia.gov.in/w/section-393-5; age from the department's page for senior citizens | Read |
| Units of a fund with more than 65% in debt, bought on or after 1 April 2023: always a short-term gain, on transfer or redemption | Income-tax Act 2025, s. 76: https://wm.incometaxindia.gov.in/w/section-76-106 | Read |
| That gain is taxed at the slab rate | TRUST SAI, as under "What you'd keep after tax" | Read |
| A fund can lose value when interest rates change or a borrower fails; returns aren't guaranteed | AMFI, *Understanding Mutual Funds*, p. 16 | Read |
| Money from a fund within 3 working days; some charge an exit load | SEBI Master Circular for Mutual Funds, 20 Mar 2026, 15.3.1; exit loads as under "After your first buy" | Read |

**Left out because no official text could be read:** that a five-year tax-saving deposit can't be taken out early (only copies of the 2006 scheme elsewhere), and whether interest paid at the end is taxed year by year.

**Watch these.** The ₹5 lakh, the ₹50,000 and ₹1 lakh, and s. 76. A Budget can change the last two.

## What education costs (`/goals`)

Checked on **26 December 2026**. India's consumer prices from MoSPI, rural and urban together. Goals for education use the same 6% a year as the rest (decision 82).

| Month | Education | All prices | Source | How |
|---|---|---|---|---|
| December 2019 (2012 = 100) | 155.7 | 150.4 | MoSPI press release, 13 Jan 2020: https://www.mospi.gov.in/sites/default/files/press_release/cpi_pr_13jan20.pdf | Read; provisional |
| December 2025 (2012 = 100), the series' last | 196.0 | 198.0 | MoSPI press release, 12 Jan 2026: https://www.mospi.gov.in/uploads/latestReleases/latest_release_1768213461321_53cd35fd-1bbc-4b43-b92d-8fb67474ee74_Press_Release_of_CPI_for_December_2025.pdf | Read; provisional |
| Year to November 2026 (2024 = 100) | +3.86% (higher education +2.04%) | +6.17% | MoSPI press release, 14 Dec 2026: https://mospi.gov.in/uploads/latestReleases/latest_release_1797244360891_8394876e-f412-48b4-b0b5-0ebbf643aa45_Press_Release_of_CPI_for_November_2026.pdf | Read; provisional |

From the middle of 2012 to December 2025 that is about 5.1% a year for education and 5.2% for all prices. MoSPI's *Comprehensive Modular Survey: Education, 2025* covers school education only, and its section 1.2 says why it can't be set beside the round of 2017-18, so no yearly rise was taken from it.

## Check a tip (`/tip-check`)

Checked on **23 December 2026**. Every address the page links to was opened that day.

| What the page says | Source | How |
|---|---|---|
| Groups where some members post false profits and praise the "expert" | SEBI press release 65/2026, 22 Oct 2026, https://www.sebi.gov.in/sebi_data/attachdocs/oct-2026/1792675550417.pdf | Read |
| People posing as registered firms, money sent to other people's accounts, fake apps | SEBI press release 76/2026, 23 Nov 2026, https://www.sebi.gov.in/sebi_data/attachdocs/nov-2026/1795578311073.pdf | Read |
| No honest firm promises a sure return; report fraud to 1930 | SEBI investor site, *Pump and Dump*, https://investor.sebi.gov.in/pdf/Pump%20and%20Dump%20Scam%20final.pdf | Read |
| Brokers may not promise returns; keep passwords and OTPs to yourself | SEBI, *FAQs on Stock Broker*, Q23 (see "Your first real order") | Read |
| Trading on news that isn't public is against the rules, however it reached you | SEBI (Prohibition of Insider Trading) Regulations 2015, as amended to 12 Mar 2025, reg. 2(1)(g) and 4(1), https://www.sebi.gov.in/sebi_data/attachdocs/aug-2026/1786963663321.pdf | Read |
| Pushing a price is banned | SEBI (PFUTP) Regulations 2003, reg. 4(2)(a) and (e), https://www.sebi.gov.in/acts/pfutpregu.pdf | Search text |
| A listed company must tell the exchange about important orders | SEBI circular of 13 July 2023 on LODR reg. 30, https://www.sebi.gov.in/sebi_data/attachdocs/jul-2023/1689245602256.pdf | Read |
| The same for deals and bonuses | LODR reg. 30 and Schedule III | Search text |
| Series BE and BZ | NSE, *Legend of series*, https://www.nseindia.com/static/market-data/legend-of-series | Read |
| NSE publishes lists of shares under extra watch | NSE's daily file of indicators. We have it since December 2026: `docs/extra-watch-2026-12.md` | Read |
| Long and short ASM: what each stage does, and that it isn't an adverse action | NSE, *FAQs on ASM* v1.2, 11 Aug 2026, https://nsearchives.nseindia.com//web/mediaattachment/2026-08/FAQs_-_Additional_Surveillance_Measure_ASM_20260812103311.pdf | Read |
| GSM: what each stage does, the deposit and the weekly trading | NSE, *FAQs on GSM* v1.1, 12 Jun 2026, https://nsearchives.nseindia.com//web/mediaattachment/2026-06/FAQs_-_Graded_Surveillance_Measure_GSM_Version_1.1_20260612125858.pdf | Read |
| ESM: limits of 5% and 2%, companies under ₹1,000 crore | NSE, *FAQs on ESM* v1.1, 25 Jul 2025, https://nsearchives.nseindia.com/web/sites/default/files/inline-files/FAQs%20-%20Enhanced%20Surveillance%20Measure%20%28ESM%29_25.7.2025.pdf | Read |
| What NSE's file of indicators means, column by column | Its description no longer opens on NSE's site. Read by the columns' names, and compared with NSE's list pages | Not read |
| Results are due 45 days after a quarter, 60 after the year | See "After your first buy" | Search text |

| Place | Address | How |
|---|---|---|
| Registered advisers and research analysts | https://www.sebi.gov.in/sebiweb/other/OtherAction.do?doRecognised=yes | Read; both are listed |
| SEBI Check, for UPI IDs and bank accounts | https://siportal.sebi.gov.in/intermediary/sebi-check | Opens; described in press release 76/2026 |
| Apps of registered brokers | https://investor.sebi.gov.in/Investor-support.html | Opens; described in both press releases |
| SCORES, for complaints about a registered firm or a listed company | https://scores.sebi.gov.in/ | Opens; its FAQs read |
| Telling SEBI about suspected price pushing or leaks | https://mi.sebi.gov.in/ | Read. SCORES' FAQs still print miportal.sebi.gov.in, which no longer opens |
| Report a WhatsApp message, SMS or call that looks like fraud (Chakshu) | https://sancharsaathi.gov.in/sfc/ | Read: within 30 days; reports are looked at together; for money already lost it sends you to 1930 and cybercrime.gov.in |
| Report online fraud | https://cybercrime.gov.in/ | Opens, but our reader couldn't read its text. **Not confirmed** on the site itself: 1930 is confirmed on Sanchar Saathi's page |

**Pasting a message** (checked on **25 December 2026**, when every address above was opened again):

| What the page says | Source | How |
|---|---|---|
| How to look a registration number up: choose Research Analyst or Investment Adviser, search by number, compare the name, phone and email | SEBI's list, https://www.sebi.gov.in/sebiweb/other/OtherAction.do?doRecognised=yes, and its two pages for those kinds | Read. Some entries have no phone or email |
| Fraudsters pose as registered firms | SEBI press release 76/2026 | Read |
| Advisers may not promise a return | SEBI, *FAQs on Investment Advisers*, Aug 2025, https://www.sebi.gov.in/sebi_data/faqfiles/aug-2025/1755174193178.pdf | Read |
| About 88 in 100 people who traded options and futures lost money in the year to March 2026 | SEBI's study of August 2026 (87.7% of individuals), https://www.sebi.gov.in/sebi_data/attachdocs/aug-2026/1787233506209.pdf | Read |
| SEBI's market intelligence site promises no reply | https://mi.sebi.gov.in/ | Read: it mentions no complaint number or answer |
| Online fraud | https://cybercrime.gov.in/ and 1930 | Opens |

**SME shares** (checked on **26 December 2026**):

| What the page says | Source | How |
|---|---|---|
| Bought and sold in fixed lots, a size for each price band | NSE, *Trading lot sizes* of the Emerge platform, https://www.nseindia.com/static/products-services/emerge-sme-trading-lots, and *Trading system*, https://www.nseindia.com/static/products-services/emerge-sme-trading-system | Read |
| How many shares are in a share's lot | The column `NewBrdLotQty` of NSE's daily price file | Read. On 24 December every SME share's traded amount was a whole number of these lots |
| There can be few buyers when you want to sell | SEBI, *Report of the Working Group on SME provisions*, Oct 2026, section 7: "the ability to exit an investment may be affected", https://www.sebi.gov.in/sebi_data/commondocs/oct-2026/WG%20Report%20for%20Review%20of%20SME%20Provisions_p.pdf | Read |
| Results twice a year instead of four times | LODR reg. 33(5), as quoted in SEBI's board paper of April 2023, para 3.6.2, https://www.sebi.gov.in/sebi_data/meetingfiles/apr-2023/1681702875120_1.pdf. SEBI's press release 85/2026 still sets half-yearly reports for SME companies | Read in the board paper, not in the regulation itself |
| SEBI decided to let single shares trade and to stop requiring market makers, from days still to be named | SEBI press release 85/2026, 22 Dec 2026, items 1.2.4 and 1.2.6, https://www.sebi.gov.in/sebi_data/attachdocs/dec-2026/1798102768606.pdf | Read |
| Series ST and SZ are trade for trade | NSE, *Legend of series*, https://www.nseindia.com/static/market-data/legend-of-series | Read |
| ASM and ESM cover SME shares | NSE's FAQs on ASM and ESM, above | Read |
| BSE's list of securities, with Active, Suspended and Delisted | https://www.bseindia.com/corporates/List_Scrips.html | Opened |
| Announcements to BSE | https://www.bseindia.com/corporates/ann.html | Opened |
| Turnover, "2W Avg Qty", 52-week high and low, price band, announcements and financials on a company's page | A company's page on https://www.bseindia.com/ | Opened, for one company |

## The IPO page (`/ipo`)

Checked on 25 December 2026. "New to IPOs?" (added 2 January 2027; the lot and the draw are the rows on steps below), "How applying works", the chance shown beside the bids, and the note on the grey market premium rest on these.

| Where | What it says | Source | How |
|---|---|---|---|
| Steps | Apply through a broker by 4 pm and approve the UPI request by 5 pm on the closing day (T); shares allotted T+1; money freed by 4 pm and shares credited by 6 pm on T+2; trading on T+3 | SEBI Master Circular, Feb 2026, Annexure XXIII, pp. 138–139: https://www.sebi.gov.in/sebi_data/attachdocs/feb-2026/1770636136785.pdf | Read |
| Steps | Cut-off price: only for small investors, accepts any price found inside the range. They can cancel until the close. Only the application amount is blocked | SEBI ICDR FAQs, May 2025, 5.4, 5.5 and 11.6: https://www.sebi.gov.in/sebi_data/faqfiles/may-2025/1747290561386.pdf | Read |
| Steps | Smallest application ₹10,000–15,000 (reg. 47); SME two lots, above ₹2 lakh (reg. 267); one lot each by draw when there are too few | SEBI (ICDR) Regulations 2018, amended to 21 Mar 2026: https://www.sebi.gov.in/sebi_data/attachdocs/mar-2026/1774592300989.pdf | Read |
| Chance | Asked for 9.37 times over, yet 1,75,000 of 2,00,000 applicants got a lot | The same regulations, Schedule XIV, example B. An example, not a record | Read |
| Steps | 20% on a gain within 12 months | The row under "After your first buy" | Search text |
| SME | The minimum is to fall to ₹1 lakh, after a notification in the Gazette and 90 days | SEBI press release 85/2026, 22 Dec 2026: https://www.sebi.gov.in/media-and-notifications/press-releases/dec-2026/key-decisions-taken-in-the-sebi-board-meeting-dated-22nd-december-2026_106422.html. We couldn't open its text, so this is as All India Radio reported it: https://newsonair.gov.in/sebi-approves-series-of-regulatory-reforms-aimed-at-improving-market-access/ | **Not confirmed** on SEBI's own text; no date known |
| GMP | Unofficial and unverified, no settlement guarantee; investors told not to treat it as a sign of the listing price, and intermediaries to stop publishing it | SEBI press release 75/2026, 23 Nov 2026: https://www.sebi.gov.in/sebi_data/attachdocs/nov-2026/1795441481174.pdf | Read |

**Our own counts.** `backend/data/ipo_record.json` is worked out from NSE's list of past issues and its end-of-day files. Checked against SEBI's study of 2 September 2024
(https://www.sebi.gov.in/sebi_data/attachdocs/sep-2024/1725270963087.pdf), which covers 144 IPOs from April 2021 to December 2023 and found 108 (75%) up on the first day: ours has 141
for those dates, 106 of them (75%) up.

**Couldn't be confirmed:** how often small investors got shares. The exchanges publish it issue by issue, and we hold none of it, so the page says so.

## The calendar

Checked on **1 January 2027**.

| Where | What it says | Source | How |
|---|---|---|---|
| Calendar | The days NSE is shut in 2027, and the days nothing settles | NSE's holiday list: https://www.nseindia.com/products-services/equity-market-timings-holidays (the data behind that page) | Read |
| Calendar | Muhurat trading takes about an hour: 2:20 to 3:30 pm on 8 November 2026 | Business Today, 19 October 2026: https://www.businesstoday.in/markets/stocks/story/muhurat-trading-2026-nse-bse-announce-diwali-timings-check-full-schedule-562486-2026-10-19. NSE's own circular wasn't opened. The time for 29 October 2027 isn't announced | Read |

## ETFs you own

Opened on 2 January 2027. The rules are in `etfTaxKind` in `frontend/lib/etfHeld.ts` and `sttRate` in `frontend/lib/paperBook.ts`; the figures are `monthsListed`, `longOther` and `sttEtf` in `frontend/lib/rules.ts`.

| Where | What it says | Source | How |
|---|---|---|---|
| Tax, ETFs of Indian shares | As listed shares: 20% up to 12 months, then 12.5% above ₹1,25,000 a year | ICICI Prudential Mutual Fund, *Snapshot of Mutual Funds Taxation 2026-27*, https://www.icicipruamc.com/blob/knowledgecentre/tax_reckoner/Tax%20Reckoner%202026-27.pdf, the row on equity oriented funds (65% or more in Indian shares) | Read |
| Tax, gold, silver and foreign ETFs | Long-term after more than 12 months, 12.5%; before that, the income rate. Funds of funds of the same kind need 24 months | The same, the row "Gold ETF, Silver ETF & International ETF (except Debt ETF)" | Read. Some websites say 24 months for silver ETFs; we follow this document |
| Tax, bond ETFs | More than 65% in debt and bought since April 2023: always the income rate | The same, the row on specified mutual funds | Read |
| Tax, bond ETFs bought before April 2023 | Long-term after more than 12 months, 12.5%; a debt fund that isn't listed needs 24 | The same row: "> 12 Months^ / >24 Months", where ^ is "In case of Listed mutual funds" | Read word by word on 2 January 2027 |
| Tax, no free part | The ₹1,25,000 is only for listed shares and share funds | The same; s. 198 above | Read |
| STT | Delivery: 0.001% on the sale of an ETF, nothing on buying. None on gold, liquid and gilt ETFs and some international ones | Zerodha, *STT on ETFs*: https://support.zerodha.com/category/account-opening/charges-at-zerodha/articles/stt-etfs | Read through a summary, not word by word |
| Other charges | Exchange fee, stamp duty, GST and the depository fee as on shares | Zerodha, *Charges*: https://zerodha.com/charges/ | Read. It doesn't mention ETFs |
| In a plan: not every broker buys them each month | "Some platforms provide recurring features" | INDmoney, *Index Fund vs ETF*: https://www.indmoney.com/blog/mutual-funds/index-fund-vs-etf-india | Read through a summary |
| The same: a charge, and a demat account | ETFs "may involve brokerage charges" and need a demat account | HDFC Mutual Fund, *Index Fund vs ETFs*: https://www.hdfcfund.com/learn/blog/index-fund-vs-etfs-top-differences-every-indian-investor-must-know | Read through a summary |

**Our reading:** the STT page doesn't name silver; we take it as gold. Foreign ETFs are counted without STT, though the page says "some". On ₹1 lakh the difference is ₹1.
**Not worked out:** the ETF of half shares and half bonds, and those of REITs and InvITs. The share of Indian shares decides, and we don't hold it. Where the kind isn't known, STT is counted as on shares' ETFs.
**Couldn't be opened:** NSE's pages on charges and ETFs, and incometaxindia.gov.in.

## ETFs (`/etfs`)

Checked on 1 January 2027. The words are in `frontend/lib/etf.ts` and `frontend/components/next/pages/etfs/EtfView.tsx`.

| Where | What it says | Source | How |
|---|---|---|---|
| Before you place an order | The exchange has to show an iNAV. For Indian shares it may be at most 15 seconds old; for bonds, gold, silver and foreign shares it can be updated a few times a day or rest on earlier prices | SEBI circular SEBI/HO/IMD/DF2/P/CIR/2022/69, 23 May 2022, as copied on https://taxguru.in/sebi/sebi-circular-development-passive-funds.html | Read in the copy. We didn't open SEBI's own file, and don't know whether the rule has changed since |
| A wide gap, foreign shares | Fund houses may put only so much money abroad. Once at the limit they can't make new units, and the price can rise above the value | Zerodha, Z-Connect, 26 Mar 2024: https://zerodha.com/z-connect/varsity/international-etfs-will-stop-accepting-fresh-inflows-heres-what-it-means | Read |
| The same | Funds stopped taking money for foreign shares again in 2026; look at an ETF's premium before buying | Business Today, 18 July 2026: https://www.businesstoday.in/mutual-funds/story/why-are-mutual-funds-stopping-international-sips-heres-how-sebis-overseas-investment-cap-works-543752-2026-07-18 | Read |
| Why two prices | Large traders and market makers gain by closing a gap, which usually keeps it small | The Z-Connect article above; the circular asks for at least two market makers for each ETF | Read |
| You need a demat account | Fund units don't need one, ETFs do | AMFI, the row on demat accounts above | As there |

**Couldn't be opened:** AMFI's page on ETFs (not found) and NSE's (no answer). **Our own figures:** prices from NSE's end-of-day files, NAVs from AMFI's daily file; how they are put together is at the top of
`backend/stocksense/etf.py`. The page doesn't say that a particular ETF has stopped making units, because nothing we hold shows it.

## The Union Budget

Checked on **2 January 2027**. The figures of today's rules are in `frontend/lib/rules.ts`; what to do when they change is in [budget-day.md](budget-day.md).

| Where | What it says | Source | How |
|---|---|---|---|
| Next Budget | Expected on 1 February 2027; no official announcement found | https://www.freepressjournal.in/business/union-budget-2027-28-countdown-begins-nirmala-sitharaman-holds-crucial-talks-with-it-sector-ahead-of-february-1 (19 Nov 2026); https://mfanalyser.com/news/budget-2027-date-february-1-what-happens-and-when, 18 Dec 2026 ("not yet notified"); https://www.arthneeti.com/budget-2027, 1 Jan 2027. The day of the last one was announced on 12 January 2026: https://www.newsonair.gov.in/union-budget-2026-27-to-be-presented-on-february-1 | Read |
| Next Budget | 1 February 2027 is a Monday and not a trading holiday | The 2027 holiday list, at https://zerodha.com/marketintel/holiday-calendar/ and https://www.angelone.in/news/market-updates/stock-market-nse-bse-trading-holiday-calendar-2027-for-equity-and-derivatives-segments, which cites the exchanges' circulars of 22 Dec 2026. No notice about Budget day itself was found | Read |
| October 2004 | Long-term gains on shares tax-free, 10% on short-term ones, STT begins | https://www.businesstoday.in/latest/economy/story/bt-explainer-how-securities-tax-policies-like-ltcg-have-evolved-565339-2026-11-03; https://www.goodreturns.in/news/2018/02/01/union-budget-2018-ltcg-tax-10-on-equity-gains-over-rs-1-667993.html; STT from 1 Oct 2004: https://ies.gov.in/arthapedia/concept/securities-transaction-tax-stt | Read |
| 2008 | Short-term 10% to 15% | Business Today, as above | Read |
| April 2018 | 10% above ₹1 lakh after a year; gains up to 31 Jan 2018 protected | Morningstar India, https://www.morningstar.in/posts/44689/key-highlights-of-budget-2018.aspx; Goodreturns, as above | Read |
| April 2020 | Dividends taxed with the person who receives them | https://en.wikipedia.org/wiki/Dividend_distribution_tax (Finance Act 2020) | Read |
| April 2023 | Bond funds taxed like income, added to the Bill after the speech | https://icicidirect.com/research/equity/finace/all-about-finance-bill-2023 | Read |
| 23 July 2024 | 15% to 20%; 10% to 12.5%; ₹1 lakh to ₹1.25 lakh, for the whole of 2024-25 | PIB, https://static.pib.gov.in/WriteReadData/specificdocs/documents/2024/jul/doc2024726355001.pdf and doc2024723352501.pdf | Read |
| February 2026 | Rates on shares and funds unchanged; STT on futures and options raised | Budget speech, PIB, https://static.pib.gov.in/WriteReadData/specificdocs/documents/2026/feb/doc202621775901.pdf | Read |
| Budget days | The days of the 15 full Budgets since 2012 | https://en.wikipedia.org/wiki/Union_budget_of_India; its "22 July 2024" is wrong, PIB has the 23rd | Read |
| The market | 4 of 15 days up, −2.5% to +4.7%, typically 1.1% against 0.5% | Our own count from NSE's index closes: `backend/stocksense/budget_days.py` | Counted |

**Couldn't be opened:** indiabudget.gov.in and the pages of pib.gov.in refuse automated reading, nseindia.com timed out. The history before 2024 rests on news and explainers, not on the Acts.

## The theme on sugar and ethanol

Checked on **2 January 2027**, for `backend/stocksense/theme_words.py`.

| Where | What it says | Source | How |
|---|---|---|---|
| The government decides a lot | The Union cabinet sets the least that mills pay for cane (the FRP), each season | https://www.angelone.in/news/economy/sugarcane-frp-raised-to-365-quintal-for-2026-27-season-farmers-to-benefit-from-higher-returns | Read |
| The same | On 16 October 2026 the state oil companies' tender for November 2026 to October 2027 left out ethanol from cane juice, sugar, syrup and B-heavy molasses; C-heavy molasses and grain stay in | https://www.oneindia.com/india/sugar-prices-surge-stocks-fall-why-india-is-shifting-its-ethanol-policy-8239759.html | Read |

Look at the second again when the tender for the year from November 2027 comes out.
