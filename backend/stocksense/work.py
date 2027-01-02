"""
What companies do, in the words of their own filings, in a form small enough for a browser to search ("pumps", "chai").

The API serves it whole at /stocks/work, the same for everybody, so what someone looks for never leaves their browser. Each line is one
row or sentence of business.json, or a filing behind a theme, with its share of sales when the filing gives one. A company whose
filings say nothing of its work gets the kind of business we hold for it instead, marked as ours and not as a quote (`kind_of`).
The everyday words, the matching and the order are in frontend/lib/work.ts. Method and misses: docs/find-by-work.md.
"""

from __future__ import annotations

import re
from datetime import date

from .events import full_link

# Rows that name nothing. "Others" is most of them.
_NOTHING = re.compile(r"^(?:all )?others\b(?!.*\()|^(?:unallocated|revenue from discontinued operations|add:)", re.I)
TOLD = ("order", "making")  # kinds of theme evidence that are a company's own filing. A share is in `listed`, and a call is talk

# Companies whose split of sales names their customers' industries, not their own work: "Retail 13%" at a software company is who pays
# it. Read by hand from the filings.
BY_CUSTOMER = frozenset("BSOFT FSL HEXT INFY LTM LTTS PERSISTENT RELIABLE SAKSOFT TCS".split())
_OWN_WORK = re.compile(r"\bsoftware\b|\bIT\b|\bIP products\b|\bengineering services\b", re.I)  # such a company may still have a row of its own work
# A split that names places; and names of parts that say nothing to an outsider ("AAA", "Pdes"), read by hand.
_PLACE = re.compile(r"(?:segment ?-? ?[a-z]\b ?)?\W*(?:(?:north|south|latin|rest of|other than|outside|the|international|overseas|foreign|global|domestic|u\.s\.a|u\.a\.e|hungary|dubai|uk|us|usa|europe|asia|africa|americas?|apmea|amea|apac|emea|india|world|row|middle east|region|operations?|pacific|others?|\d|and|&)\b[\s/,()&-]*)+", re.I)
OWN_LETTERS = frozenset("3IINFOLTD HAPPSTMNDS".split())

# The kind of business we hold for a company, in words people use, and only kinds narrow enough to be true of all in them: "luxury goods"
# are watches as well as jewellery, and "packaged foods" are tea, prawns and cooking oil, so those aren't here. First NSE's old label,
# which is narrower; then the industry Yahoo Finance gives, which isn't there with STOCKSENSE_NO_YAHOO on.
_LABELS = {
    "Computers - Software": "software and IT services", "Tyres": "tyres", "Fertilisers": "fertilisers", "Pesticides And Agrochemicals": "pesticides", "Tea And Coffee": "tea and coffee",
    "Cigarettes": "cigarettes", "Sugar": "sugar", "Hotels": "hotels", "Shipping": "shipping", "Pharmaceuticals": "medicines (pharmaceuticals)", "Bearings": "bearings", "Fastners": "screws and fasteners",
    "Cement And Cement Products": "cement", "Paper And Paper Products": "paper", "Dyes And Pigments": "dyes and pigments", "Gems Jewellery And Watches": "jewellery", "Packaging": "packaging",
    "Steel And Steel Products": "steel", "Auto Ancillaries": "car and bike parts (auto parts)", "Textiles - Cotton": "textiles", "Textile Products": "textiles", "Cables - Telecom": "telecom cables",
}
_INDUSTRIES = {
    "Information Technology Services": "software and IT services", "Software - Application": "software", "Software - Infrastructure": "software", "Steel": "steel", "Aluminum": "aluminium", "Copper": "copper",
    "Textile Manufacturing": "textiles", "Specialty Chemicals": "chemicals", "Chemicals": "chemicals", "Auto Parts": "car and bike parts (auto parts)", "Drug Manufacturers - Specialty & Generic": "medicines (pharmaceuticals)",
    "Drug Manufacturers - General": "medicines (pharmaceuticals)", "Engineering & Construction": "construction", "Real Estate - Development": "property development (real estate)", "Packaging & Containers": "packaging",
    "Lodging": "hotels", "Solar": "solar power", "Paper & Paper Products": "paper", "Education & Training Services": "education", "Tobacco": "tobacco", "Medical Care Facilities": "hospitals",
    "Insurance - Life": "life insurance", "Insurance - Diversified": "general insurance", "Insurance - Property & Casualty": "general insurance", "Marine Shipping": "shipping", "Waste Management": "waste management",
    "Telecom Services": "telecom services", "Banks - Regional": "bank", "Financial Data & Stock Exchanges": "stock and commodity exchanges", "Restaurants": "restaurants", "Travel Services": "travel booking",
    "Beverages - Wineries & Distilleries": "liquor (spirits)", "Beverages - Brewers": "beer", "Railroads": "railways", "Integrated Freight & Logistics": "logistics", "Auto & Truck Dealerships": "vehicle dealer",
    "Semiconductors": "semiconductors", "Oil & Gas E&P": "oil and gas exploration", "Airlines": "airline", "Credit Services": "lending (loans)",
}
# Read by hand (January 2027): what we hold isn't true of these, or can't be told from what they file. A company new to this list needs reading too.
_NOT_SO = frozenset("""
    AZADIND DHATRE INVPRECQ KRIDHANINF NEUEON SHBAJRG SHYAMCENT SICAGEN ADDIND RRIL SHRJAGP BILVYAPAR BRIGHTBR GOCLCORP MITSU NITTAGELA XPROINDIA MYSORPETRO OPTIFIN POEL UNIENTER BENGALASM RANEHOLDIN SHANTIGEAR
    SHUKRAMED EVONILE ARIS DHRUV SAB TPHQ CRSL AVANCE SGLRES SHIPROCKET AGSTRA MOBIKWIK PAYTM VERTOZ HAZOOR SIEL ELEVATE HBESD VOITHPAPR MOMSBELIEF CORDELIA HRYNSHP ROUTE MELSTAR KESORAMIND
    ADVIKCA ASHIKAG FEDDERSHOL IITL SONAL ELITECON EBIX HINDALUMI FSL RELIABLE""".split())

