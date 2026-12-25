# The beginner's path, walked and counted (25 December 2026)

Four people, one phone (375 × 812), a production build and the live API. The question: with everything the site gained in three days, does someone who knows nothing still find the one next thing to do?
Walk it again with `node scripts/path-walk.mjs http://127.0.0.1:3011` (the four walks are in `scripts/path-walks.mjs`). A script counted; nobody new to investing was watched.

**Screens** are heights of the phone. **Choices** are links, buttons and fields in the page itself, without the header and footer. A question with answers to pick from usually counts once; on the SIP rehearsal each answer counts.
**Words they wouldn't know** are the market words from a fixed list that show on the page. **Before** is `main` with decision 58 in it; **after** is this change with the first SIP (decision 61) merged.

## In all

| Who | Screens opened | Total length | Choices | Words shown | Unknown words |
|---|---|---|---|---|---|
| Student, ₹5,000 | 29 → 30 | 77.4 → 54.5 | 377 → 226 | 7,845 → 5,070 | 31 → 27 |
| Salaried, a house in 7 years | 8 → 8 | 13.7 → 13.9 | 92 → 98 | 1,547 → 1,653 | 8 → 9 |
| Sent a WhatsApp tip | 5 → 5 | 32.5 → 19.0 | 149 → 73 | 4,616 → 2,479 | 17 → 15 |
| Owns eight shares | 9 → 6 | 17.0 → 10.4 | 104 → 65 | 1,793 → 1,152 | 8 → 7 |

- **The student's two walks end in different exercises:** before, the rehearsal of an order for a share (4 screens opened); after, the rehearsal of a first fund purchase (8). The rest is the same path.
- **The saver's totals didn't fall.** The after walk also opens the SIP rehearsal's first page, and no longer goes through Money to invest by mistake. What changed for them is the way in and the end.

## The pages that hurt most

| Page | Length | Choices | Words | Way to the main button |
|---|---|---|---|---|
| Home, with a plan saved | 6.4 → 1.7 | 41 → 4 | 681 → 131 | 0 → 0 |
| Tip check, before anything is pasted | 2.9 → 1.3 | 26 → 4 | 285 → 106 | none, the box is the first thing |
| Tip check, message read | 6.7 → 3.6 | 36 → 7 | 987 → 512 | none, choosing the share is the next thing |
| Tip check, share chosen | 10.8 → 5.2 | 40 → 12 | 1,667 → 766 | 8.4 → 3.2 |
| A company (Suzlon) | 8.9 → 6.2 | 36 → 37 | 1,309 → 812 | 0 → 0 |
| First order, set up | 4.0 → 2.1 | 22 → 10 | 499 → 173 | 0.2 → 0.3 |
| First order, afterwards | 5.7 → 4.9 | 18 → 17 | 750 → 650 | 2.2 → 1.4 |
| Practice, after one trade | 2.9 → 2.3 | 12 → 12 | 236 → 162 | 0 → 0 |
| Landing | 3.2 → 2.7 | 11 → 13 | 368 → 283 | 0 → 0 |
| A lesson | 3.6 → 3.6 | 7 → 7 | 415 → 415 | 1.3 → 1.0 (lesson 1) |

## What was wrong, person by person

**The student.** The landing page's "Start learning" opened a list with two buttons that both said "Start lesson 1". After lesson 9, "See what to do next" led to a course page whose main button was the first lesson of another course.
Home then showed 13 market words before anything about them. Saving the plan jumped to a goal that said "Nothing more needed", with "Add a goal" as its main button.

**The saver.** "I have money to invest" was the only way in, and it opens the wrong page: nothing there pointed to goals. An open goal's main button was "Add a goal".

**The tip.** The main button came 8.4 screens down, after the figures, and led to the page of the company in the tip, even when the message promised a sure return.

**The owner.** No way in at all from the landing page: Menu, Portfolio, then a page of virtual money, then the right tab. With all eight shares in, the main button still said "Add a holding".

| Dead end or detour | Now |
|---|---|
| Two "Start lesson 1" buttons | "Start learning" opens lesson 1; the course that isn't next is folded |
| Course done, then the first lesson of another course | The last quiz and the course page name the next step on the path |
| "Plan a goal" for someone who only has an amount | The step is "Make a plan" and opens Money to invest; each of the two pages points to the other |
| Saved plan, then "Nothing more needed" | The page stays on the plan and leads to practising it |
| An open goal, then "Add a goal" | "Rehearse your first SIP", then "Follow this goal" |
| Portfolio, then virtual money, for an owner | "I already own shares or funds" on the landing page |

## Two features, nearly the same job

- **Practice and the rehearsals.** Practice keeps shares for weeks; the rehearsals show the forms once. The path now asks for one rehearsal, a fund's for anyone with a plan, and either counts.
- **The two lists before real money** sat open under both rehearsals from the start. They are folded until a rehearsal is over or something is ticked.
- **A company's page said its score three times:** the card, the tab with six measures and the same measures in the server's words. The third is folded, and on a phone the comparison with similar companies opens with each measure.
  The words' four questions and the business card don't repeat each other: one has the accounts, the other what it sells.
- **"Before you buy" and the tip check** ask some of the same things about a company. Left alone: one starts from a company and the other from a message. Each links to the other.
- **My profile and Money to invest** ask the same three things. The profile is no longer a step of its own on the path; answering the plan fills it.
- **Money to invest and A goal** split the same money by different rules: ₹5,000 for 7 years is 56/44 in two funds on one and 55/35/10 in several on the other, because only the first folds small parts. **Fixed since:** one rule for both, `docs/ui/one-split.md` and decision 68.

## Still long, or still hard

- A company's page is 6.2 screens with 13 market words. The words explain themselves on a tap or in the lesson, but it is the hardest page on the path.
- Lessons are as long as before, 3.6 to 4.2 screens. Their text wasn't touched.
- What I own is 3.7 screens for eight shares, and no button stands out once they are in. The findings come first, and there is no single right next step.
- One of the eight, TATAMOTORS, has no price or checks in our data, because its symbol changed when the company split. **Fixed since:** its page says so and leads to the two companies it became (decision 68).
