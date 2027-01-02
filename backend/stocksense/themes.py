"""
Themes — niche areas of the market, each with the listed companies that really work in them, written
to backend/data/themes.json, which the API serves. The public API never reads the lake.

    python -m stocksense themes-export

A company is in a theme only because of something it filed itself, which the file quotes, dates and links:

  order    it won work in the theme: an order, contract, letter of award or lowest bid (NSE announcements)
  making   it opened, commissioned, launched or delivered something in the theme (NSE announcements)
  share    it states how much of its sales the theme brings: the table of products in its annual report
           (BRSR, section A), or a plain sentence in an earnings call
  says     it speaks of "our <theme> business" in an earnings call
  sales    the split of sales filed with its results, or the products in its annual report, names it (business.json)
  only     it is the one business it reports
  does     its own sentence on what it does names it

The word alone never counts. A sentence needs the theme's subject and an act of business together, with the
company's own name taken out first (Texmaco Rail isn't in railways because of its name), and none of the
phrases that make it about something else (a tax order, a court, a purchase, a plan). One such filing is enough
when the company's industry is close to the theme, and one order when it is a neighbour; anyone else needs two on
different days, or a stated share of sales. Method, sample and misses: docs/themes-2026-12.md.
"""

from __future__ import annotations

import html
import json
import re
from collections.abc import Iterable
from dataclasses import dataclass, field
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from statistics import median

import pandas as pd

from .config import DATA_DIR
from .events import full_link, short_link
from .log import get_logger
from .theme_words import COPY, LEFT_OUT
from .files import write_atomic

log = get_logger(__name__)

OUTPUT = DATA_DIR / "themes.json"
BUSINESS = DATA_DIR / "business.json"  # the split of sales each company filed, written by `business-export`
WINDOW_DAYS = 3 * 365     # filings read
QUOTE_CHARS = 230
EVIDENCE_SHOWN = 2
CALLS_READ = 2            # latest earnings calls per company
MOST = 50.0               # % of sales: from here the industry we hold for a company can't keep it out
MIN_SHARE = 5.0           # % of sales: a stated share below this doesn't put a company in a theme by itself
MIN_STOCKS = 1500         # fewer means the database wasn't reached: refuse to write a list from the 69-company snapshot

# Where a company describes its own business. Newspaper copies, meeting notices and exchange queries are not read.
CATEGORIES = (
    "Bagging/Receiving of orders/contracts", "Awarding of order(s)/contract(s)", "Press Release", "Press Release (Revised)",
    "Updates", "General Updates", "Capacity addition", "Commencement of commercial production/operations", "Agreements",
    "Memorandum of Understanding/Agreements", "Product launch", "Investor Presentation",
)

_I = re.I
WIN = re.compile(
    r"\b(?:orders?|contracts?|letters? of (?:award|acceptance|intent|allotment)|LOAs?|LOIs?|L-?1|lowest bidder|"
    r"(?:successful|preferred|H-?1) bidder|bag(?:s|ged)|wins?|won)\b", _I)
MAKE = re.compile(
    r"\b(?:manufactur\w+|commission(?:s|ed|ing)|commercial (?:production|operations?)|inaugurat\w+|deliver(?:s|ed|y|ies)|"
    r"flag(?:s|ged) off|roll(?:s|ed) out|launch(?:es|ed)?|unveil(?:s|ed)|suppl(?:y|ies|ied)|production|capacity)\b", _I)
# About something other than work won or done, whatever else the sentence says.
NOISE = re.compile(
    r"penalt|\btax\b|\bGST (?:order|demand|department)|show.?cause|demand (?:notice|order)|tribunal|\bcourt\b|\bNCL[AT]|arbitra|litigat|"
    r"\bappeal|dispute|terminat|cancel|foreclos|rescind|withdraw|\bfire\b|accident|\bstrike|resign|appoint|designat|cessation|newspaper|conference|"
    r"\binvestor|analyst|\bearnings\b|financial results?|golden peacock|great place|excellence|(?<!of )\bawards? (?:for|at|from the)\b|recogni[sz]|\brank|"
    r"\bESG\b|sustainability|credit rating|allotment of (?:equity|shares|warrants)|equity shares?|\bloan|guarantee|incorporat|amalgamat|merger|"
    r"slump sale|\bdivest|\bstake\b|share purchase|\bwins?\b.{0,80}\bawards?\b(?! of)|orders? passed|passed an? order|order of the hon|\bplace[sd]?\b.{0,60}\borders?\b|\bfinancing\b|"
    r"\bawards (?:an? )?(?:\S+ ){0,6}(?:order|contract)s?\b.{0,80}\bto\b|clarification|rumou?r|\bpolicy\b|research (?:report|reveals)|survey|"
    r"\b(?:APTEL|CERC|SERC)\b|orders? (?:in favou?r|issued|dated|pronounced)|sets? eyes|investment deal|\bskill|\bfund(?:s|ing|raise)?\b|(?:letter of|received|receives) approval|approval (?:letter|received)|"
    r"\bapproval\b.{0,40}\bscheme\b|\bsecures? (?:₹|Rs\.?|INR)\s?[\d,.]+ (?:crores?|cr) (?:from|investment)", _I)
# Not done yet, or only signed: true of too many companies to mean anything.
PLAN = re.compile(
    r"\bMoU\b|memorandum of understanding|\bpropos|\bplans?\b|\bto (?:set up|explore|enter|establish|invest)\b|in.principle|terms of reference|"
    r"foundation stone|revised .{0,20}timeline|bhoomi|breaks ground|\bintends?\b|non.binding|expression of interest|feasib|diversif|land allot|will (?:set|build|invest)", _I)
OWN_USE = re.compile(r"captive|own (?:use|consumption)|group.captive|open.access|power purchase agreement|\bPPA\b|carbon|green energy (?:for|to power) (?:its|our)|"
                     r"roof ?-?top|(?:energy|power|cuts?) costs?", _I)
FORECAST = re.compile(r"\bwill\b|\bwould\b|expect|guid|target|\baim|going to|\bshould\b|\bby (?:FY|20)|next \w+ years?|\bcan\b|could|few years back|used to|earlier|looking (?:at|to)|\bnot\b|\?", _I)

FINANCE = ("Banks", "Capital Markets", "Credit Services", "Asset Management", "Insurance", "Mortgage", "Financial", "Shell")
CONSUMER = ("Lodging", "Restaurants", "Confectioners", "Apparel", "Packaged Foods", "Household", "Entertainment", "Broadcasting", "Publishing",
            "Education", "Beverages", "Tobacco", "Travel", "Leisure", "Resorts", "Medical Care", "Luxury", "Footwear", "Internet", "Department",
            "Advertising", "Food Distribution", "Farm Products", "Grocery", "Discount", "Personal Services")


