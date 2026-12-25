"""
Which of our sectors a company's own words about its business name. Used by filed_sector.py.

`RULES` are read from the top, and words a rule has used are gone for the ones below, so "textile machinery" is
machinery and never textiles. A rule without a sector takes words out that would mislead ("power looms"). The sectors
follow the names in sectors.py; where a line had to be drawn between two of them, docs/sectors-2026-12.md says where.
"""

from __future__ import annotations

import re

_I = re.I


def _p(words: str) -> re.Pattern[str]:
    return re.compile(rf"(?<![a-z])(?:{words})(?![a-z])", _I)


_MACHINE = r"(?:machin\w+|equipments?|plants?|accessor\w+|spares?|spare parts|looms?)"

RULES: list[tuple[str, re.Pattern[str]]] = [(code, _p(words)) for code, words in [
    # words that mislead
    ("", r"power ?looms?|power tools?|public utilit\w+|information technology act|investment propert\w+|treasury\w*|(?:interest|dividend|other|rental) (?:and \w+ )?income|unallocat\w+|"
         r"trading window|(?:chemical|food|textile|sugar|pharma\w*|cement|paper|steel|automo\w+|oil|gas|power|railways?|telecom|real estate|agricultur\w+|healthcare) (?:industr\w+|sectors?|customers|clients|companies)(?= and| or|,)|"
         r"intellectual property|goods and services tax|human resources?|transportation (?:industry|sector)|special purpose vehicles?|non.?conventional|motor vehicles act"),
    # what is lent for, treated or sold to isn't the business
    ("defence", r"(?:electronics?|electro.?mechanical|systems?|equipments?|products?|components?)[\w ,&-]{0,60} (?:for|to) (?:the )?(?:aerospace(?:,| and| &) )?defen[cs]e(?: \w+)?"),
    ("it", r"bfsi|banking,? (?:and )?financial services(?:,? (?:and|&) insurance)?(?: \(\w+\))?|financial services \(fs\)|healthcare (?:&|and) insurance|media and telecom|technology,? media\w*(?: \w+)*"),
    ("fmcg", r"fabric care|(?:personal|hygiene)(?: care)? (?:and|&) health ?care|fish (?:meal|oil)\w*|prepared foods?"),
    ("industrial", r"electrical contacts?|winding and conductivity \w+|combustion equipments?|generator sets?(?: \w+)?|flow solutions?|material handel?ing"),
    ("industrial", r"(?:solar|wind)(?: (?:&|and) wind)? epc(?: \w+)?|epc (?:contracts?|business|projects?|services)(?: \w+){0,2}(?:[ -]+(?:solar|wind|transmission)[\w &]*)?|(?:products?|equipments?|systems?)[\w ,&-]{0,30} for electricity transmission[\w &]*|peb(?: steel)?|pre.?fab\w*(?: buildings?)?(?: (?:&|and) building materials?)?"),
    ("realestate", r"(?:construction and )?leasing of (?:industrial|logistics?|warehous\w+)[\w &]* spaces?"),
    ("electronics", r"(?:it )?networking(?: (?:and|&) it)? products?|it networking|power electronics|semiconductors?|optical network\w*|silicon(?: \w+)?|computers? servers?"),
    ("materials", r"plastic (?:containers?|packa?ging|packging|bottles)|phenolics|(?:engineering )?thermoplastics|toners?|agro.?inputs?"),
    ("telecom", r"cable distribution(?: networks?)?|mobile services|cable (?:tv|television|networks?)(?: \w+)?|digital (?:marketing|advertis\w+|gaming)|ad.?tech|programmatic|e.?sports|mobile gam\w+"),
    ("consumer", r"sewing machines?(?: \w+){0,3}|(?:plastic )?thermo.?wares?(?: products?)?|house ?wares?|retail(?:ing)? of (?:\w+ ){0,2}(?:products?|goods|items|appliances)|(?:wooden|iron|textile|metal)?(?: and \w+)? ?handicrafts?|(?:unitary |room |home )?(?:cooling|air.?conditioning) products?|casinos?(?: gaming)?|gaming tables|test prep\w*(?: \w+)?"),
    ("energy", r"(?:gas|lpg|lng) terminals?(?: \w+)?"),
    ("nbfc", r"(?:(?:micro|vehicle|gold|consumer|retail|personal|business|education|msme|sme|secured|unsecured|mortgage|infrastructure|asset|equipment|two.?wheeler|affordable|housing|home|property|agricultur\w+|rural)[ -]+)+(?:finance|financing|loans?|lending|credit)|"
             r"loans? against \w+|refinance loans?|financing (?:to|of|for) (?:\w+ ){0,3}(?:sector|vehicles?|msmes?|smes?)"),
    ("finance", r"(?:power|energy|electricity|commodity|stock) exchanges?"),
    ("materials", r"(?:textile|food|leather|paper|construction|water treatment|speciali?ty|performance|agro|petro|industrial|oil.?field|rubber|fluoro|organic|inorganic|fine|basic|aroma\w*|dye)[ -]?(?:\w+ )?chemicals?|(?:food|synthetic) (?:colou?rs|dyes)|colou?rants?|styrenics?|sodium \w+|(?:calcined )?petroleum coke|castor oil (?:based )?d[ae]riv\w+|building materials?|(?:steel )?wires?,? ?(?:(?:and|&) )?(?:steel )?wire ropes?|wire ropes?|polymeric films?|photo\w* films?|vinyl \w+|poly ?iso ?butylene|aac bloc\w*|chlore?.?alkali|super.?alloys?|"
                  r"(?:(?:stainless|carbon|alloy|erw|ms|seamless|galvani[sz]ed|mild|structural|metal)[ -]+)*(?:steels?|copper|alumini?ui?um|brass|metal)[ -]+(?:\([\w ]+\) )?(?:seamless |winding |welded |bright |precision )?(?:tubes?|pipes?|wires?|bars?|rods?|strips?|coils?|sheets?|extru\w+)(?: ?(?:and|&|,) ?(?:\w+ )?(?:tubes?|pipes?|wires?|bars?|rods?|strips?|coils?|sheets?|fittings|flanges))*"),
    ("industrial", r"(?:iron|steels?|metal|ductile|alloy|aluminium|carbon steel)[ -]+(?:\w+ )?(?:castings?|forgings?|forged \w+|fabricat\w+)|car rentals?|(?:vehicle|equipment|generator|crane) rentals?|visa(?: \w+){0,4} services|wagons?|locomotives?|rolling stock|power (?:grids?|solutions?(?: \w+)?|backup|conditioning|electronics)|(?:lead.?acid|storage|industrial|dry cell)(?: (?:and|&) (?:other )?\w+)* batter\w+|helicopter services|glass.lined(?: \w+)?|architectural hardware|industrial fib\w+|fire.?(?:fighting|protection|safety)(?: \w+)?|compression systems?|piping(?: \w+)?|roofs|refactory"),
    ("defence", r"weapons?(?: \w+)?"),
    ("materials", r"high energy materials|ferrous"),
    # a company that supplies an industry isn't in it
    ("industrial", rf"(?:textile|sugar|paper|cement|pharma\w*|food(?: processing)?|dairy|steel|rolling|printing|packaging|plastics?|extrusion|agricultur\w*|farm|rice|tea|process|chemical|mining|concrete|glass.lined|welding|earth.?moving|"
                   rf"construction|material handling|bottling|cnc|boring|cutting|woodworking|laundry|kitchen|refrigerat\w+|spinning|weaving|knitting|embroidery|power (?:generation|plant)|oil (?:&|and) gas|petrochemical|water treatment|pollution control|renewable energy|wind energy|energy|heavy|industrial|"
                   rf"capital|electrical|transmission and distribution|t ?& ?d|process) (?:and \w+ )?{_MACHINE}|machine tools?|machine building|plant (?:and|&) machinery|capital goods|heavy engineering"),
    ("realestate", r"(?:it|technology|software|industrial|logistics?|business|knowledge) parks?|special economic zones?|sez|real ?es(?:t|e)?ates?|real esate|realty|managed (?:office|workspaces?)|workspaces?|serviced office \w+|realtors?|(?:residential|housing|township|commercial) (?:\w+ ){0,3}(?:projects?|propert\w+|buildings?|complex\w*|developments?|townships?|flats?|apartments?|spaces?|premises|units)|"
                   r"townships?|housing (?:development|projects)|construction (?:and|&) develop\w+ of (?:\w+ ){0,3}(?:buildings?|propert\w+|flats|apartments)|(?:propert\w+|land|estate) (?:and \w+ |& \w+ )?(?:develop\w+|leasing|management|rental)|development of (?:land|propert\w+|buildings)|builders? (?:and|&) developers?|building (?:and|&) develop\w+|"
                   r"(?:leasing|renting|rental|letting)(?: out)? of (?:\w+ ){0,4}(?:propert\w+|premises|buildings?|space|offices?|malls?|warehouses?)|shopping malls?|office space|co.?working|flats|apartments|plotted|housing colon\w+|building,? promotion|promot\w+ and develop\w+ of|property|properties"),
    ("materials", r"(?:pharma\w*|food|flexible|rigid|industrial|glass|plastics?|polymer|paper|paperboard|metal|beverages?|consumer|specialty|aluminium|tinplate) ?(?:and \w+ )?packag\w+|packag\w+ (?:films?|materials?|products?|solutions?|division|business|items|containers?|segment|papers?)|packaging|corrugated|cartons?|(?:bopp|bopet)(?: films?)?|(?:polyester|pet|plastic|polymer|cpp|multilayer) films?|"
                  r"woven (?:sacks?|bags?|fabrics? (?:and|&) sacks)|(?:hdpe|pp|jute|poly\w*)[ /&,\w]{0,12} (?:bags?|sacks?|fibcs?)|fibcs?(?: bags?)?|bulk containers?|collapsible tubes?|laminated tubes?|labels|glass (?:bottles?|containers?)|bottles|jars|crown caps?|caps and closures|aerosol cans|drums and barrels|steel drums"),
    ("auto", r"(?:automobiles?|automotives?|autos?|vehicles?|tractors?|motor ?cycles?|two.?wheelers?|three.?wheelers?|passenger (?:cars?|vehicles?)|cars?|commercial vehicles?)(?: \w+)?(?: and \w+)? (?:components?|parts|ancillar\w+|spares?|accessor\w+|batter\w+|castings?|forgings?|springs?|tyres?|seat\w*|lighting|lamps?|gears?|dealers?\w*|bearings?|body building|bodies|engineering|products?)|"
             r"auto.?(?:components?|ancillar\w+|parts|lamps?|mobiles?|motives?)|automobiles?|automotives?|motor ?cycles?|scooters?|mopeds?|two.?wheelers?|three.?wheelers?|passenger (?:cars?|vehicles?)|commercial vehicles?|electric vehicles?|e.?rickshaws?|motor vehicles?|tractors?|tyres?|tires?|tubes and flaps|buses|vehicles?|trucks|trailers?|"
             r"seat (?:structures?|covers?)|piston rings?|pistons?|shock absorbers?|brake\w*(?: (?:linings?|pads?|systems?))?|clutch\w*|leaf springs?|wheel rims?|steel wheels|alloy wheels|crankshafts?|cam ?shafts?|mobility components|axles?|radiators?|exhaust systems?|wiring harness\w*|steering|propeller shafts?|tread rubber|engine valves|fuel injection|car dealers?\w*"),
    ("defence", r"(?:aerospace|defen[cs]e)(?: ?(?:and|&|,) ?(?:aerospace|defen[cs]e|space|security))*(?: (?:sectors?|products?|electronics?|equipments?|systems?|business|division))?|missiles?|ammunitions?|warships?|naval vessels?|fighter|unmanned aerial vehicles?|uavs?|drones?|aircrafts?(?: (?:components?|parts))?|helicopters?|military|explosives for defen[cs]e|radars?|torpedo\w*|space.?crafts?|satellites? (?:sub.?systems?|manufactur\w+)"),
    ("pharma", r"pharma\w*|bio.?pharma\w*|active pharma\w* ingredients?|apis?(?: |$|(?=[,/&)]))|formulations?(?= |,|$)(?! of (?:agro|pesticid))|bulk drugs?|drugs?|medicines?|medicaments?|medicinal|generics?|vaccines?|hospitals?|clinics?|diagnostics?|pathology|patholog\w+|"
               r"health ?care|medical(?! education)|surgical|sutures?|orthop\w+|ophthalm\w+|eye.?care|dental|dentures?|nursing|fertility|ivf|dialysis|cardiac|clinical (?:research|trials?)|contract research|drug discovery|crdmo|cdmo|cramo?s?|biotech\w*|life ?sciences?|ayurved\w*|homoeopath\w*|herbal extracts?|"
               r"nutraceuticals?|syringes?|stents?|gelatin capsules?|hard capsules?|capsules|therap\w+|biologic\w*|biosimilars?|peptides?|enzymes?|probiotics?|radiology|wellness|disease|patients?|health services|health"),
    ("electronics", r"electronics? manufacturing(?: services)?|ems|esdm|printed circuit boards?|pcbs?a?|semi.?conductors?|electronic (?:components?|products?|goods|items|equipments?|systems?|devices?|hardware|instruments?|assembl\w+)|electronics?(?! (?:commerce|media))|"
                    r"optic(?:al)? fib(?:re|er)s?(?: cables?)?|(?:telecom\w*|communication|networking|network|broadcasting|wireless|satellite communication|rf) (?:\w+ )?(?:equipments?|products?|hardware|cables?|devices?|antennas?|towers? (?:and|&) antennas?)|antennas?|routers|modems?|set.?top box\w*|"
                    r"mobile (?:phones?|handsets?|accessor\w+)|handsets|computer (?:hardware|peripherals?|systems)|laptops?|it hardware|servers and storage|televisions?(?= (?:sets?|receiv\w+|manufact\w+))|led tv|magnet\w*|capacitors?|resistors?|transformers? cores?|ferrites?|crystals? oscillat\w+|smart cards?|sim cards?|cctv|surveillance|electronic voting|rf (?:and|&) microwave\w*(?: \w+)?|networking systems?"),
    ("newage", r"e.?commerce|online (?:\w+ ){0,3}(?:marketplace|platform|retail\w*|store|travel|shopping|classifieds?|recruitment|matrimon\w+|grocery|food ordering)|marketplaces?|internet (?:based )?(?:platform|commerce|portal)|quick commerce|food delivery|search and search related \w+|web portals?|digital platforms?"),
    ("nbfc", r"housing finance|home loans?|(?:micro|vehicle|gold|consumer|retail|personal|business|education|msme|sme|secured|unsecured|mortgage|infrastructure|asset|equipment|two.?wheeler|affordable housing|power) ?(?:finance|financing|loans?|lending|credit)|loans? against (?:gold|property)|gold loans?|"
             r"loans?(?: and advances| ?& ?advances)?|lending|money.?lending|non.?banking finan\w+|nbfcs?(?:.mfi)?|micro.?finance|hire.?purchase|(?:asset|vehicle|equipment) financ\w+|factoring|credit cards?|provid\w+ (?:of )?(?:finance|credit)|pawn\w*|hfc|mfi"),
    ("finance", r"insurance(?: broking| distribution)?|re.?insurance|reinsur\w+|(?:stock|share|equity|commodity|currency|insurance|securities)[ -/&,\w]{0,25}(?:brok\w+)|(?:retail |online )?brok(?:ing|erage)|asset re.?construction(?: \w+)?|rating business|stock exchanges?|commodity exchanges?|depositor(?:y|ies)|(?:asset|wealth|portfolio|fund|investment) (?:and \w+ )?manage\w+|mutual funds?|"
                r"merchant bank\w+|investment bank\w+|investment advis\w+|(?:advisory and )?transactional services|capital markets?|credit ratings?|ratings? services?|registrars?(?: (?:and|to|&) \w+)*|share transfer agents?|custod\w+ services|clearing (?:member|services)|(?:dealing|trading|investments?|investing|investors?)(?: \w+){0,3} in (?:\w+ ){0,4}(?:shares|securities|stocks?|equit\w+|mutual funds?|derivatives|bonds)|"
                r"(?:shares|securities|equit\w+|derivatives|bonds)(?: ?(?:and|&|,) ?\w+)* (?:trading|dealing|broking|investments?)|financial (?:services|products?|activit\w+|consult\w+|advis\w+|and related services|business)|core investment compan\w+|investments?(?: compan\w+| activit\w+| business| holding| and finance| ?& ?finance|(?= |$|,|/|&))|"
                r"investing(?: business| activit\w+)?|holding compan\w+|financ\w+(?: activit\w+| business| division)?|securities|forex|foreign (?:exchange|currency)(?: \w+)?|money (?:changing|transfer)|venture capital|private equity|leasing|wealth"),
    ("bank", r"(?:retail|wholesale|corporate|commercial|digital|universal|small finance|private sector)(?: ?/ ?\w+)? bank(?:ing|s)?|banking(?: business| operations| services| activit\w+)?|other banking \w+"),
    # power, fuel
    ("industrial", r"(?:wires?|cables?|conductors?)(?: ?(?:and|&|,) ?(?:wires?|cables?|conductors?|flexibles?))*|(?:power|distribution|electrical|current|instrument)? ?transformers?|switch ?gears?|switch\w* (?:and|&) \w+|(?:power|electric\w*|electro.?mechanical|industrial|transmission) (?:products?|systems?|equipments?|motors?|control\w*|panels?|goods|accessories|appliances and equipment|engineering|contract\w*|works|installation\w*|insulators?|fittings|construction)|"
                   r"transmission (?:lines?|towers?)|(?:diesel|gas) (?:generat\w+|engines?|gensets?)|generating sets?|gensets?|boilers?|turbines?|power (?:epc|infrastructure|t ?& ?d)|insulators?|motors?(?: and| ?&) (?:pumps?|generators?)|electric motors?|motors|generators|ups|inverters?|(?:solar|industrial) (?:water )?pumps?|(?:smart |energy |electricity )?meter(?:s|ing)|v.?belts?|electrical(?!s? (?:consumer|appliances))"),
    ("energy", r"solar(?: \w+){0,3} (?:modules?|panels?|cells?|products?|epc|systems?|projects?|solutions?|pv\w*|photo\w+|rooftop|pumps?|equipment\w*)|solar (?:&|and) wind epc|photo.?volt\w+(?: \w+)?|modules? manufacturing|solar(?! (?:power|energy|electricity) (?:generation|plants?))|wind (?:turbine|mill) (?:generators?|manufactur\w+|components?)|wtgs?|"
               r"(?:oil|petroleum|hydrocarbons?|crude|natural gas|gas)(?: ?(?:and|&|/|,) ?(?:oil|gas|natural gas))? (?:exploration|production|drilling|refin\w+|marketing|field\w*|well\w*|rigs?|services|extraction)|oil.?field services|geophysical\w*|(?:exploration|refining|drilling|refinery)(?: ?(?:and|&|,) ?\w+)*(?: of)?(?: crude| oil| petroleum| hydrocarbons?| natural gas)*|refiner(?:y|ies)|"
               r"petroleum(?: products?)?|crude oil|oil (?:and|&) (?:natural )?gas|off.?shore(?: \w+)?|downstream petroleum(?: sector)?|upstream|lubricants?|lube oils?|lubricating oils?|greases?|coal(?! tar)(?: mining| trading| washing)?|lignite|coke(?: and energy)?|met coke|lpg|lng|bio.?fuels?|bio.?diesel|bio.?gas|compressed bio.?gas|green hydrogen|hydrogen|fuels?|seismic|petro"),
    ("utilities", r"(?<=^ )(?:generation|transmission|thermal)(?= $)|(?:generat\w+|sale|supply|transmission|distribution|production)(?: ?(?:and|&|,|/) ?\w+)*(?: of)?(?: \w+){0,3} (?:power|electricity|energy)|(?:power|electricity|energy)(?: ?(?:and|&|/) ?\w+)? (?:generation|generat\w+|distribution|trading|supply|transmission|plants?|projects?|business|division|sale|units?)|(?:wind|solar|hydro\w*|thermal|renewable|green|captive|nuclear|bio.?mass)[ /&-]*(?:and \w+ )?(?:power|energy|electricity)|"
                  r"wind.?mills?|hydro.?(?:electric\w*|power)|renewables?|co.?gen\w*|electricity|power|city gas(?: distribution)?|(?:gas|natural gas|png|cng) (?:distribution|transmission|supply|marketing|trading)|natural gas|piped natural gas|cng|gas grid|water (?:supply|distribution|utilit\w+)|smart meter\w* (?:services|infra\w*)"),
    # information and media
    ("it", r"softwares?(?: \w+){0,2}|information technolog\w+(?: \w+)?|i\.?t\.?(?:[ -]enabled)? ?(?:services?|solutions?|consult\w+|infrastructure|products?|staff\w+|sector|related|business|segment|software|and software|& software|and ites|/ ?ites|& ites|&ites|and it enabled services|and enabled services)|it(?= |$)(?-i:(?<=IT))|ites|saas|cloud(?: \w+)?|cyber ?security|data (?:cent(?:er|re)s?|analytics|processing|annotation)|artificial intelligence|"
           r"digital (?:services?|transformation|engineering|solutions?|technolog\w+|operations)|technology (?:solutions?|services?|consult\w+)|system integrat\w+|erp|bpo|bpm|kpo|business process (?:management|outsourc\w+|services?)(?: services)?|call cent\w+|contact cent\w+|customer experience management|geo.?spatial(?: \w+)*|computer (?:programming|consultancy|software|training)|computers?|web (?:development|design\w*)|app development|e.?governance|map data|gps|geographical information system|web services?|cpaas|analytics(?: \w+)?|(?-i:I\.T)|informationtechnology|engineering (?:r ?& ?d|research|design) services|product engineering|digital"),
    ("telecom", r"telecom\w*(?: \w+)?|mobile telephony|cellular|broadband|internet (?:services?|bandwidth|access)|data services|wireless|tower infrastructure|passive infrastructure|telecommunication\w*|bulk sms|media(?: ?(?:and|&|,) ?(?:entertainment|communications?|advert\w+))*|entertainment|broadcast\w*|televisions?(?: \w+)?|tv(?: \w+)?|radio(?: \w+)?|fm|films?(?: (?:production|exhibition|distribution|processing|making))?|movies?(?: \w+)?|cinemas?|multiplex\w*|theatr\w+|music(?: \w+)?|"
                r"animation(?: \w+)?|vfx|visual effects|content (?:production|creation|syndication|aggregat\w+)|cable (?:tv|television|network\w*)|dth|(?:printing (?:and|&) )?publi(?:shing|cation)s?(?: \w+)?|news ?papers?|magazines?|periodicals?|books?|advertis\w+|marketing communications?|outdoor|event management|events?(?: \w+)?|sports?(?= |$)(?! (?:goods|wear|shoes|good))|gaming|print(?: media)?(?= |$)|digital media"),
    # what people eat, drink and use
    ("consumer", r"textiles?(?: \w+)?|yarns?|fabrics?|cotton(?! ?seeds? oil)|spinning|weaving|knit\w*|garments?|apparels?|apparell?s?|clothing|ready.?mades?|helmets?|buttons|ppe|ed.?tech|rayon|baby and maternity \w+|consumer ?ware|hosiery|denim|suitings?|shirtings?|silk|wool\w*|linen|worsted|terry towels?|towels?|bed ?(?:sheets?|linen)|home (?:textiles?|furnish\w+)|made.?ups|sarees?|inner ?wear|lingerie|embroid\w+|carpets?|rugs|fib(?:re|er)s?(?= |$)(?! ?(?:cement|glass|board|optic))|"
                 r"(?:polyester|viscose|acrylic|nylon|synthetic|man.?made|staple)(?: \w+)? ?(?:fib\w+|yarns?|filaments?|chips)|viscose|jute(?: \w+)?|leather(?: \w+)?|foot ?wears?(?: \w+)?|shoes?|bags|luggage|wallets|jewel\w*(?: \w+)?|diamonds?|gem ?stones?|gems|gold (?:ornaments?|jewel\w+|bullion|refining)?|silver (?:articles|jewel\w+|ornaments?)|ornaments?|bullions?|watches|clocks|eye ?wear|toys?|"
                 r"hotels?(?: \w+)?|hospitality|hotel\w*|resorts?|restaurants?|quick service restaurants?|qsr|caf[eé]s?|cater\w+|clubs?|amusement(?: \w+)?|theme parks?|water parks?|casinos?|tours?(?: ?(?:and|&) ?travels?)?|travels?(?: \w+)?|tourism|holidays?|air ticket\w*|vacation|time ?share|polyester|education\w*|schools?|coaching|tuition|training|skill development|colleges?|e.?learning|test prep\w*|student recruitment|"
                 r"(?:home|domestic|kitchen|consumer|household|electrical consumer) ?(?:appliances?|durables?|electricals?)|appliances?|consumer durables?|cook ?wares?|cookers?|kitchen\w*|crockery|glass ?wares?|tablewares?|furnitures?(?: \w+)?|mattress\w*|modular|white goods|air ?coolers?|fans|air conditioners?|"
                 r"retail(?:ing|ers?)?(?: (?:trade|stores?|business|chain|segment|sale))?|super ?markets?|hyper ?markets?|departmental stores?|department stores?|value fashion|fashion(?: \w+)?|lifestyle|stationery|(?:exercise|note).?books?|writing instr\w+|pens|bicycles?|cycles|sports? (?:goods|wear|shoes)|fitness|salons?|photograph\w*|swimming|consumer goods retail"),
    ("fmcg", r"sugars?|distiller\w*|distiler\w*|liquors?|spirits?|imfl|beers?|brew\w+|wines?|alcoholic beverages?|potable alcohol|alco.?bev|beverages?|tea|coffee|foods?(?: ?(?:&|and) ?\w+)?|dairy|milk(?: \w+){0,3}|ghee|(?:seed based |specialty )?fats|cheese|ice.?creams?|biscuits?|bakery|bread|confectioner\w+|chocolates?|snacks?|namkeen\w*|noodles|cereals?|"
             r"edible oils?|vegetable oils?|vanaspati|oil ?seeds?|solvent extract\w+|soya?(?: \w+)?|palm (?:oil|plantation)|castor(?: \w+)?|cotton ?seeds? oil|de.?oiled cakes?|rice|wheat|flour|atta|maida|pulses|grains?|spices|condiments|masala|salt|maize(?: \w+)?|starch|dry ?fruits?|cashew\w*|fruits?|vegetables?|sea ?foods?|shrimps?|prawns?|aqua ?(?:culture|feeds?)?|fish\w*|meat|"
             r"poultry|eggs|hatcher\w+|livestock|cattle feeds?|animal (?:feeds?|nutrition|health)|feeds?|tobacco|cigarettes?|bidis?|pan masala|gutkha|fmcg|fast moving consumer goods|personal (?:care|hygiene)|home care|cosmetics?|beauty|soaps?|detergents?|shampoos?|toiletr\w+|hair (?:oil|care)|oral care|tooth\w+|perfumes?|hygiene(?: products)?|diapers?|sanitary (?:napkins?|pads?)|incense|agarbatti|consumer (?:products?|care|goods)|"
             r"plantations?|agri.?(?:business|commodit\w+|products?|produce|processing|trading)\w*|agricultural (?:products?|produce|commodit\w+)|agriculture|agro.?process\w+|agro products|floriculture|horticulture|tissue culture|mushrooms?|juices?|bhujia|papad|sweets|egg powder|nutrition(?: \w+)?|packaged (?:drinking )?water|mineral water|jaggery|molasses|yeast|guar gum"),
    ("materials", r"fertili[sz]ers?|agro.?chemicals?|pesticides?|insecticides?|crop (?:protection|care|nutrition)|seeds?|bio.?(?:fertili\w+|pesticides)|micro.?nutrients?|urea|(?:hi.?tech )?agri\w* inputs?(?: \w+)?|cement\w*(?: \w+)?|clinker|concrete|rmc|aac blocks?|bricks?|asbestos(?: \w+)?|fibre cement|roofing(?: \w+)?|limestone|gypsum|"
                  r"steels?(?: \w+)?|iron(?: ?(?:&|and) ?steel)?|pig iron|sponge iron|tmt(?: \w+)?|billets?|ingots?|ferro ?.?alloys?|ferro ?chrome|manganese|stainless|alloys?|metals?(?: \w+)?|metallurg\w+|alumini?um(?: \w+)?|copper(?: \w+)?|zinc|lead|nickel|brass(?: \w+)?|non.?ferrous|minerals?|(?:iron ore|bauxite|manganese ore|limestone|granite) min\w+|iron ore|ores?|silica|quartz|bauxite|graphite|granites?|marbles?|natural stones?|rare earths?|"
                  r"chemicals?|specialty ingredients?|petro.?chemicals?|organic|inorganic|dyes?(?: \w+)?|dye ?stuffs?|dyestuff intermediates|pigments?|intermediates|resins?|adhesives?|paints?|coatings?|inks?|solvents?|industrial (?:gases|alcohol|chemicals)|gases|oxygen|caustic soda|chlor.?alkali|chlorine|soda ash|sulphuric acid|acids?|phosph\w+|carbon black|titanium dioxide|silicones?|surfactants?|oleo.?chemicals?|esters?|fragrances?|flavou?rs?|aroma\w*|camphor|explosives?|detonat\w+|"
                  r"ethanol|alcohol|polymers?(?: \w+)?|pvc (?:resin|compound\w*)|master ?batch\w*|polyols|polypropylene|polyethylene|plastic (?:raw materials?|granules)|rubber chemicals|reclaim(?:ed)? rubber|carbon(?: \w+)?|calcium \w+|mica|wax\w*|bitumen|coal tar(?: \w+)?|lamination papers?|"
                  r"papers?(?: ?(?:&|and) ?(?:paper )?boards?)?|paper ?boards?|news ?print|pulp|kraft|wood(?: \w+)?|timber|ply ?woods?(?: \w+)*|laminates?(?: \w+)*|mdf|medium density fib\w+(?: \w+)*|particle ?boards?|fib(?:re|er) ?boards?|veneers?|glass(?! ?wares?)|float glass"),
    ("industrial", r"engineering(?: \w+)?|epc(?: \w+)?|turnkey(?: \w+)?|infra\w*(?: \w+)?|(?:roads?|highways?|bridges?|railways?|metro|irrigation|tunnel\w*|dams?|canals?|water (?:treatment|infrastructure|projects?|management|and waste\w*)|sewage|waste ?water|effluent)(?: \w+)?|civil(?: \w+)?|construction (?:contract\w*|projects?|activit\w+ (?:relating|related) to (?:roads?|infra\w*)|of (?:roads?|highways?|bridges?|infra\w*|power|railway\w*))|toll(?: \w+)?|"
                   r"logistics?|freight(?: \w+)?|transport\w*|shipping|ships?(?: ?building| ?repair\w*)?|dredging|ports?|ocean|cargo|warehous\w+|cold (?:chain|storage)|courier|express distribution|supply chain(?: \w+)?|container (?:freight|train)\w*|airports?|airlines?|aviation|air charter|ground handling|terminals?|stevedor\w+|"
                   r"machin\w+|pumps?|valves?|compressors?|bearings?|gears?(?: \w+)?|castings?|foundry|forgings?|forged(?: \w+)?|fasteners?|bolts|screws|springs|tools?|abrasives?|welding(?: \w+)?|electrodes?|cranes?|elevators?|escalators?|lifts|material handling|hydraulics?|pneumatic\w*|automation|robot\w*|instrumentation|weighing|heat exchangers?|pressure vessels?|fabricat\w+|structur\w+|industrial (?:products?|automation|knives|valves|fans|systems?|laundry)|refrigeration|hvac|air pollution\w*|"
                   r"tubes?(?: ?(?:&|and) ?pipes?)?|pipes?(?: ?(?:&|and) ?\w+)?|pipe fittings|fittings|wire ropes?|wire mesh|ropes|nets|tiles?(?: \w+)?|ceramics?(?: \w+)?|sanitary ?wares?|bath\w*|faucets|building (?:products?|solutions?)|refractor(?:y|ies)|doors|windows|fa[cç]ades?|scaffold\w*|plumbing|floor\w*(?: \w+)?|cryogenic \w+|cyrogenic \w+|air ?compressors?|contractors?|clearing (?:and|&) forwarding(?: \w+)?|fleet|charter\w*|propulsion \w+|aerial \w+|wagon\w*|engines?|precision.?engineered(?: \w+)?|electro.?mechanical \w+|pre.?engineered|lighting|luminaires|lamps|led(?: \w+)?|"
                   r"staffing|manpower|facilit(?:y|ies) management|security services?|consult\w+|business (?:services|support)|housekeeping|waste(?: \w+)?|recycl\w+|scrap|environment\w*|testing(?: \w+)?|inspection|certif\w+|printing|exhibitions?|locks|safes|conglomerate|diversified|plastic (?:products?|pipes?|mould\w+|goods|articles)|mould\w+|plastics?|rubber(?: \w+)?|conveyor\w*|industrial|technical textiles?"),
]]


