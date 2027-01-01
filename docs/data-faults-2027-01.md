# Known data faults, traced and cleared (1 January 2027)

Each fault was followed to the company's filing or NSE's own file first, then fixed by a rule for its whole class (decision 93).
Figures are from one copy of the database and the lake of 31 December 2026, before and after.

## The list we had

| What was wrong | What the filing or NSE says | Cause | Rule now | Same class |
|---|---|---|---|---|
| HEG (HEGRAPHITE) had no page | It trades on NSE | The pipeline judged the saved list of companies "fresh" by the file's time, which on GitHub is always now, so it never asked for another | The list can be downloaded on every run (`--refresh-symbols`); the saved one stands if NSE refuses. Waits for the owner, because it adds companies to the live database | 43 companies listed or renamed since 27 November |
| P/E blank though Yahoo has one | Atlanta Electricals typed its nine months' EPS (₹24.17) for the quarter's (₹5.64); Advent Hotels ₹0.53 for ₹5.28; B&B Triplewall files each EPS at a yearly rate; Axiscades lost money and sold a business | We asked that EPS and tax confirm the profit. Yahoo adds up the EPS, slips included, which is its whole difference in the cases worked through | The profit counts when all four quarters add up line by line and three of four EPS make it (`profit_proof.py`) | 50 profits proved; 10 P/Es shown that were blank, with the three below |
| Vaishali Pharma: half of Yahoo's shares | 13.05 crore shares of ₹2; the company typed 13.05 as its capital in crore rupees | Capital ÷ face value gave 6.5 crore | When the year's EPS fit the "capital" as a number of shares and not the result, it is one | Only Vaishali |
| Mittal Life Style: ten times the shares | Ten shares became one on 28 December 2026 | NSE's list of actions leaves it out; only its restated price shows it | Consolidations found from NSE's own restated price count | Only Mittal now |
| Profit as large as all sales | True in the filings mostly: a share in another company's profit, or hardly any sales | A margin divides by sales, and there it means nothing (Landsmill Green: 15,474,338%) | No margin of 100% or more, with the reason; the score leaves it out | 37 companies with a page that is up to date |
| Companies without a price, or with a false date | Hindware Home last traded on 10 December, Hitech Corporation on 21 December | Yahoo stamps the old price with today's date | NSE's last trade gives the date. The rest of the 28 have left NSE or changed symbol | 8 with a false date on 31 December |
| GSPL "merged into a company the filings don't name" | It merged into Gujarat Gas, now Gujarat Energy | The filing says "GGL", and only the other side's filings were read | The partner is read from any filing about the merger, under its name of then, or by those initials | 16 more named; 34 stay unnamed |
| Sanco "merged" | Trading stopped for an approved insolvency plan | NSE's notice calls it an amalgamation | The company's own record date decides; the page says a rescue plan | Only Sanco |
| Pioneer Embroideries' dividend, July 2022 | One dividend of ₹0.30 | NSE lists it twice in other words | Same day, amount and kind count once. An interim and a final stay two (Dr Lal PathLabs) | Poly Medicure, September 2017 |
| RELINFRA and VHLTD on NSE's insolvency list without a mark of a case | RELINFRA is shown as on NSE's list since 24 April 2026. VHLTD left the list on 31 December 2026 | None: nothing they filed speaks of a case of their own | No change | |
| Holidays of 2027 | NSE has published them | NSE lists one year at a time and the table was replaced whole, so last December was forgotten in January | Earlier years stay. A weekend day that traded counts as a session. Laxmi Pujan (29 October) is no longer "shut all day" | |

## Found by going through every figure, worst for a beginner first

| Found | Example | What was done | Companies |
|---|---|---|---|
| Sales growth from Yahoo that nothing confirms, and it counts in the score | TCI Finance 92,886% a year, Jio Financial 339% | Over 100% a year needs a filing; else left out with the reason | 79 |
| Price to book far from the filed balance sheet, so a share looks cheap | JSW Dulux 0.48, really 4.8; Zee Learn 0.07, really 0.7 | The balance sheet's, when no shares were sold since and nothing in it is in doubt | 27 |
| Dividend yield that isn't what NSE lists | Coal India 10.7%, really 6.8%; TCS 2.0%, really 4.4% | NSE's dividends of twelve months ÷ the price | 919 changed, most by a little; 52 by more than a point |
| Share under its old symbol after a change | TCI Express | Old from the day of the change | |

Nothing was found outside its 52-week range, no promoter holding under 0 or over 100%, no date in the future and no P/E on results over a year old.
Whether promoter holdings jump between quarters was not checked.

## Left as it is

- **Elcid Investments, Williamson Magor and Kalyani Commercials** haven't traded for weeks, so our chart file leaves them out and their price still carries Yahoo's date. Their last trade would have to be in that file.
- **AURUM, DPSCLTD, LLOYDSENT, 63MOONS, ABREL, BAJAJHIND and others keep a blank P/E.** Their own filings disagree: AURUM gives two owners' profits for March, and DPSCLTD's EPS rests on about 154 crore shares where its capital says 97.
- **BLS E-Services' share count** is doubled for a split its September filing had counted already. It disagrees with Yahoo's, so Yahoo's market value stands and nothing wrong is shown.
- **Very large losses against next to no sales** still show (NECLIFE, −255,108%). The word "weak" is right; the number helps nobody.
- **A share count that is right at Yahoo and old in the filings** (rights issues under way) still comes from Yahoo.
