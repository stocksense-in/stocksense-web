# Written summaries of earnings calls: 22 Dec 2026

`stocksense/concall_summary.py` with `gemma4:12b-it-q4_K_M` on the engine PC: the model reads a company's latest transcript, writes up to seven sentences and names the lines each rests on; three to five are kept after the checks. The quotes shown are the transcript's own lines, with their pages.

**They are switched off** (`STOCKSENSE_CALL_SUMMARIES`), and none are in `data/concalls.json`. The bar for showing them is a misleading sentence in at most 1 summary in 50. Read against the transcripts, 8 of 60 have one. The quotes picked by rules (`concalls.py`) stay as they are.

## What was written

| | Companies | With a summary | Without |
|---|---:|---:|---:|
| 50 largest | 50 | 35 | 15 |
| All others with a transcript | 369 | 299 | 70 |
| Together | 419 | 334 (80%) | 85 |

One more company (INDGN) failed: its transcript is longer than the model's window. The 334 summaries have 1,217 sentences, and the checks dropped 1,553 others, most of them because a reader couldn't tell which part of the company, which measure or which period a figure was for. The 15 large companies without one include Reliance, Airtel, HDFC Bank and ICICI Bank: fewer than three sentences passed.

## Spot check

Read: all 35 summaries of the 50 largest, and 25 of the other 299 drawn at random. Each sentence was read against its quotes, and the doubtful ones against the transcript around them. The reading was done by Claude, not by a person.

| Checks | Summaries read | With a misleading sentence |
|---|---:|---:|
| Version 3 (figures, units, quotes, advice) | 46 | about 11 (24%), counting unclear ones |
| Version 4 (also: which part, which measure, filed results) | 60 | **8 (13%)** |

The two rows aren't a strict comparison: the first also counts sentences that were only unclear, and has no smaller companies.

| Company | The sentence says | The call says |
|---|---|---|
| M&M | The full-year growth outlook is cut from 5% to flattish | That is the tractor industry's outlook, not the company's |
| TMPV | FY27 EBIT of 2–3% and a GBP 1.25 billion cash outflow | That is JLR, not the whole company |
| Titan | The company's margin target is about 11% | That is the jewellery division's margin |
| Bajaj Finance | There will be a transient impact on AUM and margins | Only if RBI bans a type of loan it has proposed rules for |
| Piramal Finance | Management expects lower insurance commissions, 18–24 bps off FY28 return on assets | Only if the regulator's consultation paper is adopted as it is, and before an offset |
| Nykaa | Long-term guidance of "high single digits" for Beauty | A margin; the sentence doesn't say of what |
| Dr Lal PathLabs | EBITDA margin similar to the 27.2% guidance | 27.2% was last year's result; they expect slightly better |
| BHEL | FY23 capex of ₹231 crore, with ₹200 crore and ₹140 crore on two items | The two items are longer-term plans, outside the ₹231 crore |

Every figure in these eight is in its quote. What is lost is the condition, or what the figure belongs to, usually said a few lines before. The same small model writes the sentence and checks it, and it misses this both times.

Not counted: sentences that say little ("we'll stick to the guidance given at the start of the year"), and a few that leave the reader to guess the measure (Bajaj Finance's "26–27% growth", M&M's capacity of "82").

**Old calls.** For ten of the companies with a summary, the newest transcript is more than a year old (BHEL's is from May 2022, IDBI's from October 2022). A summary of one would read as current.

## What it would take to switch them on

1. A check for conditions: when the lines before a quote have "if", "assume", "proposed" or "subject to", the sentence must carry it.
2. A check for the speaker's subject: in a company with several businesses, name the business or the market a figure is for from the section of the call it was said in, or drop the sentence.
3. A stronger second reader than the model that wrote it. One that disagrees often enough to catch these will also drop more good sentences.
4. No summary for a call older than about six months.
5. A new sample of at least 50 after that, not these 60, with at most one misleading. The eight above are now known, so passing them proves little.

## Running it

`python -m stocksense concall-summaries --largest 50`, or without `--largest` for every company. It takes about half a minute a company, yields the GPU to other jobs, and resumes where it stopped. Results are kept in the lake (`raw/llm_runs/concall_summaries/`); `concalls-export` adds them only when the setting is on, and only those written by the current version of the checks.
