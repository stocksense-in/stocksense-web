"""
How many shares a company has, from what it files with the exchange: with the exchange's close, that is its market value.

One filing isn't enough. Capital gets typed in the wrong unit (Bajaj Hindusthan: ₹3,095 crore instead of 239), and the
face value line holds an EPS or the value from before a split. So the count for the latest quarter needs a second
witness (docs/decisions.md 37, 49 and 62):

  1  the capital ÷ the face value in the results  and  the shareholding pattern of the same day       (within 2%)
  2  either of them                               and  the quarter's profit ÷ its EPS                 (within 5%)
  3  the capital ÷ the face value, the same in the last three filings: when the EPS is too small to divide by

Where they contradict each other, or there is only one, there is no count. (A fourth rule, last quarter's capital with
this quarter's EPS, was dropped after the comparison: 10 of the 19 counts it gave were more than 5% out.)

Since that quarter, splits and bonuses multiply it, and the shares companies tell the exchange they have allotted are
added ("allotment of 57142857 securities pursuant to Preferential Issue": IIFL Capital, November 2026). If new shares
came without a number we can read, the count is `open`, and is used only where Yahoo's agrees.

Four reasons for `open` were added after the first comparison with Yahoo, and none of them can make a count look surer
than it was: the company was listed after the quarter ended (its new shares aren't in the results), it bought shares back,
a placement was allotted without a number, or a preferential issue may have been of warrants, which aren't shares yet.
"""

from __future__ import annotations

import re
from datetime import date

import pandas as pd

SAME, NEAR = 0.02, 0.05
MIN_EPS = 0.2          # ₹: below this, rounding hides the number of shares
MAX_AGE_DAYS = 200     # as for results: older means a missed filing
FACES = (1, 2, 5, 10)  # tried for insurers, whose results give no face value; the pattern then has to agree within SAME
CRORE = 1e7
NOTICES = ("select symbol, date, summary from announcements where date >= current_date - interval 300 day and (summary ilike '%allot%' "
           "or summary ilike '%buyback%' or summary ilike '%buy-back%' or summary ilike '%warrant%')")

_NUMBERED = re.compile(r"allotment of\s+([\d,]{2,})\s+(?:fully paid[- ]up\s+)?(?:securities|(?:equi\w+\s+)?shares?)\b(.{0,160})", re.I | re.S)
_NOT_SHARES = re.compile(r"non[- ]?convertible|debenture|\bncds?\b|\bbonds?\b|commercial paper|preference shares?|convertible (?:securities|warrants?)|\bbonus\b|warrants?\s+pursuant", re.I)
_UNNUMBERED = re.compile(r"allot\w*\s+(?:of\s+)?(?:the\s+)?(?:fully paid[- ]up\s+)?equity shares", re.I)
_BUYBACK = re.compile(r"post[- ]?buy[- ]?back|buy[- ]?back.{0,40}(?:completion|closure|extinguish)|extinguish", re.I | re.S)
_PLACED = re.compile(r"(?:institutional? placement|\bqip\b).{0,120}allot|allot.{0,120}(?:institutional? placement|\bqip\b)", re.I | re.S)
_WARRANTS = re.compile(r"convertible[^.]{0,20}warrants?|warrants?[^.]{0,20}convertible|(?:issue|allotment)[^.]{0,60}\bwarrants?\b", re.I)
_TURNED = re.compile(r"conversion of[^.]{0,60}warrants?", re.I)
_STAFF = re.compile(r"esop|esps|\bp?rsus?\b|stock option|employee|vested|options?\b", re.I)


def _close(a: float | None, b: float | None, by: float) -> bool:
    return bool(a and b and abs(a / b - 1) <= by)


def _whole(face) -> float | None:
    face = pd.to_numeric(face, errors="coerce")
    return float(face) if pd.notna(face) and 0 < face <= 1000 and face % 1 == 0 else None


def _by_eps(row) -> float | None:
    eps, profit = row.eps, row.net_profit
    if pd.isna(eps) or pd.isna(profit) or abs(eps) < MIN_EPS or profit / eps <= 0:
        return None
    return float(profit / eps)


def count(quarters: pd.DataFrame, pattern: tuple[date, float] | None) -> tuple[date, float, str] | None:
    """(quarter end, crore shares, which witnesses agree) for one company. `quarters`: its filings, any basis."""
    from . import earnings  # which reads this module

    rows = list(quarters.sort_values(["period_end", "consolidated"]).itertuples())
    ends = sorted({r.period_end for r in rows})
    if not ends:
        return None
    end = ends[-1]

    def filed(day) -> list[float]:
        return [r.paid_up_capital / f for r in rows if r.period_end == day and r.paid_up_capital > 0 and (f := _whole(r.face_value))]

    def made(day) -> list[float]:
        return [n for r in rows if r.period_end == day and (n := _by_eps(r))]

    now, shown = filed(end), made(end)
    held = pattern[1] if pattern and pattern[0] == end else None
    if not now and held:
        now = [r.paid_up_capital / f for r in rows if r.period_end == end and r.paid_up_capital > 0 for f in FACES if _close(r.paid_up_capital / f, held, SAME)]
    for n in now:
        if _close(n, held, SAME):
            return end, n, "pattern"
    for n, why in [(held, "pattern")] * bool(held) + [(n, "eps") for n in now if not held]:
        if any(_close(n, m, NEAR) for m in shown):
            return end, n, why
    if not held and not shown and len(ends) > 2:
        made, typed = _of_year(rows, ends), None
        for r in rows:  # a capital line that holds the number of shares (Vaishali: 13.05 crore shares, filed as ₹13.05 crore of ₹2 each)
            if r.period_end == end and r.paid_up_capital > 0 and (f := _whole(r.face_value)):
                typed = typed or earnings.typed_count(r.paid_up_capital, r.paid_up_capital / f, made)
        if typed:
            return end, typed, "eps"
        for n in now:
            if all(any(_close(n, b, SAME) for b in filed(day)) for day in ends[-3:-1]):
                return end, n, "steady"
    return None


