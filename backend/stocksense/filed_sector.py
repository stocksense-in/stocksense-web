"""
A sector for every company from what it files itself, without Yahoo Finance, written to backend/data/sectors.json.

    python -m stocksense sectors-export

Each source is a witness with points, and every company keeps what its witnesses said, with the date and a link:

  format      the form its results are filed on: a bank's, an insurer's or a finance company's. It settles the matter for the first
              two; a finance company is a lender when loans are at least half of what it owns, or failing that figure, interest half of its income
  results     the business it names in its results, or each part's share of the sales
  report      the table of products in its annual report
  about       "The Company is engaged in …", from the annual report, a prospectus or the notes to the results
  label       the industry NSE gave it on announcements, until NSE stopped
  name        its own name

The words are read by the fixed rules of sector_words.py; no model takes part and Yahoo's sector is never looked at. A company
whose witnesses are too few, or contradict each other, is left "unsure" with the reason: a wrong sector is worse than none, most of
all for lenders, whose debt is judged by other limits. Method, precision and misses: docs/sectors-2026-12.md.
"""

from __future__ import annotations

import html
import json
import re
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path

import pandas as pd

from . import business, sector_words
from .config import DATA_DIR
from .events import short_link
from .files import write_atomic
from .log import get_logger
from .own_data import INDUSTRIES, said_by_exchange

log = get_logger(__name__)

OUTPUT = DATA_DIR / "sectors.json"
QUARTERS = 4            # how far back a named business is looked for
LOANS_SHARE = 0.5       # of what a finance company owns, from which it is a lender: brokers and holding companies stay far below
INTEREST_SHARE = 0.5    # of its income, where the loans aren't stated
MAIN_SHARE = 0.5        # of the sales, from which a part is the main business
CLEARLY = 1.25          # times the next part
NO_LOANS = 0.02         # below it a finance company lends next to nothing, whatever it calls itself
SOME_LOANS = 0.25       # a finance company between this and LOANS_SHARE is settled only by its own words
ENOUGH = 3.0            # points a sector needs
AHEAD = 1.5             # times the points of the next one
SAID_CHARS = 160

# NSE's labels that don't settle one of our sectors
_OPEN_LABELS = {"Construction": "building", "Mining": "mining", "Finance": "finance", "Finance - Housing": None, "Financial Institution": None, "Banks": None,
                "Plastic And Plastic Products": None, "Gas": None, "Computers - Hardware": None, "Electronics - Industrial": None}
LABELS = {label: code for code, labels in INDUSTRIES.items() for label in labels} | _OPEN_LABELS
LABEL_POINTS = {"Power": 1.5}  # the makers of its equipment had the same one
# Labels that may stand alone: of the companies that also name their business in their results, at least 19 in 20 agree with them
SOLE_LABELS = {"Hotels", "Gems Jewellery And Watches", "Leather And Leather Products", "Sugar", "Brew/Distilleries", "Tea And Coffee", "Cigarettes", "Solvent Extraction", "Fertilisers",
               "Paper And Paper Products", "Pesticides And Agrochemicals", "Paints", "Chemicals - Inorganic", "Dyes And Pigments", "Aluminium", "Pharmaceuticals", "Shipping", "Bearings",
               "Castings/Forgings", "Ceramics And Sanitaryware", "Diesel Engines", "Abrasives", "Cables - Power", "Oil Exploration/Production", "Automobiles - 2 And 3 Wheelers"}
# Words that say what to choose between, and between which sectors
OPEN = {"building": ("industrial", "realestate"), "mining": ("materials", "energy")}
LENDERS = {"bank", "nbfc"}
# Said of a company that isn't shown to lend, these leave open whether it does; beside the others, lending is a side of it
_LENDS = re.compile(r"\b(?:financing|finance|lending|loans?|non.?banking|nbfc|credit|leasing|hire.?purchase)\b", re.I)
_DEALS = re.compile(r"\b(?:invest\w*|equity|brok\w+|advis\w+|securities|holdings?|treasury|insurance|wealth|assets?|funds?|trading|markets?|distribution|ratings?|exchange)\b", re.I)