# Construction alone doesn't say whether roads or flats are built, or for whom: another word has to.
MINING = _p(r"mining(?: \w+)?|mines?")
BUILDING = _p(r"constructions?(?: \w+)?|contruction|cpnstruction")

# Words that go with every kind of business. They count only when nothing else is named.
WEAK = _p(r"engineering.*|consult.*|testing.*|inspection|certif.*|structur.*|industrial.*|diversified|printing|recycl.*|turnkey.*|exhibitions?|digital.*|technology .*|intermediates|chemicals?|infra.*|epc.*|environment.*|"
          r"financ\w+.*|investments?.*|investing.*|holding compan.*|leasing|wealth|securities|energy|power|electricity|fuels?|events?.*|media|training|retail.*|cater.*|clubs?|fashion.*|lifestyle|health|wellness|therap.*|patients?|disease|"
          r"consumer (?:goods|products?)|enzymes?|plastics?.*|rubber.*|metals?|minerals?|lead|gases|carbon.*|fittings|contractors?|transport\w*|projects?|agriculture|agri.*|plantations?|hygiene.*|computers?|data .*|wireless|outdoor|print|books?|cotton|bags|electronics?|electrical|motors|tools?|automation|scrap|waste.*|modular|property|properties|labels|coatings?|marketplaces?|digital platforms?")

