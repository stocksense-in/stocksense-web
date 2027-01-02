# What I own (`/checkup`)

**Question:** "Is there anything in what I own that I should look at?"
**Primary action:** **Add a holding** until there is one, then open the first thing worth a look.
**Lives in:** Portfolio › What I own

## Content order

1. **Worth now**, gain, and what was put in.
2. **Worth a look:** up to six findings, most serious first. The first also says what people usually do about it. With more than six, five show and the rest are under "All checks".
3. **Holdings.**
4. **How it's spread:** one company, one sector, shares against bonds.
5. **How this works** (closed).

The classic page explains every measure whether or not it matters to you. This one shows only what is outside its range, and keeps the rest behind "All checks".

## Wireframe: phone

```
What I own
₹4,12,000
+₹18,400 (+4.7%) in total
Put in ₹3,93,600                 (i)

Worth a look (2)
┌──────────────────────────────────┐
│ ! One company is 25% of          │
│   everything                     │
│   HDFC Bank. Under 10% is        │
│   usually comfortable.         ▸ │
├──────────────────────────────────┤
│ ! Less in bonds than your plan   │
│   12% now, 35% planned.        ▸ │
└──────────────────────────────────┘
 All checks (9) ▸

Holdings                    Sort ▾
┌──────────────────────────────────┐
│ HDFC Bank               ₹52,100  │
│ 60 shares · 25%    +₹4,100 +8.5% │
│ ✓ 6 of 7 checks                ▸ │
├──────────────────────────────────┤
│ Parag Parikh Flexi…   ₹1,15,800  │
│ Flexi cap · 28%  +₹15,800 +15.8% │
│ ✓ Passes                       ▸ │
├──────────────────────────────────┤
│ Cash                    ₹50,000  │
└──────────────────────────────────┘
How it's spread                  ▸
How this works                   ▸
════════ [ Add a holding ] ═════════
```

## Wireframe: desktop

```
What I own                                               [ Add a holding ] ⋯
┌ ₹4,12,000 · +₹18,400 (+4.7%) in total · put in ₹3,93,600 ─────────────────┐
└───────────────────────────────────────────────────────────────────────────┘
┌ Worth a look (7/12) ─────────────────────┐ ┌ How it's spread (5/12) ───────┐
│ ! One company is 25% of everything     ▸ │ │ Shares ▓▓▓▓▓▓░ 78% plan 55%   │
│ ! Less in bonds than your plan         ▸ │ │ Bonds  ▓░      12% plan 35%   │
│ All checks (9) ▸                         │ │ Gold            0% plan 10%   │
└──────────────────────────────────────────┘ │ Biggest sector: Banks 25%     │
Holding            Put in    Worth now   Gain            Share   Checks     └─┘
HDFC Bank         ₹48,000    ₹52,100    +₹4,100 +8.5%     25%    6 of 7   ⋯
```

Figures are examples, not a worked portfolio.

## Blocks

| Block | Data and functions | Components |
|---|---|---|
| Worth now | `useHoldings`, `rows`, `totals` | Stat, Change |
| Worth a look | `concentration`, `sectorShares`, `mixGap`, `level`, `LIMITS`; stock `checklist` results; `fundVerdict` | Card list, Badge, Sheet |
| Holdings | `rows`, quotes from `api.screen({ symbols })`, funds from `api.mfFund` | StockRow, FundRow, Table on desktop |
| One stock | `StockCheck` logic: `fits`, `reasons`, `checklist`, `tally` | Sheet |
| One fund | `FundCheck` logic: `fundKind`, `fundVerdict`, `rule` | Sheet |
| Spread | `assetMix`, `mix(HORIZON_YEARS[…], risk)`, `mixGap`, `sectorShares` | Meter with a plan marker |
| Add | `addStock`, `addFund`, `setCash`, `importPaper`, `MAX_HOLDINGS` | Sheet, Segmented control, NumberInput |

