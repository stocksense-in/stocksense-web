"""What the Themes page says about each theme: what it is, why money goes there and what usually goes wrong.
Plain words for a beginner, no forecasts and no figures that would go out of date."""

from __future__ import annotations


def _wrong(*pairs: tuple[str, str]) -> list[dict[str, str]]:
    return [{"title": title, "text": text} for title, text in pairs]


COPY: dict[str, dict] = {
    "defence": {
        "name": "Defence and aerospace", "line": "Ships, shells, radars and aircraft parts, mostly for the Indian forces.",
        "what": "Companies that build or repair equipment for the army, navy and air force, or make parts for aircraft. A few are owned by the government. Many of the smaller ones make one kind of part for a bigger maker.",
        "why": "The government is the main buyer and has been moving orders from foreign makers to Indian ones, with lists of items that must be bought in India. Some companies also export.",
        "wrong": _wrong(("One customer", "Nearly all of it depends on one buyer, the government. A delayed budget or a changed plan reaches every company at once."),
                        ("Slow orders, slow money", "An order can take years to sign, years to deliver and months to be paid. Profit can jump one quarter and vanish the next."),
                        ("Hope in the price", "Order news travels fast. Prices have often run far ahead of the profits the orders bring.")),
        "counts": "An order from the forces, a defence company or the defence ministry, or a line for defence or aircraft products in the annual report.",
    },
    "railways": {
        "name": "Railways and metros", "line": "Wagons, coaches, signals, track and stations.",
        "what": "Companies that build track, bridges and stations, make wagons, wheels and motors, or fit signals such as Kavach, the system that stops trains before they collide. City metros are included.",
        "why": "The central government pays for most railway work from its yearly budget, and cities are adding metro lines. Each new line needs years of building and then upkeep.",
        "wrong": _wrong(("Budget day decides", "Spending is set by the government each year. When it grows more slowly than hoped, orders and share prices can both fall."),
                        ("Thin profits", "Most work goes to the lowest bidder. A company can win many orders and still earn little on each."),
                        ("Late projects", "Land, permissions and design changes hold work up, and costs rise while the price stays fixed.")),
        "counts": "Work won from Indian Railways or a metro, or a line for railway products in the annual report. An order that only names the railway as the customer isn't enough for a company in another line of business.",
    },
    "power-grid": {
        "name": "Power grid and transformers", "line": "The lines, substations, transformers and meters that carry electricity.",
        "what": "Companies that make transformers, switches and smart meters, build transmission lines and substations, or own the lines and are paid for keeping them running.",
        "why": "New solar and wind farms are far from the cities that use the power, so new lines are needed to connect them. Old transformers and meters are being replaced too.",
        "wrong": _wrong(("Copper and steel", "Metals are a large part of the cost. If prices rise after an order is signed, profit shrinks unless the contract allows for it."),
                        ("Too many factories", "When demand is strong everyone adds capacity. It has happened before in transformers, and prices fell for years."),
                        ("Customers short of cash", "State electricity companies often pay late, and the maker has to borrow while it waits.")),
        "counts": "An order for transformers, lines, substations or meters, a factory making them, or a line for them in the annual report.",
    },
    "solar-wind": {
        "name": "Solar and wind", "line": "Panels, turbines, pumps and the farms that sell the power.",
        "what": "Three different businesses share this name: making panels, turbines and solar pumps, building solar and wind farms for others, and owning farms that sell electricity for 20 years or more.",
        "why": "India has set targets for power that doesn't come from coal, taxes imported panels and pays part of the cost of rooftop panels and solar pumps. Companies also buy solar power to cut their bills.",
        "wrong": _wrong(("Rules made it, rules can unmake it", "Import taxes, approved-maker lists and subsidies hold up profits today. A change in any of them changes the business."),
                        ("Panel prices fall", "Panels have become cheaper almost every year. Good for buyers, hard on a maker with an old factory."),
                        ("A lot of borrowing", "Farms are built with loans, so higher interest rates or a late start can eat the profit.")),
        "counts": "An order for panels, turbines, pumps or farms, a farm or factory started, or a line for them in the annual report. A factory with panels on its own roof doesn't count.",
    },
    "ev-batteries": {
        "name": "Electric vehicles and batteries", "line": "Electric scooters, buses, their parts, chargers and large batteries.",
        "what": "Companies that make electric vehicles, parts and chargers for them, or battery packs. Large batteries that store power for the grid are included. For most vehicle makers here, petrol and diesel still bring in most of the money.",
        "why": "Electric scooters and three-wheelers cost less to run, cities are ordering electric buses, and the grid needs batteries to use solar power after sunset.",
        "wrong": _wrong(("Selling isn't earning", "Several makers sell many vehicles and still lose money on them."),
                        ("Support comes and goes", "Sales have dropped when government support was cut, because buyers had been counting on it."),
                        ("Cells come from abroad", "Most battery cells are imported. A change in price or supply there is out of an Indian company's hands.")),
        "counts": "Electric vehicles, parts, chargers or batteries launched, made or ordered, or a stated share of sales. Ordinary lead-acid and torch batteries don't count.",
    },
    "data-centres": {
        "name": "Data centres", "line": "The buildings full of computers behind apps and AI, and what goes into them.",
        "what": "A few of these companies run data centres. Most supply them, with cables, cooling, power equipment, pipes or fit-out, and for many it is one customer group among several.",
        "why": "Video, payments and AI need more computers, and more of them are being placed in India. Each centre needs a great deal of power and cooling equipment.",
        "wrong": _wrong(("A few big buyers", "A handful of global technology companies place most orders. If one slows down, its suppliers feel it at once."),
                        ("The word sells", "“Data centre” in a headline can move a share even when it is a tiny part of sales. Look for how much, not whether."),
                        ("Money first, income later", "Running centres means paying for land, power and machines years before they fill up.")),
        "counts": "An order for a data centre, a product made for them, or capacity of the company's own. IT companies that only mention them are left out.",
    },
    "water": {
        "name": "Water and sewage", "line": "Pipes to homes, treatment plants and turning sea water into drinking water.",
        "what": "Mostly small builders that lay water and sewage networks and build treatment plants for cities and states, and then run them for some years.",
        "why": "Central schemes such as Jal Jeevan Mission and AMRUT pay for taps and sewage works, and factories are being asked to clean and reuse their water.",
        "wrong": _wrong(("Paid late", "States and cities are slow payers. A company can show profit and still run out of cash."),
                        ("Schemes pause", "When central money is held back, work stops, and small companies have little else to fall back on."),
                        ("Few orders, large ones", "One cancelled or delayed project can be a large part of a small company's year.")),
        "counts": "An order for water supply, treatment or sewage work, or a plant handed over.",
    },
    "roads": {
        "name": "Roads and highways", "line": "Highways, bridges, road repair and toll plazas.",
        "what": "Companies that build highways and bridges for the government, repair the surface, or run toll plazas. Many of the smaller ones have only a few projects at a time.",
        "why": "The central government pays for most national highways from its budget and from tolls, and states build their own. In some projects the builder puts in part of the money and is paid back over many years.",
        "wrong": _wrong(("Fewer projects, more bidders", "Most of the work comes from one authority. When it gives out less, many builders bid for the same few roads, and the winner may earn very little."),
                        ("Money stuck in the road", "A builder often borrows to finish the work and is paid later. Profit in the accounts isn't cash in the bank, and interest keeps running."),
                        ("Delays and faults", "Land and permissions hold work up. After poor work the authority can stop a company from bidding for new roads.")),
        "counts": "A road, bridge or toll contract from a highway authority or a government, or a line for roads in the annual report. Lowest bids count as work won, though a few are never signed.",
    },
    "contract-pharma": {
        "name": "Making medicines for others", "line": "Research and manufacturing done for other drug and chemical companies.",
        "what": "These companies develop or make medicines and fine chemicals that are sold under someone else's name. You will see it called CDMO: contract development and manufacturing.",
        "why": "Global drug companies prefer to rent factories and chemists than build their own, and many want a second supplier besides China.",
        "wrong": _wrong(("A few customers", "One large client can be a big part of sales. If its medicine fails a trial or sells badly, the work stops."),
                        ("Inspections", "A poor inspection by a foreign regulator, such as the US FDA, can close a plant to exports for months."),
                        ("Lumpy sales", "Orders come in batches, so one strong quarter says little about the next.")),
        "counts": "A contract to develop or make for others, or the company stating this part of its sales in its annual report or a call.",
    },
    "cables": {
        "name": "Wires, cables and optical fibre", "line": "What carries power and internet into every building.",
        "what": "Companies that make house wires, power cables, the bare conductors on pylons or the glass fibre that carries the internet. This is most of the business for several of them.",
        "why": "Homes, factories, solar farms, data centres and new power lines all need cable, so demand comes from many places at once.",
        "wrong": _wrong(("Copper sets the price", "Copper and aluminium are most of the cost. Sales can grow only because metal got dearer, and stock loses value when it falls."),
                        ("New rivals with deep pockets", "Very large groups have started making cables too, which can push profits down for everyone."),
                        ("Fibre goes in waves", "Telecom companies buy fibre in bursts. Between them, factories stand half empty.")),
        "counts": "Cable, conductor or fibre made or supplied, or a line for it in the annual report. Builders that only lay cable are left out.",
    },
}

LEFT_OUT: list[dict[str, str]] = [
    {"name": "Drones", "why": "Only a few listed companies have filed work with drones, and for most it is one product or a handful of orders. The filings of one whose main business is drones don't say what its orders are for, so a list would miss it."},
    {"name": "Space and nuclear power", "why": "A few engineering companies have filed an order for one or the other. For each it looks like a small part of the business, and none says how much of its sales it is. An order doesn't make a company a space or nuclear company."},
    {"name": "Ethanol and biofuels", "why": "Most of it is made by sugar companies, whose filings with NSE mostly announce new plants. Too few have filed what they sold."},
    {"name": "Semiconductors", "why": "Most filings are plans, agreements to talk and approvals. Very few listed companies have shown chips made or sold yet."},
    {"name": "Electronics manufacturing", "why": "Only a handful of companies could be proved from their own filings. The rest file orders without saying for what."},
    {"name": "Speciality chemicals", "why": "The label covers more than a hundred companies, and their filings rarely say which chemicals they make."},
]
