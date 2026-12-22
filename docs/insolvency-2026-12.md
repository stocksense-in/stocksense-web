# Which companies are in insolvency, and how we know (22 December 2026)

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

## Read by hand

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
