"""
AMFI's public mutual-fund files: every scheme's NAV, by day.

    NAV_ALL          today's NAV of every scheme (portal.amfiindia.com/spages/NAVAll.txt)
    history_url(d)   every scheme's NAV on a past day (the NAV history report, one day per request)
    SCHEME_DATA      the scheme master: AMC, launch date, minimum investment, ISINs (a CSV)

The NAV files are semicolon-separated rows between section lines:

    Scheme Code;ISIN Div Payout/ ISIN Growth;ISIN Div Reinvestment;Scheme Name;Plan;Option;Net Asset Value;Date
    Open Ended Schemes(Equity Scheme - Large Cap Fund)          <- structure and category
    Axis Mutual Fund                                            <- AMC
    120465;INF846K01DP8;-;Axis Large Cap Fund;Direct Plan;Growth;62.1;11-Dec-2026

The history report has the same rows with the columns in another order (read by name from its
header), and labels every scheme, even on dates years back, with the category it has today.

Categories come in two spellings while schemes move to SEBI's 2026 names: "Equity Scheme - Large
Cap Fund" and "Equity Schemes - Large Cap Fund", "Debt Scheme - Low Duration Fund" and
"Income/Debt Oriented Schemes - Ultra Short to Short Term Fund". `category_of` maps both to one
name, using the current debt names (old names in DEBT below); sectoral and thematic funds stay one
category, as the old label has them. Pre-2018 labels ("Income", "Growth", "Gilt") are old plans
that were never recategorised: they get no category.
"""

from __future__ import annotations

import csv
import io
import re
from datetime import date, datetime

AMFI = "https://portal.amfiindia.com"
NAV_ALL = f"{AMFI}/spages/NAVAll.txt"
SCHEME_DATA = f"{AMFI}/DownloadSchemeData_Po.aspx?mf=0"
HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) "
                  "Chrome/131.0 Safari/537.36",
    "Accept-Language": "en-US,en;q=0.9",
}

COLUMNS = ["code", "name", "amc", "structure", "category_raw", "plan_raw", "option_raw",
           "isin_growth", "isin_reinvest", "nav", "date"]

_SECTION = re.compile(r"^(Open Ended|Close Ended|Interval Fund) Schemes\s*\((.*)\)\s*$")
_STRUCTURE = {"Open Ended": "open", "Close Ended": "close", "Interval Fund": "interval"}
_FIELD = {  # header text (lower case, spaces removed) -> column
    "schemecode": "code", "schemename": "name", "plan": "plan_raw", "option": "option_raw",
    "isindivpayout/isingrowth": "isin_growth", "isindivreinvestment": "isin_reinvest",
    "netassetvalue": "nav", "date": "date",
}


def history_url(day: date, to: date | None = None) -> str:
    """The NAV history report for one day (or a range, which is much larger)."""
    fmt = "%d-%b-%Y"
    return f"{AMFI}/DownloadNAVHistoryReport_Po.aspx?frmdt={day.strftime(fmt)}&todt={(to or day).strftime(fmt)}"


def decode(data: bytes) -> str:
    try:
        return data.decode("utf-8-sig")
    except UnicodeDecodeError:
        return data.decode("cp1252", errors="replace")


def _day(text: str) -> date | None:
    try:
        return datetime.strptime(text.strip(), "%d-%b-%Y").date()
    except ValueError:
        return None


def _isin(text: str) -> str | None:
    text = text.strip()
    return text if re.fullmatch(r"IN[A-Z0-9]{10}", text) else None


def parse_nav(text: str) -> list[dict]:
    """Rows of NAVAll.txt or the NAV history report: one dict per scheme with a numeric NAV
    (keys in COLUMNS). Rows whose NAV is "N.A." or blank are left out."""
    lines = text.splitlines()
    head = next((i for i, line in enumerate(lines) if line.lower().startswith("scheme code")), None)
    if head is None:
        return []
    fields = [_FIELD.get(re.sub(r"\s+", "", h).lower()) for h in lines[head].split(";")]
    rows, structure, category, amc = [], None, None, None
    for line in lines[head + 1:]:
        line = line.strip()
        if not line:
            continue
        if ";" not in line:
            m = _SECTION.match(line)
            if m:
                structure, category, amc = _STRUCTURE[m.group(1)], re.sub(r"\s+", " ", m.group(2)).strip(), None
            else:
                amc = line
            continue
        parts = line.split(";")
        if len(parts) != len(fields):
            continue
        rec = {f: p.strip() for f, p in zip(fields, parts) if f}
        try:
            code, nav = int(rec["code"]), float(rec["nav"].replace(",", ""))
        except (KeyError, ValueError):
            continue
        day = _day(rec.get("date", ""))
        if day is None or nav <= 0:
            continue
        rows.append({"code": code, "name": re.sub(r"\s+", " ", rec.get("name", "")).strip(), "amc": amc,
                     "structure": structure, "category_raw": category,
                     "plan_raw": rec.get("plan_raw") or None, "option_raw": rec.get("option_raw") or None,
                     "isin_growth": _isin(rec.get("isin_growth", "")), "isin_reinvest": _isin(rec.get("isin_reinvest", "")),
                     "nav": nav, "date": day})
    return rows