@dataclass(frozen=True)
class Theme:
    id: str
    subject: re.Pattern                  # what the sentence must be about
    core: tuple[str, ...]                # industries (as Yahoo names them) close enough for one filing to be enough
    skip: re.Pattern | None = None       # phrases taken out before the subject is looked for
    product: re.Pattern | None = None    # a line in the annual report's table of products; `subject` when None
    barred: tuple[str, ...] = ()         # industries that only ever use the thing, on top of finance and consumer
    kin: tuple[str, ...] = ()            # industries where one order is enough, though the theme is a side of the business
    customer: bool = True                # whether an order from such a customer is by itself work in the theme
    makers_only: bool = False            # "commissioned", "launched" and "capacity" count only for `core` industries
    needs: re.Pattern | None = None      # an order must also say this, e.g. "supply" for cables
    call: str | None = None              # how people say it in a call, when that differs from the subject
    veto: re.Pattern | None = None       # a sentence that also says this is about something else
    makers: tuple[str, ...] = ()         # with makers_only: the industries that count, when not all of `core`
    firms: bool = False                  # take other firms' names out too ("an order from Inox Solar Limited" isn't solar work)
    filed: bool = False                  # only what a company files about its own sales and work counts; announcements and calls aren't read, and no industry is barred
    wide: re.Pattern | None = None       # "Healthcare": too wide by itself, and enough in a `core` industry when it is the one business reported
    beside: re.Pattern | None = None     # sold in the same breath ("wires and cables"), so a line with both is still about the theme alone
    user: re.Pattern | None = None       # a line that also says this is a maker of something for the theme ("valves for hospitals"), never the theme


def _p(text: str) -> re.Pattern:
    return re.compile(text, _I)


