"""
The reading half of filings Q&A, measured (M3.5): does the model give the right answer and the right page?

    python ml/qa_answers.py run --set filings-dev --model qwen3:14b-q4_K_M      # resumable
    python ml/qa_answers.py run --set filings-dev --model … --hide-answer       # must decline
    python ml/qa_answers.py score --set filings-dev                             # every run so far

Sets: filings-dev (90) and reports-dev (69), where the model, prompts and settings are chosen, and
filings-test (50), reports-test (55) and calls (52 or so), run once with the settings chosen.

A question counts when the answer is right (the hand-checked name, date or figure is in it, in any unit)
and the page cited is one that holds the answer. `--hide-answer` takes those pages away before the model
reads: the only right thing left to do is to say it isn't there.

Answers go to <lake>/raw/llm_runs/qa/<set>/<model>[-hidden].<tag>.jsonl, one line per question.
"""

from __future__ import annotations

import argparse
import json
import re
import sys
from collections import Counter
from dataclasses import asdict
from datetime import datetime
from functools import lru_cache
from pathlib import Path

REPO = Path(__file__).resolve().parents[1]
sys.path[:0] = [str(REPO / "backend"), str(REPO / "ml")]

from stocksense import filings_answer, filings_qa  # noqa: E402
from stocksense.lake import Lake  # noqa: E402
from stocksense.llm import Llm, LlmError  # noqa: E402

DATA = REPO / "ml" / "data"
SETS = {"filings-dev": ("prospectus", "filings_qa_dev.json"), "filings-test": ("prospectus", "filings_qa_questions.json"),
        "reports-dev": ("report", "annual_reports_qa_dev.json"), "reports-test": ("report", "annual_reports_qa_questions.json"),
        "calls": ("call", None)}
SOURCES = {"prospectus": filings_qa.prospectus_source, "report": filings_qa.reports_source, "call": filings_qa.calls_source}

UNITS = {"crore": 1e7, "cr": 1e7, "lakh": 1e5, "lac": 1e5, "million": 1e6, "mn": 1e6, "billion": 1e9, "bn": 1e9, "thousand": 1e3}
AMOUNT = re.compile(r"(\d[\d,]*(?:\.\d+)?)\s*(crore|cr\b|lakh|lac|million|mn\b|billion|bn\b|thousand)?", re.I)
MONTHS = ("january february march april may june july august september october november december").split()


def questions(name: str, lake: Lake) -> list[dict]:
    kind, file = SETS[name]
    if file:
        return json.loads((DATA / file).read_text(encoding="utf-8"))
    import calls_qa_eval

    return [{**q, "id": f"{q['symbol']}-{q['topic']}", "kind": q["topic"], "phrasing": "plain English", "answer": q["quote"],
             "gold_pages": [[q["filed"], q["page"]]]} for q in calls_qa_eval.questions(lake)]


@lru_cache(maxsize=2)
def source(kind: str, symbol: str, root: str) -> filings_qa.Source:
    return SOURCES[kind](Lake(Path(root)), symbol)


def gold_positions(src: filings_qa.Source, q: dict) -> set[int]:
    """Where the answer's pages are in the source (from 0)."""
    gold = {tuple(g) if isinstance(g, list) else g for g in q["gold_pages"]}
    if not src.where:
        return {g - 1 for g in gold}
    return {i for i, (doc, page, _) in enumerate(src.where) if (doc, page) in gold}


def _letters(text: str) -> str:
    text = re.sub(r"\band\b|&", "", text.lower())
    text = text.replace("mufg intime", "link intime")  # the registrar's new name since 2024: the same firm
    text = re.sub(r"\b(limited|ltd|llp|private|pvt)\b", "", text)
    return re.sub(r"[^a-z0-9]", "", text)


def amounts(text: str) -> list[tuple[float, float]]:
    """(figure as printed, in rupees or whole units) for every figure in the text."""
    out = []
    for n, unit in AMOUNT.findall(text):
        value = float(n.replace(",", ""))
        out.append((value, value * UNITS.get(unit.lower().rstrip("s"), 1.0)))
    return out


