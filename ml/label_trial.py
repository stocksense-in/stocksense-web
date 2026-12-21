"""
Labelling trial for M3.2: do two local models give 300 headlines the same labels?

    python ml/label_trial.py sample                       # draw the headlines (once; ml/data/headline_trial.json)
    python ml/label_trial.py run --model A                # resumable, one model at a time
    python ml/label_trial.py report --model A B           # ml/reports/headline-labels-<date>.md

Half the headlines are drawn at random from articles GDELT tied to India, half from those that match a
keyword rule in `geo.py` (else crime, courts and local news would be nearly all of it), spread evenly over
the years. Agreement is Cohen's kappa for topic, region and "affects a sector at all", the overlap of the
sectors named, and how often the direction is the same where both name the sector. Two models agreeing
isn't the same as both being right: the 500 human-checked labels the PLAN asks for come later.
"""

from __future__ import annotations

import argparse
import json
import random
import re
import sys
from collections import Counter
from dataclasses import asdict
from datetime import date
from pathlib import Path

REPO = Path(__file__).resolve().parents[1]
sys.path[:0] = [str(REPO / "backend"), str(REPO / "ml")]

from stocksense import geo, headline_labels as hl  # noqa: E402
from stocksense.lake import Lake  # noqa: E402
from stocksense.llm import Llm, LlmError  # noqa: E402

SAMPLE = REPO / "ml" / "data" / "headline_trial.json"
N = 300
SEED = 7


