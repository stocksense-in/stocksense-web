// node --test lib/work.test.ts
// Most lines are real ones from filings. How good the answers are over all companies: scripts/work-quality.mjs.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import type { Work, WorkCompany, WorkLine } from './api.ts';
import { HOLDING } from './tipCheck.ts';
import { apart, apartFrom, EASY, Found, HARD, Lists, muchWords, oneShare, sellWords, sizeWords, stem, tokens } from './work.ts';
import { MORE, STARTS } from './workStarts.ts';
import { askedFor, askFor, onAsk } from './workStore.ts';
import { UNSURE, WORDS } from './workWords.ts';

const lists = new Lists(WORDS, UNSURE);
const company = (symbol: string, says: [WorkLine[0], string, (number | null)?][], name = `${symbol} Limited`): WorkCompany => ({ symbol, name, says: says.map(([k, t, share = null]) => [k, t, share, 0, null]) });
const found = (...companies: WorkCompany[]) => new Found({ generated_at: null, watch_as_of: null, sources: ['Results'], companies } as Work);
const means = (text: string) => lists.ask(text).terms.map(t => t.label);
const ask = (text: string, ...companies: WorkCompany[]) => found(...companies).search(lists.ask(text));
const order = (text: string, ...companies: WorkCompany[]) => ask(text, ...companies).results.map(r => `${r.company.symbol} ${r.much}`);

test('one form for plurals, spellings and typing errors, and no guess at meaning', () => {
  assert.deepEqual(tokens('Pumps & Fertilizers, batteries; Jewellary buses'), ['pump', 'and', 'fertiliser', 'battery', 'jewellery', 'bus']);
  for (const w of ['news', 'glasses', 'gas']) assert.equal(stem(w), w);
});

test('everyday words, in English or Hindi, lead to the thing', () => {
  for (const [said, label] of [['who makes the pumps on our farm?', 'Pumps'], ['railway wagons', 'Railway wagons and coaches'], ['chai', 'Tea'], ['चाय', 'Tea'], ['dawai', 'Medicines'], ['gaadi', 'Cars'],
    ['companies that make hospital beds', 'Hospital beds and furniture'], ['who sells to ISRO', 'Space and satellites'], ['make up', 'Cosmetics and perfume'], ['chai banane wali company', 'Tea']] as const) assert.ok(means(said).includes(label) || label === 'Cosmetics and perfume' && means(said).length === 1, `${said}: ${means(said)}`);
  assert.equal(lists.ask('who sells to ISRO').buyers, true);
  assert.equal(lists.ask('who makes pumps').buyers, false);
});

test('a slip is read and said, and a word the filings use is never called a slip', () => {
  assert.equal(apart('cemant', 'cement', 2), 1);
  assert.equal(apart('pupms', 'pumps', 2), 1);
  const a = lists.ask('cemant');
  assert.deepEqual([a.terms[0].label, a.read], ['Cement', [['cemant', 'cement']]]);
  assert.deepEqual(lists.ask('cemant', new Set(['cemant'])).read, []);
  assert.deepEqual(lists.ask('tea').read, []); // too short to guess at
});

test('a line of work inside a wider one has its own answer, or says that nobody files it', () => {
  const power = company('NTPC', [['only', 'Generation of solar power']]), panel = company('PANEL', [['only', 'Manufacture of solar PV Modules']]), whisky = company('WHISKY', [['only', 'Alcohol and Alcoholic Beverages']]), leather = company('HIDE', [['part', 'Industrial leather hand gloves', 66]]),
    broker = company('BROKER', [['only', 'Broking']]), depository = company('CDSL', [['part', 'Depository Activity', 84]]), pills = company('PILLS', [['only', 'Pharmaceuticals']]), cdmo = company('CDMO', [['only', 'Contract Research and Manufacturing Services']]);
  assert.deepEqual([order('solar panel', power, panel), order('solar', power, panel)], [['PANEL main'], ['NTPC main', 'PANEL main']]);
  assert.deepEqual([order('beer', whisky), order('surgical gloves', leather), order('leather gloves', leather)], [[], [], ['HIDE main']]);
  assert.deepEqual([order('stock exchange', broker, depository), order('contract drug maker', pills, cdmo)], [['CDSL main'], ['CDMO main']]);
  assert.ok(lists.term('Surgical gloves').near.length > 1); // and then it offers what is close
});