# ── categories ───────────────────────────────────────────────────────────────

GROUPS = ("Equity", "Debt", "Hybrid", "Solution Oriented", "Index Fund", "ETF", "Fund of Funds", "Life Cycle")

EQUITY = {
    "multi cap": "Multi Cap", "large cap": "Large Cap", "large & mid cap": "Large & Mid Cap", "mid cap": "Mid Cap",
    "small cap": "Small Cap", "flexi cap": "Flexi Cap", "focused": "Focused", "value": "Value", "contra": "Contra",
    "dividend yield": "Dividend Yield", "elss": "ELSS (Tax Saver)", "elss- tax saver": "ELSS (Tax Saver)",
    "sectoral/ thematic": "Sectoral/Thematic", "sectoral": "Sectoral/Thematic", "thematic": "Sectoral/Thematic",
}
# SEBI's 2026 debt names; the 2017 name each replaces is the second key.
DEBT = {
    "overnight": "Overnight", "liquid": "Liquid", "money market": "Money Market",
    "ultra short term": "Ultra Short Term", "ultra short duration": "Ultra Short Term",
    "ultra short to short term": "Ultra Short to Short Term", "low duration": "Ultra Short to Short Term",
    "short term": "Short Term", "short duration": "Short Term",
    "medium term": "Medium Term", "medium duration": "Medium Term",
    "medium to long term": "Medium to Long Term", "medium to long duration": "Medium to Long Term",
    "long term": "Long Term", "long duration": "Long Term",
    "dynamic term": "Dynamic Term", "dynamic bond": "Dynamic Term",
    "corporate bond": "Corporate Bond", "credit risk": "Credit Risk",
    "banking and psu debt": "Banking and PSU", "banking and psu": "Banking and PSU",
    "gilt": "Gilt", "10-year constant maturity gilt": "10-year Constant Maturity Gilt",
    "gilt fund with 10 year constant duration": "10-year Constant Maturity Gilt",
    "floating interest rates": "Floating Rate", "floater": "Floating Rate",
    "sectoral": "Sectoral Debt",
}
HYBRID = {
    "conservative hybrid": "Conservative Hybrid", "balanced hybrid": "Balanced Hybrid",
    "aggressive hybrid": "Aggressive Hybrid", "arbitrage": "Arbitrage",
    "equity savings": "Equity Savings", "multi asset allocation": "Multi Asset Allocation",
    "dynamic asset allocation or balanced advantage": "Balanced Advantage",
    "balanced advantage fund/ dynamic asset allocation": "Balanced Advantage",
}
_PREFIX = [  # (pattern on the part before " - ", group, names)
    (r"equity schemes?", "Equity", EQUITY),
    (r"debt scheme|income/debt oriented schemes?", "Debt", DEBT),
    (r"hybrid schemes?", "Hybrid", HYBRID),
]
_DEBT_INDEX = re.compile(r"\b(SDL|Gilt|G-?Sec|Bond|CRISIL|IBX|Debt|T-?Bills?|Treasury|Money Market|Target Maturity|AAA|"
                         r"Liquid|Overnight|Corporate|PSU Debt)\b", re.I)
_MIXED_INDEX = re.compile(r"\b\d{2}:\d{2}\b")


def _key(text: str) -> str:
    """Lower case, single spaces, curly quotes straightened, a trailing "Fund"/"Funds" dropped."""
    text = re.sub(r"\s+", " ", text.replace("’", "'")).strip().lower()
    return re.sub(r" funds?$", "", text)


def index_kind(name: str) -> str:
    """Equity, Debt or Hybrid, from an index fund's name (for the old label that lumps them)."""
    if _DEBT_INDEX.search(name):
        return "Hybrid" if _MIXED_INDEX.search(name) else "Debt"
    return "Equity"