# ── what one filing says ─────────────────────────────────────────────────────

def _facts(xml: str, tag: str) -> list[tuple[str, str]]:
    return re.findall(rf'<[\w-]+:{tag}\b[^>]*contextRef="([^"]+)"[^>]*>([^<]*)<', xml)


def from_filing(xml: str) -> dict:
    """{parts: [[name, share of sales]], only: name, about: a sentence of the notes, and for a finance company loans: their share
    of what it owns, interest: its share of the income}, whatever of it is there."""
    out: dict = {}
    single = _facts(xml, "DescriptionOfSingleSegment")
    # The year so far, or the quarter alone when a company gives nothing else
    names = {ref: html.unescape(t).strip() for ref, t in _facts(xml, "DescriptionOfReportableSegment")}
    sales = {ref: float(t) for ref, t in _facts(xml, "SegmentRevenue") if re.fullmatch(r"-?[\d.]+", t.strip())}
    for period in ("Four", "One"):
        parts = [(names[ref], sales[ref]) for ref in names if ref.startswith(period) and sales.get(ref, 0) > 0]
        parts = [(business.label(n), v) for n, v in parts if not business._INTERNAL.search(n)]
        if total := sum(v for _, v in parts):
            out["parts"] = [[n, round(v / total, 3)] for n, v in sorted(parts, key=lambda p: -p[1])]
            break
    if single and "parts" not in out:
        name = business.label(html.unescape(single[0][1]))
        if not business._NO_NAME.match(name):
            out["only"] = name
    for period in ("FourD", "OneD"):
        value = {tag: dict(_facts(xml, tag)).get(period) for tag in ("InterestEarned", "RevenueFromOperations")}
        try:
            interest, income = (float(value[t]) for t in ("InterestEarned", "RevenueFromOperations"))
        except (TypeError, ValueError):
            continue
        if income > 0:
            out["interest"] = round(interest / income, 3)
            break
    loans, assets = (dict(_facts(xml, tag)).get("OneI") for tag in ("Loans", "Assets"))
    try:
        if float(assets) > 0:
            out["loans"] = round(float(loans) / float(assets), 3)
    except (TypeError, ValueError):
        pass
    for s in business.sentences(business.notes_text(xml)):
        m = business.ENGAGED.search(s)
        if m and not business.SUBSIDIARY.search(s[: m.end("does")]) and not re.search(r"\bnot\b", m["does"]):
            out["about"] = s[m.start():]
            break
    return out


def form_of(filing: dict) -> str:
    """The form results are filed on, from the file's own name. The lake's `kind` won't do: one old filing marked as a finance
    company's makes it "finance" for good, and TVS Srichakra makes tyres."""
    names = " ".join(str(filing.get(k) or "").rsplit("/", 1)[-1].upper() for k in ("xbrl", "ixbrl"))
    return "bank" if "BANKING" in names else "finance" if "NBFC" in names else "insurance" if re.search(r"_(?:LI|GI)_|IF_INS|INSURANCE", names) else "company"


# ── the witnesses ────────────────────────────────────────────────────────────

def _say(by: str, said: str, points: float, code: str | None, **where) -> dict:
    said = business.flat(said)
    return {"by": by, "said": said if len(said) <= SAID_CHARS else said[: SAID_CHARS - 1].rsplit(" ", 1)[0] + "…", "code": code, "points": points,
            **{k: v for k, v in where.items() if v}}


def _table(by: str, parts: list, full: float, **where) -> dict | None:
    """The part that brings at least half of the sales, when its words name a sector."""
    shares: Counter = Counter()
    first: dict[str, str] = {}
    for name, share in parts:
        read = sector_words.main(name)
        if read:
            shares[read[0]] += share if read[1] else share * .999  # a clear name wins a tie
            first.setdefault(read[0], name)
    if not shares:
        return None
    (code, share), second = shares.most_common(1)[0], (shares.most_common(2) + [(None, 0)])[1][1]
    if share < MAIN_SHARE or share < CLEARLY * second:
        return _say(by, ", ".join(f"{n} {100 * s:.0f}%" for n, s in parts[:4]), full / 2, code, spread=True, **where) if share + second >= MAIN_SHARE else None
    clear = any(r and r[1] and r[0] == code for r in (sector_words.main(n) for n, _ in parts))
    return _say(by, ", ".join(f"{n} {100 * s:.0f}%" for n, s in parts[:4]), full if clear else full / 2, code, **where)


