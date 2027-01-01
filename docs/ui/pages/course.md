# Course (`/course`)

**Question:** "I've never invested. Where do I start, and how long will it take?"
**Primary action:** **Start lesson 1**, later **Continue: lesson N**.
**Lives in:** Learn › Course. Learn opens here.

## Content order

**Lesson list:** what you'll be able to do → progress and the next lesson → the nine lessons in three groups.
**A lesson:** title and minutes → the takeaway → the lesson in short parts → try it → three questions → next lesson.

The takeaway moves to the top: people who read one sentence should read that one. "Try it" comes before the quiz so practice isn't the thing people skip.

## Wireframe: phone

```
LIST                                 LESSON
Course                               ‹ All lessons          4 of 9
Learn to invest, from why            ▓▓▓▓░░░░░
to your first trade.
Nine lessons, 40 minutes in all.     How buying a share works
Free. No account.                    5 min

▓▓▓░░░░░░  3 of 9 done               ┌─────────────────────────────┐
┌──────────────────────────────┐     │ In short                    │
│ Next: lesson 4 · 5 min       │     │ {lesson.takeaway}           │
│ How buying a share works     │     └─────────────────────────────┘
└──────────────────────────────┘     {body, one paragraph at a time,
                                      16px, up to 68 characters wide}
Get ready
 ✓ 1 Why invest at all               What a ₹10,000 trade costs
 ✓ 2 Your options                    Buying ₹12 · Selling ₹26  ▸
 ✓ 3 Opening an account
Buy your first share                 Try it
 → 4 How buying works      5 min     {lesson.tryIt.label}
   5 Reading a company     5 min     [ Open Practice ]
   6 How much in one       4 min
Keep going                           Quick check
   7 SIPs and funds        5 min     1. {question}
   8 Common mistakes       4 min      ( ) {option}
   9 Taxes                 4 min      ( ) {option}
                                      ( ) {option}
═══[ Continue: lesson 4 ]═══         ═══[ Check my answers ]═══
```

## Wireframe: desktop

```
LIST                                               LESSON
Course                                             ‹ All lessons
┌ Next: lesson 4 (5/12) ┐ ┌ Lessons (7/12) ────┐   ┌ Lessons (3/12) ┐ ┌ Lesson (7/12) ──────────┐
│ How buying a share    │ │ Get ready          │   │ ✓ 1 Why invest │ │ How buying a share works │
│ works · 5 min         │ │ ✓ 1 … ✓ 2 … ✓ 3 …  │   │ ✓ 2 …          │ │ In short: …              │
│ ▓▓▓░░░░░░ 3 of 9      │ │ Buy your first     │   │ ▌4 How buying  │ │ {body}                   │
│ [ Continue ]          │ │ → 4 …  5 …  6 …    │   │   5 …          │ │ Try it · Quick check     │
└───────────────────────┘ │ Keep going  7 8 9  │   └────────────────┘ └──────────────────────────┘
                          └────────────────────┘
```

## Blocks

| Block | Data and functions | Components |
|---|---|---|
| Next lesson | `useCourse()`, `nextLesson`, `percentDone`, `finished` | Card, Meter, Button |
| Lesson list | `LESSONS` (`title`, `minutes`), `progress.done`, `progress.best` | list rows, Badge |
| Lesson | `lessonById`, `body`, `takeaway`, `links`, `visit` through `open(id)` | text, Card |
| Charges (lesson 4) | `charges`, `CHARGES`, `chargesExplained` | Table in a closed section |
| Quiz | `quiz`, `score`, `passed`, `PASS`, `result(id, n)` | radio group, Button |
| Try it | `lesson.tryIt` | Card, Button |

**Groups** are display only: lessons 1–3, 4–6, 7–9. Add them to `lib/course.ts` as `GROUPS` with a test that every lesson is in exactly one.

**A lesson has an address:** `/course/buying`, so Back works and a lesson can be shared. An unknown id answers "not found" and shows the list. The older `/course?lesson=buying` leads there.

**"Back to the course" bar.** A "Try it" link adds `?from=course&lesson=buying`. The page it opens shows a slim dismissible bar, "Lesson 4 of 9 · Back to the lesson". The shell draws it, so no page has to know about it.

**Quiz.** Answers are marked after **Check my answers**, each with its reason. Two of three completes the lesson. Below that: "One right. Read the parts marked below and try again." with links to nothing new: only the reasons are shown.
**Nothing is locked.** Any lesson opens at any time.

## States

- **First visit:** the primary button is **Start lesson 1**. No progress bar at 0 of 9.
- **Returning:** as drawn, on the next unfinished lesson.
- **All done:** "You've finished the course." **Make a practice trade** if there are none, otherwise **Check what I own**. The list stays for re-reading.
- **Loading and error:** none; lessons ship with the page. Progress is read from the browser after load, so reserve its space.
- **No connection:** after one visit all lessons and quizzes open without one (`offline/worker.js`). A strip under the menu says so when the phone knows it is offline, and the end of the list
  says the lessons are kept on the device. "Try it" pages that need prices show `/offline`, with ways back.
- **Home screen:** offered under a finished lesson only, once the lessons are kept, and never again after a no. An iPhone gets the steps in words. It stays in Display settings.
- **Storage blocked** (private window): lessons work; one line says "Your browser isn't saving progress."
- **Long:** the longest lesson runs about two phone screens before the quiz. If one grows past three, split it into headed parts.

## Copy

