# Did shares do better after their insiders bought? (25 December 2026)

**On average yes, and they still lost money about as often as the others.** Shares whose promoters and directors had bought
more than they sold over the past year returned about 7 percentage points more over the next year than other shares of
their size (95% interval +3 to +12). They were ahead on 14 of 18 dates. But 45 in 100 of them lost money, the same as the rest.
The gain comes from bigger winners, which anyone holding two or three shares may well not have.

The stock page used to call insider buying "one of the clearer signals of confidence", with nothing behind it. It now says what this found.

## What was tested

- **Dates:** each 30 June and 31 December from December 2016 to June 2025, bought at the next day's close, held a year, with dividends.
- **Bought:** promoters, their group, directors and key managers, in shares, on the market, with more rupees bought than sold in
  disclosures made in the year before. About 232 shares a date.
- **Against:** the average of the shares insiders hadn't bought, in the same fifth by daily turnover.
- **Fixed first:** the rules and the word "helped" were committed before any return was computed.

Code: `backend/stocksense/insider_record.py`. `python -m stocksense insider-record` prints the tables below in half a minute.

## Results

"Points" are percentage points over a year.

| What | Shares a date | Points over a year | 95% interval | Above zero | Word |
|---|---|---|---|---|---|
| Insiders bought | 232 | +7.4 | +3.0 to +12.4 | 78% of 18 | helped |
| Also: the site's two years | 326 | +5.9 | +1.5 to +10.4 | 62% of 16 | no clear difference |
| Also: ₹1 crore or more | 144 | +7.5 | +3.6 to +11.4 | 89% of 18 | helped |
| Also: same past year too | 222 | +7.0 | +3.2 to +11.2 | 83% of 18 | helped |
| Also: the middle share | 232 | +5.1 | +1.1 to +10.0 | 67% of 18 | helped |
| Also: insiders sold | 236 | -4.0 | -8.3 to +0.2 | 28% of 18 | no clear difference |

| Bought | Shares that could be traded | Insiders had bought | Points |
|---|---|---|---|
| 2016-12-31 | 1163 | 197 | +9.6 |
| 2017-06-30 | 1236 | 209 | +10.5 |
| 2017-12-31 | 1301 | 194 | +1.4 |
| 2018-06-30 | 1166 | 219 | -1.1 |
| 2018-12-31 | 1054 | 254 | -1.2 |
| 2019-06-30 | 1027 | 265 | -7.0 |
| 2019-12-31 | 993 | 256 | +6.0 |
| 2020-06-30 | 997 | 304 | +26.4 |
| 2020-12-31 | 1199 | 324 | +24.4 |
| 2021-06-30 | 1427 | 279 | +12.4 |
| 2021-12-31 | 1544 | 246 | +10.0 |
| 2022-06-30 | 1572 | 259 | +9.3 |
| 2022-12-31 | 1623 | 232 | +8.9 |
| 2023-06-30 | 1645 | 205 | +8.0 |
| 2023-12-31 | 1825 | 196 | +9.4 |
| 2024-06-30 | 1923 | 177 | -2.3 |
| 2024-12-31 | 2009 | 170 | +1.6 |
| 2025-06-30 | 2013 | 196 | +7.7 |

"The site's two years" is the window the site used until now. Its average is also above zero, but buyers were ahead on fewer than two dates
in three, so by the rules it isn't "helped". The site now looks at one year, as tested.

## What could have faked it (checked after the result)

| Doubt | What we found |
|---|---|
| The records might leave out companies that later failed | They don't: 52% of shares that have since left had some disclosure in the year before, against 57% of those still listed. Among companies still listed the gap is +6.2 |
| The trades might be dated before anyone knew | They are dated by the day of disclosure |
| It might all be the 2020 rebound | Without the two 2020 dates: +5.2 (+1.7 to +8.3) |
| It might only be tiny companies | Largest two fifths: +6.0 (+1.2 to +11.5). Smallest two fifths: +9.1 (+3.0 to +15.2) |
| It might be insiders buying after a fall, which then recovers | Set against shares with a similar past year too: +7.0 |
| A few huge winners might carry it | With every return capped at +100%: +3.7 (+1.1 to +6.2). About half of the gap is large winners |

## Limits

- Nine years, mostly good ones for small companies. From 2016 to 2019 the gap averaged only +2.6.
- No costs or taxes, and small shares are hard to buy at the closing price.
- It is an average over some 230 shares. It says little about any one of them.
- Insiders selling was followed by −4.0, but the interval includes zero (−8.3 to +0.2), so the site draws nothing from it.