def category_of(label: str | None, name: str = "") -> tuple[str, str] | None:
    """(group, category) for an AMFI section label such as "Equity Schemes - ELSS- Tax Saver Fund",
    or None for the pre-2018 labels and anything unrecognised."""
    if not label or " - " not in label:
        return None
    prefix, rest = (_key(p) for p in label.split(" - ", 1))
    raw_rest = label.split(" - ", 1)[1].strip()
    for pattern, group, names in _PREFIX:
        if re.fullmatch(pattern, prefix):
            return (group, names[rest]) if rest in names else None
    if prefix.startswith(("solution oriented", "children")):
        if "retirement" in rest:
            return "Solution Oriented", "Retirement"
        return ("Solution Oriented", "Children's") if "children" in rest else None
    if prefix == "index":  # "Index Funds - Equity Funds" / "- Debt Funds" / "- Hybrid Fund"
        kind = {"equity": "Equity", "debt": "Debt", "hybrid": "Hybrid"}.get(rest)
        return ("Index Fund", f"Index Fund ({kind})") if kind else None
    if prefix == "other scheme":  # the 2017 labels: index funds of every kind together, FoFs, ETFs
        if rest == "index":
            return "Index Fund", f"Index Fund ({index_kind(name)})"
        if "fof" in rest:
            return "Fund of Funds", "FoF Overseas" if "overseas" in rest else "FoF Domestic"
        if "etf" in rest:
            return "ETF", "Gold ETF" if "gold" in rest else "Other ETF"
        return None
    if prefix.startswith("exchange traded funds"):
        return "ETF", re.sub(r"\s+", " ", raw_rest)
    if prefix.startswith(("fund of", "overseas fund of")):  # "Fund of Funds Scheme (Domestic)", "Overseas Fund of Funds"
        return "Fund of Funds", "FoF Overseas" if "overseas" in f"{prefix} {rest}" else "FoF Domestic"
    if prefix.startswith("life cycle"):
        m = re.search(r"(\d+) years?", rest)
        return ("Life Cycle", f"Life Cycle ({m.group(1)} years)") if m else None
    return None


# ── plans and options ────────────────────────────────────────────────────────

_IDCW = re.compile(r"\b(idcw|idwc|dividend|payout|reinvest\w*|income distribution)\b", re.I)
_GROWTH = re.compile(r"growth|\bcumulative\b", re.I)


def plan_of(plan_raw: str | None, name: str = "") -> str | None:
    """direct, regular, or None (schemes from before 2013 have one plan and no label)."""
    for text in (plan_raw or "", name):
        low = text.lower()
        if re.search(r"\bdirect\b", low):
            return "direct"
        if re.search(r"\bregular\b", low):
            return "regular"
    return None


def option_of(option_raw: str | None, name: str = "") -> str | None:
    """growth, idcw (income distribution, the old "dividend" options) or bonus; None when unsure.
    The Option column decides when it is filled in; older rows carry the option in the name."""
    text = option_raw if option_raw else re.sub(r"dividend yield", "", name, flags=re.I)
    if re.search(r"\bbonus\b", text, re.I):
        return "bonus"
    if _IDCW.search(text):
        return "idcw"
    if _GROWTH.search(text):
        return "growth"
    return None


def is_special(name: str, option_raw: str | None = None) -> bool:
    """Not an investable fund: a segregated portfolio (a side pocket for defaulted debt) or a plan
    holding unclaimed redemptions and dividends."""
    text = f"{name} {option_raw or ''}"
    return bool(re.search(r"segregated portfolio\b|\(segregated\)|unclaimed|investor education", text, re.I))


# ── scheme master ────────────────────────────────────────────────────────────

def _amount(text: str) -> float | None:
    m = re.search(r"(\d[\d,]*(?:\.\d+)?)", text or "")
    if not m:
        return None
    try:
        return float(m.group(1).replace(",", ""))
    except ValueError:
        return None


def parse_full_names(text: str) -> dict[int, str]:
    """The scheme master's full plan names by code ("HDFC Gilt Fund - IDCW Plan"). The NAV files' own columns
    sometimes call such a plan "growth"."""
    out = {}
    for row in csv.DictReader(io.StringIO(text)):
        name = (row.get("Scheme NAV Name") or "").strip()
        code = (row.get("Code") or "").strip()
        if name and code.isdigit():
            out[int(code)] = name
    return out


def parse_scheme_data(text: str) -> list[dict]:
    """AMFI's scheme master CSV: code, AMC (company name), launch date and minimum investment
    (the first amount in the free-text field, in rupees: a lump sum, not a SIP instalment)."""
    reader = csv.reader(io.StringIO(text))
    header = next(reader, None)
    if not header:
        return []
    idx = {re.sub(r"\s+", " ", h).strip().lower(): i for i, h in enumerate(header)}
    need = ("code", "amc", "scheme minimum amount", "launch date")
    if any(k not in idx for k in need):
        return []
    out = []
    for row in reader:
        if len(row) < len(header):
            continue
        try:
            code = int(row[idx["code"]])
        except ValueError:
            continue
        out.append({"code": code, "amc_company": row[idx["amc"]].strip() or None,
                    "min_investment": _amount(row[idx["scheme minimum amount"]]),
                    "launched": _day(row[idx["launch date"]])})
    return out
