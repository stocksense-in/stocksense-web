"""
What became of a share whose symbol no longer trades: the company was renamed, split up or merged into another. The
company's page, the search, "Check a tip" and a broker's list then lead to what trades today.

    python -m stocksense old-symbols-export     -> backend/data/old_symbols.json   (daily, after the filings)

    {"as_of": "2026-12-24", "symbols": {
       "TATAMOTORS": {"what": "split", "name": "Tata Motors Limited", "isin": "INE155A01022", "last": "2025-10-23", "on": "2025-10-24", "now": "TMPV",
                      "now_name": "Tata Motors Passenger Vehicles Limited",
                      "new": [{"symbol": "TMCV", "name": "Tata Motors Limited", "first": "2025-11-12"}], "split_on": "2025-10-14"},
       "ZOMATO": {"what": "renamed", ..., "now": "ETERNAL", "new": []},
       "CIGNITITEC": {"what": "merged", ..., "now": "COFORGE", "new": []}}}

Nothing here is guessed. A new symbol comes from NSE's list of changes. A split is a demerger in NSE's corporate actions; what
was split off is named only when the company itself told the exchange about that company's listing, or its new name, and a
company of exactly that name began trading afterwards. A merger is NSE's own notice that trading stops for one. The company it went
into is named when filings about the merger lead to exactly one company trading now, under its name of today or of then: "amalgamation
of this company with that one", in anybody's filing; else that company telling the exchange about its own merger with this one; else the
initials the old company used for whose shares it gives ("Equity Shares of GGL") when one company gave out shares for a merger that month.
Otherwise `now` is null.

A "plan" is not a merger, though NSE's notice calls it one: the company's own record date was for shares "pursuant to approved
resolution plan", so it was in an insolvency case and the plan decides what its shareholders keep (Sanco Industries, June 2026).
"""

from __future__ import annotations

import json
import re
from datetime import date, timedelta
from pathlib import Path

import pandas as pd

from .config import DATA_DIR
from .files import write_atomic

OUTPUT = DATA_DIR / "old_symbols.json"
MAIN = ("EQ", "BE", "BZ")
QUIET_DAYS = 10         # a share trading now has traded within this many days
AROUND_RENAME = 60      # a demerger this close to a new symbol is why the symbol changed
NEW_WITHIN = 400        # days from the demerger until the new company trades
MERGER_FILED = (500, 90)  # days before and after the last trade in which a filing can be about the merger

_ENDING = r"(?:Limited|Ltd\.?)"
_SAID = re.compile(r"(?i)^.{0,120}?\b(?:informed|submitted to) the exchange\b")  # "X Limited has informed the Exchange": every filing names its sender there
_LISTED = re.compile(rf"(?i)\blisting of (?:the )?equity shares of (?:the )?(.{{3,80}}?\b{_ENDING})")
_GOT_LISTED = re.compile(rf"(?i)(?:^|[-–:] )([^-–:]{{3,80}}?\b{_ENDING}) has received (?:the )?(?:final )?listing")
_WITH = re.compile(r"\b(?:with|into)(?: and into)?(?: the)?(?: m ?s)? ")
_SHARES_OF = re.compile(r"\b(?i:equity shares) of ([A-Z]{3,6})\b")
_GAVE = re.compile(r"(?i)\ballotment of \d+ securities pursuant to scheme of (?:arrangement|amalgamation)")
GAVE_WITHIN = 30  # days from the last trade to the new shares
_PLAN = re.compile(r"(?i)\brecord date\b.*\bapproved resolution plan\b")
_RENAMED = re.compile(rf"(?i)\b(?:change (?:of|in) (?:the )?name of) .{{3,80}}?\b{_ENDING}(?:\s*\([^)]*\))? to (.{{3,80}}?\b{_ENDING})")


def plain(name: str | None) -> str:
    """A company's name for comparing: letters and digits, without "Limited"."""
    text = re.sub(r"[^a-z0-9]+", " ", re.sub(r"['’.]", "", (name or "").lower().replace("&", " and "))).strip()
    return re.sub(r"( (limited|ltd))+$", "", re.sub(r"\s+", " ", re.sub(r"\b([a-z]) (?=[a-z]\b)", r"\1", text)))


def party(f) -> bool:
    """Whether the company that filed this is part of what it is about, and not, say, a shareholder of a company that merges."""
    text = _SAID.sub("", f.summary)
    return bool(re.search(r"(?i)\bthe company\b|\btransferee company\b", text)) or (len(plain(f.company)) > 2 and plain(f.company) in plain(text))


def _day(v) -> date:
    return pd.Timestamp(v).date()


