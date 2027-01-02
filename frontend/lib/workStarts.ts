// The examples "Find by work" opens with. Apart from the word list (lib/workWords.ts), which is only fetched with the filings.
// Each label is one of that list's, and each has companies that do it: scripts/work-quality.mjs checks.

export const STARTS: { label: string; line: string }[] = [
  { label: 'Railway wagons and coaches', line: 'Who builds what the train pulls' },
  { label: 'Pumps', line: 'For farms, homes and factories' },
  { label: 'Tea', line: 'From the garden to your cup' },
  { label: 'Explosives', line: 'For mines, quarries and defence' },
  { label: 'Condoms', line: 'Hardly any company makes them' },
  { label: 'Jute', line: 'Sacks and bags from a plant' },
  { label: 'Ships and boats', line: 'The yards that build and repair them' },
  { label: 'Space and satellites', line: 'Parts that leave the Earth' },
  { label: 'Bearings', line: 'Inside almost everything that turns' },
  { label: 'Music', line: 'Who earns from old songs' },
];

/** More to look at, for someone who doesn't know what there is. Labels of the same list, and each has companies that say they do it. */
export const MORE: { title: string; labels: string[] }[] = [
  { title: 'Defence, rail and machines', labels: ['Defence', 'Defence electronics', 'Aircraft and aerospace parts', 'Drones', 'Railways', 'Railway signals and safety', 'Turbines', 'Gears and gearboxes', 'Machine tools and factory machines'] },
  { title: 'Power and electronics', labels: ['Solar modules and cells', 'Wind power', 'Transformers and switchgear', 'Wires and cables', 'Batteries', 'EV chargers and parts', 'Electronics factories', 'Chips and semiconductors', 'Servers and cloud computing'] },
  { title: 'Health and chemicals', labels: ['Hospitals', 'Blood tests and labs', 'Medical devices', 'Contract drug makers', 'Drug ingredients', 'Speciality chemicals', 'Fragrances and flavours'] },
  { title: 'Food and farm', labels: ['Sugar', 'Ethanol and biofuel', 'Seeds', 'Rice', 'Shrimp and fish', 'Coffee', 'Beer, wine and spirits', 'Starch from maize'] },
  { title: 'Home and wear', labels: ['Shoes', 'Jewellery', 'Toys', 'Tiles and marble', 'Paints', 'Plywood and laminates', 'Technical textiles', 'Packaging and boxes'] },
  { title: 'Money', labels: ['Exchanges and depositories', 'Wealth managers', 'Mutual fund companies', 'Gold loans', 'Small loans for villages'] },
  { title: 'Services', labels: ['Hotels', 'Online travel', 'Staffing and jobs', 'Trucking, couriers and logistics', 'Recycling', 'Water treatment'] },
];
