# Reading the mutual fund side as two sceptics, January 2027

The same exercise as for [company pages](company-read-2027-01.md): is the figure right, and does the sentence made from it follow? Two readers:

- **E**, 52, has a fixed deposit coming due and was told a debt fund is "the same but better". Wants to know what can go wrong.
- **F**, 31, runs three SIPs picked from a list sorted by return. Wants to know if the winners were good or lucky.

Read in full, every sentence on the page (33 funds, values to 31 December 2026):

- **Shares:** UTI Nifty 50, ICICI Large Cap, HDFC Mid Cap, Nippon Small Cap, HSBC Small Cap, Parag Parikh Flexi Cap, Sundaram Multi Cap, Sundaram ELSS,
  SBI Healthcare, ICICI Technology, Nippon Taiwan.
- **Bonds and deposits:** Bandhan Liquid, Mahindra Manulife Liquid, SBI Overnight, PGIM Ultra Short Term, Bank of India Short Term, ICICI Corporate Bond, SBI Gilt,
  Bank of India and DSP Credit Risk, Edelweiss AAA Jun 2027 index, Bharat Bond 2032.
- **Mixed and others:** SBI Aggressive Hybrid, HDFC Balanced Advantage, Quant Multi Asset, Kotak Arbitrage, HDFC LargeMidcap-and-gilts index, HDFC Retirement Equity,
  ICICI Life Cycle 2036, Franklin Income Plus Arbitrage, Mirae S&P 500 Top 50, SBI Gold, Mirae Silver.

Also read: the lists of sectoral funds, funds of funds and credit risk funds, Funds side by side, and what Money to invest and the goal planner name.

Four kinds on the wish list couldn't be read. We list only the direct plan's growth option, so there are no funds that only pay out (IDCW), and regular plans appear as
what they cost beside the direct one. AMFI's files don't say which funds are closed to new money or how large a fund is, so the pages can't either.

## Against AMFI's files

31 funds, 248 figures, worked out again from AMFI's raw daily files with a parser and sums of its own, without the site's code:

| What | Result |
|---|---|
| Return over 1, 3 and 5 years; worst fall; ₹10,000 over 5 years; a ₹5,000 SIP over 3 years; the regular plan's gap over 3 years | all agree |
| Swings | all agree but DSP Credit Risk (6.32 against 6.15: one week more or less, and one week there is a jump) |
| Smallest one-time amount | 14 weren't read by the second parser ("Rs. 5,000/-"); compared by eye, all agree |
| The middle fund of five categories over 1, 3 and 5 years | within 0.12 points for Liquid and Mid Cap, 0.3 for Pharma; Small Cap up to 1.2 over one year, where the second count had 38 funds and the site 37. Which one it is wasn’t found |
| Share of 3-year stretches ahead of similar funds | typically 2–3 points apart, because the site also counts funds that closed. For liquid funds up to 26 points: they differ by hundredths, so the count turns on next to nothing (see 13) |
| Worst fall by daily values (20–24 March 2020) | deeper than ours by 2 to 4 points, because ours uses one value a week (see 14) |

What AMFI publishes is copied right. Nearly everything below is about what the site made of it.

## What was wrong

How bad: **1** tells someone the opposite of what is true. **2** misleads or contradicts itself. **3** unclear or untidy. "Funds" is how many of the 1,771 had it.

### Mended, each as a class with a test

