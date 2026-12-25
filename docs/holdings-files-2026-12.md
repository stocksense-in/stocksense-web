# What brokers' holdings files contain

Read in December 2026 for "Bring in a whole list" on What I own (`frontend/lib/sheetFile.ts`, `frontend/lib/bringIn.ts`).

**How sure this is.** The brokers' help pages say where the file is and sometimes what format it has. None lists its columns. The column names below come from public code on GitHub that reads these
files. We signed in nowhere and opened no real person's file, so the first real export may still differ. That is why columns are recognised by what they mean, and why everything read is shown before it is saved.

| Broker | Where, and what format | Columns seen | Above the table |
|---|---|---|---|
| Zerodha, Console | Portfolio, Holdings: [Excel](https://support.zerodha.com/category/console/portfolio/articles/holding-report) | Symbol, ISIN, Sector, Quantity Available, Quantity Discrepant, Quantity Long Term, Quantity Pledged (Margin), Quantity Pledged (Loan), Average Price, Previous Closing Price, Unrealized P&L, Unrealized P&L Pct. Sheets: Equity, Mutual Funds, Combined | Client ID |
| Zerodha, Kite | CSV from the holdings page | Instrument, Qty., Avg. cost, LTP, Invested, Cur. val, P&L, Net chg., Day chg. | nothing |
| Groww, shares | [Reports, holdings statement](https://groww.in/help/stocks/sx-reports/what-is-a-stocks-transactions-cum-holdings-statement--96) | Stock Name, ISIN, Quantity, Average buy price, Buy value, Closing price, Closing value, Unrealised P&L | name, client code, sums |
| Groww, funds | the same | Scheme Name, AMC, Category, Sub-category, Folio No., Source, Units, Invested Value, Current Value, Returns, XIRR | name, mobile number, PAN, sums |
| Upstox | [Reports, Holdings: Excel or PDF](https://help.upstox.com/support/solutions/articles/260428-where-can-i-checked-holding-statement-for-pledged-shares-web-version-) | ISIN, Scrip Name, Current Qty, Free Qty, Freeze Qty, Locked Qty, Pledge Qty, Remat Qty, Value Date, Rate, Valuation. **No price paid** | client code, name, PAN |
| Angel One | [Portfolio: Excel](https://www.angelone.in/support/reports-and-statements/holding-statement) | Company Name, ISIN, MarketCap, Sector, Total Quantity, Free Quantity, Margin Pledged Quantity, Avg Trading Price, LTP, Invested Value, Market Value, Overall Gain/Loss, LTCG and STCG quantity and value | client code |

Code read for the columns: hirawatt/finance-tools, skarunraja20/financial_tracker and usmslm102/local-finance (Console); appydam/AKPortfolio and purnareddy9/trade (Kite); jibin2706/stock-rebalancer and
rudra-dhamecha/groww-financial-tracker (Groww shares); Vaibhav8844/ledgerly (Groww funds); this-is-thiru/wealthlens and DhananjaySarathe/stock-tax-pro (Upstox); DhananjaySarathe/stock-tax-pro and lucky-builds/Portfolio_Tracker (Angel One).

## What follows from it

- **ISIN first.** All but Kite's CSV and Groww's fund statement have one. Then the NSE symbol, then the full name. A name that is only close is always asked about.
- **Pledged shares.** Zerodha's "Quantity Available" seems to leave them out, and no page says so. We show both counts and ask.
- **Upstox's "Rate"** is the day's price, not the price paid. We ask for the price paid.
- **Everything above the headings, and every column we don't know, is dropped unread.** That is where names, PANs, phone, client and folio numbers are.
- **An Angel One file can be locked with a password.** We say it can't be opened, and never ask for the password.

## Left out

- **The CAS** (the consolidated statement from CAMS, KFintech, NSDL or CDSL) covers every broker and fund house, but it is a PDF locked with a password that is often the PAN. We won't ask for either.
- **Old Excel files (.xls)** and PDFs.

The samples in `frontend/lib/samples/` follow these layouts with made-up people and amounts.