def _words(by: str, text: str, full: float, **where) -> dict | None:
    read = sector_words.main(text)
    return _say(by, text, full if read[1] else full / 2, read[0], **where) if read else None


def witnesses(found: dict) -> list[dict]:
    """What each source says of a company. `found` is one entry of `collect`."""
    where = {"date": found.get("date"), "link": found.get("link")}
    out = [
        _table("results", found["parts"], 3, **where) if found.get("parts") else _words("results", found["only"], 3, **where) if found.get("only") else None,
        _table("report", [[n, s / 100] for n, s in found["products"]["rows"] if n != "Others"], 2, date=found["products"].get("date"), link=found["products"].get("link")) if found.get("products") else None,
        _words("about", found["about"]["quote"], 2, date=found["about"].get("date"), link=found["about"].get("link")) if found.get("about") else None,
        _say("label", found["label"], LABEL_POINTS.get(found["label"], 2), LABELS[found["label"]], alone=found["label"] in SOLE_LABELS and not (found.get("parts") or found.get("only"))) if LABELS.get(found.get("label") or "") else None,
    ]
    if read := sector_words.of_name(found.get("name")):
        out.append(_say("name", found["name"], 1.5 if read[1] else .5, read[0], alone=bool(sector_words.SOLE_NAME.search(found["name"]))))
    return [w for w in out if w]


# ── the verdict ──────────────────────────────────────────────────────────────

def _may_lend(seen: list[dict]) -> bool:
    """Its words speak of finance and of nothing else a finance company does."""
    said = " ".join(w["said"] for w in seen if w["by"] in ("results", "report", "about"))
    return bool(_LENDS.search(said)) and not _DEALS.search(said)


def decide(found: dict) -> dict:
    """{code, why, seen}: the sector or None, the reason in words, and the witnesses."""
    kind, seen = found.get("kind"), witnesses(found)

    def verdict(code: str | None, why: str) -> dict:
        return {"code": code, "why": why, "seen": seen}

    form = {"by": "format", "date": found.get("date"), "link": found.get("link")}
    if kind == "bank":
        seen.insert(0, {**form, "said": "Results filed on the form for banks", "code": "bank"})
        return verdict("bank", "files its results as a bank")
    if kind == "insurance":
        seen.insert(0, {**form, "said": "Results filed on the form for insurers", "code": "finance"})
        return verdict("finance", "files its results as an insurer")
    main = next((w for w in seen if w["by"] == "results"), None)
    if kind == "finance":
        loans, interest = found.get("loans"), found.get("interest")
        said = "Results filed on the form for finance companies" + (f"; loans are {100 * loans:.0f}% of what it owns" if loans is not None else f"; interest is {100 * interest:.0f}% of its income" if interest is not None else "")
        code = "nbfc" if loans is not None and loans >= LOANS_SHARE or loans is None and interest is not None and interest >= INTEREST_SHARE else None if loans is interest is None else "finance"
        seen.insert(0, {**form, "said": said, "code": code})
        if main and main["code"] not in (*LENDERS, "finance"):
            return verdict(None, "files as a finance company, but most of its sales come from another business")
        words = {w["code"] for w in seen if w["by"] in ("results", "about") and w["points"] >= (3 if w["by"] == "results" else 2)}
        if code == "finance" and ("nbfc" in words or loans is not None and loans >= SOME_LOANS and "finance" not in words):
            return verdict(None, "files as a finance company, and its words and its loans don't agree on whether it mostly lends")
        if code is None or code == "finance" and (loans is None or loans >= NO_LOANS) and _may_lend(seen):
            return verdict(None, "files as a finance company, and doesn't say whether it lends")
        return verdict(code, "files as a finance company, and mostly lends" if code == "nbfc" else "files as a finance company, and lending isn't most of it")

    points: Counter = Counter()
    for w in seen:
        if w["code"] not in OPEN:
            points[w["code"]] += w["points"]
    for w in seen:
        if w["code"] in OPEN:  # construction, for one, counts for whichever of its two sectors something else names
            named = [c for c in OPEN[w["code"]] if points[c]]
            if len(named) == 1:
                points[named[0]] += w["points"]
    ranked = points.most_common(2)
    if not ranked:
        return verdict(None, "none of its filings we hold names its business" if not seen else "its filings don't say enough about what it builds or mines")
    (code, best), second = ranked[0], ranked[1][1] if len(ranked) > 1 else 0
    if code in LENDERS:
        return verdict(None, "it speaks of lending, but doesn't file its results as a lender")
    alone = len(points) == 1 and any(w.get("alone") for w in seen) and not any(w["by"] == "results" for w in seen)
    if code == "finance" and (_may_lend(seen) or not any(w["by"] in ("results", "report", "about") and w["code"] == code for w in seen)):
        return verdict(None, "it speaks of finance, but doesn't say whether it lends")
    if code == "finance" and any(re.search(r"\bsubsidiar", w["said"]) for w in seen):
        return verdict(None, "it holds other companies, and its results are mostly theirs")
    if any(w.get("spread") and w["code"] != code for w in seen):
        return verdict(None, "it has several businesses, and none brings most of its sales")
    if best < ENOUGH and not alone:
        return verdict(None, "too little in its filings names its business")
    if best < AHEAD * second:
        return verdict(None, "its filings name more than one kind of business")
    return verdict(code, " and ".join(w["by"] for w in seen if w["code"] == code))