| # | What | Funds | How bad | How it is now |
|---|---|---|---|---|
| 1 | "Ahead of similar funds 98% of the time" where the similar funds weren't similar: pharma beside banks, gold beside Nasdaq. ITI Pharma goes from 98% to 3% against other pharma funds, HSBC Infrastructure from 97% to 14%. | 894 in mixed categories, 364 with such a figure | 1 | 281 are compared inside 20 narrower kinds. 479 have nothing fair to compare them with, and the page says so. Of 153 that still have a figure, 64 moved by more than 20 points. |
| 2 | "Opened after the crash of 2020" about funds that lived through it under another fund company's name (L&T to HSBC, Principal to Sundaram). Their fall was missing. | 52 | 1 | 51 records are joined where the values meet, with a line that part of it is another company's work. Three without a match say "we hold its values only from…". |
| 3 | A return that came in one week read as yearly earnings: Bank of India Credit Risk, 28.0% a year over 5 years, 5.8% without the weeks in which written-off loans paid back. | 14 | 1 | Said first on the page, in lists and side by side. The readings use the return without it. |
| 4 | "Steady, and ahead of similar funds" about funds that had fallen 20% or more. | 180 | 1 | "Steady" is gone, and a fall of 20% or more is in the first line. |
| 5 | The planner's checks passed bond funds that had once lost a borrower's money, because nothing looked at the fall. | 38 fell over 5%; 8 in kinds the planner uses | 1 | A limit by kind: 5%, liquid 1%, arbitrage 2%. The checks show it. |
| 6 | "Did better than NIFTY 50 index funds in all 183" stretches. The average began in July 2018, and 80 earlier starts were left out without a word. Sundaram ELSS was behind in 74 of those 80. | 243 share funds as old as that | 1 | The index average starts with our data (189 of 263). Averages of other kinds can't go back further fairly, so the page says how many starts are not in the count and why. |
| 7 | "Hasn't been through a fall that deep" about a fund that fell 46% in its own short life. | 57 | 2 | Not said of a fund that has fallen 30% or more. |
| 8 | "Its bonds fall due" wasn't said: a fund that ends in 2027 looked like one without an end. | 82 bond index funds, 9 life-cycle funds | 2 | The year, what happens then, and that selling earlier is another matter. |
| 9 | "Can this money wait?" had one answer for bond funds. Overnight and long gilts aren't the same. | all | 2 | By what the fund holds, from a day to five years, also where only the name says it. |
| 10 | Funds of funds and mixed index funds counted as half shares in the check-up and for tax, whatever their names said. | about 24 | 2 | Counted by what the name says. |
| 11 | "Too new", "15 years old" and the checks went by the launch date, not by the years of values we hold. | funds with a late first value | 2 | Judged on the years we hold; the age is still given. |
| 12 | Side by side over 5 years: HDFC Mid Cap's worst fall is 16%. It fell 38% just before the dates. | any pair open in 2020 | 2 | "−38% before these dates" under the figure, when it was over 3 points deeper. |
| 13 | "Behind similar funds more often than not", 0% of the time, for an overnight fund a tenth of a point a year from the middle one. | 141 of 288 debt funds with the figure | 2 | "But the gap is small", in the same sentence. |
| 14 | The worst fall looked like the worst day. It is by weekly values. | all | 2 | The note beside the figure says so. |
| 15 | "It needs a longer record" where the missing thing was anything to compare with. | 479 | 2 | "Nothing fair to compare it with". |
| 16 | A launch date in 1900, and smallest amounts of ₹0 or ₹20 crore. | 1 and 9 | 3 | Not known. |
| 17 | "Worst fall 0%, about as deep as the typical fund." Two liquid funds a hundredth apart called "bumpier". | liquid and overnight | 3 | "Barely falls, like others of its kind." No word for hundredths. |

### Not mended, and why

| What | How bad | Why not |
|---|---|---|
| PGIM Ultra Short Term shows a fall of 30% in September 2019 that came back in two weeks. | 2 | AMFI's own file has those values in both plans. It is probably a slip, and it is the only debt fund like it, but one fund's history isn't ours to correct without a source. The planner leaves it out. |
| Sundaram Multi Cap, LIC Healthcare, HSBC Next 50, Baroda BNP Consumption and about five more changed hands, and their older values aren't joined. | 2 | The values don't meet closely enough to be sure. Each says from when we hold its values. |
| Funds of funds on foreign ETFs (Mirae S&P 500 Top 50, FANG+, Hang Seng Tech) rise and fall with the ETF's price in India, which has stood far from its value. | 2 | Needs the ETF's gap by day beside the fund. The ETF pages have today's. |
| Income-plus-arbitrage funds of funds carry a fall from when they held shares (Franklin 27%, HDFC 21%). | 2 | AMFI doesn't date a change of mandate. |
| Closed to new money, fund size and most expense ratios aren't shown. | 2 | Not in the files we hold. |
| Axis Children's Fund is listed twice. | 3 | Two lock-ins, two codes, both real. |

## Who gets what suggested

₹100, ₹500, ₹5,000 and ₹1 lakh, once and every month, for 6 months, 3, 7 and 15 years, careful, balanced and bold: 96 people.

- **No shares for money needed within three years**, for anybody. This is now a test over more amounts, years and goals than the grid. Six months goes to a liquid fund, three years to a short-duration one.
- **Smallest amounts:** every fund named takes the amount, in 90 of 96. The other six are ₹100 or ₹500 a month for 7 to 15 years. They get DSP Aggressive Hybrid, which asks ₹1,000 once, as no fund of that kind asks less. AMFI's
  file has the one-time amount only, and the page says that a SIP can often start lower.
- **Risk:** shares go from 40% to 85% with years and nerve. ₹100 a month goes all into bonds for a careful person, as it can't be divided.
- **First named:** Navi Nifty 50, Parag Parikh Flexi Cap, HDFC Mid Cap, Kotak Small Cap; ICICI, Nippon, HDFC or Franklin Corporate Bond; ICICI or Nippon Short Term; Mahindra Manulife, Aditya Birla or Franklin Liquid; UTI or Quantum Gold.
  None has a one-off gain or fell beyond its kind's limit.