# Read by hand (January 2027): well-known companies whose filings name their work too widely to find it by: "Financing", "Agri", "defence platforms".
_KNOWN = {
    "MUTHOOTFIN": "gold loans", "KRBL": "basmati rice", "MAZDOCK": "warships and submarines (shipbuilding)", "IDEAFORGE": "drones", "ATHERENERG": "electric scooters",
    # water, pumps, machines
    "SHAKTIPUMP": "pumps", "WPIL": "pumps", "KIRLOSBROS": "pumps", "WABAG": "water treatment", "IONEXCHANG": "water treatment", "JASH": "water treatment equipment", "EUREKAFORB": "water purifiers and vacuum cleaners",
    "KRN": "heat exchangers", "ANUP": "heat exchangers", "INOXWIND": "wind turbines (wind power)", "JYOTICNC": "CNC machines (machine tools)", "GENUSPOWER": "electric meters", "TRIVENIPT": "gearboxes", "PRAJIND": "machinery for ethanol plants",
    "ESABINDIA": "welding rods and machines", "GMMPFAUDLR": "equipment for chemical plants (process equipment)", "KENNAMET": "cutting tools (machine tools)",
    # lenders
    "FUSION": "microfinance", "SPANDANA": "microfinance", "SATIN": "microfinance", "MUTHOOTMF": "microfinance", "FIVESTAR": "small business loans", "SHRIRAMFIN": "vehicle loans",
    # health
    "HCG": "cancer hospitals", "KRSNAA": "diagnostic centres for scans and blood tests", "MOLBIO": "diagnostic machines and test kits", "INDRAMEDCO": "hospitals",
    # travel and food
    "IXIGO": "online travel booking", "EASEMYTRIP": "online travel booking", "YATRA": "online travel booking", "MHRIL": "holiday resorts (hotels)", "SAPPHIRE": "restaurants (fast food)", "VADILALIND": "ice cream", "BECTORFOOD": "biscuits and bread",
    "NESTLEIND": "noodles, coffee, chocolate and baby food", "TASTYBITE": "ready-to-eat food", "GRANDOAK": "liquor (spirits)",
    # vehicles
    "OLECTRA": "electric buses", "JBMA": "electric buses, car and bike parts (auto parts)", "SONACOMS": "car and electric vehicle parts (auto parts)", "FIEMIND": "vehicle lights (auto parts)", "VARROC": "car and bike parts (auto parts)", "FMGOETZE": "engine parts (auto parts)",
    "RML": "car parts (auto parts)", "WHEELS": "vehicle wheels (auto parts)", "LGBBROSLTD": "motorcycle chains (auto parts)", "UNIPARTS": "tractor parts (auto parts)", "UNIMECH": "aircraft parts (aerospace)", "HAL": "military aircraft and helicopters (defence)", "IRCON": "railway construction",
    # electronics
    "NETWEB": "servers and supercomputers", "TONBO": "night sights and cameras (defence electronics)", "AVANTEL": "radio and satellite equipment (defence electronics)", "DIXON": "electronics manufacturing", "RPTECH": "computers and laptops (distribution)",
    # homes, packing, metals, farm
    "HAWKINCOOK": "pressure cookers", "CELLO": "plastic kitchenware", "TIMEX": "watches", "CERA": "sanitaryware and taps (bathroom fittings)", "VARMORA": "tiles", "LUXIND": "innerwear (hosiery garments)", "MAHLIFE": "property development (real estate)",
    "EMBDL": "property development (real estate)", "EPL": "toothpaste tubes (packaging)", "GRAVITA": "lead recycling", "NRL": "metal recycling", "SUNFLAG": "steel", "SNOWMAN": "cold storage", "LASERPOWER": "wires and cables", "LUMINO": "cables and conductors",
    "RALLIS": "pesticides and seeds", "NACLIND": "pesticides", "CRYSTALCP": "pesticides",
}