def dates(text: str) -> set[tuple[int, int, int]]:
    out = set()
    for d, m, y in re.findall(r"(\d{1,2})(?:st|nd|rd|th)?\s*(?:day of\s*)?([A-Za-z]+),?\s*(\d{4})", text):
        if m.lower() in MONTHS:
            out.add((int(y), MONTHS.index(m.lower()) + 1, int(d)))
    for m, d, y in re.findall(r"([A-Za-z]+)\s*(\d{1,2})(?:st|nd|rd|th)?\s*,?\s*(\d{4})", text):
        if m.lower() in MONTHS:
            out.add((int(y), MONTHS.index(m.lower()) + 1, int(d)))
    return out


def right_answer(q: dict, text: str) -> bool:
    """The hand-checked answer is in the model's sentence."""
    kind, gold = q["kind"], q["answer"]
    if kind in ("brlm", "registrar", "auditor"):
        return _letters(gold) in _letters(text)
    if kind in ("incorporated", "agm"):
        return bool(dates(gold) & dates(text))
    if kind in ("net_worth", "csr", "dividend"):
        printed, full = amounts(gold)[0]
        return any(p == printed or (full > 1000 and abs(f - full) <= 0.005 * full) for p, f in amounts(text))
    if kind == "criminal":
        said_no = bool(re.search(r"\b(no|nil|not|none|zero|0)\b", text, re.I))
        counts = set(filings_answer.numbers(re.sub(r"\b(19|20)\d\d\b", " ", text)))
        words = {w: str(i) for i, w in enumerate("zero one two three four five six seven eight nine ten".split())}
        counts |= {n for w, n in words.items() if re.search(rf"\b{w}\b", text, re.I)}
        if gold == "0":
            return said_no and not counts - {"0"}
        if gold in counts:
            return True
        return q["question"].startswith("Is ") and not counts and bool(re.match(r"\W*yes\b", text, re.I))
    # an earnings call: the judged guidance line's figures, any of them
    return bool(set(filings_answer.numbers(gold)) & set(filings_answer.numbers(text)))


def judge(q: dict, a: dict) -> dict:
    gold = {tuple(g) if isinstance(g, list) else g for g in q["gold_pages"]}
    cited = (a["document"], a["page"]) if a["document"] else a["page"]
    out = {"found": a["found"], "answer_ok": a["found"] and right_answer(q, a["text"]), "page_ok": a["found"] and cited in gold}
    out["ok"] = out["answer_ok"] and out["page_ok"]
    return out


def failure(q: dict, a: dict, v: dict, shown: bool) -> str:
    """Why a question was missed, in a few words."""
    if v["ok"]:
        return ""
    if not shown:
        return "search missed the page"
    if not a["found"]:
        return "said it isn't there" if a["why_not"] == "not in the document" else "dropped by the check"
    return "right answer, other page" if v["answer_ok"] else "right page, wrong answer" if v["page_ok"] else "wrong answer"


def run_path(lake: Lake, name: str, model: str, hidden: bool, tag: str) -> Path:
    safe = re.sub(r"[^\w.-]", "_", model)
    return lake.raw / "llm_runs" / "qa" / name / f"{safe}{'-hidden' if hidden else ''}.{tag}.jsonl"


def sample(qs: list[dict], every: int) -> list[dict]:
    """Every Nth question of each kind and phrasing, so a screening run covers them all."""
    seen: Counter = Counter()
    out = []
    for q in qs:
        key = (q["kind"], q["phrasing"])
        if seen[key] % every == 0:
            out.append(q)
        seen[key] += 1
    return out