**New in lib:** `findings(…)` in `lib/checkup.ts`: turns the existing levels into an ordered list `{ id, title, reason, range, level }`, tested. Order: `high` before `watch`; within a level, one company, three companies, one sector, mix, then holdings with failed checks (worst count first).
A holding's failed checks become one finding per company, never one per check.

**Finding Sheet:** what we found → the range and why it is the range → what people usually do about it, in general terms ("Point new money at the part that is short; selling can mean tax and exit fees") → a link to the holding or `/invest`. Never "sell" or "reduce" as an instruction.

**Adding** is one Sheet: *Shares · Mutual fund · Cash*. After saving, it stays open with "Added Infosys. Add another?" and **Close**. **Bring in my practice portfolio** sits at the end, with "This is virtual money: use it only to try the check-up."
Those rows carry a "Virtual" Badge while they came from practice. **Decided:** holdings don't record where they came from today, so add an optional `from: 'paper'`; old saves without it still load and show no Badge.

**One reminder about funds:** units are valued at the direct plan's price. It shows only once "units" is chosen.

**Why I bought it** (added after this spec): each company's sheet has the note described in [Practice](paper-trading.md), or **Write it down**. The figures saved are from the day
it is written, which the sheet says, because we don't have those from the day of the purchase. The row says when a reason has changed or it is time to read the note again. Stored as `note` on the
holding; bringing in the practice portfolio brings its notes, and a note about real shares doesn't pass to virtual ones. After a split or bonus the gain isn't set beside the reasons, because the price typed in doesn't follow it.

## States

- **Empty:** *"See how your investments hold together."* "Add your first share or fund. It takes about a minute, and it stays in this browser." **Add a holding**. Below, closed: "Where to find these numbers": broker's holdings page; the statement (CAS) from CAMS or KFintech for funds.
- **One holding:** no "one company is 100%" alarm. Findings about spread start at three holdings or when the user says "That's everything"; until then: "Add the rest to see how it's spread."
- **Loading:** saved names show at once, with skeleton values. Findings wait until all prices are in, so they don't reorder: "Checking 5 holdings…".
- **Prices missing:** "No price yet for ITC. It's left out of the total."
- **Error on checks:** the row says "Checks not available" with **Try again**.
- **Nothing outside its range:** "Nothing stands out. Your biggest company is 7% of everything, and your mix is close to your plan." **Come back in a few months.**
- **No profile:** the mix finding is replaced by "Tell us your time and risk to compare your mix." → profile Sheet.
- **Long:** 100 holdings: show 10, then **Show all 100**; findings stay at five.

## Copy

| Where | Text |
|---|---|
| `h1` | What I own |
| Levels | Worth a look (was "watch") · Look at this first (was "Concentrated") |
| One company | One company is {share} of everything. Under 10% is usually comfortable: then even if it halves, you lose less than 5%. |
| One sector | {share} is in one sector, {sector}. Companies in a sector tend to fall together. Under 25% is usually comfortable. |
| Fund doesn't pass | {fund} has been behind similar funds more often than not. |
| Gain InfoTip | On paper until you sell, and taxed then. Over a year or more, compare it with a fixed deposit (about 7% a year) or the Nifty 50. |
| Remove | Remove HDFC Bank from this list? "This changes only what's saved here, not your real shares." **Remove** / **Keep** |
| Clear all | Remove everything from this list? **Remove all** / **Keep** (in the ⋯ menu) |

## Accessibility

- Findings are a list of buttons; each reads as its title and reason. "2 things worth a look" is announced when checks finish.
- Meters give both figures in text: "Shares 78%, plan 55%".
- In the add Sheet, errors sit under the field they concern and are tied to it; focus moves to the first one.
- Company and fund pickers are comboboxes with arrow keys, which the classic lists lack.

## Dropped from the classic page