THEMES: list[Theme] = [
    Theme("defence", _p(
        r"\bdefen[cs]e\b|\bDRDO\b|\bDRDL\b|hindustan aeronautics|bharat (?:electronics|dynamics)|\b(?:HAL|BEL|BDL)\b|(?:indian|the) (?:army|navy|air force|coast guard)|"
        r"\bmissiles?\b|torpedo|warships?|\bfrigates?|\bcorvettes?|submarine|\bnaval\b|\bradars?\b|ammunition|artillery|\bmilitary\b|ordnance|armou?red vehicle|\bTejas\b"),
        core=("Aerospace & Defense",), kin=("Metal Fabrication", "Specialty Industrial", "Farm & Heavy"), skip=_p(r"defen[cs]e (?:colony|personnel|pension|accounts|estate|academy)|(?:self|legal|cyber) ?-?defen[cs]e|submarine cables?|\bBEL road|HAL Offshore"),
        product=_p(r"defen[cs]e|warship|ammunition|missile|radar|fire control|armou?red|aerospace|aircraft|spacecraft|ordnance|high mobility|\btanks? (?:aggregate|part)|navigation|aeronautical|electronic warfare|weapon|avionic|torpedo|homeland|helicopters?|aero-?engine|\bC4I\b|artillery"),
        beside=_p(r"\b(?:space|engines?|communication|wireless)\b"), user=_p(r"helicopter services"), barred=("Information Technology", "Telecom", "Software - Application", "Real Estate", "Building Materials"), call=r"defen[cs]e|naval"),
    Theme("railways", _p(
        r"\brailways?\b|\brail(?: |-)(?:infra|vikas|project|coach|wheel|track|line)|metro (?:rail|coach|train|project|line|phase|station)|\bkavach\b|\bwagons?\b|\blocomotives?\b|"
        r"\b(?:RVNL|RITES|IRCON|RDSO|DMRC|NHSRCL|DFCCIL|RailTel|CORE)\b|gauge conversion|rolling stock|vande bharat|\bbogies?\b|\btrain ?sets?\b|\bLHB\b"),
        core=("Railroads",), customer=False, kin=("Engineering", "Metal Fabrication", "Specialty Industrial", "Auto Parts"),
        skip=_p(r"(?:guard|hand|curtain|common|crash|slide) ?-?rails?|railway (?:colony|quarters)|metro (?:cities|city|cash|brands|wholesale|pole)|advertis\w+.{0,60}(?:metro|railway)|"
                                     r"(?:metro|railway).{0,60}advertis\w+|\bcore\b"),
        product=_p(r"railway|\bmetro\b|wagon|rolling stock|locomotive|\bbogie|freight (?:rail|car)\b|passenger rail|\brail infra"), user=_p(r"freight transport|container|catering|ticketing|\bwater\b|financ"),
        veto=_p(r"\bsolar\b|roof ?-?top|\bUPS\b|parking|catering|housekeep|manpower|ticketing|wi-?fi|software|bharat ?net|optical|telecom|\bnear\b.{0,40}railway station|charg(?:er|ing)"),
        barred=("Information Technology", "Real Estate", "Software - Application", "Steel", "Utilities", "Communication Equipment"), call=r"railways?|rail|metro|kavach|wagons?"),
    Theme("power-grid", _p(
        r"\btransformers?\b|\bsub-?\s?stations?\b|(?:power|EHV|overhead|electricity) transmission|transmission (?:lines?|systems?|towers?|projects?|network|corridor|scheme)|power ?grid|\bPGCIL\b|\bHVDC\b|"
        r"switch ?gears?|smart (?:prepaid |electricity )?met(?:er|ers|ering)\b|\bAMISP\b|\bRDSS\b|\b\d{2,3}\s?/?\s?\d{0,3}\s?kV\b|\breactors? for .{0,20}grid"),
        core=("Electrical Equipment & Parts", "Engineering & Construction", "Utilities - Regulated Electric", "Specialty Industrial Machinery"),
        skip=_p(r"transformers? model|transformers?[^.;]{0,20}\boils?\b|power ?grid teleservices|\b\d+\s?/?\d*\s?kV[^.]{0,40}cables?|cables?[^.]{0,40}\bkV\b|(?:hydraulic|automatic|manual|vehicle) transmission"),
        product=_p(r"transforme|switch ?gear|sub-?station|transmission (?:line|tower|of (?:power|electricity))|(?:power|electricity) transmission|smart meter|energy meter|high voltage|electricity distribution|control apparatus"), beside=_p(r"reactors?|\bpower\b|electric(?:al|ity)"), user=_p(r"\blighting\b"),
        barred=("Information Technology", "Real Estate", "Auto Manufacturers", "Textile", "Chemicals", "Steel"), makers_only=True,
        call=r"transformers?|T&D|power transmission|transmission and distribution|switchgear|smart met(?:er|ering)"),
    Theme("solar-wind", _p(
        r"\bsolar\b|photo ?-?voltaic|\bwind[ -](?:turbines?|energy|power|farms?|projects?|mills?|solar|assets?)|\bWTGs?\b|renewable (?:energy|power)|\bRE projects?\b|wind-solar"),
        core=("Solar", "Utilities - Renewable", "Utilities - Independent Power Producers", "Utilities - Regulated Electric", "Electrical Equipment & Parts",
              "Engineering & Construction", "Specialty Industrial Machinery"),
        firms=True, veto=_p(r"transmission (?:scheme|system|project|corridor|line|order)|evacuation|desalination|conductor|ultra-?pure water|solar and thermal"),
        skip=_p(r"solar industries|tata power renewable|solar (?:explosives|eclipse|defen[cs]e)"), product=_p(r"solar|photo ?-?v[ao]lt|\bwind\b|renewable"), user=_p(r"\bNBFC\b|financ|\bloans?\b"), beside=_p(r"\b(?:PV|cells?|modules?( line)?|hybrid|power|electricity|energy|DCR|SPGS)\b"),
        barred=("Information Technology", "Real Estate", "Textile", "Steel", "Cement", "Building Materials", "Paper", "Chemicals", "Drug", "Auto Parts", "Auto Manufacturers", "Packaging"),
        makers_only=True, call=r"solar|wind|renewables?"),
    Theme("ev-batteries", _p(
        r"\belectric (?:vehicles?|bus(?:es)?|cars?|trucks?|scooters?|motorcycles?|mobility|two|three|2|3|passenger|light|small|commercial|tractors?)|\bEVs?\b|\be-?(?:bus(?:es)?|mobility|rickshaws?|scooters?|3w|2w|axles?)\b|"
        r"lithium|\bLi-?ion\b|\bbatter(?:y|ies)\b|\bBESS\b|energy storage|charging (?:stations?|infrastructure|points?)"),
        core=("Auto Manufacturers", "Auto Parts", "Electrical Equipment & Parts", "Farm & Heavy Construction Machinery"),
        kin=("Engineering", "Solar", "Utilities - Renewable", "Communication", "Railroads"),
        skip=_p(r"\bEV\s?/\s?EBITDA|enterprise value|pumped (?:hydro )?(?:energy )?storage"),
        veto=_p(r"pumped|battery sector|alkaline|dry cell|zinc|\bUPS\b|lead.acid"), firms=True,
        product=_p(r"electric (?:vehicle|bus|two|three|scooter|mobility)|\bEVs?\b|\be-? ?vehicles?\b|lithium|energy storage"), beside=_p(r"chargers?"), user=_p(r"freight|\bloans?\b"),
        barred=("Information Technology", "Real Estate", "Oil & Gas", "Textile", "Telecom"), makers_only=True, call=r"EVs?|electric vehicles?|electric bus(?:es)?|batter(?:y|ies)|BESS|lithium.ion"),
    Theme("data-centres", _p(r"\bdata ?-?cent(?:er|re)s?\b|\bhyper-?scale\b"),
          core=("Electrical Equipment & Parts", "Engineering & Construction", "Specialty Industrial Machinery", "Computer Hardware", "Communication Equipment",
                "Software - Infrastructure", "Telecom Services", "Real Estate - Development", "Building Products & Equipment", "Metal Fabrication", "Steel",
                "Electronics & Computer Distribution", "Information Technology Services"),
          makers_only=True, makers=("Electrical", "Specialty Industrial", "Computer Hardware", "Communication", "Software - Infrastructure", "Real Estate", "Building Products",
                                    "Metal Fabrication", "Steel", "Engineering", "Electronics & Computer"),
          veto=_p(r"demand (?:from|for)|\bamid\b"), firms=True,
          product=_p(r"data ?-?cent(?:er|re)"), call=r"data ?cent(?:er|re)s?"),
    Theme("water", _p(
        r"\bwater (?:supply|treatment|pipelines?|distribution|projects?|infrastructure|and sanitation|& sanitation|transmission|reuse|recycling|management|schemes?|network)|\bsewage\b|\bsewer(?:age)?\b|\b(?:STP|WTP|ETP|CETP)s?\b|"
        r"desalination|jal jeevan|\bJJM\b|\bAMRUT\b|waste ?-?water|drinking water|namami gange|\bZLD\b"),
        core=("Engineering & Construction", "Utilities - Regulated Water", "Pollution & Treatment Controls", "Waste Management", "Specialty Industrial Machinery"), kin=("Infrastructure", "Steel"),
        skip=_p(r"packaged drinking water|solar water|water (?:heater|purifier|sports)|water supply (?:to|for) (?:its|our)"), product=_p(r"\bwater (?:supply|treatment|project|infra|revital|management)|^water$|waste ?-?water|sewage|desalination|effluent|\(water "), beside=_p(r"\bwater\b"),
        veto=_p(r"\brailway|\btrack\b|ballast|internal water|building portion|highway|\broad\b|solar|packaged"),
        barred=("Information Technology", "Real Estate", "Chemicals", "Textile", "Paper", "Drug"), makers_only=True, call=r"water|wastewater|desalination"),
    Theme("roads", _p(
        r"\bNHAI\b|\bNHIDCL\b|\bMoRTH\b|\b(?:national|state) highways?\b|\bhighways?\b|\bexpressways?\b|\b(?:two|four|six|eight|2|4|6|8)[- ]?lan(?:e|ing)\b|"
        r"\broad (?:projects?|works?|construction|widening|upgradation|resurfacing)|\btoll (?:operations?|collection|plazas?)|\bfee plazas?"),
        core=("Engineering & Construction", "Infrastructure Operations"), firms=True, makers_only=True,
        skip=_p(r"off-?\s?highway|highway (?:aerocity|residential)|(?:near|along|off) (?:the )?[\w ]{0,30}(?:highway|expressway)"),
        veto=_p(r"\bsolar\b|street ?-?lights?|\bash\b|\bEVs?\b|charg(?:er|ing)|software|meter(?:s|ing)|smart met|residential|\boffice supply|parking|\baxles?|\btyres?|advertis|way-?side|accounting|\bmetro\b|\bcables?\b|bio-?bitumen"),
        product=_p(r"^(?!.*(?:freight|transport|off-?\s?highway)).*(?:\broads?\b|highway|motorway|expressway|\btoll|\bBOT\b|\bTOT\b|(?<!rental / )\bannuity (?:projects?|business))"), beside=_p(r"annuity|operat\w+|transfer|build|bridges?|construction"), user=_p(r"\bland transport|trailer"),
        barred=("Information Technology", "Real Estate", "Software - Application", "Utilities", "Staffing", "Auto Parts", "Thermal Coal"), call=r"(?<!off-)(?<!off )(?:roads?|highways?)"),
    Theme("contract-pharma", _p(r"\bCR?DMOs?\b|contract (?:development|research|manufactur\w+)(?: and| &|,| organi[sz]ation| services| of| agreement| contract| facility)|custom synthesis"),
          core=("Drug", "Biotechnology", "Specialty Chemicals", "Chemicals", "Diagnostics & Research", "Agricultural Inputs"),
          product=_p(r"\bCR?DMO\b|contract (?:development|research|manufactur)|custom synthesis"), beside=_p(r"research|testing"),
          barred=("Consumer Electronics", "Electronic Components", "Conglomerates", "Information Technology", "Auto", "Furnishings"), call=r"CR?DMO|CMO|contract manufacturing|custom synthesis"),
    Theme("cables", _p(r"\bcables?\b|\boptical fib(?:er|re)s?\b|\bXLPE\b|\b(?:overhead|covered|ACSR|AL-?59|HTLS|aluminium|copper|transposed) conductors?\b"),
          core=("Electrical Equipment & Parts", "Communication Equipment", "Aluminum", "Copper"), kin=("Specialty Industrial",),
          skip=_p(r"cable[ -]?stay(?:ed)?|cable (?:tv|television|network|operator|car|tray|subsidiary)s?|(?:brake|clutch|throttle|control|automotive) cables?|harness|conductors for .{0,25}transformers?"),
          product=_p(r"\bcables?\b|optical fib|\bconductors?\b|winding wire"), beside=_p(r"\b(?:wires?|strips?|electric(?:al)?|power|telecom|communication)\b"), user=_p(r"control levers?|distribution network"), needs=_p(r"suppl|manufactur|export|deliver"),
          barred=("Information Technology", "Real Estate", "Telecom Services", "Auto Parts", "Utilities", "Engineering & Construction"), makers_only=True, call=r"(?:wires? (?:and|&) )?cables?|optical fib(?:er|re)|conductors?"),
    # These rest only on what a company files about its own sales and work. The same words in announcements are mostly plans, prizes and customers.
    Theme("electronics-making", _p(r"electronics? (?:system design|manufa\w*turing)|electronics division|\bEMS\b|\bESDM\b|printed circuit|\bPCB|circuit boards?|electronic (?:component|assembl|module|sub-?assembl)"),
          core=("Electronic Components", "Consumer Electronics", "Computer Hardware", "Electronics & Computer", "Semiconductor"), filed=True, wide=_p(r"^electronic goods$"), beside=_p(r"interface cards|loading"),
          user=_p(r"\b(?:trading|distribution|retail|sale) (?:of|in)\b|chemical|laminate")),
    Theme("speciality-chemicals", _p(r"speciali?ty (?:chemical|ingredient|intermediate)|fluoro? ?-?chemical|fluorine chemical|hydrofluoric|performance chemical|fine chemical|surfactant|\bamines?\b|\bcatalysts?\b"),
          core=("Specialty Chemicals", "Chemicals"), filed=True, beside=_p(r"intermediates?|organics?"), user=_p(r"\b(?:trading|distribution) (?:of|in)\b")),
    Theme("sugar-ethanol", _p(r"\bsugar\b|\bethanol\b|industrial alcohol|bio-?fuels?\b|bio ?-?diesel"), core=("Confectioners", "Sugar"), filed=True, beside=_p(r"refinery|milling"),
          user=_p(r"sugar (?:machinery|plants? (?:and|&)|free)|(?:machinery|equipment|boilers?) .{0,40}sugar|brew|liquor")),
    Theme("hospitals", _p(r"\bhospitals?\b|health ?care services?|medical (?:care|and healthcare services)|\bdiagnostics? (?:service|test|centre|center|lab)|patholog|radiolog|\bclinics?\b"),
          core=("Medical Care Facilities", "Diagnostics & Research", "Medical Instruments"), beside=_p(r"health ?care|medical|gyn\w+|obstetrics|pa?ediatric|multi-? ?special\w+"), wide=_p(r"^(?:health ?care(?: industry| services?)?|diagnostics?)$"), filed=True,
          user=_p(r"equipment|devices?|\bkits?\b|reagent|software|pharmac|insurance|furniture|hotel|disposable|construction|supplies|consumable")),
    Theme("hotels", _p(r"\bhotels?\b|hotelier|hospitality|\bresorts?\b|accommodation"), core=("Lodging", "Resorts"), filed=True, beside=_p(r"membership|food|restaurants?"),
          user=_p(r"software|SaaS|package|booking|supplies|\bfor (?:the )?hotels?|linen|travel")),
    Theme("investing-firms", _p(r"(?:stock|commodity|power|energy) exchange|depositor(?:y|ies) (?:activit|service|operation)|listing services?|trading services?$|wealth (?:management|advisory)|asset management|"
                                r"mutual funds?|sale (?:and distribution )?of financial products|distribution and sale of financial products|investment manage"),
          core=("Asset Management", "Financial Data & Stock Exchanges", "Capital Markets"), filed=True, beside=_p(r"asset services|financial|capital markets|\bwealth\b|advisory"), user=_p(r"software|debt fund|gain|brok(?:ing|erage)")),
]
BY_ID = {t.id: t for t in THEMES}
# Left out after reading the filings: the rules let them in, and the filing doesn't show the company at work in the theme.
READ_AND_LEFT_OUT = {
    ("power-grid", "PROSTARM"),  # orders from a transmission company that don't say for what; it makes UPS systems
    ("defence", "TEMBO"),        # a licence, a ground-breaking and a stock listing; no order or production shown
    ("contract-pharma", "HNDFDS"),  # makes food and soap for other brands
    ("solar-wind", "BHAGYANGR"),  # its one filed line is a wind farm, which is what is left after its copper business moved out
    ("solar-wind", "MTARTECH"),  # parts for nuclear power and fuel cells; wind is one word in its sentence
}