# Words that name a sector too loosely to stand alone, even as the only ones: an equipment maker's "Power", a caterer's "Food".
VAGUE = _p(r"power(?: (?:transmission|generation)(?: and \w+)?)?|energy|electricity|(?:transmission|generation)[\w &]*|digital(?! marketing).*|technology .*|industrial(?: products?)?|rubber.*|retail.*|financ.*|invest.*|agri.*|plantations?|projects?|propert\w+|consumer (?:goods|products?)|electronics?|electrical|"
           r"leasing|wealth|securities|holding compan.*|lead|fuels?|gases|refining|ethanol|alcohol|cotton|consultancy (?:and|&) \w+|marketplaces?|digital platforms?|bags|events?.*|media|training|cater.*|clubs?|fashion.*|lifestyle|health|wellness|therap.*|patients?|disease|hygiene.*|beauty|enzymes?|supply chain.*|"
           r"product engineering|consult.*|analytics.*|travel.*|(?:renewable|green|solar|wind|thermal)[\w &]* (?:energy|power)|renewables?|nbfcs?.*|non.?banking.*|(?:engineering|research|design) services|carbon.*|books?|print|outdoor|wireless|computers?|data .*|motors|tools?|automation|scrap|labels|foods? (?:and|&) \w+|foods|foods? business|diversified|printing|exhibitions?|environment.*|starch|components?|fittings")