def draw(lake: Lake) -> list[dict]:
    rng = random.Random(SEED)
    years = range(2013, date.today().year + 1)
    out, seen = [], set()
    per = {matched: [N // 2 // len(years) + (i < N // 2 % len(years)) for i in range(len(years))] for matched in (True, False)}
    for i, year in enumerate(years):
        # a few days a year, so one query stays small
        days = [f"{year}-{m:02d}-{rng.randint(1, 28):02d}" for m in range(1, 13)]
        rows = lake.query(f"""select distinct url, cast(date as date) as day from gdelt_events
                              where india and date in ({', '.join(f"date '{d}'" for d in days)}) order by url""")
        pool = [(hl.headline_from_url(u), u, str(d)[:10]) for u, d in zip(rows["url"], rows["day"])]
        pool = [p for p in pool if p[0]]
        rng.shuffle(pool)
        want = {True: per[True][i], False: per[False][i]}
        for text, url, day in pool:
            matched = any(t.pattern.search(text) for t in geo.TOPICS)
            group = matched if want[matched] and matched else False
            if want[group] and text not in seen:
                want[group] -= 1
                seen.add(text)
                out.append({"headline": text, "url": url, "day": day, "drawn": "keyword" if group else "random"})
    return out


def run_path(lake: Lake, model: str) -> Path:
    return lake.raw / "llm_runs" / "headline_labels" / f"trial_v{hl.VERSION}_{re.sub(r'[^\w.-]', '_', model)}.jsonl"


def load(path: Path) -> dict[str, dict]:
    if not path.exists():
        return {}
    return {r["headline"]: r for r in map(json.loads, path.read_text(encoding="utf-8").splitlines())}


def run(lake: Lake, llm: Llm, guard) -> None:
    path = run_path(lake, llm.model)
    path.parent.mkdir(parents=True, exist_ok=True)
    done = load(path)
    with path.open("a", encoding="utf-8") as f:
        for item in json.loads(SAMPLE.read_text(encoding="utf-8")):
            if item["headline"] in done:
                continue
            guard.wait()
            try:
                row = {"headline": item["headline"], **asdict(hl.label(llm, item["headline"]))}
            except LlmError as exc:
                print(item["headline"], exc, flush=True)
                continue
            f.write(json.dumps(row, ensure_ascii=False) + "\n")
            f.flush()
    print(llm.model, len(load(path)), "labelled", flush=True)


def kappa(a: list, b: list) -> float:
    """Cohen's kappa: agreement beyond what the two label mixes would give by chance."""
    n = len(a)
    same = sum(x == y for x, y in zip(a, b)) / n
    ca, cb = Counter(a), Counter(b)
    chance = sum(ca[k] * cb[k] for k in ca) / n ** 2
    return 1.0 if chance == 1 else (same - chance) / (1 - chance)


def compare(pairs: list[tuple[dict, dict]]) -> dict:
    out = {"n": len(pairs)}
    for name, of in (("topic", lambda r: r["topic"]), ("region", lambda r: r["region"]), ("any sector", lambda r: bool(r["sectors"]))):
        a, b = [of(x) for x, _ in pairs], [of(y) for _, y in pairs]
        out[name] = (sum(x == y for x, y in zip(a, b)) / len(pairs), kappa(a, b))
    both = [(set(x["sectors"]), set(y["sectors"])) for x, y in pairs if x["sectors"] or y["sectors"]]
    out["sector overlap"] = sum(len(x & y) for x, y in both) / max(1, sum(len(x | y) for x, y in both))
    shared = [(x["sectors"][s], y["sectors"][s]) for x, y in pairs for s in x["sectors"] if s in y["sectors"]]
    out["shared sectors"] = len(shared)
    out["direction"] = sum(a == b for a, b in shared) / max(1, len(shared))
    out["opposite"] = sum({a, b} == {"positive", "negative"} for a, b in shared) / max(1, len(shared))
    return out


def report(a: str, b: str, one: dict, two: dict) -> str:
    items = json.loads(SAMPLE.read_text(encoding="utf-8"))
    pairs = [(i, one[i["headline"]], two[i["headline"]]) for i in items if i["headline"] in one and i["headline"] in two]
    lines = [f"# Headline labels: do two models agree? — {date.today():%d %b %Y}", "",
             f"{len(pairs)} headlines from {items[0]['day'][:4]} to {items[-1]['day'][:4]}, labelled separately by `{a}` and `{b}` "
             f"(`stocksense/headline_labels.py`, version {hl.VERSION}). Agreement only: nobody has checked which is right.", "",
             "| Headlines | n | Topic: same (κ) | Region: same (κ) | Affects a sector: same (κ) | Sector overlap | Same direction | Opposite direction |",
             "|---|---:|---:|---:|---:|---:|---:|---:|"]
    for name, group in (("All", pairs), ("Matching a keyword rule", [p for p in pairs if p[0]["drawn"] == "keyword"]),
                        ("Drawn at random", [p for p in pairs if p[0]["drawn"] == "random"])):
        c = compare([(x, y) for _, x, y in group])
        cells = [f"{c[k][0]:.0%} ({c[k][1]:.2f})" for k in ("topic", "region", "any sector")]
        lines.append(f"| {name} | {c['n']} | {' | '.join(cells)} | {c['sector overlap']:.0%} | {c['direction']:.0%} of {c['shared sectors']} | {c['opposite']:.0%} |")
    lines += ["", "κ is agreement beyond chance (0 = none, 1 = perfect). Sector overlap is sectors both named over sectors either named.", "",
              "## Topics", "", f"| Topic | {a} | {b} | Both |", "|---|---:|---:|---:|"]
    for t in hl.TOPICS:
        x, y = [p[1]["topic"] == t for p in pairs], [p[2]["topic"] == t for p in pairs]
        lines.append(f"| {t} | {sum(x)} | {sum(y)} | {sum(i and j for i, j in zip(x, y))} |")
    lines += ["", "## Where they differ on topic (first 25)", "", f"| Headline | {a} | {b} |", "|---|---|---|"]
    lines += [f"| {i['headline'][:110]} | {x['topic']} | {y['topic']} |" for i, x, y in pairs if x["topic"] != y["topic"]][:25]
    return "\n".join(lines) + "\n"


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("job", choices=["sample", "run", "report"])
    parser.add_argument("--model", nargs="+", default=[])
    args = parser.parse_args()
    lake = Lake.from_settings()
    if args.job == "sample":
        items = draw(lake)
        SAMPLE.write_text(json.dumps(items, ensure_ascii=False, indent=1), encoding="utf-8")
        print(len(items), Counter(i["drawn"] for i in items))
    elif args.job == "run":
        from gpu_guard import Guard

        for model in args.model:
            llm = Llm.from_settings(model, context=4096)
            run(lake, llm, Guard(llm))
            llm.unload()
    else:
        a, b = args.model
        out = REPO / "ml" / "reports" / f"headline-labels-{date.today():%Y-%m-%d}.md"
        out.write_text(report(a, b, load(run_path(lake, a)), load(run_path(lake, b))), encoding="utf-8")
        print(out.read_text(encoding="utf-8")[:2500])


if __name__ == "__main__":
    main()
