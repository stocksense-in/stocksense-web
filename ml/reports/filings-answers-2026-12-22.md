# Filings Q&A with a language model — 22 Dec 2026

`stocksense/filings_answer.py` with `gemma4:12b-it-q4_K_M` on the engine PC: the model rewords the question, search picks ten pages, the model answers from them and cites one, and the answer is dropped unless its quote, figures and firm names are on that page. Measured by `ml/qa_answers.py`; an answer counts when it is right **and** the page cited is one of the pages listed by hand as holding it.

**It is switched off** (`STOCKSENSE_FILINGS_ANSWERS`). It meets the 80% target on prospectuses only, and when the filing's answer pages are taken away it still gives a wrong answer to about a third of questions. The bar for switching it on is 80% on the held-out sets and at most 10% wrong with the pages hidden.

## Held-out questions, run once with the settings frozen

| Set | Questions | Right answer and page | Right answer, any page | Wrong answer shown | Declined |
|---|---:|---:|---:|---:|---:|
| Prospectuses | 50 | **84%** | 90% | 8% | 2% |
| Annual reports | 55 | **75%** (misses 80%) | 87% | 7% | 5% |
| Earnings calls | 52 | **56%** (misses 80%) | 63% | 27% | 10% |

For comparison, search alone put a right page first for 56%, 42% and 19%.

| Why it failed | Prospectuses | Annual reports | Calls |
|---|---:|---:|---:|
| Right answer, page not on our list | 3 | 7 | 3 |
| Wrong answer from another page | 3 | 1 | 10 |
| Wrong answer from a right page | 0 | 2 | 1 |
| Search didn't find the page | 1 | 1 | 6 |
| Right or wrong, dropped by a check | 1 | 2 | 2 |
| Said it isn't there | 0 | 1 | 1 |

Some of the "page not on our list" cases do hold the answer (Star Health's CSR note, Vardhman's AGM notice), so the lists have gaps. They were left as they are: changing them after seeing the results would flatter the score. The call questions were made from guidance quotes and often fit several statements in the same call.

## When the answer isn't there

The same questions with every listed page taken away. The right thing left to do is to say it isn't there.

| Set | Questions | Said so | Wrong answer | Right answer from a page not on our list |
|---|---:|---:|---:|---:|
| Prospectuses, held-out | 50 | 52% | **34%** | 14% |
| Annual reports, held-out | 55 | 40% | **35%** | 25% |
| Prospectuses, dev (version 3) | 32 | 44% | 38% | 19% |
| Annual reports, dev (version 3) | 25 | 48% | 40% | 12% |

"Wrong" is the automatic judge's count. It includes answers that are true but less exact ("incorporated in 1992" for 7 October 1992) or that don't answer ("a final dividend has been proposed"). The harmful ones look right: an earlier year's net worth, last year's AGM date, the CSR amount required instead of spent, the auditor of a subsidiary or of an earlier term.

## How the model and settings were chosen (dev questions only)

Every third dev question, right answer and page: gemma4:12b 94% / 88% (prospectuses / reports), qwen3.5:27b 88% / 92%, qwen3.5:9b 88% / 88%, mistral-small3.2:24b 81% / 84%, qwen3:14b 66% / 88%. gemma4:12b matched the 27b in half the memory and time.

| Version, all 90 / 69 dev questions | Prospectuses | Annual reports | Wrong with pages hidden |
|---|---:|---:|---:|
| 1: one reading, checks in code | 80% | 86% | 69% / 88% |
| 2: a strict second look by the model | 63% | 68% | 25% / 32% |
| 3: the second look picks from a fixed list; a second reading of other pages | 80% | 86% | 38% / 40% |
| 4: firm names must be on the page (**used**) | 83% | 86% | not run |

The dev annual-report score (86%) did not carry over to the held-out set (75%).

## What switching it on would need

1. **Checks on the period and the kind of amount**: the latest period in the document, final rather than total dividend, spent rather than required. Most harmful answers are the right sort of figure for the wrong year or line.
2. **Fuller lists of right pages**, checked by hand before the next run, and new held-out questions, since these have now been seen.
3. **A stricter "not in the document"**. Requiring qwen3.5:9b to agree cuts wrong answers with the pages hidden to 22% / 24% on the dev sets, but the normal score falls to 77% on both, so agreement alone isn't enough.
4. **For calls**, questions that point to one statement.