_OWN_MINES = _p(r"(?:mining (?:machin\w+|equipments?|spares))|(?:iron ore|coal|copper|zinc|granite|limestone|mineral|ore)[\w ,&]*mining|mining[\w ,&]*(?:ores?|coal|granite|copper|minerals?|zinc|limestone)")

# What comes after these says who buys it or what goes in, not what is made.
_FOR = re.compile(r"\b(?:used (?:in|for|by)|for use|having applications?|with applications?|cater\w* to|serving|suppl\w+ to|to (?:the |various |its |our )|for (?!the defen[cs]e|defen[cs]e)(?:the |various |its |our |wide |customers)|from (?:the )?|using|through)\b", _I)


def matches(text: str | None) -> list[tuple[int, str, str]]:
    """[(where, sector, the words that name it)], in the order of the text."""
    left, found = f" {text or ''} ", []
    for code, words in RULES:
        def use(m, code=code):
            if code:
                found.append((m.start(), code, m[0].strip()))
            return "·" * len(m[0])
        left = words.sub(use, left)
    return sorted(found)


def main(text: str | None) -> tuple[str, bool, str] | None:
    """(sector, whether it is the only one named, its words) of a business in a company's words, or None.
    "building" stands for construction and "mining" for mining, with nothing said about what."""
    whole = text or ""
    cut = _FOR.search(whole)
    for part in ([whole[: cut.start()], whole] if cut else [whole]):
        found = matches(part)
        strong = [f for f in found if not WEAK.fullmatch(f[2])]
        named = strong or found
        if named:
            codes = [c for _, c, _ in named]
            clear = len(set(codes)) == 1 and not all(VAGUE.fullmatch(f[2]) for f in named) and not MINING.search(_OWN_MINES.sub("", part))
            return codes[0], clear, named[0][2]
        for code, words in (("building", BUILDING), ("mining", MINING)):
            if m := words.search(part):
                return code, False, m[0]
    return None


