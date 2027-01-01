# Which companies are in insolvency, and how we know (22 December 2026, letters read since 26 December)

In insolvency a tribunal takes a company away from its board and gives it to a manager until lenders agree a rescue plan or
it is closed down. A beginner must see that before a price or a score. `stocksense/insolvency.py` reads it from the
company's own filings, `python -m stocksense insolvency-export` writes `data/insolvency.json` daily, and the API puts it on every
company as `insolvency`.

## Why NSE's category isn't enough

86 companies filed under "Corporate Insolvency Resolution Process" since 22 December 2024. 46 of them are on the site (the others
no longer trade or aren't covered). The category also holds requests nobody admitted (JPPOWER, GTLINFRA), cases set aside
within weeks (POLYCAB, VIKRAMSOLR), and other companies' cases. Many filings there say nothing but the category's name.

## The rules

Each filing's short text gives one signal: a manager or lenders' committee at work, admitted, on hold, liquidation, plan approved,
ended, asked for, about someone else, or nothing but the category. They are followed in order of date.

| Shown as | Needs | Level |
|---|---|---|
| In insolvency, in liquidation | A filing in the last two years that shows the manager, the lenders' committee or the liquidator at work, and nothing later that ends or pauses it | stop |
| Open case | Reported as admitted but no manager named yet; on hold; or a case last shown two to three years ago with no end filed | caution |
| Rescue plan | The tribunal approved a plan in the last year | caution |
| Petition, ended, unclear, older cases | What was filed, with its date | note, on the company's page only |

"Stop" and "caution" are marked on lists and kept out of anything that suggests companies. "Stop" also has no score.

## The letter comes before NSE's short line (26 December)

Hundreds of these filings say nothing in NSE's line but the category's name. The letter behind each says whose case it is. `python -m stocksense
ingest-insolvency-letters` keeps the text of every such letter of the last three years (2,651 so far: 70 are scans, 3 can't be read), and
`insolvency_letters.py` reads the covering letter, not the order stapled behind it. What it says replaces the short line.

- **"In insolvency" needs a letter that names this company as the one in the process,** or that its manager signs, within two years. Without one
  the page says "we can't tell", as a caution.
- **Part of a company:** a builder whose case a tribunal limited to some projects is a caution, "Part of this company is in insolvency".
- **An approved plan** isn't undone by the lenders' last minutes, filed days after it. A plan only the lenders approved isn't one yet.
- **Someone else's case** no longer counts as a red flag among a company's announcements either.
- **Read by hand,** because the text couldn't be: GENSOL (a scan: admitted 13 June 2025), CCCL ("the order copy", a withdrawal), Affle (a case against
  a company it holds shares in), ABHISHEK (liquidation closed, on the 20th page).

Every company marked "stop" on the site was then read, letter by letter, and all 26 are on NSE's own list of companies under insolvency, which the rules
don't use. What changed on the site, with the filing that decides it:

| Company | Before | Now | Filing |
|---|---|---|---|
| ABAN | can't tell | in insolvency | 2 Dec 2026, signed by its resolution professional |
| AGSTRA | open case | in insolvency | 21 Dec 2026, 20th lenders' meeting |
| ANKITMETAL | old case | in insolvency | 21 Jan 2026, 34th lenders' meeting, "currently undergoing" |
| ANSALAPI | in insolvency | part of it is | 12 Jan and 7 Dec 2026, limited to its Lucknow and Rajasthan projects |
| GAYAPROJ | old case | ended | 12 Sep 2025, withdrawn under section 12A |
| VISACHROME | old case | ended | 26 Sep 2025 |
| AHLWEST | old case | nothing | 9 Jan 2024, the appeal tribunal closed it |
| CCCL | old case | nothing | 9 Jan 2024, withdrawn |
| AKSHOPTFBR | can't tell | on hold | 30 Jun 2026, the manager may take no further steps |
| HITECHGEAR | can't tell | on hold | 13 Oct 2026 |
| RPOWER | can't tell | asked for | 29 Apr 2026, US Exim Bank's application |
| MADHUCON | nothing | asked for | 22 Feb 2025 |
| NIBL | nothing | ended | 21 Mar 2025, the application was withdrawn |
| SEYAIND | nothing | old case | 15 Nov 2023, admitted; nothing since |
| SVPGLOB | can't tell | nothing | 4 Sep 2026, its subsidiary's case |

On the site: "stop" 24 to 26, "caution" 7 and 7, notes 23 to 21. In the whole file: 41 to 43, 16 to 24, 92 to 83.

**Still uncertain.** DPSCLTD stays "in insolvency", but the Supreme Court ordered status quo on 18 December 2026. GOLDENTOBC, ORTEL, LAKPRE and SANWARIA have
old cases with no end filed. RELINFRA is on NSE's list, and its page says so, but nothing it filed speaks of a case of its own.
VHLTD left the list on 31 December 2026 (checked 1 January 2027).
The rules for letters were written while reading these same companies, so new ones may surprise them.

## The short lines, read by hand (22 December)

I read the filings' short texts of all 86 (first, deciding and last ones), then compared. The rules were adjusted on these same
companies, so this shows that they fit, not how they would do on new ones. The attachments were not opened: the lake has only
their links.

| Result | On the site (46) | Not on the site (40) |
|---|---|---|
| In insolvency or liquidation | 23 | 16 |
| Open case, on hold or quiet | 5 | 7 |
| Plan approved | 2 | 10 |
| Petition, ended or unclear | 14 | 3 |
| Nothing shown | 2 | 4 |

- **False "in insolvency": none found** among the 39. No later filing of theirs says the case ended.
- **Probably in insolvency, shown only as an open case: 2.** AGSTRA's 40 filings say nothing but the category; the one clear text is
  the exchange asking about "NCLT admits AGS Transact for insolvency". ANKITMETAL's last clear filing is from August 2024.
- **Can't be told from the texts: ABAN, HITECHGEAR, VISACHROME, AKSHOPTFBR, RPOWER, SVPGLOB** on the site, shown as what was filed, and
  **MADHUCON and NIBL**, whose few wordless filings are too old to show. AURIGROW, GANGOTRI and PAEL are the same, off the site.
- **Probably over, still marked as an open case: GAYAPROJ.** Its last clear filing (January 2024) shows the manager at work. It has
  filed results and new orders normally since, but its September 2025 filings don't say in words what happened.

The site now has 24 companies marked in insolvency and 7 with an open case or a plan.

The section above has replaced the cases this list left open, and these counts.

## Filed elsewhere, or long ago

- **Two of the 24 would be missed** by reading the category alone: MTEDUCARE (its manager's August 2026 filing is under "Updates") and
  VIVIMEDLAB ("COC meeting", also "Updates"). So every category is searched for the words of a case. Outside the insolvency category a
  manager's name alone never opens a case, because bidders and lenders name them too.
- **Six on the site have an old case with no end filed** and nothing recent in the category: GOLDENTOBC (2023) is marked;
  AHLWEST (2023), CCCL (2022), ORTEL (2021), SANWARIA (2021) and LAKPRE (2019) get only a line on their page. Some of these have
  gone back to normal business and some probably never did; the filings don't say.
- **Not measured:** companies that never told NSE at all, or only in an attachment.

## Limits

- "First told the exchange" is the first filing in the lake, days after the tribunal's order (Gensol's is 18 June 2025). For ANSALAPI it is
  a case about one housing project; the company's own came later.
- A case nobody writes about for two years drops from "in insolvency" to "open case". HDIL's last clear filing is January 2025 and
  Gensol's July 2025, so both change in 2027 unless they file.
- Suspended companies and very old prices are left out: suspensions are filed for many ordinary reasons and need reading of their own.

## What we say about shareholders

SEBI's [consultation paper of November 2022](https://www.sebi.gov.in/sebi_data/attachdocs/nov-2022/1668076061464.pdf) on listed companies in
insolvency says shareholders come last in the order of payment, that small shareholders can get nothing for their shares, and
that some plans take the shares to zero overnight. So the site says they "often get little or nothing" and that old shares "can be
cancelled", not that they always are.