# ── collecting, on the engine ────────────────────────────────────────────────

def _from_results(lake) -> dict[str, dict]:
    """symbol → what its latest results say, the group's before the company's own."""
    if "financial_results" not in lake.datasets():
        return {}
    rows = lake.query("select symbol, period_end, consolidated, seq from financial_results where source = 'nse_integrated' "
                      "order by symbol, period_end desc, consolidated desc")
    out = {}
    for symbol, filings in rows.groupby("symbol"):
        found: dict = {}
        quarters = list(dict.fromkeys(pd.Timestamp(d).date() for d in filings["period_end"]))[:QUARTERS]
        for r in filings.itertuples():
            quarter = pd.Timestamp(r.period_end).date()
            path = lake.raw / "nse_integrated" / quarter.isoformat() / f"{symbol}_{r.seq}.json"
            if quarter not in quarters or not path.exists():
                continue
            named, wanted = "parts" in found or "only" in found, found.get("kind") == "finance" and "loans" not in found
            if found and named and not (wanted and quarter.month in (3, 9)):  # balance sheets come twice a year
                continue
            doc = json.loads(path.read_text(encoding="utf-8"))
            said, kind = from_filing(doc["xml"]), form_of(doc["filing"])
            if "kind" not in found:
                day = business._filed(doc["filing"].get("broadcast_Date"))
                found |= {"kind": kind, "date": day, "link": short_link(doc["filing"].get("ixbrl") or doc["filing"].get("xbrl"))}
            if not named and ("parts" in said or "only" in said):
                found |= {k: said[k] for k in ("parts", "only") if k in said}
                found |= {"date": business._filed(doc["filing"].get("broadcast_Date")), "link": short_link(doc["filing"].get("ixbrl") or doc["filing"].get("xbrl"))}
            if "about" in said and "about" not in found:
                found["about"] = {"quote": said["about"], "date": business._filed(doc["filing"].get("broadcast_Date")), "link": short_link(doc["filing"].get("ixbrl") or doc["filing"].get("xbrl"))}
            for k in ("loans", "interest"):
                if k in said:
                    found.setdefault(k, said[k])
        if found:
            out[symbol] = found
    return out