# Endings and short forms that only names use.
_NAMES: list[tuple[str, re.Pattern[str]]] = [(code, _p(words)) for code, words in [
    ("it", r"info(?:tech|sys\w*|systems?|solutions?)|\w*soft(?:ech|ware)?|techno ?soft|comp(?:u|uter)\w*"),
    ("pharma", r"\w*pharma\w*|\w+ ?(?:labs|laborator\w+|remedies|lifesciences?|biotech|biologicals|healthcare|hospitals?)|laboratories|labs"),
    ("consumer", r"\w*(?:syntex|spintex|syntextiles?|texfab|denims?|jewel\w*|knit\w*|fashions?|hotels?|resorts?)|spin(?:ners|tex|ning)|tex|cotspin|cotsyn|polyspin"),
    ("fmcg", r"\w*(?:agro ?foods|breweries|sugars?|foods|distiller\w+)|chini|khand"),
    ("auto", r"autos|auto|autoline|motors|tractors|wheels|tyres"),
    ("materials", r"\w*(?:chem(?:icals?|icaux)?|steels?|ispat|cements?|alloys|polymers|polyfilms?|petrochem\w*|fertili[sz]ers?|metalli[ck]s?|metals?|papers?)|loha|crop ?sciences?|seeds"),
    ("realestate", r"\w*(?:realty|realtors|estates?|housing|homes)|propert\w+|developers"),
    ("industrial", r"engineers|bearings|infra ?projects|\w*logistics?|roadways|shipping|shipyard|cables?|electricals?|transformers?|pumps|castings?|forge|forgings?"),
    ("finance", r"\w*(?:fin(?:serv|corp|vest|cap|ance|lease|stock)|securities|capital|holdings?|invest\w*|broking)|leasing|credits?"),
]]