WHY = {"wide": "its filings name its work too widely to find it by", "customers": "its split of sales names its customers, not its work", "places": "its split of sales names places, not its work",
       "letters": "its split of sales uses names of its own that don’t say what it does", None: "no filing of its that we hold says what it does in words we could read"}


def says(symbol: str, entry: dict | None, more: dict | None = None, told: list[dict] = (), industry: str | None = None) -> list[tuple[str, str, float | None, str, str | None]]:
    """[(kind, words, % of sales, source, link)] for one company."""
    entry, more, out, why = entry or {}, more or {}, [], None
    sales = entry.get("sales")
    if sales and sales["by"] == "region":
        why = "places"
    elif sales:
        kind = "listed" if sales["by"] == "product" else "part"
        for name, share in sales["rows"]:
            if _NOTHING.match(name):
                continue
            if symbol in BY_CUSTOMER and not _OWN_WORK.search(name):
                why = "customers"
                out.append(("buyers", name, share, sales["source"], None))
            elif _PLACE.fullmatch(name) or symbol in OWN_LETTERS:
                why = "letters" if symbol in OWN_LETTERS else "places"
            else:
                out.append((kind, name, share, sales["source"], None))
    if "only" in entry:
        out.append(("only", entry["only"]["name"], None, entry["only"]["source"], None))
    if "listed" in entry:
        out += [("listed" if symbol not in BY_CUSTOMER or _OWN_WORK.search(name) else "buyers", name, share, entry["listed"]["source"], None) for name, share in entry["listed"]["rows"]]
    if "about" in entry:
        out.append(("about", entry["about"]["quote"], None, entry["about"]["source"], None))
    if "named" in more:
        out += [("named", name, None, more["named"]["source"], full_link(more["named"]["link"])) for name in more["named"]["rows"]]
    own = [x for x in out if x[0] != "buyers" and not _NOTHING.match(x[1])]
    if "customers" in entry:
        out.append(("buyers", entry["customers"]["quote"], None, entry["customers"]["source"], None))
    out = [x for x in out if not _NOTHING.match(x[1])]
    out += [("told", e["quote"], None, f"{e['source']}, {date.fromisoformat(e['date']):%d %b %Y}", full_link(e.get("link"))) for e in told]
    if symbol in _KNOWN:
        return [*out, ("kind", _KNOWN[symbol], None, WHY["wide"] if own else WHY[None], None)]
    # A word of its own beats ours, unless it is one row among its customers ("IT products, 1%")
    if all(x[0] == "named" or why and x[2] is not None and x[2] < 10 for x in own):
        out += [("kind", words, None, WHY[why], None) for words in kind_of(symbol, more.get("label"), industry)]
    return out


def kind_of(symbol: str, label: str | None, industry: str | None) -> list[str]:
    """What we class the company as, when that is narrow enough to find it by."""
    if symbol in _NOT_SO:
        return []
    return list(dict.fromkeys(w for w in (_LABELS.get(label or ""), _INDUSTRIES.get(industry or "")) if w))


def told_by(themes: dict | None) -> dict[str, list[dict]]:
    """symbol → the filings that put it in a theme, each once."""
    out: dict[str, dict[str, dict]] = {}
    for theme in (themes or {}).get("themes", []):
        for c in theme["companies"]:
            for e in c["evidence"]:
                if e["kind"] in TOLD:
                    out.setdefault(c["symbol"], {}).setdefault(e["quote"], e)
    return {symbol: list(found.values()) for symbol, found in out.items()}
