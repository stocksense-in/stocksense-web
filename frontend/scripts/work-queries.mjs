// What people might type into "Find by work", with companies that should come up among those that do it, and some that must not.
// Written before looking at any answer (docs/find-by-work.md). An empty list: an honest "nothing" or a choice is the right answer.
/** @type {[query: string, expect: string, never?: string][]} */
export const QUERIES = [
  // as in the owner's examples
  ['who makes the pumps on our farm?', 'KIRLOSBROS KSB ROTO'], ['railway wagons', 'JWL TITAGARH TEXRAIL'], ['hospital beds', ''], ['chai', 'PKTEA JAYSREETEA ROSSELLIND'], ['who sells to ISRO', 'BEML MTARTECH', 'DEVX WEWORK'],
  // food and drink
  ['companies that make biscuits', ''], ['ice cream', 'KWIL'], ['doodh', 'HATSUN DODLA HERITGFOOD'], ['basmati rice', 'LTFOODS CLSEL'], ['cheeni', 'BAJAJHIND DWARKESH', 'KRISHIVAL'], ['namkeen', 'BIKAJI GOPAL'], ['sharab', 'RADICO UBL', 'CHENNPETRO'],
  ['cigarettes', 'GODFRYPHLP ITC VSTIND'], ['prawns', 'AVANTIFEED APEX'], ['eggs', 'SKMEGGPROD'], ['pizza', 'JUBLFOOD'], ['coffee', 'CCL'], ['cooking oil', 'AWL PATANJALI'], ['bottled water', 'RAMANEWS'], ['masala', ''], ['atta', 'MEGASTAR'],
  // home
  ['soap', 'JOCIL GODREJCP'], ['toothpaste', 'COLPAL'], ['fans', 'WEL CROMPTON ORIENTELEC'], ['ac', 'BLUESTARCO VOLTAS'], ['fridge', 'WHIRLPOOL LGEINDIA'], ['pressure cooker', 'TTKPRESTIG'], ['furniture', 'STANLEY EFCIL'], ['bed sheets', 'WELSPUNLIV FAZE3Q'], ['joote', 'BATAINDIA CAMPUS'], ['suitcase', 'SAFARI VIPIND'],
  ['pens', 'FLAIR LINC'], ['toys', 'AEQUS'], ['wrist watches', 'TITAN ETHOSLTD'], ['sona', 'KALYANKJIL'], ['underwear', 'RUPA DOLLAR'], ['sanitary pads', 'PGHH'], ['condoms', 'CUPID'], ['agarbatti', 'AMBICAAGAR'], ['mattress', 'SFL WAKEFIT'], ['paint', 'KANSAINER INDIGOPNTS ASIANPAINT'], ['light bulbs', 'IKIO CROMPTON', 'HCLTECH SHADOWFAX'],
  // building
  ['cemant', 'HEIDELBERG DALBHARAT'], ['tiles', 'ORIENTBELL ASIANTILES'], ['plywood', 'CENTURYPLY GREENPLY'], ['water pipes', 'FINPIPE ASTRAL'], ['loha', 'TATASTEEL SAIL'], ['glue', 'PIDILITIND'], ['lifts', 'AARON', 'JAMNAAUTO'], ['who builds roads', 'PNCINFRA DBL', 'MEESHO'], ['ghar', 'DLF LODHA'], ['cranes', 'ACE'], ['glass', 'BORORENEW ASAHIINDIA'],
  // vehicles
  ['gaadi', 'HYUNDAI MARUTI TMPV', 'JTEKTINDIA MUNJALSHOW'], ['motorcycles', 'HEROMOTOCO BAJAJ-AUTO EICHERMOT', 'MUNJALSHOW WOCKPHARMA'], ['tyre', 'MRF CEATLTD APOLLOTYRE'], ['car batteries', 'EXIDEIND ARE&M'], ['helmet', 'STUDDS'], ['tractors', 'ESCORTS VSTTILLERS'], ['bearings', 'TIMKEN SKFINDUS'], ['trucks', 'ASHOKLEY TMCV', 'IXIGO'], ['bicycle', 'ATLASCYCLE TIINDIA'], ['car seats', 'NDRAUTO'], ['pistons', 'SHRIPISTON'], ['wiring harness', 'MSUMI MOTHERSON'],
  // transport
  ['ship building', 'COCHINSHIP GRSE MAZDOCK', 'AGARIND'], ['ports', 'ADANIPORTS GPPL JSWINFRA'], ['courier', 'BLUEDART DELHIVERY'], ['airlines', 'INDIGO'], ['railway signals', 'KERNEX HBLENGINE'],
  // medicine
  ['dawai', 'AAREYDRUGS AARTIDRUGS'], ['vaccines', 'PANACEABIO', 'CIPLA'], ['hospitals', 'FORTIS MAXHEALTH', 'AJANTPHARM'], ['blood test', 'LALPATHLAB METROPOLIS'], ['stents', 'SMT'], ['chashma', 'LENSKART'], ['cow medicine', 'HESTERBIO'], ['cattle feed', 'AJOONI GODREJAGRO'],
  // farm
  ['khad', 'AGROPHOS SPIC CHAMBLFERT'], ['seeds', 'KSCL NATHBIOGEN', 'KRITINUT'], ['pesticides', 'DHANUKA BHARATRAS'],
  // power and earth
  ['bijli', 'NTPC TATAPOWER'], ['solar panels', 'WAAREEENER INA', 'BHAGYANGR'], ['windmills', 'SUZLON'], ['electric wires', 'POLYCAB KEI'], ['transformers', 'INDOTECH SHILCTECH'], ['koyla', 'COALINDIA NLCINDIA'], ['petrol', 'BPCL HINDPETRO IOC', 'AARTIIND'], ['cng', 'IGL MGL'], ['copper', 'RAJMET HINDALCO'], ['explosives', 'SOLARINDS PREMEXPLN'], ['engine oil', 'CASTROLIND GULFOILLUB'], ['oxygen', 'LINDEINDIA', 'IGL'],
  // industry
  ['jute bags', 'CHEVIOT GLOSTERLTD'], ['cotton yarn', 'LAGNAM AKSHAR'], ['cardboard boxes', ''], ['machine tools', 'JYOTICNC LMW'], ['textile machinery', 'LMW'], ['dyes', 'DYNPRO HPIL'], ['rubber', 'ELGIRUBCO GRPLTD'], ['paper mill', 'JKPAPER MALUPAPER'], ['missiles', 'BDL'], ['semiconductors', 'CGPOWER'], ['circuit boards', 'KAYNES SYRMA'],
  // money, services, leisure
  ['gold loan', 'MANAPPURAM MUTHOOTFIN'], ['bima', 'LICI HDFCLIFE'], ['mutual fund company', 'HDFCAMC'], ['stock broker', 'ANGELONE'], ['credit cards', 'SBICARD'], ['hotels', 'INDHOTEL CHALET'], ['cinema', 'PVRINOX', 'PREMIERPOL'], ['music', 'SAREGAMA TIPSMUSIC'], ['newspapers', 'DBCORP JAGRAN HMVL', 'SHADOWFAX'], ['video games', 'NAZARA'], ['coaching classes', 'MTEDUCARE'], ['food delivery', 'ETERNAL SWIGGY'], ['online shopping', 'MEESHO NYKAA'], ['security guards', 'SIS'], ['garbage', 'AWHCL'], ['call center', 'FSL'], ['software', 'TCS INFY'], ['marriage', 'MATRIMONY'], ['cctv cameras', 'CPPLUS'], ['water treatment', 'CEWATER EIEL', 'SUNDRMFAST'],
  // words that mislead
  ['apple', ''], ['power', 'NTPC'], ['capital', ''], ['oil', ''], ['chips', ''], ['steel pipes', 'APLAPOLLO HITECH'], ['electric scooter', 'ATHERENERG'], ['aloo', ''], ['submarine', 'MAZDOCK'], ['drones', 'IDEAFORGE'], ['elephants', ''],
  // from a second reader: well-known companies that were missing, and two words together
  ['software company', 'TCS INFY WIPRO HCLTECH TECHM LTM COFORGE'], ['sarees', ''], ['jewellery', 'TITAN KALYANKJIL THANGAMAYL'], ['biscuits', 'BRITANNIA'], ['tea', 'TATACONSUM MCLEODRUSS'], ['diagnostic lab', 'LALPATHLAB METROPOLIS'], ['batteries for cars', 'EXIDEIND ARE&M', 'MARUTI M&M'],
  ['pregnancy test', '', 'CPEDU'], ['tyres for trucks', 'MRF CEATLTD JKTYRE APOLLOTYRE'], ['seats for cars', 'UNOMINDA', 'MARUTI'], ['parts for bikes', 'GABRIEL', 'HEROMOTOCO'], ['medicine for cancer', 'SUNPHARMA'], ['feed for shrimp', 'AVANTIFEED WATERBASE'], ['glass for cars', 'ASAHIINDIA', 'MARUTI'], ['pipes for water', '', 'IONEXCHANG'],
  ['loans for houses', 'LICHSGFIN PNBHOUSING AADHARHFC'], ['insurance for cars', 'ICICIGI', 'MARUTI'], ['bags for cement', '', 'ULTRACEMCO'], ['machine for packing biscuits', '', 'BRITANNIA'], ['cables for phones', '', 'DIXON'], ['paper for books', '', 'NAVNETEDUL'], ['pathology lab', 'LALPATHLAB METROPOLIS'], ['wedding hall', ''], ['cricket track', ''], ['tea machine', '', 'TATACONSUM'],
  ['cement plant', 'ULTRACEMCO'], ['steel factory', 'TATASTEEL JSWSTEEL'], ['namak', 'TATACONSUM TATACHEM'], ['daru', 'UNITDSPR RADICO'], ['motorcycle', 'EICHERMOT'], ['home loan company', 'LICHSGFIN'], ['test kit', '', 'CPEDU'],
];
