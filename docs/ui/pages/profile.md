# My profile (`/profile`)

**Question:** "What does StockSense assume about me, and what does that change?"
**Primary action:** **Save and see what fits** the first time; afterwards changes save themselves.
**Lives in:** Plan › My profile. The same form opens as a Sheet from any **Change** link.

## Content order

1. Four questions: amount, time, risk, sectors (optional).
2. **What this means for you:** what a plan puts in companies you pick, or why nothing (`shareWords`), and which checks.
3. What uses it.

## Wireframe: phone

```
My profile
We use this to size your plan and
choose which companies to show.
Saved in this browser only.

How much do you have to invest?
[ ₹ 1,00,000 ]   1 lakh
●─────────────────

How long can you leave it?
( 3 months | 1 year | 3+ | 5+ )

If shares fell by a third, you'd
┌──────────────────────────────────┐
│ ( ) Sell to stop the loss        │
│     Large companies, little debt │
│ (•) Wait it out                  │
│     Large and mid-sized          │
│ ( ) Add more                     │
│     Smaller ones too             │
└──────────────────────────────────┘
Any sectors you prefer?  Optional  ▸

What this means
₹1,00,000 is too little to spread,
so a plan keeps it in funds.
We'll check: size · score 55+ ·
debt ≤ 1 · no pledges · no red flags
═══ [ See your plan ] ══════════════
```

## Wireframe: desktop

```
My profile
┌ Your answers (7/12) ───────────────┐ ┌ What this means (5/12) ──────────────┐
│ How much do you have to invest?    │ │ Balanced growth                      │
│ [₹1,00,000] ●───────               │ │ Too little to spread over companies, │
│ How long can you leave it?         │ │ so a plan keeps it in funds          │
│ ( 3 months | 1 year | 3+ | 5+ )    │ │ We'll check                          │
│ If shares fell by a third, you'd   │ │  Large or mid-sized · Score 55+ …    │
│ ( Sell ) ( Wait ) ( Add more )     │ │ [ See your plan ]                    │
│ Sectors, optional · Banks ✕ Add    │ │ Used in: A goal · An amount · …      │
└────────────────────────────────────┘ └──────────────────────────────────────┘
```

## Blocks

| Block | Data and functions | Components |
|---|---|---|
| Amount | `profile.capital`, `parseAmount`, `inWords` | NumberInput with Slider (₹10,000 to ₹10 lakh; the field accepts more) |
| Time | `HORIZONS` | Segmented control |
| Risk | `RISKS`, `RULES[risk].label` and `.desc` | radio cards |
| Sectors | `api.sectors`, `MAX_SECTORS` | Sheet with a searchable list; Badges |
| What this means | `sizing(p)`, `RULES[risk]` | Stat, Badge |
| Notes | `notes(p)` | Card under the answer it concerns |

**Risk names:** sell → conservative "Capital first"; wait → moderate "Balanced growth"; add → aggressive "Growth seeker". Labels come from `RULES`. The question matches `/invest` word for word.

**The Sheet version** leaves out the title, the sectors (unless opened from `/premium`) and "What this means", and its button is **Save**. Changes apply behind it when saved, not while sliding.

**A sixth sector:** today the oldest choice silently drops out. Instead, the list says "You've picked 5, the most we use. Remove one first."

## States

- **First visit:** the defaults (₹1,00,000, 3+ years, wait) show as a starting point under "Change these to match you". Nothing is saved until something changes or the button is pressed.
- **Saved:** "Saved" appears beside the title for a moment after each change, and is announced.
- **Loading:** only the sector list, inside its Sheet.
- **Error:** "We couldn't load the sectors. We'll look in all of them." The rest works.
- **Storage blocked:** "Your browser isn't saving this, so it will be forgotten when you leave."
- **Short time (3 months):** the note sits under the time answer, and the button becomes **See safer places for short-term money** → `/funds?category=Liquid`.
- **Under ₹50,000:** the index-fund note sits under the amount.
- **Under ₹10,000:** "One company, about ₹5,000" would mislead: say "Too little to spread across companies. An index fund does it for you."

## Copy

| Where | Text |
|---|---|
| `h1` | My profile |
| Lead | We use this to size your plan and choose which companies to show. Saved in this browser only. |
| Amount hint | Leave out your emergency fund. |
| Size InfoTip | At least ₹10,000 in each company, so charges stay small. Spreading out matters more than any single choice. |
| Used in | A goal · Money to invest · Fits my profile · What I own |
| Reset | Go back to the starting answers? **Reset** / **Keep mine** |

## Accessibility

- Every question is a `fieldset` or a labelled field; risk options are radios with their description attached.
- Slider and number field share a label; arrow keys move by ₹5,000, Page Up and Down by ₹50,000.
- "What this means" is a polite live region that reads one sentence: "10 companies, about ₹10,000 in each."
- Sector search reports the number of matches.

## Dropped from the classic page

| Dropped | Why |
|---|---|
| Numbered step cards | Four questions don't need steps |
| About 20 sector buttons on the page | Optional, so it's behind a row |
| Conservative, Moderate, Aggressive as the only labels | Asked as behaviour |
| "What the screen checks" as five rows | One line of chips; detail is on `/premium` |

## Acceptance

- [ ] On a 375px phone all three required answers and the button fit in a screen and a half.
- [ ] A change here shows at once on `/goals`, `/invest`, `/premium` and `/checkup`.
- [ ] Profiles saved in the classic look load unchanged; the stored shape doesn't change.
- [ ] The Sheet and the page use the same form component.
- [ ] Notes appear beside the answer that caused them.
- [ ] An amount above ₹10 lakh can be typed and is kept.
