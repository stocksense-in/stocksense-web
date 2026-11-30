# Annual-report search test — 30 Nov 2026

55 test questions about 16 companies' latest annual reports (`ml/data/annual_reports_qa_questions.json`), answered by `filings_qa.ask_reports`: BM25 over the report's pages, the same search as prospectuses and earnings calls.

**The top page cites the answer for 42% of questions**, which misses the PLAN's 80% bar. One of the top 3 pages does for 67%, and the top 5 for 69%. (Dev set, 69 questions about 24 other companies: 45%, 65%, 74%.)

| Test set | Questions | Hit@1 | Hit@3 | Hit@5 |
|---|---:|---:|---:|---:|
| All | 55 | 42% | 67% | 69% |
| Kind: csr | 14 | 21% | 50% | 57% |
| Kind: agm | 16 | 25% | 56% | 56% |
| Kind: auditor | 13 | 62% | 92% | 92% |
| Kind: dividend | 12 | 67% | 75% | 75% |
| Phrasing: report words | 28 | 54% | 89% | 89% |
| Phrasing: plain English | 27 | 30% | 44% | 48% |

| Without the glossary | Test hit@1 | @3 | @5 | Dev hit@1 | @3 | @5 |
|---|---:|---:|---:|---:|---:|---:|
| Glossary off | 42% | 67% | 69% | 45% | 65% | 74% |

## Test questions the top page missed

| Question | Answer | Answer on pages | Cited |
|---|---|---|---|
| How much did Star Health and Allied Insurance Company spend on CSR during the year? | 16.91 crore | 157, 158 | 156, 159, 157, 18, 115 |
| How much money did Bharat Forge give to social causes this year? | 298.91 million | 71, 73, 170, 171 | 119, 99, 79, 108, 109 |
| When will the annual general meeting of Bharat Forge be held? | August 11, 2026 | 1, 3, 6, 18, 84 | 66, 77, 9, 16, 82 |
| How much did Nazara Technologies spend on CSR during the year? | 17,68,962 rupees | 92 | 93, 59, 92, 91, 121 |
| When is Nazara Technologies' yearly shareholders' meeting? | September 25, 2026 | 1, 126, 350, 366 | 159, 358, 354, 160, 105 |
| What final dividend has the board of Ambuja Cements recommended? | 2 per share | 22, 38, 48, 148, 152, 173 … | 172, 48, 173, 148, 263 |
| How much money did Ambuja Cements give to social causes this year? | 54.93 crore | 154, 224, 261 | 25, 219, 213, 300, 224 |
| Who are the statutory auditors of Granules India? | S.R. Batliboi & Associates LLP | 126, 140, 146, 147, 148, 149 … | 177, 126, 137, 145, 140 |
| When is Granules India's yearly shareholders' meeting? | August 6, 2026 | 1, 126, 141, 209, 210 | 108, 141, 210, 194, 19 |
| Which accounting firm audits Welspun Living's accounts? | S R B C & Co LLP | 199, 240, 288, 293, 295, 296 … | 200, 379, 386, 288, 480 |
| How much money did Welspun Living give to social causes this year? | 10,78,61,647 rupees | 226 | 286, 293, 263, 262, 423 |
| How much will Hindustan Aeronautics pay shareholders per share at the end of the year? | 10 per share | 27, 29, 36, 400, 401, 411 | 385, 246, 31, 358, 219 |
| How much did Hindustan Aeronautics spend on CSR during the year? | 18,099 lakh | 41, 58, 293, 294 | 59, 159, 293, 301, 41 |
| When is Hindustan Aeronautics' yearly shareholders' meeting? | August 28, 2026 | 27, 107 | 136, 46, 137, 106, 100 |
| How much money did Gabriel India give to social causes this year? | 46.95 million | 111, 112, 256, 260, 280, 335 … | 214, 3, 205, 286, 11 |
| When will the annual general meeting of Gabriel India be held? | August 19, 2026 | 3, 135 | 134, 105, 118, 126, 244 |
| Who are the statutory auditors of AstraZeneca Pharma India? | Price Waterhouse & Co Chartered Accountants LLP | 42, 131, 133, 138, 139, 140 … | 55, 33, 42, 132, 77 |
| How much will AstraZeneca Pharma India pay shareholders per share at the end of the year? | 36 per share | 33, 46, 196 | 162, 151, 48, 87, 81 |
| How much did AstraZeneca Pharma India spend on CSR during the year? | 33.81 million | 64 | 65, 64, 193, 192, 60 |
| When is AstraZeneca Pharma India's yearly shareholders' meeting? | August 10, 2026 | 1, 33, 87, 205 | 115, 41, 37, 81, 86 |
| When will the annual general meeting of Shadowfax Technologies be held? | September 18, 2026 | 1, 2, 75, 115 | 7, 1, 14, 2, 106 |
| When is Poonawalla Fincorp's yearly shareholders' meeting? | July 24, 2026 | 1, 92, 94, 233, 239, 240 | 90, 82, 113, 80, 79 |
| How much money did Triveni Turbine give to social causes this year? | 63.68 million | 55, 56, 106, 107 | 85, 61, 68, 65, 82 |
| When will the annual general meeting of Triveni Turbine be held? | September 9, 2026 | 1, 2, 48, 159, 170 | 59, 160, 48, 38, 43 |
| When is SPR Auto Technologies' yearly shareholders' meeting? | July 27, 2026 | 1, 26, 177, 185, 195 | 24, 26, 104, 145, 1 |
| How much money did PNB Housing Finance give to social causes this year? | 12.02 crore | 60, 291, 292 | 225, 487, 488, 219, 86 |
| When will the annual general meeting of PNB Housing Finance be held? | August 17, 2026 | 1, 208, 482, 485 | 498, 485, 208, 204, 476 |
| Who are the statutory auditors of Vardhman Textiles? | Deloitte Haskins & Sells LLP | 71, 72, 74, 75, 76, 77 … | 53, 113, 115, 114, 161 |
| How much will Vardhman Textiles pay shareholders per share at the end of the year? | 5 per share | 13, 52, 77, 92, 106, 112 … | 126, 162, 104, 136, 91 |
| When is Vardhman Textiles' yearly shareholders' meeting? | September 17, 2026 | 65 | 163, 162, 52, 161, 164 |
| Which accounting firm audits PG Electroplast's accounts? | S S Kothari Mehta & Co. LLP | 16, 33, 53, 125, 130, 132 … | 326, 219, 308, 125, 130 |
| How much money did PG Electroplast give to social causes this year? | 195.41 lakh | 80, 175, 204, 205 | 115, 118, 7, 119, 130 |