test('a word written as two, two as one, or wrong inside a longer phrase', () => {
  for (const [said, label] of [['foot wear', 'Shoes'], ['semi conductor', 'Chips and semiconductors'], ['datacenter', 'Data centres'], ['solarpanel', 'Solar modules and cells'], ['solar pannel', 'Solar modules and cells'], ['gold lone', 'Gold loans'], ['chai patti', 'Tea'],
    ['bijli ki taar', 'Wires and cables'], ['pani ka pump', 'Pumps'], ['ghar ka paint', 'Paints'], ['khoon ki janch', 'Blood tests and labs'], ['mahila loan group', 'Small loans for villages'], ['naukri dene wali company', 'Staffing and jobs']] as const) assert.equal(means(said)[0], label, said);
});

test('a customer’s line doesn’t keep the makers out when one word of the question is nowhere else', () => {
  const makes = company('MAKES', [['only', 'Hospitals']]), sells = company('SELLS', [['buyers', 'We sell to private hospitals.']]);
  assert.deepEqual([order('private hospital', makes, sells), order('private hospital', sells)], [['MAKES main', 'SELLS deal'], ['SELLS deal']]);
  assert.deepEqual(order('who sells to private hospitals', makes, sells), ['SELLS deal']);
});

test('of two things asked for together, each can be looked at alone', () => {
  assert.deepEqual(apartFrom(lists.ask('sugar and ethanol')), ['Sugar', 'Ethanol and biofuel']);
  assert.deepEqual([apartFrom(lists.ask('sugar')), apartFrom(lists.ask('purple sugar'))], [[], ['Sugar']]);
  // "Manager" and "distributor" are never what is left of "tea manager".
  assert.deepEqual(ask('tea distributor', company('D', [['only', 'Distributor of steel']])).results, []);
});

test('words that mean several things ask which', () => {
  for (const w of ['apple', 'capital', 'oil', 'gas', 'film', 'plant']) { const a = lists.ask(w); assert.ok(a.unsure && a.unsure.choices.length > 1 && !a.terms.length, w); }
  assert.deepEqual([lists.ask('power').terms[0].label, !!lists.ask('power').unsure], ['Electricity', true]);
  assert.deepEqual(means('power tiller').length > 0 && lists.ask('solar power').unsure, null);
});

test('the more of a company it is the higher it stands, whatever its size', () => {
  const big = { ...company('BIG', [['part', 'Pumps', 2], ['part', 'Motors', 98]]), cap: 900_000 };
  assert.deepEqual(order('pumps', big, company('SAYS', [['about', 'We make fans and pumps.']]), company('ALL', [['only', 'Manufacture of pumps']]), company('SOME', [['part', 'Pumps', 30], ['part', 'Fans', 70]]), company('MOST', [['part', 'Pumps', 82]]), company('SELLS', [['buyers', 'We sell to pump makers.']])),
    ['ALL main', 'MOST main', 'SOME part', 'SAYS named', 'BIG small', 'SELLS deal']);
});

test('inside a group the shares traded most come first, and those NSE warns about last', () => {
  const only = (symbol: string, more: Partial<WorkCompany>) => ({ ...company(symbol, [['only', 'Software']]), ...more });
  const list = [only('AAA', { typical: 900 }), only('BUSY', { typical: 9e7, cap: 10 }), only('UNKNOWN', {}), only('WATCHED', { typical: 9e9, watch: {} as WorkCompany['watch'] }), only('BROKE', { typical: 9e8, insolvency: {} as WorkCompany['insolvency'] })];
  assert.deepEqual(order('software', ...list), ['BUSY main', 'AAA main', 'UNKNOWN main', 'WATCHED main', 'BROKE main']);
  // The group still comes before everything else: a little of a busy share stays below.
  assert.deepEqual(order('software', only('AAA', { typical: 900 }), { ...company('BIG', [['part', 'Software', 4]]), typical: 9e9 }), ['AAA main', 'BIG small']);
  // A wider word than the one asked for stands lower in its group.
  assert.deepEqual(order('soap', { ...company('WIDE', [['only', 'Personal care']]), typical: 9e9 }, company('SAYS', [['about', 'We make soap and candles.']])), ['SAYS named', 'WIDE named']);
});