def build(traded: pd.DataFrame, renamed: pd.DataFrame, demergers: pd.DataFrame, stopped: pd.DataFrame, filings: pd.DataFrame,
          names: dict[str, str], as_of: date, known_as: pd.DataFrame | None = None) -> dict:
    """
    `traded`: symbol, isin, first_day, last_day, on the main board. `renamed`: traded_symbol, until, current_symbol, as in symbol_map.
    `demergers`: symbol, ex_date. `stopped`: symbol, company, date of NSE's notice that trading stops because of a merger.
    `filings`: date, symbol, company, summary of announcements about mergers, demergers and names. `names`: today's name by symbol.
    `known_as`: symbol, company: every name a company has filed under.
    """
    days = {r.symbol: r for r in traded.itertuples()}
    alive = {s for s, r in days.items() if _day(r.last_day) >= as_of - timedelta(days=QUIET_DAYS)}
    for r in renamed.itertuples():  # no trade since its symbol changed, days ago: the new one has taken over
        if r.traded_symbol in days and r.traded_symbol != r.current_symbol and _day(days[r.traded_symbol].last_day) < _day(r.until):
            alive.discard(r.traded_symbol)
    latest = renamed.sort_values(["until", "current_symbol"]).drop_duplicates("traded_symbol", keep="last")
    to = {r.traded_symbol: (r.current_symbol, _day(r.until)) for r in latest.itertuples()}
    split_on = {}
    for r in demergers.itertuples():
        split_on.setdefault(r.symbol, []).append(_day(r.ex_date))
    by_company: dict[str, list] = {}
    for f in filings.itertuples():
        by_company.setdefault(f.symbol, []).append(f)
    named: dict[str, list[str]] = {}
    for s in alive:
        if plain(names.get(s)):
            named.setdefault(plain(names[s]), []).append(s)

    called: dict[str, set[str]] = {n: set(s) for n, s in named.items()}  # the same with the names of then
    for r in () if known_as is None else known_as.itertuples():
        today = to.get(r.symbol, (r.symbol, None))[0]
        if today in alive and plain(r.company):
            called.setdefault(plain(r.company), set()).add(today)

    def merged_with(name: str, text: str, own: bool) -> set[str]:
        """Companies a filing says this one merges with: their names straight after "with" or "into", after the merger and this one."""
        found = set()
        for m in _WITH.finditer(text):
            before, words = text[:m.start()], text[m.end():].split()[:10]
            at = re.search(r"amalgam|merge", before)
            if at is None or not (name and name in before[at.start():] or own and "the company" in before[at.start():]):
                continue
            for k in range(len(words), 1, -1):  # the longest name that fits
                if (who := " ".join(words[:k])) in called:
                    found |= called[who]
                    break
        return found

    def gave_shares(mine: list, last: date) -> set[str]:
        letters = {x for f in mine for x in _SHARES_OF.findall(f.summary)}
        gave = {to.get(f.symbol, (f.symbol, None))[0] for f in filings.itertuples()
                if letters and -5 <= (_day(f.date) - last).days <= GAVE_WITHIN and _GAVE.search(f.summary)} & alive
        return {s for n, symbols in called.items() for s in symbols & gave if "".join(w[0] for w in f"{n} limited".split()).upper() in letters}

    def split_off(symbols: set[str], since: date) -> list[dict]:
        """Companies that began trading after the demerger and that this one named to the exchange as listed or renamed."""
        found: dict[str, date] = {}
        for f in (f for s in symbols for f in by_company.get(s, [])):
            if not since - timedelta(days=30) <= _day(f.date) <= since + timedelta(days=NEW_WITHIN) or not re.search(r"(?i)scheme|demerg|arrangement", f.summary):
                continue
            for said in _LISTED.findall(f.summary) + _GOT_LISTED.findall(f.summary) + _RENAMED.findall(f.summary):
                for s in named.get(plain(said), []):
                    first = _day(days[s].first_day)
                    if s not in symbols and since < first <= since + timedelta(days=NEW_WITHIN):
                        found[s] = first
        return [{"symbol": s, "name": names.get(s), "first": d.isoformat()} for s, d in sorted(found.items(), key=lambda x: (x[1], x[0]))]

    out: dict[str, dict] = {}
    for old, (now, on) in to.items():
        if old == now or old in alive or now not in alive:
            continue
        r = days.get(old)
        entry = {"what": "renamed", "name": names.get(old), "isin": r.isin or None if r else None, "last": _day(r.last_day).isoformat() if r else None,
                 "on": on.isoformat(), "now": now, "new": []}
        near = sorted(d for d in split_on.get(now, []) if abs((d - on).days) <= AROUND_RENAME)
        if near:
            entry |= {"what": "split", "split_on": near[-1].isoformat(), "new": split_off({old, now}, near[-1])}
        out[old] = entry

    about = [(f, _day(f.date), plain(f.summary)) for f in filings.itertuples() if re.search(r"(?i)amalgam|merger|arrangement", f.summary)] if len(stopped) else []
    for r in stopped.sort_values(["date", "symbol"]).itertuples():
        old = r.symbol
        if old in alive or old in out or old not in days:
            continue
        last = _day(days[old].last_day)
        if not -5 <= (last - _day(r.date)).days <= 20:
            continue  # it went on trading, so the notice was about something else
        name, into, said = plain(r.company), set(), set()
        lo, hi = last - timedelta(days=MERGER_FILED[0]), last + timedelta(days=MERGER_FILED[1])
        if len(name.split()) < 2:
            name = ""  # one ordinary word can be part of another name
        for f, filed, text in about:
            if name and lo <= filed <= hi and f.symbol != old and re.search(rf"\b{re.escape(name)}\b", text) and party(f):
                today = to.get(f.symbol, (f.symbol, None))[0]
                if today in alive:
                    into.add(today)
        mine = [f for f in by_company.get(old, []) if lo <= _day(f.date) <= hi]
        for f, filed, text in about:
            if lo <= filed <= hi:
                said |= merged_with(plain(r.company), text, f.symbol == old)
        said.discard(old)
        into = said if len(said) == 1 or not into else into
        into = into or gave_shares(mine, last)
        plan = not into and any(_PLAN.search(f.summary) for f in mine)
        out[old] = {"what": "plan" if plan else "merged", "name": r.company, "isin": days[old].isin or None, "last": last.isoformat(), "on": last.isoformat(),
                    "now": into.pop() if len(into) == 1 else None, "new": []}
    for entry in out.values():
        entry["now_name"] = names.get(entry["now"])
    return {"source": "NSE symbol changes, corporate actions, daily prices and exchange filings", "as_of": as_of.isoformat(), "symbols": dict(sorted(out.items()))}