@dataclass
class Evidence:
    kind: str       # order | making | share | says | sales | only | does
    day: date
    quote: str
    link: str | None
    source: str
    share: float | None = None
    vague: bool = False   # only the customer's name puts it in the theme
    mixed: bool = False   # other things are in the lines behind `share`, so it is the most the theme can be


@dataclass
class Found:
    evidence: list[Evidence] = field(default_factory=list)


# ── the words of a filing ────────────────────────────────────────────────────

_FRONT = re.compile(r"^.{0,160}?\b(?:has|have) (?:informed|submitted to|intimated) (?:to )?the (?:stock )?exchanges?,?\s*(?:about|regarding|that|on|of)?\s*", _I)
_PRESS = re.compile(r"^(?:an? )?(?:revised )?(?:\(signed\) )?(?:(?:press|media) release,? ?)?(?:dated [\w ]{3,14}, ?\d{4},? ?)?(?:titled (?:as )?)?[\"'“ ]*", _I)
_LEGAL = re.compile(r"\b(?:pursuant to|in (?:compliance|accordance|terms) (?:with|of)|under)\b[^.]{0,60}?regulations?\b[^.]*?regulations?,?\s*\(?2015\)?[^A-Za-z]*(?:as amended[^,.]*,?\s*)?", _I)
_SENTENCE = re.compile(r"(?<=[a-z0-9)\"'])[.;]\s+(?=[A-Z])")
_FIRM = re.compile(r"\b(?:[A-Z][\w.&'-]*\s+(?:of\s+)?){1,6}(?:Limited|Ltd|Pvt|Private|Corporation|LLP|Inc)\b")
_SUFFIX = re.compile(r"\b(?:limited|ltd|private|pvt|company|co|the|india|\(india\))\b\.?", _I)


def words(summary: str | None) -> str:
    """What the company said, without NSE's "X has informed the Exchange regarding a press release dated …, titled"."""
    text = " ".join(html.unescape(summary or "").replace("�", " ").split())
    for _ in range(2):  # some filings wrap the wrapper
        text = _PRESS.sub("", _FRONT.sub("", text)).strip(" '\"“”")
    text = re.sub(r"(?<=orders/contracts)(?=[a-z])", ": ", text)
    text = _LEGAL.sub("", text)
    return text.strip(" .'\"-–:,“”")