test('our class for a company is never taken for its words', () => {
  const tcs = company('TCS', [['buyers', 'Consumer Business', 15.9], ['kind', 'software and IT services']]);
  const [r] = ask('software', tcs).results;
  assert.deepEqual([r.much, r.lines[0].kind, r.share], ['kind', 'kind', null]);
  assert.match(muchWords(r).main, /not its words/);
  assert.deepEqual(order('software', { ...tcs, typical: 9e9 }, company('SAYS', [['named', 'Software products']]), company('BIT', [['part', 'Software', 3]])), ['SAYS named', 'TCS kind', 'BIT small']);
  assert.equal(found(tcs, company('X', [['kind', 'steel']])).empty, 1);
  assert.deepEqual(order('who sells to software companies', company('X', [['kind', 'software']])), []);
});

test('of “X for Y” and “X of Y”, X is the thing', () => {
  for (const [said, label] of [['batteries for cars', 'Batteries'], ['battery of a car', 'Batteries'], ['tyres for trucks', 'Tyres'], ['diagnostic lab', 'Blood tests and labs'], ['test for blood', 'Blood tests and labs']] as const) assert.equal(means(said)[0], label, said);
  const tyre = company('TYRE', [['only', 'Tyres']]), farm = company('TRACTOR', [['only', 'Tractors']]), pump = company('PUMP', [['only', 'Pumps']]);
  assert.deepEqual([order('tyres for tractors', tyre, farm), order('pumps for steel mills', pump, company('STEEL', [['only', 'Steel']]))], [['TYRE main'], ['PUMP main']]);
  assert.deepEqual(ask('umbrellas for tractors', farm).results, []); // the use is never what is left
});

test('a word too general for a search is never what is left', () => {
  const tester = company('TEST', [['only', 'Test preparation'], ['listed', 'Circuit test equipment', 20]]), rail = company('RAIL', [['only', 'Railway track']]), lab = company('LAB', [['only', 'Lab grown diamonds']]), tea = company('TEA', [['only', 'Tea']]);
  for (const q of ['pregnancy test', 'wedding hall', 'cricket track', 'dosa machine', 'tea machine', 'chemistry lab', 'parts of a violin', 'test']) assert.deepEqual(ask(q, tester, rail, lab, tea).results, [], q);
  // But a word for the outfit isn't the thing: a cement plant makes cement.
  assert.deepEqual([order('tea factory', tea), order('tea business in Assam', tea)], [['TEA main'], ['TEA main']]);
});

test('a row that holds other things never gives its share to one of them', () => {
  const [r] = ask('pumps', company('X', [['listed', 'Solar panels, pumps and motors', 90]])).results;
  assert.deepEqual([r.share, r.lines[0].mixed, muchWords(r).main], [null, true, 'At most 90% of its sales']);
  const [same] = ask('tyres', company('Y', [['listed', 'Automotive tyres, tubes and flaps', 100]])).results;
  assert.deepEqual([same.share, muchWords(same).main], [100, '100% of its sales']);
  // "Personal care" is wider than soap.
  const [wide] = ask('soap', company('Z', [['only', 'Personal care']])).results;
  assert.deepEqual([wide.much, muchWords(wide).main], ['named', 'Part of its one business']);
  // Two rows of the same thing add up.
  assert.equal(ask('pumps', company('W', [['part', 'Submersible pumps', 30], ['part', 'Industrial pumps', 25]])).results[0].share, 55);
});

test('look-alikes stay out', () => {
  for (const [text, line] of [['light bulbs', 'A digital-led technology company'], ['cars', 'Freight Car Division'], ['newspapers', 'New energy'], ['space', 'Office space on rent'], ['lifts', 'Lift axles'],
    ['tea', 'Steam boilers'], ['roof', 'Rooftop solar plants'], ['medicines', 'Poultry feed']]) assert.deepEqual(order(text, company('X', [['only', line]])), [], text);
});

test('who uses a thing is not who makes it', () => {
  assert.deepEqual(order('fertiliser', company('HEAT', [['about', 'We make fired heaters for the oil and fertiliser industries.']]), company('UREA', [['about', 'The Company makes fertiliser for farmers.']])), ['UREA named', 'HEAT deal']);
  // A software company's split of sales is its customers': the API says so (backend/stocksense/work.py).
  assert.deepEqual(order('shops', company('INFY', [['buyers', 'Retail', 12.9]])), ['INFY deal']);
});