| Dropped | Why |
|---|---|
| The introduction (about 95 words) | The empty state says what it is; the page shows it afterwards |
| A note under every measure | Notes appear with the finding that needs them |
| The add form always open | A Sheet; most visits are to look, not to add |
| "Each stock" and "Each fund" as separate long sections | Each holding's checks open from its row |
| Three-colour pass, watch and fail counts | "6 of 7 checks" and the ones to look at |

## Acceptance

- [ ] With one holding added, something useful shows and nothing alarming.
- [ ] With ten holdings on a phone, the total and every finding fit in the first screen and a half.
- [ ] Every finding states its figure and its range.
- [ ] No text tells anyone to buy or sell.
- [ ] Totals, shares and levels equal `lib/checkup.ts`; holdings saved in the classic look open unchanged.
- [ ] Virtual holdings are marked wherever they appear.

## Added after this spec: tax if you sold

One card after the holdings, for real holdings only (practice ones have theirs on Practice). It asks for the day each was bought, in one
sheet, and works out nothing for a holding without one. Adding more shares to a holding forgets its date, because it no longer has one.

## Added after this spec: regular plans

The fund search offers both plans of each fund, with a badge, and understands a name as a statement prints it ("… - Regular Plan - Growth").
A regular plan is a holding of its own, named "(Regular)" and valued at its own NAV, never the direct one. Its sheet leads with what the
commission costs a year on that amount, then 10 and 20 years as estimates, then what moving involves. One finding adds up every regular
plan held. "Is yours the regular plan?" puts right a holding saved before. The arithmetic is in `lib/regular.ts`.

## Added after this spec: bringing in a whole list

A fourth part of the add sheet, **Whole list**, and a second button when the page is empty. Choose a CSV or Excel file, or paste a table.

1. **Privacy first:** "The file never leaves this browser", above the button, and what is asked of the server afterwards.
2. **Which column is which?** Only when no headings are recognised. Each column has a menu, filled in with what it looks like, and its first cells below.
3. **What we read:** for you to settle, not found, then matched. Each line says how it was matched, or why it wasn't. Nothing unsure is brought in unless someone chooses. "Find it myself" searches the list already in the browser.
4. **Add or replace?** Only when a list exists, with nothing chosen beforehand. Replacing says what it takes away. Adding asks what to do with holdings that are in both: the file's figures, or the two added together.
5. **Afterwards** a card says how many came in and what didn't, with **Undo**, and stays until the list changes.

The layouts are in `docs/holdings-files-2026-12.md`; the reading in `lib/sheetFile.ts` and `lib/bringIn.ts`; the saving in `bringInto` in `lib/checkup.ts`.

## Added after this spec: ETFs

**Share or ETF** is one search, since both stand side by side in a demat account. A list that is brought in matches ETFs by ISIN, by a symbol they have or had, or by name.

- **Worth** is units at the last close. The row says how far that is from what they hold, or that few people trade it, or that it no longer trades.
- **Never one company.** It counts as shares, bonds or gold by what it holds; one of a single industry also counts in that sector. "What counts as what" says so for each.
- **Findings:** a gap of 5% or more, hardly any trading, one that has closed, and two that do the same job, or an ETF and a fund on one index.
- **After a split of its units** the number and the price typed in are both old. The sheet says so and has a field to put them right.
- **Tax if you sold** goes by what it holds. One whose kind we can't tell is named as left out.

The rules are in `lib/etfHeld.ts`; why, in decision 100.

## Changed after this spec: what is worth a look

- **Order:** a share that can't be sold now; too much in one, two or three companies; a share under extra watch; the mix; regular plans; funds that do the same job; funds behind their kind; companies that miss checks.
- **One cause is said once.** "One sector" and "three companies" that only repeat the finding above them stay under "All checks". When three or more companies miss checks they become one finding, with a list.
- **Every finding says what a change would cost:** the tax if all of it were sold today, held over a year and not, and the exit load where there is one. The first suggestion is always the one without tax: new money.