def name_mask(*names: str | None) -> re.Pattern | None:
    """The company's own names, so that they don't count as a subject: two words of a name, or all of it."""
    parts = []
    for name in names:
        tokens = [t for t in re.split(r"[\s,.()]+", _SUFFIX.sub(" ", name or "")) if t]
        if len(tokens) >= 2:
            rest = "".join(rf"(?:\s+{re.escape(t)})?" for t in tokens[2:])
            parts.append(rf"{re.escape(tokens[0])}\s+{re.escape(tokens[1])}{rest}")
        elif tokens and len(tokens[0]) >= 3:
            parts.append(re.escape(tokens[0]))
    return re.compile(rf"\b(?:{'|'.join(parts)})\b", _I) if parts else None


def _barred(theme: Theme, industry: str) -> bool:
    return not theme.filed and any(industry.startswith(b) or b in industry for b in (*FINANCE, *CONSUMER, *theme.barred))


def _core(theme: Theme, industry: str) -> bool:
    return any(industry.startswith(c) for c in theme.core)


def quote(sentence: str, near: int = 0) -> str:
    """At most QUOTE_CHARS of the filing's own words, cut between words, around the part that matters."""
    if len(sentence) <= QUOTE_CHARS:
        return sentence
    start = max(0, min(near - QUOTE_CHARS // 3, len(sentence) - QUOTE_CHARS))
    piece = sentence[start:start + QUOTE_CHARS]
    if start:
        piece = "…" + piece.split(" ", 1)[-1]
    if start + QUOTE_CHARS < len(sentence):
        piece = piece.rsplit(" ", 1)[0].rstrip(" ,;:-") + "…"
    return piece


_CUSTOMER = re.compile(r"\b(?:from|by|with)\s[^,;]{0,60}$", _I)


def judge(theme: Theme, sentence: str, industry: str, mask: re.Pattern | None = None) -> tuple[str, int, bool] | None:
    """("order" | "making", where the subject is, whether only the customer's name says so) when the sentence shows the company at work in the theme."""
    if _barred(theme, industry):
        return None
    said = mask.sub(lambda m: "~" * len(m.group()), sentence) if mask else sentence
    if NOISE.search(said) or theme.veto and theme.veto.search(said):
        return None
    if theme.skip:
        said = theme.skip.sub(lambda m: "~" * len(m.group()), said)
    if theme.firms:
        said = _FIRM.sub(lambda m: "~" * len(m.group()), said)
    subject = theme.subject.search(said)
    if not subject:
        return None
    others = said[:subject.start()] + "~" * len(subject.group()) + said[subject.end():]  # "contract manufacturing" isn't a contract won
    if WIN.search(others) and not (theme.needs and not theme.needs.search(said)):
        return "order", subject.start(), all(_CUSTOMER.search(said[:m.start()]) for m in theme.subject.finditer(said))
    if PLAN.search(said) or OWN_USE.search(said) or not MAKE.search(others):
        return None
    if theme.makers_only and not any(industry.startswith(m) for m in theme.makers or theme.core):
        return None
    return "making", subject.start(), False


def from_announcements(ann: pd.DataFrame, stocks: dict[str, dict], rename: dict[str, str] | None = None) -> dict[tuple[str, str], Found]:
    """(theme, symbol) -> filings that show the company at work in the theme, one per day: of equal ones, the last filed."""
    out: dict[tuple[str, str], Found] = {}
    rename = rename or {}
    ann = ann.assign(at=pd.to_datetime(ann["broadcast_at" if "broadcast_at" in ann else "date"])).sort_values(
        ["at", "summary", "attachment"], ascending=[False, True, True])
    masks: dict[tuple, re.Pattern | None] = {}
    any_subject = [(t, t.subject) for t in THEMES if not t.filed]
    for r in ann.itertuples():
        symbol = r.symbol if r.symbol in stocks else rename.get(r.symbol)
        if symbol not in stocks or not isinstance(r.summary, str):
            continue
        hits = [t for t, p in any_subject if p.search(r.summary)]
        if not hits:
            continue
        stock = stocks[symbol]
        key = (r.symbol, r.company)
        if key not in masks:
            masks[key] = name_mask(stock.get("name"), r.company)
        for sentence in _SENTENCE.split(words(r.summary)):
            for theme in hits:
                found = judge(theme, sentence, stock.get("industry") or "", masks[key])
                if not found:
                    continue
                kind, near, customer = found
                day = pd.Timestamp(r.date).date()
                entry = out.setdefault((theme.id, symbol), Found())
                same = next((e for e in entry.evidence if e.day == day), None)
                fresh = Evidence(kind, day, quote(sentence, near), r.attachment if isinstance(r.attachment, str) else None, "Filing with NSE", vague=customer and not theme.customer)
                if same is None:
                    entry.evidence.append(fresh)
                elif _weight(fresh) > _weight(same):
                    entry.evidence[entry.evidence.index(same)] = fresh
    return out


# ── how much of the business: annual reports and calls ───────────────────────

_TABLE = re.compile(r"products?\s*/\s*services?\s+sold\s+by\s+the", _I)
_TABLE_END = re.compile(r"\n\s*(?:(?:III|IV)\.?\s*)?operations\b|number of locations|markets served", _I)
_ROW = re.compile(r"\n\s*\d{1,2}[.)]?\s+((?:(?!\n\s*\d{1,2}[.)]\s)[^%]){3,170}?)\s+(?:NIC\s*)?(\d{2,8}(?:\s*[,&/]\s*\d{2,8})*)\s+(\d{1,3}(?:\.\d+)?)\s*%?\s*(?=\n|$)")


def product_table(page: str) -> list[tuple[str, float]]:
    """[(product, % of sales)] from the BRSR table "Products/Services sold by the entity". Empty unless every
    line reads cleanly: the shares must add up to between 40 and 101.5."""
    start = _TABLE.search(page)
    if not start:
        return []
    text = page[start.end():]
    end = _TABLE_END.search(text)
    rows = [(" ".join(m[1].split()), float(m[3])) for m in _ROW.finditer(text[:end.start()] if end else text[:2000])]
    return rows if rows and 40 <= sum(p for _, p in rows) <= 101.5 else []


# Words that name no business of their own, so "Manufacture and sale of transformers" is about transformers alone.
_EMPTY = re.compile(r"\b(?:the|of|in|and|or|for|by|an?|to|its|such|as|through|like|etc|others?|business(?:es)?|activit\w+|operations?|division|segment|units?|sector|industr\w+|services?|products?|goods|articles?|"
                    r"manufa\w+|manufactruing|making|produc\w+|process\w*|trading|sales?|selling|suppl\w+|distribution|marketing|exports?|imports?|related|allied|ancillary|associated|various|types?|design\w*|develop\w*|"
                    r"systems?|solutions?|equipments?|parts?|components?|accessories|spares?|repairs?|maintenance|projects?|works?|epc|infrastructure maintenance|india|technolog\w+|engineering|high|precision|machining|"
                    r"running|provid\w+|company|domestic|contracts?|[a-e]|\d+)\b|[^a-z]", _I)


def share_in_report(theme: Theme, rows: list[tuple[str, float]]) -> tuple[float, str, bool] | None:
    """(% of sales, the lines, whether they hold other things too). A line that lumps the theme with more of other things is left
    out. One that lumps it with something else counts only when no line is the theme's alone, and then its share is the most the
    theme can be, not the least."""
    pattern = theme.product or theme.subject

    def part_of(name: str) -> tuple[bool, bool]:
        name = re.sub(r"\bO ?& ?M\b", "maintenance", name)
        parts = [x for x in re.split(r"[,;/&()]|\band\b", theme.skip.sub(" ", name) if theme.skip else name) if len(x.strip()) > 2]
        ours = [x for x in parts if pattern.search(x)]
        rest = [x for x in parts if not pattern.search(x) and len(_EMPTY.sub("", theme.beside.sub(" ", x) if theme.beside else x)) > 1]
        return bool(ours) and len(ours) >= len(rest), bool(rest)

    hits = [(n, p, *part_of(n)) for n, p in rows if p and not (theme.user and theme.user.search(n))]
    hits = [h for h in hits if h[2]]
    alone = [h for h in hits if not h[3]] or hits
    if not hits:
        return None
    return round(min(100.0, sum(h[1] for h in alone)), 1), "; ".join(f"{n}: {p:g}% of turnover" for n, p, *_ in alone), alone is hits and any(h[3] for h in hits)


# In a company's own sentence, what follows says who uses the thing: "pumps for the sugar industry". And what it no longer does, or may do.
_FOR_OTHERS = re.compile(r"\b(?:used (?:in|by|for)|for use\b|cater\w*|serving\b|serves\b|customers?\b|clients?\b|applications?\b|sectors?\b|(?:for|to) (?:the |various |a range of )?(?:[\w-]+,? ){0,6}(?:and [\w-]+ )?industr(?:y|ies)\b)", _I)


_LINK_DAY = re.compile(r"_(\d{2})(\d{2})(20\d{2})\d{6}_")


def _filed_on(bit: dict) -> date | None:
    """When it was filed. Some results came without a date, and NSE puts it in the name of the file."""
    if bit.get("date"):
        return date.fromisoformat(bit["date"])
    m = _LINK_DAY.search(bit.get("link") or "")
    return date(int(m[3]), int(m[2]), int(m[1])) if m else None


def from_business(doc: dict | None, stocks: dict[str, dict]) -> dict[tuple[str, str], Found]:
    """(theme, symbol) -> what the company files about its own sales and work: the split of sales with its results, the products in its
    annual report, the one business it reports, the names in its latest results, or its sentence on what it does. These cover the whole
    business, where an order is one day."""
    from .work import BY_CUSTOMER  # its split names who pays, not what it does
    out: dict[tuple[str, str], Found] = {}
    more = (doc or {}).get("more") or {}
    for symbol, entry in {**dict.fromkeys(more, {}), **((doc or {}).get("companies") or {})}.items():
        if symbol not in stocks:
            continue
        industry = stocks[symbol].get("industry") or ""
        entry = {k: v for k, v in {**entry, "named": more.get(symbol, {}).get("named") or {}}.items() if k in ("sales", "listed", "only", "about", "named") and _filed_on(v)}
        for theme in THEMES:
            found = _filed_work(theme, entry, _core(theme, industry), symbol not in BY_CUSTOMER)
            if found and (not _barred(theme, industry) or (found.share or 0) >= MOST and not found.mixed):
                out[theme.id, symbol] = Found([found])
    return out


def _filed_work(theme: Theme, entry: dict, core: bool, own_split: bool) -> Evidence | None:
    def proof(kind: str, bit: dict, text: str, share: float | None = None, mixed: bool = False, near: int = 0) -> Evidence:
        return Evidence(kind, _filed_on(bit), quote(text, near), full_link(bit["link"]), bit["source"], share, mixed=mixed)

    only = entry.get("only")
    if only and (hit := share_in_report(theme, [(only["name"], 100.0)])):
        return proof("only", only, only["name"], 100.0, hit[2])
    if only and core and theme.wide and theme.wide.search(only["name"]):
        return proof("only", only, only["name"], 100.0)
    tables = [(share_in_report(theme, [(n, p) for n, p in bit["rows"]]), bit) for bit in (entry.get("sales"), entry.get("listed")) if own_split and bit and bit.get("by") != "region"]
    tables = [(hit, bit) for hit, bit in tables if hit]
    if tables:  # the annual report's finer lines often name more of it than the parts in the results do
        hit, bit = max(tables, key=lambda x: (not x[0][2], x[0][0]))
        return proof("sales", bit, hit[1], hit[0], hit[2])
    named = entry.get("named")
    if named and (rows := [n for n in named["rows"] if share_in_report(theme, [(n, 1.0)])]):
        return proof("does", named, "; ".join(rows))
    about = entry.get("about")
    if about and core:
        said = about["quote"][: m.start()] if (m := _FOR_OTHERS.search(about["quote"])) else about["quote"]
        said = theme.skip.sub(" ", said) if theme.skip else said
        if (m := (theme.product or theme.subject).search(said)) and not (theme.user and theme.user.search(said)):
            return proof("does", about, about["quote"], near=m.start())
    return None


_ABOUT = r"(?:about|around|approximately|approx\.?|close to|nearly|roughly|almost|over|more than|upwards of|to|at)?\s*"
_OF_SALES = r"\s?%\s*(?:of|to)\s+(?:our |the |its |company.s )?(?:total |overall |consolidated |operating |net )*(?:revenues?|sales|turnover|top ?-?line)\b"


def _call_patterns(theme: Theme) -> tuple[re.Pattern, re.Pattern, re.Pattern]:
    t = theme.call or theme.subject.pattern
    first = _p(rf"\b(?:{t})\b(?:\s[\w&'’-]+){{0,6}}?\s(?:contribut\w+|account(?:s|ed|ing)? for|represent(?:s|ed|ing)?|constitut\w+|ma(?:de|kes) up|reached|stood at|was|is|were)\s+{_ABOUT}(\d{{1,2}}(?:\.\d+)?){_OF_SALES}")
    second = _p(rf"\b(\d{{1,2}}(?:\.\d+)?){_OF_SALES}\s(?:\w+\s){{0,2}}?(?:came|comes|coming|derived|is|was)\s(?:\w+\s)?from\s(?:the |our )?(?:[\w&]+\s){{0,3}}?(?:{t})\b")
    ours = _p(rf"\bour (?:\w+ )?(?:{t})(?: (?:and|&) \w+)? (?:business|segment|division|vertical|order book)\b")
    return first, second, ours


_CALL_SENTENCE = re.compile(r"(?<=[a-z0-9)%][.?!])\s+(?=[A-Z])")
_TELLS = _p(r"\d|\bgrew\b|growth|grown|record|strong|deliver|margin|orders?\b")  # says something about it, not just its name
CALLS = {t.id: _call_patterns(t) for t in THEMES if not t.filed}


def from_call(symbol: str, industry: str, pages: list[str], day: date, link: str | None) -> dict[str, Evidence]:
    """theme -> the best sentence of one call: a stated share of sales, or "our <theme> business"."""
    out: dict[str, Evidence] = {}
    for number, page in enumerate(pages, 1):
        text = " ".join(page.split())
        for theme in THEMES:
            if theme.filed or _barred(theme, industry) or theme.id in out and out[theme.id].kind == "share" or not re.search(theme.call or theme.subject.pattern, text, _I):
                continue
            first, second, ours = CALLS[theme.id]
            for sentence in _CALL_SENTENCE.split(text):
                if "%" in sentence and not FORECAST.search(sentence):
                    m = first.search(sentence) or second.search(sentence)
                    if m:
                        out[theme.id] = Evidence("share", day, quote(sentence, m.start()), link, f"Earnings call, page {number}", float(m[1]))
                        break
                if theme.id not in out:
                    m = ours.search(sentence)
                    if m and _TELLS.search(sentence) and not FORECAST.search(sentence):
                        out[theme.id] = Evidence("says", day, quote(sentence, m.start()), link, f"Earnings call, page {number}")
    return out


# ── figures at request time ──────────────────────────────────────────────────

MIN_PE = 5  # fewer companies with a P/E than this have no typical one

_RUPEES = r"(?:₹|\bRs\.?|\bINR|\bRupees)\s*"
_SUM = re.compile(rf"{_RUPEES}(\d[\d,]*(?:\.\d+)?)[\s-]*(?:/-\s*)?(crores?\b|crs?\b|lakhs?\b|lacs?\b|million\b|mn\b|billion\b|bn\b)?", _I)
_IN_CRORE = {"c": 1.0, "l": 0.01, "m": 0.1, "b": 100.0}
# The amount is, or may be, more than this order: a total over several, a partner's part, a bid not yet won, an order book or a hope.
_NOT_ONE_ORDER = re.compile(r"order ?book|\btarget|\bmarket\b|aggregat|\bvarious\b|\bacross\b.{0,60}\bsegments|\bJV\b|joint venture|consortium|\bbidder\b|\bL-?1\b|\bLOIs?\b|letters? of intent|empanel|option\b", _I)
_AN_ORDER = re.compile(r"\borders?\b|\bcontracts?\b|\bawards?\b|letters? of acceptance", _I)  # a "₹8,500 crore project" is what it costs to build
MIN_ORDER_CR = 0.05
ORDER_DAYS = 2 * 365  # older ones say little about today's sales


def order_value(e: dict) -> float | None:
    """What the order in a quoted filing is worth, ₹ crore: only when the quote holds one amount in rupees and it is this
    order's. Anything unclear is left out, because a reader would take the figure for the order's."""
    if e.get("kind") != "order" or not _AN_ORDER.search(e["quote"]) or _NOT_ONE_ORDER.search(e["quote"]):
        return None
    found = set()
    for number, unit in _SUM.findall(e["quote"]):
        value = float(number.replace(",", ""))
        found.add(round(value * _IN_CRORE[unit[0].lower()] if unit else value / 1e7, 4))
    if len(found) != 1 or (value := found.pop()) < MIN_ORDER_CR:
        return None
    return round(value, 2)


def year_sales(entry: dict | None, today: date) -> float | None:
    """Sales of the last four quarters in a row, ₹ crore, from the company's results; None when one is missing or they are old."""
    quarters = (entry or {}).get("quarters", [])[-4:]
    if len(quarters) < 4 or any(not q.get("revenue") or q["revenue"] <= 0 for q in quarters):
        return None
    first, last = (date.fromisoformat(quarters[i]["period_end"]) for i in (0, -1))
    if not 260 <= (last - first).days <= 285 or (today - last).days > 240:
        return None
    return round(sum(q["revenue"] for q in quarters), 1)


def sized_order(evidence: list[dict], sales: float | None, today: date) -> dict | None:
    """The largest order among the quoted filings beside a year of the company's sales, so that a small order
    in a big company can't pass for its business."""
    known = [(value, e["date"]) for e in evidence if (today - date.fromisoformat(e["date"])).days <= ORDER_DAYS and (value := order_value(e))]
    if not known or not sales:
        return None
    value, day = max(known)
    return {"value_cr": value, "date": day, "sales_cr": sales, "of_sales": round(100 * value / sales, 1)}


def quiet_and_busy(trading: dict | None) -> dict | None:
    """What three years did to the least and the most traded shares since 2011, from the study in trading.json. Past market
    values aren't in the lake, so how much a share was traded stands in for its size."""
    study = (trading or {}).get("study") or {}
    groups = study.get("groups") or []
    if len(groups) < 2 or "3y" not in groups[0]["periods"] or "3y" not in groups[-1]["periods"]:
        return None
    def of(g: dict) -> dict:
        return {"from": g["from"], "to": g["to"], **{k: g["periods"]["3y"][k] for k in ("cases", "lower", "halved", "stopped")}}
    return {"since": study["since"], "years": 3, "quiet": of(groups[-1]), "busy": of(groups[0])}


def typical_pe(values: Iterable[float | None]) -> dict:
    """The middle P/E of a group and how many it rests on. A company making a loss has no P/E, so it can't be
    counted: `without` says how many were left out."""
    values = list(values)
    known = sorted(v for v in values if v is not None and v > 0)
    middle = round(median(known), 1) if len(known) >= MIN_PE else None
    return {"median": middle, "counted": len(known), "without": len(values) - len(known)}


def of_company(doc: dict | None, symbol: str) -> list[dict]:
    """The themes a company is in: [{id, name}]."""
    return [{"id": t["id"], "name": t["name"]} for t in (doc or {}).get("themes", [])
            if any(c["symbol"] == symbol for c in t["companies"])]


# ── putting it together ──────────────────────────────────────────────────────

_AMOUNT = re.compile(r"(?:₹|\bRs\.?|\bINR|\bUSD|US\$)\s*[\d,]+|\bcrores?\b|\blakhs?\b|\bMW\b", _I)


def _weight(e: Evidence) -> int:
    return {"only": 7, "sales": 6, "share": 6, "order": 4, "making": 3, "does": 2, "says": 1}[e.kind] + (1 if _AMOUNT.search(e.quote) else 0)


def belongs(theme: Theme, evidence: list[Evidence], industry: str) -> bool:
    """Whether the filings are enough to say the company works in the theme."""
    evidence = [e for e in evidence if e.share is None or e.share >= MIN_SHARE]
    if not evidence or _barred(theme, industry) and not any((e.share or 0) >= MOST and not e.mixed for e in evidence):
        return False
    if any(e.share is not None or e.kind == "does" for e in evidence):
        return True
    done = [e for e in evidence if e.kind in ("order", "making")]
    said = [e for e in evidence if e.kind == "says"]
    if _core(theme, industry):
        return True
    if any(industry.startswith(k) for k in theme.kin) and any(e.kind == "order" and not e.vague for e in done):
        return True
    return len(done) >= 2 or bool(done) and bool(said)


def show(evidence: list[Evidence]) -> list[Evidence]:
    """The one or two filings shown: the stated share first, then the strongest of the newest."""
    newest = sorted(evidence, key=lambda e: (-e.day.toordinal(), -(e.share or 0), e.source, e.quote, e.link or ""))
    stated = [e for e in newest if e.share is not None]
    # What covers the whole group and a whole year goes before one table or one quarter's remark; of two such, the one that names more of it, and of two remarks the newest.
    share = max(stated, key=lambda e: (not e.mixed, e.kind in ("sales", "only"), e.share if e.kind in ("sales", "only") else 0), default=None)
    rest = sorted((e for e in newest if e.share is None), key=lambda e: (-_weight(e), -e.day.toordinal()))
    return ([share] if share else []) + rest[:EVIDENCE_SHOWN - (1 if share else 0)]


def build(found: dict[tuple[str, str], Found], stocks: dict[str, dict], today: date | None = None) -> dict:
    today = today or date.today()
    themes = []
    for theme in THEMES:
        companies = []
        for (tid, symbol), entry in found.items():
            if tid != theme.id or symbol not in stocks or (tid, symbol) in READ_AND_LEFT_OUT:
                continue
            industry = stocks[symbol].get("industry") or ""
            if not belongs(theme, entry.evidence, industry):
                continue
            shown = show([e for e in entry.evidence if e.share is None or e.share >= MIN_SHARE])
            companies.append({
                "symbol": symbol, "near": _core(theme, industry), "filings": len(entry.evidence),
                "latest": max(e.day for e in entry.evidence).isoformat(), "share": shown[0].share, **({"mixed": True} if shown[0].mixed else {}),
                "evidence": [{"kind": e.kind, "date": e.day.isoformat(), "quote": e.quote, "source": e.source, "link": short_link(e.link)} for e in shown],
            })
        companies.sort(key=lambda c: c["symbol"])
        themes.append({"id": theme.id, **COPY[theme.id], "companies": companies})
    return {"generated_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
            "source": "The companies’ own filings with NSE, annual reports and earnings calls",
            "since": (today - timedelta(days=WINDOW_DAYS)).isoformat(), "themes": themes, "left_out": LEFT_OUT}


def _report_evidence(lake, stocks: dict[str, dict], out: dict[tuple[str, str], Found]) -> None:
    from .jobs.ingest_transcripts import load_pages
    rows = lake.query("select symbol, from_yr, to_yr, file, url, filed from annual_reports")
    for r in rows.itertuples():
        if r.symbol not in stocks:
            continue
        for number, page in enumerate(load_pages(lake.raw / "nse_annual_reports" / r.file), 1):
            table = product_table(page)
            if not table:
                continue
            for theme in THEMES:
                hit = None if _barred(theme, stocks[r.symbol].get("industry") or "") else share_in_report(theme, table)
                if hit:
                    day = pd.to_datetime(str(r.filed).split(" ")[0], format="%d-%b-%Y").date()
                    out.setdefault((theme.id, r.symbol), Found()).evidence.append(
                        Evidence("share", day, quote(hit[1]), r.url, f"Annual report {r.from_yr}-{str(r.to_yr)[2:]}, page {number}", hit[0], mixed=hit[2]))
            break


def drop_shared_calls(found: dict[tuple[str, str], Found]) -> None:
    """Two listed companies of one group can hold one call (Bharti Airtel and Bharti Hexa), and a transcript doesn't
    say whose business is meant: a sentence filed by both counts for neither."""
    filed: dict[tuple[str, str], set[str]] = {}
    for (tid, symbol), entry in found.items():
        for e in entry.evidence:
            if e.source.startswith("Earnings call"):
                filed.setdefault((tid, e.quote), set()).add(symbol)
    for (tid, _), entry in found.items():
        entry.evidence = [e for e in entry.evidence if len(filed.get((tid, e.quote), ())) < 2]


def _call_evidence(lake, stocks: dict[str, dict], out: dict[tuple[str, str], Found]) -> None:
    from .jobs.ingest_transcripts import NEWEST_FIRST, SOURCE, load_pages
    rows = lake.query("select symbol, file, filed, attachment from transcripts where is_call "
                      f"qualify row_number() over (partition by symbol order by {NEWEST_FIRST}) <= {CALLS_READ}")
    for r in rows.itertuples():
        if r.symbol in stocks:
            hits = from_call(r.symbol, stocks[r.symbol].get("industry") or "", load_pages(lake.raw / SOURCE / r.file), pd.Timestamp(r.filed).date(), r.attachment)
            for tid, e in hits.items():
                out.setdefault((tid, r.symbol), Found()).evidence.append(e)


def collect(lake, stocks: dict[str, dict], today: date, business: dict | None = None) -> dict[tuple[str, str], Found]:
    present = set(lake.datasets())
    since = (today - timedelta(days=WINDOW_DAYS)).isoformat()
    marks = ", ".join("?" for _ in CATEGORIES)
    ann = lake.query("select symbol, company, category, summary, attachment, date, broadcast_at from announcements "
                     f"where date >= ? and category in ({marks})", [since, *CATEGORIES])
    renames = lake.query("select traded_symbol, current_symbol from symbol_map") if "symbol_map" in present else pd.DataFrame()
    found = from_announcements(ann, stocks, dict(zip(renames["traded_symbol"], renames["current_symbol"])) if len(renames) else {})
    if "annual_reports" in present:
        _report_evidence(lake, stocks, found)
    if "transcripts" in present:
        _call_evidence(lake, stocks, found)
        drop_shared_calls(found)
    for key, entry in from_business(business, stocks).items():
        found.setdefault(key, Found()).evidence.extend(entry.evidence)
    return found


def stock_index() -> dict[str, dict]:
    """symbol -> name and industry of every stock we cover, from the database."""
    from .market import MarketData
    rows: Iterable = MarketData().stocks()
    stocks = {s.symbol: {"name": s.name, "industry": s.industry} for s in rows}
    if len(stocks) < MIN_STOCKS:
        raise RuntimeError(f"Only {len(stocks)} stocks: the database wasn't reached, so the theme list would lose most companies")
    return stocks


def write(lake, output: Path = OUTPUT, today: date | None = None, stocks: dict[str, dict] | None = None, business: Path = BUSINESS) -> dict:
    today = today or date.today()
    stocks = stocks or stock_index()
    doc = build(collect(lake, stocks, today, json.loads(business.read_text(encoding="utf-8")) if business.exists() else None), stocks, today)
    output.parent.mkdir(parents=True, exist_ok=True)
    write_atomic(output, json.dumps(doc, separators=(",", ":"), ensure_ascii=False))
    return doc