def became(doc: dict | None, symbol: str, covered: dict[str, str]) -> dict | None:
    """One old symbol for the API, with the companies it became. `covered`: names by symbol of the companies that have a page."""
    entry = ((doc or {}).get("symbols") or {}).get(symbol.upper())
    if entry is None:
        return None
    into = ([{"symbol": entry["now"], "name": entry.get("now_name")}] if entry["now"] else []) + [{"symbol": n["symbol"], "name": n.get("name")} for n in entry["new"]]
    return {"symbol": symbol.upper(), "what": entry["what"], "on": entry["on"], "last": entry["last"],
            "name": covered.get(symbol.upper()) or entry["name"], "isin": entry["isin"],
            "into": [{"symbol": i["symbol"], "name": covered.get(i["symbol"]) or i["name"] or i["symbol"], "page": i["symbol"] in covered} for i in into]}


def followed(doc: dict | None, covered: dict[str, str]) -> list[dict]:
    """Every old symbol that leads to at least one company with a page."""
    every = (became(doc, s, covered) for s in (doc or {}).get("symbols") or {})
    return [b for b in every if any(i["page"] for i in b["into"])]


def write(lake, output: Path = OUTPUT) -> dict:
    traded = lake.query(f"""
        select symbol, arg_max(isin, date) as isin, min(date) as first_day, max(date) as last_day from eod_prices where series in {MAIN} group by symbol""")
    filings = lake.query(r"""
        select date, symbol, company, summary from announcements
        where regexp_matches(summary, '(?i)amalgam|merger|demerg|scheme of arrangement|composite scheme|name of .* to |equity shares of [A-Z]+ |approved resolution plan')""")
    known_as = lake.query(r"""
        select distinct symbol, regexp_extract(summary, '^(.{3,80}?(?:Limited|Ltd\.?)) has (?:informed|submitted)', 1) as company from announcements
        where regexp_matches(summary, '^.{3,80}?(?:Limited|Ltd\.?) has (?:informed|submitted)')""")
    stopped = lake.query("""
        select date, symbol, company from announcements
        where regexp_matches(category, '(?i)^suspension of trading') and regexp_matches(summary, '(?i)amalgam|merger')""")
    known = lake.query("select symbol, arg_max(company, date) as company from announcements where company is not null group by symbol")
    doc = build(traded, lake.query("select traded_symbol, until, current_symbol from symbol_map"),
                lake.query("select distinct symbol, ex_date from corporate_actions where kind = 'restructuring' and regexp_matches(subject, '(?i)demerg')"),
                stopped, filings, dict(zip(known["symbol"], known["company"])), pd.Timestamp(traded["last_day"].max()).date(), known_as)
    output.parent.mkdir(parents=True, exist_ok=True)
    write_atomic(output, json.dumps(doc, separators=(",", ":"), ensure_ascii=False))
    return doc
