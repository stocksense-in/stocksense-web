# World news (`/geopolitics-engine`)

**Question:** "Something big is in the news. Does it matter for Indian shares?"
**Primary action:** choose what happened and see what sectors did before.
**Lives in:** Explore › World news

## Content order

1. **In today's news:** which sectors the headlines mention, in one line.
2. **What happened last time:** choose an event, see the sectors that moved clearly.
3. **Headlines.**
4. **How this works** (closed).

**The main change:** the classic page opens with a red alert and pulsing dot every day, whatever the news. That teaches people to react. This page's lesson is the opposite: most events move sectors less, and less reliably, than headlines suggest.

## Wireframe: phone

```
World news
Most headlines matter less to your
investments than they seem to.

In today's news
Oil & gas · Banks · IT        2h ago
 14 headlines ▸

What happened last time
When [ crude oil jumps       ▾ ]
After ( 1 day | 3 days | 10 days )
Happened 41 times since 2012

Moved clearly
┌──────────────────────────────────┐
│ Oil & gas         −1.2 points    │
│ behind Nifty 50 on average       │
│ worse in 27 of 41                │
│ ◄──────●───┼──►  usual range (i) │
└──────────────────────────────────┘
No clear pattern in 11 sectors    ▸

Some will look clear by chance.
How this works                    ▸
```

Figures and horizons are examples; events, horizons and counts come from the study.

## Wireframe: desktop

```
World news
┌ What happened last time (8/12) ─────────────┐ ┌ In today's news (4/12) ───┐
│ When [crude oil jumps ▾] After (1|3|10 days)│ │ Oil & gas   6 headlines   │
│ Sector     Against Nifty 50   Range   Cases │ │ Banks       3             │
│ Oil & gas  −1.2 points        ◄─●─┼►  27/41 │ │ Headlines                 │
│ No clear pattern in 11 sectors ▸            │ │  Title · source · 2h ago  │
└─────────────────────────────────────────────┘ └───────────────────────────┘
```

## Blocks

| Block | Data and functions | Components |
|---|---|---|
| Today's sectors | `api.geopolitics(10)`: `exposure` (`sector`, `label`, `headlines`), `updated_at`, `timeAgo` | list, Badge |
| Events | `api.analogues()`: `events` (`label`, `rule`, `occurrences`), `horizons_days`, `notable_share` | select, Segmented control |
| Sector results | `api.analogue(code)`: `mean_excess_pct`, `ci_low_pct`, `ci_high_pct`, `hit_rate`, `n`, `notable` | rows or Table, range Meter |
| Headlines | `geo.events` (`title`, `source`, `published`, `link`) | link list, five then **Show more** |

**Only notable sectors show first.** The rest sit under "No clear pattern in N sectors", which is itself the finding. If none are notable: "No sector moved clearly after this. That's common."

**Percentages against an index are "points"** ("1.2 points behind Nifty 50"). `Change` colours apply, since this is relative gain or loss. The range uses neutral ink.

**Address:** `/geopolitics-engine?event=<code>&days=<n>`, so a view can be shared.

## States

- **News unavailable:** "Today's headlines aren't loading. The history below still works." **Try again**
- **Study unavailable:** "The history isn't loading." The news still shows.
- **No sectors in today's news:** "Nothing in today's headlines points at a particular sector."
- **Few cases** (`n` under 20): "Only 12 cases: treat this as a hint."
- **Loading:** three rows; when the event changes, old rows dim.
- **Long:** headlines wrap to three lines.

## Copy

| Where | Text |
|---|---|
| `h1` | World news |
| Lead | Most headlines matter less to your investments than they seem to. |
| Clear | Moved clearly |
| Range InfoTip | The average move could really be anywhere in this range. If it crosses the middle line, we can't say which way the sector goes. |
| Chance | {share} of rows look clear at this length of time; chance alone would give about 5%. |
| Under everything | What happened before, not what will happen. If you're investing for years, you rarely need to act on the news. |
| How this works | How events are chosen (`rule`), how sectors are matched to headlines (keyword rules), and what's left out |

## Accessibility

- The event picker is a labelled select. Horizons are a radio group.
- Each range has text: "Average −1.2 points, likely between −2.0 and −0.4".
- Labels such as "risk" are words, never only colour.
- No pulsing or blinking.

## Dropped from the classic page

| Dropped | Why |
|---|---|
| Red alert, ⚠ and pulsing dot | False urgency every day |
| "Risk", "opportunity" and "haven" colours on sectors | They read as advice, and come from keyword rules |
| Sensitivity bars | A share of headlines isn't a strength of effect |
| All sectors in one table | Most rows show no pattern |
| "Geopolitics Engine", "Global pulse feed" | Jargon |

## Acceptance

- [ ] Nobody reads the page as telling them to trade today: check with three people.
- [ ] Sectors without a clear pattern are never listed beside those with one.
- [ ] Every average shows its range and number of cases.
- [ ] History works when the news feed is down, and the reverse.
- [ ] A shared address opens the same event and number of days.
