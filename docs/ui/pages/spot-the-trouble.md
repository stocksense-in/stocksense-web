# Could you have seen it coming? (`/spot-the-trouble`)

**Question:** "Would I have noticed that something was wrong?"
**Primary action:** **Read the first company**, then mark lines, **Check my marks**, **See who it was**, **Read another company**.
**Lives in:** Learn › A company. The lessons "Reading a company before you buy" and "Common mistakes to avoid" link to it, and so does the checklist on a company's page. New look only: classic shows a note and a switch.
The reading counterpart of [Live through a crash](crash.md).

## The companies

13 rounds in `frontend/lib/data/spotTheTrouble.json`, written by `python -m stocksense spot-export`. How they were chosen is at the top of `backend/stocksense/spot_trouble.py`; how each ended, with its sources, is in `spot_endings.py`. Decision 60 has the counts.

| Kind | Rounds | Is |
|---|---|---|
| `seen` | 4 | three signs or more, and official trouble within five years |
| `unseen` | 3 | no sign, and trouble all the same |
| `survived` | 3 | three signs or more, and it came through |
| `ordinary` | 3 | one sign or none, and no trouble |

## Rules

- **Only what was known that day.** A figure counts from the day it was first filed, in the form it had then. `test_spot_trouble.py` holds this.
- **Nothing gives the company away before the reveal:** no name, no later date, no word about the ending. `lib/spot.test.ts` reads every sentence. "What it does" is kept general.
- **The same six rules in two places.** `signs()` in Python and `signsIn()` in the browser; tests hold them equal on every round.
- **"You couldn't have seen it" is an answer.** Where no sign showed, the page says so and doesn't hint that a better reader would have.
- **Marks aren't scored.** "Also here" and "Close to our line", never right and wrong. A line just inside ours (48% pledged against 50%) is named as a fair one to mark.
- **One story is never left alone.** Each ending stands beside how many companies with as many signs ended in trouble, and beside what the middle one of them and the NIFTY 500 made of the same money.
- **Facts only.** Filed figures, dates and official events, each with a source. No person's name, and nothing about wrongdoing.
- **No prices after June 2020,** so the 30-day switch (decision 47) has nothing to do here.

## States

- **Reload or leave:** the open company, its marks and the step are in `localStorage` (`stocksense.spot`). One already read opens at its ending.
- **API unreachable:** no difference; the file is part of the site. If the file itself can't be loaded, an error says that the marks are safe.
- **Storage blocked:** one line says that leaving forgets what was read.
- **Keyboard and screen readers:** each line that can be marked is a toggle button in the row's header; the count is announced. Focus moves to the heading at each step.
- **Phone:** the table keeps its three years at 375px without scrolling. Marking stays above the tab bar. After marking, the explanations come before the figures.