def run(lake: Lake, llm: Llm, name: str, tag: str, hidden: bool = False, guard=None, limit: int | None = None,
        every: int = 1) -> list[dict]:
    """Ask every question not answered yet, and return all the rows of this run."""
    kind = SETS[name][0]
    path = run_path(lake, name, llm.model, hidden, tag)
    path.parent.mkdir(parents=True, exist_ok=True)
    rows = [json.loads(ln) for ln in path.read_text(encoding="utf-8").splitlines()] if path.exists() else []
    done = {r["id"] for r in rows}
    with path.open("a", encoding="utf-8") as f:
        for q in sample(questions(name, lake), every)[:limit]:
            if q["id"] in done:
                continue
            if guard:
                guard.wait()
            src = source(kind, q["symbol"], str(lake.root))
            gold = gold_positions(src, q)
            try:
                phrases = filings_answer.rewrite(llm, q["question"], kind)
                ranked = filings_answer.retrieve(src, q["question"], phrases, 50)
                pages = [i for i in ranked if not (hidden and i in gold)][:filings_answer.PAGES]
                a = asdict(filings_answer.read(llm, src, q["question"], kind, pages, phrases))
                a["shown"] = bool(gold & set(pages))
            except LlmError as exc:
                phrases, a = [], {**asdict(filings_answer.Answer(False, why_not=f"error: {exc}")), "shown": False}
            row = {"id": q["id"], "kind": q["kind"], "phrasing": q["phrasing"], "question": q["question"],
                   "gold": q["answer"], "gold_pages": q["gold_pages"], "phrases": phrases, "answer": a, **judge(q, a),
                   "at": datetime.now().isoformat(timespec="seconds")}
            f.write(json.dumps(row, ensure_ascii=False) + "\n")
            f.flush()
            rows.append(row)
    return rows


def rejudge(lake: Lake, name: str, rows: list[dict]) -> list[dict]:
    """The rows with today's judge, so a fix to the judge reaches runs already made."""
    by_id = {q["id"]: q for q in questions(name, lake)}
    return [{**r, **judge(by_id[r["id"]], r["answer"])} for r in rows if r["id"] in by_id]


def summary(rows: list[dict]) -> dict:
    n = len(rows)
    fails = Counter(failure(r, r["answer"], r, r["answer"].get("shown", True)) for r in rows if not r["ok"])
    return {"n": n, "both": sum(r["ok"] for r in rows) / n, "answer": sum(r["answer_ok"] for r in rows) / n,
            "page": sum(r["page_ok"] for r in rows) / n, "declined": sum(not r["found"] for r in rows) / n,
            "wrong": sum(r["found"] and not r["answer_ok"] for r in rows) / n,
            "shown": sum(r["answer"].get("shown", True) for r in rows) / n,
            "seconds": sum(r["answer"]["seconds"] for r in rows) / n, "failures": dict(fails.most_common())}


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("job", choices=["run", "score"])
    parser.add_argument("--set", nargs="+", required=True, choices=list(SETS))
    parser.add_argument("--model", nargs="+", default=[None])
    parser.add_argument("--tag", default="v1", help="names a version of the prompts and settings")
    parser.add_argument("--hide-answer", action="store_true")
    parser.add_argument("--limit", type=int)
    parser.add_argument("--every", type=int, default=1, help="only every Nth question of each kind (screening)")
    args = parser.parse_args()
    lake = Lake.from_settings()
    if args.job == "run":
        from gpu_guard import Guard

        for model in args.model:
            llm = Llm.from_settings(model)
            for name in args.set:
                rows = run(lake, llm, name, args.tag, args.hide_answer, Guard(llm), args.limit, args.every)
                print(name, llm.model, json.dumps(summary(rejudge(lake, name, rows))), flush=True)
            llm.unload()
        return
    for name in args.set:
        for path in sorted((lake.raw / "llm_runs" / "qa" / name).glob("*.jsonl")):
            rows = rejudge(lake, name, [json.loads(ln) for ln in path.read_text(encoding="utf-8").splitlines()])
            s = summary(rows)
            print(f"{name:13} {path.stem:52} n={s['n']:3} both={s['both']:.0%} answer={s['answer']:.0%} page={s['page']:.0%} "
                  f"declined={s['declined']:.0%} wrong={s['wrong']:.0%} shown={s['shown']:.0%} {s['seconds']:.1f}s {s['failures']}")


if __name__ == "__main__":
    main()