test('what can’t all be met is said, and so is a name without words', () => {
  const a = ask('masala tea', company('T', [['only', 'Tea']]), company('OLD', [], 'Old Tea Estates Limited'));
  assert.deepEqual([a.relaxed?.kept, a.silent.map(c => c.symbol)], ['Tea', ['OLD']]);
  // Of two things the later one is meant, a vague one never is, and a word of a longer phrase is no slip.
  const ink = company('INK', [['only', 'Printing ink']]), pc = company('PC', [['only', 'Computers']]), it = company('IT', [['only', 'Software']]), bank = company('NBFC', [['only', 'Housing finance']]);
  assert.deepEqual([order('printer ink', ink, pc), order('loan app', it, bank), order('matrimonial website', it)], [['INK main'], ['NBFC main'], []]);
  assert.deepEqual([means('packers and movers'), lists.ask('packers and movers').read], [['Trucking, couriers and logistics'], []]);
  assert.equal(ask('elephants', company('T', [['only', 'Tea']])).results.length, 0);
});

test('matched words are marked where they stand', () => {
  const [r] = ask('railway wagons', company('J', [['only', 'Manufacturing of Railway Wagons']])).results;
  assert.deepEqual(r.lines[0].hits.map(([a, b]) => r.lines[0].text.slice(a, b)).join(' ').toLowerCase().includes('wagons'), true);
});

test('the lines for size and selling are the rest of the site’s', () => {
  assert.equal(HARD, HOLDING / .1);
  assert.match(readFileSync(new URL('./tipCheck.ts', import.meta.url), 'utf8'), /QUIET = 1e7/);
  assert.equal(EASY, 1e7);
  assert.deepEqual([null, 0, 1000, 5e6, 5e7].map(v => sellWords(v).care), [false, true, true, true, false]);
  assert.deepEqual([null, 100, 6000, 40_000, 200_000].map(sizeWords), ['Size not known', 'Very small', 'Small', 'Mid-sized', 'Large']);
});

test('one share is set beside the money someone has', () => {
  assert.equal(oneShare(null, 5000), null); // an older API, or no price today
  assert.deepEqual(oneShare(1234.5, null), { text: 'One share costs ₹1,235', care: false });
  assert.deepEqual(oneShare(1234, 1000), { text: 'One share costs ₹1,234, more than your ₹1,000', care: true });
  assert.deepEqual(oneShare(17.36, 5000), { text: 'One share costs ₹17.36, under 1% of your ₹5,000', care: false });
  assert.equal(oneShare(1000, 5000)?.care, true);
});

test('each class written by hand for a company is one the list finds', () => {
  const known = /_KNOWN = \{([\s\S]*?)\n\}/.exec(readFileSync(new URL('../../backend/stocksense/work.py', import.meta.url), 'utf8'))![1];
  const pairs = [...known.matchAll(/"([^"]+)": "([^"]+)"/g)].map(m => [m[1], m[2]]);
  assert.ok(pairs.length > 70);
  const all = found(...pairs.map(([s, text]) => company(s, [['kind', text]]))), got = new Set(WORDS.flatMap(w => all.search(lists.ask(w.label)).results.map(r => r.company.symbol)));
  assert.deepEqual(pairs.filter(([s]) => !got.has(s)), []);
});

test('the list holds together', () => {
  const labels = WORDS.map(w => w.label);
  assert.equal(new Set(labels).size, labels.length);
  for (const l of [...STARTS.map(s => s.label), ...MORE.flatMap(g => g.labels), ...UNSURE.flatMap(u => [...u.choices, ...(u.take ? [u.take] : [])]), ...WORDS.flatMap(w => w.near?.split('|') ?? [])]) assert.ok(labels.includes(l), l);
  for (const l of labels) assert.deepEqual(means(l).slice(0, 1), [l], l); // a chip with this label finds it
  const words = [...WORDS.flatMap(w => [w.note ?? '']), ...UNSURE.map(u => u.say), ...STARTS.map(s => s.line)].join(' ');
  assert.doesNotMatch(words, /\b(best|recommend\w*|top pick|should buy)\b/i);
});

test('what was asked is kept in memory, and told to the page', () => {
  let n = 0;
  const off = onAsk(() => n++);
  askFor('  pumps ');
  off();
  askFor('tea');
  assert.deepEqual([askedFor(), n], ['tea', 1]);
});
