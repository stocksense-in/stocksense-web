"""
Annual-report search test (M3.5): questions about companies' latest annual reports, each with the
pages that hold the answer. A question counts as answered when a cited page is one of those.

    python ml/annual_reports_qa_eval.py      # report to ml/reports/annual-reports-qa-<date>.md

Two sets, from different companies' reports:
  • test (ml/data/annual_reports_qa_questions.json): reported
  • dev  (ml/data/annual_reports_qa_dev.json): where any setting would be chosen

Four kinds of fact: the statutory auditors, the final dividend the board recommends, the amount spent
on CSR, and the date of the coming AGM. Each is asked in one of two fixed phrasings, the report's own
words or plain English. Answers were read from the reports and confirmed by hand; gold pages are every
page of the report where the answer appears in its context (`pattern`): the auditors' firm name (any
spacing and dots); the amount within 120 characters of "dividend"; the amount on a page about CSR; the
date, written either way round, on a page about the AGM. Companies were drawn at random (seeded) from
the reports with text; a fact is left out where the report has none (no dividend, CSR not required)
or more than one (joint auditors).

The PLAN's bar is ≥80% of answers citing the right page. Until the LLM runs (it needs the GPU),
"cited" means the top page the search returns (hit@1); hit@3 and hit@5 show what an LLM reading the
top few pages could reach.
"""

from __future__ import annotations

import json
import sys
from datetime import date
from pathlib import Path

REPO = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(REPO / "backend"))

from stocksense import filings_qa  # noqa: E402
from stocksense.lake import Lake  # noqa: E402

QUESTIONS = REPO / "ml" / "data" / "annual_reports_qa_questions.json"
DEV = REPO / "ml" / "data" / "annual_reports_qa_dev.json"
KS = (1, 3, 5)


def run(lake: Lake, questions: list[dict]) -> list[dict]:
    rows = []
    for q in questions:
        hits = filings_qa.ask_reports(lake, q["symbol"], q["question"], k=max(KS))
        cited = [(h.document, h.page) for h in hits]
        gold = {(d, p) for d, p in q["gold_pages"]}
        rows.append({**q, "cited": cited, **{f"hit{k}": bool(gold & set(cited[:k])) for k in KS}})
    return rows


def rates(rows: list[dict]) -> dict[str, float]:
    return {f"hit{k}": sum(r[f"hit{k}"] for r in rows) / len(rows) for k in KS}


def variant(lake: Lake, questions: list[dict], *, glossary: bool = True) -> dict[str, float]:
    saved = dict(filings_qa.GLOSSARY)
    try:
        if not glossary:
            filings_qa.GLOSSARY.clear()
        return rates(run(lake, questions))
    finally:
        filings_qa.GLOSSARY.clear()
        filings_qa.GLOSSARY.update(saved)


def pct(x: float) -> str:
    return f"{x:.0%}"


def row(name: str, g: dict[str, float], n: int | None = None) -> str:
    return f"| {name} |" + (f" {n} |" if n is not None else "") + "".join(f" {pct(g[f'hit{k}'])} |" for k in KS)


def pages(refs) -> str:
    refs = list(refs)
    shown = ", ".join(f"{p}" if not d.count(" ") else f"{d.split(' ', 1)[1]} p{p}" for d, p in refs[:6])
    return shown + (" …" if len(refs) > 6 else "")


def report(rows: list[dict], dev_rows: list[dict], no_glossary: tuple[dict, dict]) -> str:
    total, dev_total = rates(rows), rates(dev_rows)
    verdict = "meets" if total["hit1"] >= 0.8 else "misses"
    lines = [f"# Annual-report search test — {date.today():%d %b %Y}", "",
             f"{len(rows)} test questions about {len({r['symbol'] for r in rows})} companies' latest annual reports "
             f"(`ml/data/annual_reports_qa_questions.json`), answered by `filings_qa.ask_reports`: BM25 over the "
             f"report's pages, the same search as prospectuses and earnings calls.", "",
             f"**The top page cites the answer for {pct(total['hit1'])} of questions**, which {verdict} the PLAN's "
             f"80% bar. One of the top 3 pages does for {pct(total['hit3'])}, and the top 5 for {pct(total['hit5'])}. "
             f"(Dev set, {len(dev_rows)} questions about {len({r['symbol'] for r in dev_rows})} other companies: "
             f"{pct(dev_total['hit1'])}, {pct(dev_total['hit3'])}, {pct(dev_total['hit5'])}.)", "",
             "| Test set | Questions | Hit@1 | Hit@3 | Hit@5 |", "|---|---:|---:|---:|---:|", row("All", total, len(rows))]
    for kind in dict.fromkeys(r["kind"] for r in rows):
        group = [r for r in rows if r["kind"] == kind]
        lines.append(row(f"Kind: {kind}", rates(group), len(group)))
    for phrasing in ("report words", "plain English"):
        group = [r for r in rows if r["phrasing"] == phrasing]
        if group:
            lines.append(row(f"Phrasing: {phrasing}", rates(group), len(group)))
    lines += ["", "| Without the glossary | Test hit@1 | @3 | @5 | Dev hit@1 | @3 | @5 |",
              "|---|---:|---:|---:|---:|---:|---:|",
              "| Glossary off |" + "".join(f" {pct(no_glossary[0][f'hit{k}'])} |" for k in KS)
              + "".join(f" {pct(no_glossary[1][f'hit{k}'])} |" for k in KS)]
    misses = [r for r in rows if not r["hit1"]]
    if misses:
        lines += ["", "## Test questions the top page missed", "", "| Question | Answer | Answer on pages | Cited |",
                  "|---|---|---|---|"]
        for r in misses:
            lines.append(f"| {r['question']} | {r['answer']} | {pages(r['gold_pages'])} | {pages(r['cited'])} |")
    return "\n".join(lines) + "\n"


def main() -> None:
    lake = Lake.from_settings()
    questions = json.loads(QUESTIONS.read_text(encoding="utf-8"))
    dev = json.loads(DEV.read_text(encoding="utf-8"))
    rows, dev_rows = run(lake, questions), run(lake, dev)
    no_glossary = (variant(lake, questions, glossary=False), variant(lake, dev, glossary=False))
    out = REPO / "ml" / "reports" / f"annual-reports-qa-{date.today():%Y-%m-%d}.md"
    out.write_text(report(rows, dev_rows, no_glossary), encoding="utf-8")
    print(out.read_text(encoding="utf-8"))


if __name__ == "__main__":
    main()