def _from_documents(lake, symbols: dict[str, str]) -> dict[str, dict]:
    """symbol → what the annual report and the prospectus say, for companies (symbol → name) whose results don't settle it."""
    from .jobs.ingest_transcripts import load_pages

    out: dict[str, dict] = {}
    if "ipo_prospectus" in lake.datasets():
        for r in lake.query("select symbol, filed, url from ipo_prospectus order by filed").itertuples():
            day = pd.Timestamp(r.filed).date().isoformat()
            path = lake.raw / "sebi_rhp" / day / f"{r.symbol}.pages.json.gz"
            if r.symbol in symbols and path.exists():
                pages = load_pages(path)
                if said := business.about_in_prospectus(pages, business.vocabulary(pages)):
                    out.setdefault(r.symbol, {})["about"] = {"quote": said[1], "date": day, "link": r.url}
    if "annual_reports" in lake.datasets():
        for r in lake.query(f"select symbol, file, url, filed from annual_reports where to_yr >= {business.REPORT_FROM} order by to_yr, part desc").itertuples():
            path = lake.raw / "nse_annual_reports" / r.file
            if r.symbol not in symbols or not path.exists() and not path.with_suffix(".pages.json.gz").exists():
                continue
            pages = load_pages(path)
            where = {"date": business._filed(r.filed), "link": short_link(r.url)}
            if page := business.section_a(pages):
                if table := business.products(page[1]) or business.products(pages[page[0] - 2] if page[0] > 1 else ""):
                    out.setdefault(r.symbol, {})["products"] = {"rows": table, **where}
            if said := next((s for rank, _, s in business.about_in_report(pages, symbols[r.symbol] or "", business.vocabulary(pages)) if rank < 2), None):
                out.setdefault(r.symbol, {})["about"] = {"quote": said, **where}
    return out


def collect(lake, business_doc: dict | None = None) -> dict[str, dict]:
    """symbol → {name, label, kind, parts or only, interest, about, products, date, link}: what each source says, unread."""
    names, labels = said_by_exchange(lake)
    results, told = _from_results(lake), (business_doc or {}).get("companies") or {}
    out = {}
    for symbol in sorted(names.keys() | labels.keys() | results.keys()):
        found = {**results.get(symbol, {}), "name": names.get(symbol), "label": labels.get(symbol)}
        page = told.get(symbol) or {}
        if page.get("about"):  # chosen among everything it filed, so better than the first note
            found["about"] = page["about"]
        if (page.get("sales") or {}).get("by") == "product":
            found["products"] = page["sales"]
        out[symbol] = found
    unsettled = {s: f["name"] for s, f in out.items() if f.get("kind") not in ("bank", "insurance", "finance") and not any(w["by"] == "results" and w["points"] >= ENOUGH for w in witnesses(f))}
    for symbol, more in _from_documents(lake, unsettled).items():
        out[symbol] = {**more, **out[symbol]}
    return out


def build(found: dict[str, dict]) -> dict:
    companies = {s: decide(f) for s, f in found.items()}
    return {"generated_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
            "source": "Results, annual reports and prospectuses filed by the companies, and NSE's own labels", "companies": companies}


def write(lake, output: Path = OUTPUT, business_file: Path = business.OUTPUT) -> dict:
    told = json.loads(business_file.read_text(encoding="utf-8")) if business_file.exists() else None
    doc = build(collect(lake, told))
    output.parent.mkdir(parents=True, exist_ok=True)
    head = json.dumps({k: v for k, v in doc.items() if k != "companies"}, ensure_ascii=False)
    lines = ",\n".join(f"{json.dumps(s)}:{json.dumps(c, separators=(',', ':'), ensure_ascii=False)}" for s, c in doc["companies"].items())
    write_atomic(output, f'{head[:-1]}, "companies": {{\n{lines}\n}}}}\n')  # a line each, so changes can be read
    log.info("sectors: %d of %d companies", sum(c["code"] is not None for c in doc["companies"].values()), len(doc["companies"]))
    return doc


def load(path: Path = OUTPUT) -> dict[str, dict] | None:
    """symbol → its verdict, or None when the file isn't there or can't be read."""
    try:
        return json.loads(path.read_text(encoding="utf-8"))["companies"]
    except (OSError, ValueError, KeyError):
        return None
