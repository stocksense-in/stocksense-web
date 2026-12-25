# Pages about the site (`/how-it-works`, `/about`, `/terms`, `/privacy`, `/disclaimer`)

**For:** a careful visitor. **Question:** should I believe what this site tells me, and what does it do with what I type?
**In a minute they can:** see that the score isn't a forecast, where the figures come from, and what is missing.

Shared rules: [README](README.md). Why they are like this: decision 52.

## How it works

1. **The short version.** Four lines. The first is that we couldn't show the score tells how a share will do.
2. **What the score is made of.** The six figures with their weights, the comparison and the fixed scale, and what Strong, Fair and Weak mean. The exact rules are closed.
3. **Where each figure comes from.** Source, how old it can be, and the day ours runs to. Then what can still be wrong.
4. **What we tested.** The question, the finding in a few words, one plain answer; the method and the study are closed under it.
5. **What we don't know or can't show.**

Words and numbers live in `lib/howItWorks.ts`. Its tests read the backend and the studies, so a changed weight fails them. The score's figures
must be those of the study's latest run. That fewer Strong companies lost half their value stays off the page (decision 31).

| State | What people see |
|---|---|
| Loading | The page, with "…" where a date will be |
| API away | The page without dates and counts, a line that says so, and **Try again** |

## About

What it is for, nobody pays to be shown, how it makes money, who runs it, and where to check us. Two answers are the owner's: until they are
written, a marked gap (`ui/Gap.tsx`) says what is missing.

## The legal pages

Text in `lib/legal.ts`, rendered on the server only. While developing they open with a "This is a draft" card and show each gap. In a public build they are
"not found" until `NEXT_PUBLIC_LEGAL=approved`. The classic look shows the same text without cards.
