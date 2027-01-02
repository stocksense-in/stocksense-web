// node --test lib/bringIn.test.ts
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

import {
  type Answer, askedTable, canPlace, choiceKey, columnsOf, type Directory, FIELDS, find, indexOf, type Line, matchLines, MAX_LINES, numberIn, type Reading, readBy, readTables, realIsin, settle,
} from './bringIn.ts';
import { planWords } from './regular.ts';
import { workbook } from './samples/xlsx.ts';
import { openFile, openText, type Table } from './sheetFile.ts';

const SAMPLES = new URL('./samples/', import.meta.url);
const file = (name: string) => readFileSync(new URL(name, SAMPLES), 'utf8');
const directory: Directory = JSON.parse(file('directory.json'));
const index = indexOf(directory);

const tables = (text: string): Table[] => { const o = openText(text); assert.ok(o.ok, o.ok ? '' : o.why); return o.tables; };
const read = (r: Reading) => { assert.equal(r.is, 'read', JSON.stringify(r)); return (r as Extract<Reading, { is: 'read' }>).read; };
const match = (r: Reading): Line[] => matchLines(read(r).lines, index, planWords);
const lines = (text: string) => match(readTables(tables(text)));
const items = (ls: Line[], answers: Record<number, Answer> = {}) => ls.flatMap(l => settle(l, answers[l.id]).item ?? []);
const brief = (l: Line) => { const c = l.choices[0]; return [l.status, c ? (c.kind === 'fund' ? `${c.code} ${c.plan}` : c.symbol) : null]; };

test('Zerodha: the console’s Excel file, with a sheet that repeats the others, and pledged shares asked about', async () => {
  const equity = tables(file('zerodha-console-equity.csv'))[0], funds = tables(file('zerodha-console-funds.csv'))[0];
  const o = await openFile(workbook([{ name: 'Equity', rows: equity }, { name: 'Mutual Funds', rows: funds }, { name: 'Combined', rows: [...equity, ...funds] }]));
  assert.ok(o.ok);
  const r = readTables(o.tables), got = read(r), ls = match(r);
  assert.deepEqual([got.lines.length, got.repeated], [15, 15]);
  assert.ok(ls.every(l => l.status === 'matched'));
  assert.deepEqual(brief(ls[14]), ['matched', '122639 direct']);
  const power = ls.find(l => l.label === 'TATAPOWER')!;
  assert.deepEqual(power.counts, [60, 100]); // 60 free and 40 pledged: does "available" leave them out?
  assert.equal(settle(power, undefined).want, 'count');
  assert.deepEqual(settle(power, { qty: 100 }).item, { kind: 'stock', symbol: 'TATAPOWER', name: 'Tata Power Company Limited', qty: 100, avg: 251.7 });
  assert.equal(items(ls).length, 14);
  assert.deepEqual(items(ls)[0], { kind: 'stock', symbol: 'HDFCBANK', name: 'HDFC Bank Limited', qty: 420, avg: 742.35 });
});

test('two tables on one sheet: the sums and personal lines between them are not read', () => {
  const both = [...tables(file('zerodha-console-equity.csv'))[0], ...tables(file('groww-funds.csv'))[0]];
  const r = readTables([both]), ls = match(r);
  assert.equal(ls.length, 18);
  assert.ok(ls.every(l => l.status === 'matched'));
  assert.doesNotMatch(JSON.stringify(r), /242731|Portfolio Value|TEST PERSON|AAAAA/i);
});

test('Zerodha: Kite’s CSV has symbols only, and an ETF is said to be one', () => {
  const ls = lines(file('zerodha-kite.csv'));
  assert.deepEqual(ls.map(l => l.status), ['matched', 'matched', 'matched', 'matched', 'matched', 'missing']);
  assert.match(ls[0].why, /NSE symbol/);
  assert.match(ls[5].why, /exchange-traded fund/);
});

test('Groww: shares by ISIN with Indian commas, funds by a name that carries the plan', () => {
  const shares = lines(file('groww-shares.csv'));
  assert.deepEqual(shares.map(brief), [['matched', 'HDFCBANK'], ['matched', 'RELIANCE'], ['matched', 'INFY'], ['matched', 'M&M']]);
  assert.equal(shares[1].avg, 1105.4);
  const funds = lines(file('groww-funds.csv'));
  assert.deepEqual(funds.map(brief), [['matched', '118955 direct'], ['matched', '122639 direct'], ['matched', '120716 direct'], ['matched', '125497 regular']]);
  assert.deepEqual(items(funds)[3], { kind: 'fund', code: 125497, name: 'SBI SMALL CAP FUND', plan: 'regular', units: 310.55, value: null, invested: 42000 });
});

