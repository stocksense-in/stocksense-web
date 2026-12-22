"""
Write the earnings-call summaries as a batch on the shared GPU (M3.6), giving way to other projects' jobs.

    python ml/concall_summaries.py --model qwen3:14b-q4_K_M --largest 50     # resumable; without --largest, every company

The same work as `python -m stocksense concall-summaries`, with `gpu_guard` looking before each call.
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

REPO = Path(__file__).resolve().parents[1]
sys.path[:0] = [str(REPO / "backend"), str(REPO / "ml")]

from gpu_guard import Guard  # noqa: E402
from stocksense import concall_summary as cs  # noqa: E402
from stocksense.lake import Lake  # noqa: E402
from stocksense.llm import Llm  # noqa: E402


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--model")
    parser.add_argument("--largest", type=int)
    args = parser.parse_args()
    lake = Lake.from_settings()
    llm = Llm.from_settings(args.model, context=cs.CONTEXT)
    symbols = cs.largest(lake, args.largest) if args.largest else None
    print(cs.run(lake, llm, symbols, before_each=Guard(llm).wait), flush=True)
    llm.unload()


if __name__ == "__main__":
    main()