# Names that may stand alone, by the same measure as filed_sector.SOLE_LABELS. None is about money: such a company may be a lender.
SOLE_NAME = _p(r"hotels?|resorts?|jewell?ers?|jewell?ery|jewels|textiles?|fashions|clothing|apparels?|fabrics|spinning(?: mills)?|spintex|cotspin|syntex|chemicals?|fluorochemicals|petrochemicals|cements?|fertili[sz]ers?|papers?|steels?|paints?|aluminium|pigments|alloys|"
               r"\w*pharma\w*|health ?care|hospitals?|drugs|laboratories|diagnostics?|life ?sciences|medical|remedies|sugars?|tea|coffee|breweries|dairy|snacks|logistics|shipping|transformers|cables|infra ?projects|softwares?|realty|developers|auto|automotives?|automobiles?|petroleum")


# In a name these say little: contractors, holding companies and suppliers use them alike.
_NAME_VAGUE = _p(r"infra\w*(?: \w+)?|engineers?|engineering.*|recycl.*|defen[cs]e.*|military|solar.*|wires?.*|pipes?.*|tubes?.*|holdings?|films?.*|consult.*|.*(?:energy|power).*|sports|magnets?|ocean|lead|glass|precision.*|metals?|polymers?.*|valves|irrigation.*|foods?.*|enzymes?|rubber.*")


def of_name(name: str | None) -> tuple[str, bool, str] | None:
    """The sector a company's own name says, by the words of `main` and the forms only names use. Clear only when all of them agree."""
    name = re.sub(r"\b(?:limited|ltd|the|india|company|co|corporation|industries|enterprises?|international|global)\b\.?|[()]", " ", name or "", flags=_I)
    name = re.sub(r"\bE\.?M\.?S\b|\bAPI\b|\bLED\b|(infra\w*) (?:developers?|housing)", r"\1", name, flags=_I)
    found = [f for f in matches(name) if f[1]]
    if re.search(r"\bland (?:and|&) assets\b", name, _I):
        return "realestate", True, "land and assets"
    seen = " ".join(f[2].lower() for f in found)
    found += [(m.start(), code, m[0]) for code, words in _NAMES if (m := words.search(name)) and m[0].lower() not in seen]
    if not found:
        return None
    found.sort()
    named = [f for f in found if not _NAME_VAGUE.fullmatch(f[2])] or found
    return named[0][1], len({f[1] for f in found}) == 1 and not _NAME_VAGUE.fullmatch(named[0][2]), named[0][2]