test('Upstox: today’s rate is never taken for the price paid, so that is asked', () => {
  const ls = lines(file('upstox.csv'));
  assert.deepEqual(ls.map(l => [l.status, l.qty, l.avg, l.value]), [['matched', 90, null, 26685], ['matched', 80, null, 12672.8]]);
  assert.equal(ls[0].counts, undefined); // "Current Qty" has the pledged ones in it
  assert.deepEqual(ls.map(l => settle(l, undefined).want), ['cost', 'cost']);
  assert.equal(settle(ls[0], { cost: 388 }).item?.kind, 'stock');
});

test('Angel One: the total under the table is left out, and "Total Quantity" is the count', () => {
  const r = readTables(tables(file('angel-one.csv'))), ls = match(r);
  assert.equal(read(r).skipped, 1);
  assert.deepEqual(ls.map(l => [brief(l)[1], l.qty, l.avg]), [['INFY', 25, 1410.2], ['ASIANPAINT', 6, 2890]]);
});

test('names, client numbers, PANs, phones and folios are dropped unread', () => {
  const secret = /AAAAA0000A|ZZ0000|T000000|TEST PERSON|0000000000|9110000\d|computer generated/i;
  for (const name of readdirSync(SAMPLES).filter(n => n.endsWith('.csv'))) {
    const text = file(name), r = readTables(tables(text));
    assert.doesNotMatch(JSON.stringify([r, match(r)]), secret, name);
  }
  assert.ok(!FIELDS.some(f => /folio|client|pan\b/i.test(f.label)));
});