def _of_year(rows: list, ends: list) -> tuple[float, float] | None:
    """What the EPS of the last four quarters allow, on the basis that gives an answer: the group's first."""
    from . import earnings

    for basis in (True, False):
        q = [(r.eps, r.net_profit) for day in ends[-4:] for r in rows if r.period_end == day and bool(r.consolidated) is basis]
        if (made := earnings.eps_range(pd.DataFrame(q, columns=["eps", "net_profit"]))) is not None:
            return made
    return None


def later(actions: pd.DataFrame | None, end: date, n: float, before: float | None) -> float | None:
    """What splits and bonuses since `end` do to the count. A filing made after one can already include it; None if we can't tell."""
    if actions is None or not len(actions):
        return n
    when = pd.to_datetime(actions["ex_date"]).dt.date
    by = float(actions.loc[(when > end) & (when <= date.today()), "multiplier"].dropna().prod())
    if by == 1.0:
        return n
    if before and _close(n, before * by, NEAR):
        return n
    return n * by if before is None or _close(n, before, NEAR) else None


def issued(notices: pd.DataFrame | None, end: date) -> tuple[float, bool]:
    """(crore shares allotted since `end`, whether others may have come or gone). The same allotment is often announced twice."""
    if notices is None or not len(notices):
        return 0.0, False
    texts = [str(t or "") for t in notices.loc[notices["date"] > end, "summary"]]
    warrants = any(_WARRANTS.search(t) and not _TURNED.search(t) for t in notices["summary"].fillna("").astype(str))
    seen, unknown, unsure, numbered = set(), False, False, False
    for text in texts:
        found = _NUMBERED.search(text)
        if found and not _NOT_SHARES.search(found[0]):
            seen.add(int(found[1].replace(",", "")))
            numbered = numbered or not _STAFF.search(found[2])
            unsure = unsure or bool(warrants and re.search("preferential", found[2], re.I))
        elif _BUYBACK.search(text):
            unsure = True
        elif not found and not _STAFF.search(text) and not _NOT_SHARES.search(text):
            unknown = unknown or bool(_UNNUMBERED.search(text) or _PLACED.search(text))
        elif not found and _TURNED.search(text) and "allot" in text.lower():
            unsure = True
    return sum(seen) / CRORE, unsure or (unknown and not numbered)


def fresh(count: dict | None, today: date) -> dict | None:
    return count if count and (today - date.fromisoformat(count["to"])).days <= MAX_AGE_DAYS else None


def export(results: pd.DataFrame, patterns: dict, actions: pd.DataFrame | None, notices: pd.DataFrame | None, listed: dict[str, date] | None = None) -> dict[str, dict]:
    """What earnings.json carries under `counts`: crore shares now, the quarter they start from and what backs them."""
    results = results.assign(period_end=pd.to_datetime(results["period_end"]).dt.date)
    results = results[results["period_end"] >= results["period_end"].max() - pd.Timedelta(days=460)]
    results = results[["symbol", "consolidated", "period_end", "paid_up_capital", "face_value", "eps", "net_profit"]]  # all that is read below
    acts = dict(list(actions.groupby("symbol"))) if actions is not None and len(actions) else {}
    told = dict(list(notices.assign(date=pd.to_datetime(notices["date"]).dt.date).groupby("symbol"))) if notices is not None and len(notices) else {}
    out = {}
    for symbol, q in results.groupby("symbol"):
        if (found := count(q, patterns.get(symbol))) is None or symbol.endswith("DVR"):
            continue
        end, n, why = found
        before = None
        for day in sorted(q["period_end"].unique())[-2:-1]:
            for r in q[(q["period_end"] == day) & (q["paid_up_capital"] > 0)].itertuples():
                before = r.paid_up_capital / f if (f := _whole(r.face_value)) else before
        acted = acts.get(symbol)
        if (now := later(acted, end, n, before)) is None:
            continue
        new, is_open = issued(told.get(symbol), end)
        is_open = is_open or bool(listed and listed.get(symbol, end) > end)
        if acted is not None:
            when = pd.to_datetime(acted["ex_date"]).dt.date
            is_open = is_open or bool(((acted["kind"] == "rights") & (when > end)).any() and new < 0.01 * now)
        out[symbol] = {"to": end.isoformat(), "n": round(now + new, 4), "by": why, **({"new": round(new, 4)} if new else {}), **({"open": True} if is_open else {})}
    return out