| Where | Text |
|---|---|
| `h1` | Course |
| Lead | Learn to invest, from why to your first trade. |
| Under it | Nine lessons, 40 minutes in all. Free. No account. |
| Groups | Get ready · Buy your first share · Keep going |
| Takeaway label | In short |
| Passed | 3 of 3. Lesson done. **Next: Reading a company before you buy** |
| Not passed | 1 of 3. You need 2. The reasons are under each question. **Try again** |
| Start over | Clear your course progress? "All nine lessons will show as not done." **Clear progress** / **Keep it** |

Lesson text itself doesn't change in this redesign. Minutes and lesson counts come from `LESSONS`.

## Two courses (added 22 December 2026)

`COURSES` in `lib/course.ts` holds "Your first trade" (the nine lessons, `LESSONS`) and "After your first buy" (eight, `AFTER_LESSONS`).
Each is a block with its own next-lesson card, groups, progress and "Start over". The first block is open and has the page's one primary
button; the other is folded under it (decision 63). With the first course done, the button is the next step on the path, and the second course comes first only once a purchase has been practised and rehearsed.
The quiz comes straight after the lesson's text, before "Try it" and the links. Lessons are
numbered within their course, and `/course/<id>` works for both. The classic page shows only the first.

**What to try** (decision 50). `tryOf()` gives the new look's own line and page where the classic one names a page by its old name or asks for a trade. No lesson needs a trade to be tried: sizing and taxes are read off an
order that needn't be placed. "Reading a company" ends with two sentences to finish, *I'm buying this because…* and *I'd change my mind if…*, and "Common mistakes" ends with judging a choice by how it turned out.

## In Hindi (added 25 December 2026, decision 64)

The first course is also at `/course/hi` and `/course/hi/<id>`, a draft that public builds leave out until `NEXT_PUBLIC_HINDI=checked`.

- **One set of components.** They say English by themselves. `useCourseText()` (`course/language.tsx`) gives them the page's language: `t('In short')` for a line, `title(l)` and `text(l)` for a lesson, `href(l)` for its address. **A new line in a
  component is written `t('…')` and gets its Hindi in `WORDS`** (`lib/courseHindi.ts`); a test fails until it has. A line without `t` stays English on the Hindi page. A line meant only for the second course needs none.
- **The choice** (`LanguageChoice`) sits under the title of the list and at the top of a lesson. It isn't shown for the second course, which is only in English; the Hindi list (`HindiList`) says so and leads there.
- `lang="hi"` is on the page's content, `lang="en"` on what stays English inside it. The header and tabs around it are English.
- Type is one step larger, line height 1.7 to 1.8, and headings have no negative letter spacing, which would break the line that joins Devanagari letters.
- **After changing a lesson's English,** `npm test` names the Hindi to read again. After changing any Hindi: `npm run hindi-review`.

## Looking back (added 26 December 2026, decision 71)

A finished lesson comes back as one question. The rules are in `lib/recall.ts`, the questions in `lib/recallQuestions.ts`, what is saved in `lib/recallStore.ts`.

- **The card** (`RecallCard`) is on Home under the next step and in the list under the lead course. It shows only when something is due and hasn't been put off. Its button is a secondary one.
- **`/course/recall`** (`RecallView`) shows one question at a time: check, the reason, a link to the paragraph, next. Focus goes to the result after a check, to the first answer of the next question, and to "That's all for now" at the end.
- **Each paragraph of a lesson has an address,** `/course/buying#part-2`. Opening one goes to it, tints it and puts the focus there.
- **When a lesson's text changes,** `npm test` names the questions whose phrase (`from`) is gone. Read all three again, not only that one. The worked figures are repeated in `lib/recallQuestions.test.ts`.
- **A new lesson** needs three questions; a test says so. Give new questions new ids, because the old ones are saved in browsers.
- Left out for Hindi readers: no card, and the address leads to the Hindi list.

## Accessibility

- Each question is a `fieldset` with radio inputs, not pressed buttons. Results are words ("Right", "Not quite") with an icon.
- After checking, focus moves to the result line, which is announced.
- Opening a lesson moves focus to its `h1` and scrolls to the top.
- The lesson list is an ordered list; "done" and "next" are text.
- Body text 17px on phones, line height 1.6.

## Dropped from the classic page

| Dropped | Why |
|---|---|
| Nine equal cards | A numbered list shows order and length |
| "0 of 9 lessons complete" and an empty bar for newcomers | Starts them at zero |
| Takeaway at the end | Most useful first |
| Lesson links as small ghost buttons in the body | "Try it" is the one action; other links go at the end as text |
| Green for right and red for wrong | Those colours mean gain and loss |

## The Budget, under the lesson on taxes

`/course/taxes#budget` is a fold: what the Budget is, what it has done, what the market did, what to do that day. What it says follows the day and `lib/rules.ts`
(`lib/budgetSays.ts`). Linked from the calendar's card and from the rules on `/sell`. In English only. What to change on the day: [budget-day.md](../../budget-day.md).

## Acceptance

- [ ] A newcomer starts lesson 1 with one tap and sees the total time before starting.
- [ ] `/course/<id>` opens that lesson; Back returns to the list.
- [ ] Progress from the classic look carries over, both ways.
- [ ] Every lesson shows its takeaway, a "Try it" and three questions.
- [ ] The page after "Try it" offers a way back to the same lesson.
- [ ] The whole course can be done with a keyboard alone.