test('nothing is sent, saved or logged on the way from a file to a list', async () => {
  const calls: string[] = [], was = { fetch: globalThis.fetch, log: console.log, error: console.error, warn: console.warn };
  const spy = (what: string) => () => { calls.push(what); throw new Error(what); };
  globalThis.fetch = spy('fetch');
  console.log = spy('log'); console.error = spy('error'); console.warn = spy('warn');
  try {
    const o = await openFile(workbook([{ name: 'A', rows: tables(file('angel-one.csv'))[0] }]));
    items(match(readTables(o.ok ? o.tables : [])));
    find(index, 'infosys', planWords);
    lines(file('groww-funds.csv'));
  } finally { globalThis.fetch = was.fetch; console.log = was.log; console.error = was.error; console.warn = was.warn; }
  assert.deepEqual(calls, []);
  // And neither file knows how to.
  for (const name of ['../sheetFile.ts', '../bringIn.ts']) {
    const code = file(name);
    assert.doesNotMatch(code, /\b(fetch|XMLHttpRequest|sendBeacon|WebSocket|EventSource|localStorage|sessionStorage|indexedDB|document|window|location|history|console|eval|Function)\b\s*[.(]/, name);
    assert.deepEqual([...code.matchAll(/^import (?!type)/gm)], [], name);
  }
});

test('numbers the Indian way, and what could mean two things is not guessed', () => {
  const same: [string, number | null | undefined][] = [
    ['1,23,456.70', 123456.7], ['₹ 1,450', 1450], ['Rs. 99.5', 99.5], ['123,456', 123456], ['(500)', -500], ['-3', -3], ['−3', -3], ['1.2E+05', 120000], ['="12"', 12], ['.5', 0.5], ['0', 0],
    ['', undefined], ['-', undefined], ['N/A', undefined], ['12,5', null], ['1.234,56', null], ['12 shares', null], ['=1+1', null], ['1,2,3', null], ['abc', null], [',', null],
  ];
  for (const [text, n] of same) assert.equal(numberIn(text), n, text);
});

test('columns are known by what they mean, and a plain total wins over a part of it', () => {
  assert.deepEqual(columnsOf(['Trading Symbol', 'Free Quantity', 'Total Quantity', 'Avg. Price (₹)']), { symbol: 0, qty: 2, avg: 3, pledges: [] });
  assert.equal(columnsOf(['Scheme', 'Units', 'Purchase NAV'])?.avg, 2);
  assert.equal(columnsOf(['Security Name', 'Qty', 'Rate', 'LTP'])?.avg, undefined);
  assert.equal(columnsOf(['Name', 'Test Person']), null);
  assert.equal(columnsOf(['Total Investments', 'Current Value', 'XIRR']), null);
});

test('a list of trades is refused, not read as holdings', () => {
  const trades = 'Symbol,ISIN,Trade Date,Trade Type,Quantity,Price\nINFY,INE009A01021,2026-01-05,buy,5,1500\nINFY,INE009A01021,2026-02-05,sell,5,1600';
  assert.match((readTables(tables(trades)) as { why: string }).why, /list of trades/);
  assert.match((readTables(tables('Stock name,ISIN,Quantity,Buy date,Buy price,Sell date,Sell price,Sell value\nITC,INE154A01025,1,x,1,y,2,2')) as { why: string }).why, /what you sold/);
  const many = `Symbol,Quantity\n${Array.from({ length: MAX_LINES + 1 }, (_, i) => `A${i},1`).join('\n')}`;
  assert.match((readTables(tables(many)) as { why: string }).why, /more than 400 holdings/);
});

test('totals, notes and empty lines go, but a company called Total stays', () => {
  const r = readTables(tables('Symbol,Qty,Avg price\nTOTAL,10,65\nITC,5,400\nSBIN,0,500\n\nTotal,15,\nGrand Total:,,2650\nPrices are of yesterday.\n'));
  assert.deepEqual(read(r).lines.map(l => l.symbol), ['TOTAL', 'ITC']);
  assert.equal(read(r).skipped, 4);
  assert.deepEqual(brief(match(r)[0]), ['matched', 'TOTAL']);
});

test('what isn’t certain is asked, with a reason', () => {
  const one = (text: string) => lines(text)[0];
  let l = one('Stock,ISIN,Qty,Avg price\nInfosys,INE009A01013,10,3000');
  assert.deepEqual([l.status, brief(l)[1]], ['unsure', 'INFY']);
  assert.match(l.why, /mistake|older ISIN/);
  assert.equal(settle(l, undefined).want, 'choice'); // never taken by itself
  l = one('Company Name,Quantity,Avg price\nTata Mot Pass Veh,10,400');
  assert.equal(l.status, 'unsure');
  assert.ok(l.choices.some(c => c.kind === 'stock' && c.symbol === 'TMPV'));
  l = one('Symbol,ISIN,Qty,Avg price\nTCS,INE009A01021,10,1400');
  assert.match(l.why, /two different companies/);
  assert.equal(l.choices.length, 2);
  l = one('Company Name,Quantity,Avg price\nGACM Technologies Ltd,10,1');
  assert.match(l.why, /More than one share/);
  l = one('Stock,Qty,Avg price,Invested value\nITC Limited,10,400,8000');
  assert.match(l.why, /don’t agree: 10 at the average price comes to ₹4,000, and the file says ₹8,000/);
  l = one('Scheme Name,Units,Invested value\nParag Parikh Flexi Cap Fund Growth,100,5000');
  assert.match(l.why, /direct or the regular plan/);
  assert.deepEqual(l.choices.map(c => c.kind === 'fund' && c.plan), ['direct', 'regular']);
});

test('a dividend option is never counted at the growth option’s price', () => {
  const said = 'Scheme Name,Units,Invested value,Current value\nSBI Small Cap Fund - Direct Plan - IDCW Payout,100,5000,';
  assert.equal(lines(said)[0].status, 'missing');
  const [l] = lines(`${said}9000`);
  assert.deepEqual([l.status, l.byValue], ['unsure', true]);
  assert.deepEqual(settle(l, { choice: l.choices[0] }).item, { kind: 'fund', code: 125497, name: 'SBI SMALL CAP FUND', units: null, value: 9000, invested: 5000 });
  // "Dividend Yield" is a kind of fund.
  assert.equal(lines('Scheme Name,Units,Invested value\nSBI Dividend Yield Fund - Regular Plan - Growth,100,1500')[0].status, 'matched');
});

test('what isn’t found says why', () => {
  const why = (row: string) => { const l = lines(`Name,ISIN,Qty,Avg price\n${row}`)[0]; assert.equal(l.status, 'missing', row); return l.why; };
  assert.match(why('Sovereign Gold Bond 2.5%,IN0020200286,4,5000'), /gold bond/);
  assert.match(why('NIPPON ETF NIFTY BEES,INF204KB14I2,10,200'), /ETF/);
  assert.match(why('Zzyzx Mills,,10,20'), /No company on NSE or fund/);
  assert.match(why('Infosys,INE009A01021,12.5,1400'), /whole numbers/);
  assert.match(why('Infosys,INE009A01021,ten,1400'), /can’t read how many/);
  assert.match(why('Infosys,INE009A01021,-5,1400'), /can’t read how many/);
  assert.match(why('Infosys,INE009A01021,10,1,400.50'), /more values than there are headings/);
  assert.equal(canPlace(lines('Name,ISIN,Qty,Avg price\nInfosys,INE009A01021,10,1,400.50')[0]), false);
});

test('an ETF is matched by its ISIN, by a symbol it has or had, or by its name, and comes in whole units', () => {
  const d = { companies: [{ symbol: 'INFY', name: 'Infosys Limited', isin: 'INE009A01021' }], funds: [], etfs: [{ symbol: 'SBIGOLD', name: 'SBI Gold ETF', isin: 'INF200KA16D8', was: ['SETFGOLD'] }] };
  for (const row of ['Some name,INF200KA16D8,,10,60', ',,SETFGOLD,10,60', ',,SBIGOLD,10,60', 'SBI GOLD ETF,,,10,60', 'setfgold,,,10,60']) {
    const l = matchLines(read(readTables(tables(`Name,ISIN,Symbol,Qty,Avg price\n${row}`))).lines, indexOf(d), planWords)[0];
    assert.deepEqual([l.status, l.choices[0]?.kind], ['matched', 'etf'], row);
    assert.deepEqual(settle(l, undefined).item, { kind: 'etf', symbol: 'SBIGOLD', name: 'SBI Gold ETF', was: ['SETFGOLD'], qty: 10, avg: 60 }, row);
  }
  const one = (row: string) => matchLines(read(readTables(tables(`Name,ISIN,Symbol,Qty,Avg price\n${row}`))).lines, indexOf(d), planWords)[0];
  assert.match(one(',,SETFGOLD,10,60').why, /old symbol, SETFGOLD/);
  assert.deepEqual([one(',,SBIGOLD,10.5,60').status, one(',,SBIGOLD,10,').status], ['missing', 'matched']);
  assert.equal(settle(one(',,SBIGOLD,10,'), undefined).want, 'cost');
  // After a split of its units it has another ISIN, and the old file another number: asked, never guessed.
  const [old] = [one('SBI GOLD ETF,INF204KB14I2,,10,6000')];
  assert.equal(old.status, 'unsure');
  assert.match(old.why, /ISIN.*split/);
  assert.match(one('Some Other ETF,,,10,60').why, /not one that we have/);
  // A search in the browser's own list finds it, and a company's name doesn't bring it up.
  assert.deepEqual(find(indexOf(d), 'gold etf', planWords).map(choiceKey), ['SBIGOLD']);
  assert.deepEqual(find(indexOf(d), 'setfgold', planWords).map(choiceKey), ['SBIGOLD']);
  assert.deepEqual(find(indexOf(d), 'infosys', planWords).map(choiceKey), ['INFY']);
});

test('a formula in a cell is only text', () => {
  const [a, b] = lines('Symbol,ISIN,Qty,Avg price\n"=HYPERLINK(""http://x.test"",""INFY"")",,10,1400\n="INFY",="INE009A01021",="10",1400');
  assert.equal(a.status, 'missing');
  assert.deepEqual([b.status, b.qty], ['matched', 10]);
});

test('without headings we know, the person says which column is which', () => {
  const pasted = tables('Infosys Ltd\t10\t1,450.50\nTata Steel\t80\t118.9'), r = readTables(pasted);
  assert.ok(r.is === 'ask');
  assert.deepEqual(r.guess, ['name', 'qty', 'avg']);
  assert.deepEqual(items(match(readBy(askedTable(pasted), r.guess))).map(i => i.kind === 'stock' && [i.symbol, i.qty, i.avg]), [['INFY', 10, 1450.5], ['TATASTEEL', 80, 118.9]]);
  // Headings in words we don't know aren't a holding.
  const odd = tables('Naam,Kitne,Bhaav\nITC,5,400');
  const o = readTables(odd);
  assert.ok(o.is === 'ask');
  assert.equal(read(readBy(askedTable(odd), ['symbol', 'qty', 'avg'])).lines.length, 1);
  assert.equal(readTables(tables('Hello there')).is, 'no');
});

test('ISINs are checked by their last figure', () => {
  for (const c of directory.companies) if (c.isin) assert.ok(realIsin(c.isin), c.symbol);
  assert.ok(!realIsin('INE009A01022') && !realIsin('INE009A0102') && !realIsin(''));
});

test('someone’s own search runs on the list in the browser', () => {
  const names = (t: string) => find(index, t, planWords).map(c => (c.kind === 'stock' ? c.symbol : `${c.code} ${c.plan}`));
  assert.equal(names('infosys')[0], 'INFY');
  assert.equal(names('M&M')[0], 'M&M');
  assert.deepEqual(names('sbi small cap fund regular')[0], '125497 regular');
  assert.deepEqual(names('qqqq'), []);
});

test('a symbol from before a new name, a split or a merger leads to what it became', () => {
  const co = (symbol: string, name: string, isin: string | null = null) => ({ symbol, name, isin });
  const to = (symbol: string, name: string) => ({ symbol, name, page: true });
  const x = indexOf({
    companies: [co('ETERNAL', 'Eternal Limited', 'INE758T01015'), co('TMPV', 'Tata Motors Passenger Vehicles Limited', 'INE155A01022'), co('TMCV', 'Tata Motors Limited'), co('COFORGE', 'Coforge Limited')], funds: [],
    old: [
      { symbol: 'ZOMATO', what: 'renamed', name: 'Zomato Ltd', isin: 'INE758T01015', on: '2025-04-09', last: '2025-04-08', into: [to('ETERNAL', 'Eternal Limited')] },
      { symbol: 'TATAMOTORS', what: 'split', name: 'Tata Motors Ltd', isin: 'INE155A01022', on: '2025-10-24', last: '2025-10-23', into: [to('TMPV', 'Tata Motors Passenger Vehicles Limited'), to('TMCV', 'Tata Motors Limited')] },
      { symbol: 'CIGNITITEC', what: 'merged', name: 'Cigniti Technologies Limited', isin: 'INE675C01017', on: '2026-05-14', last: '2026-05-14', into: [to('COFORGE', 'Coforge Limited')] },
      { symbol: 'GSPL', what: 'merged', name: 'Gujarat State Petronet Limited', isin: 'INE246F01010', on: '2026-05-11', last: '2026-05-11', into: [] },
    ],
  });
  const one = (text: string) => matchLines(read(readTables(tables(text))).lines, x, planWords)[0];
  const got = (l: Line) => [l.status, l.choices.map(c => c.kind === 'stock' && c.symbol)];
  // A new symbol for the same shares: nothing to ask.
  const zomato = one('Symbol,Qty,Avg price\nZOMATO,10,180');
  assert.deepEqual([got(zomato), zomato.why], [['matched', ['ETERNAL']], 'Matched by its old symbol, ZOMATO']);
  assert.deepEqual(got(one('Name,Qty,Avg price\nZomato Ltd,10,180')), ['matched', ['ETERNAL']]);
  // A split changes what a share is and what it cost, so nothing is picked, not even by an ISIN one of the two still has.
  for (const text of ['Symbol,Qty,Avg price\nTATAMOTORS,10,700', 'Symbol,ISIN,Qty,Avg price\nTATAMOTORS,INE155A01022,10,700']) assert.deepEqual(got(one(text)), ['unsure', ['TMPV', 'TMCV']]);
  // A merger changes how many there are.
  for (const text of ['Symbol,Qty,Avg price\nCIGNITITEC,10,1500', 'ISIN,Qty,Avg price\nINE675C01017,10,1500', 'Name,Qty,Avg price\nCigniti Technologies Ltd,10,1500']) {
    const l = one(text);
    assert.equal(l.status, 'missing');
    assert.match(l.why, /merged into Coforge Limited \(COFORGE\)/);
  }
  assert.match(one('Symbol,Qty,Avg price\nGSPL,10,300').why, /merged into another company/);
  // Today's symbols and names are untouched, and the person's own search knows the old ones.
  assert.deepEqual(got(one('Name,Qty,Avg price\nTata Motors Limited,10,400')), ['matched', ['TMCV']]);
  const found = (t: string) => find(x, t, planWords).flatMap(c => (c.kind === 'stock' ? c.symbol : []));
  assert.deepEqual(found('tatamotors').slice(0, 2), ['TMPV', 'TMCV']);
  assert.equal(found('cigniti technologies')[0], 'COFORGE');
});
