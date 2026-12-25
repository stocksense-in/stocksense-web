// node --test lib/commands.test.ts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import type { StockOut } from './api';
import { COMPANY_COMMANDS, matchLessons, matchMetrics, matchPages, PAGE_COMMANDS, parseCommand, rankCompanies } from './commands.ts';
import { COMPANY_TABS, companyFromAddress, companyHref, symbolIn } from './company.ts';
import { COURSES } from './course.ts';
import { PATHS } from './nav.ts';

test('every code of the classic command bar works in the new search', () => {
  const src = readFileSync(new URL('../components/ui/CommandBar.tsx', import.meta.url), 'utf8');
  const rows = [...src.matchAll(/codes: \[([^\]]*)\], (page|tab): '(\w+)'/g)];
  assert.ok(rows.length >= 18);
  for (const [, codes, kind, id] of rows) {
    const mine = kind === 'page' ? PAGE_COMMANDS.find(p => p.page === id)?.codes : COMPANY_COMMANDS.find(c => c.tab === id)?.codes;
    for (const c of codes.split(',').map(x => x.trim().replace(/'/g, ''))) assert.ok(mine?.includes(c), `${id}: ${c || '(none)'}`);
  }
});

test('every page and every company tab can be searched for', () => {
  assert.deepEqual(PAGE_COMMANDS.map(p => p.page).sort(), Object.keys(PATHS).sort());
  assert.deepEqual(COMPANY_COMMANDS.map(c => c.tab), COMPANY_TABS.map(t => t.id));
  const codes = PAGE_COMMANDS.flatMap(p => p.codes);
  assert.equal(new Set(codes).size, codes.length);
});

test('a code after a company opens that page; a two-word name stays a name', () => {
  assert.deepEqual([parseCommand('infy  fa').term, parseCommand('infy fa').tabs[0].tab], ['INFY', 'financials']);
  assert.deepEqual([parseCommand('hdfc bank').term, parseCommand('hdfc bank').tabs[0].tab], ['HDFC BANK', 'score']);
  assert.equal(parseCommand('hdfc bank news').term, 'HDFC BANK');
  assert.equal(parseCommand('news').term, 'NEWS');
});

test('pages match by code, name, then description', () => {
  assert.equal(matchPages('').length, PAGE_COMMANDS.length);
  assert.equal(matchPages('mutual')[0].page, 'funds');
  assert.equal(matchPages('sip')[0].page, 'goals');
  assert.equal(matchPages('practise')[0].page, 'paper');
  assert.deepEqual(matchPages('zzz'), []);
});

test('the classic names still find their pages', () => {
  for (const [old, page] of [['screener', 'screener'], ['analyser', 'ipo'], ['geopolitics', 'geo'], ['scanner', 'rhp'], ['niche', 'premium'], ['paper', 'paper'], ['checkup', 'checkup'], ['goals', 'goals']])
    assert.ok(matchPages(old).some(p => p.page === page), old);
});

test('an exact symbol comes first', () => {
  const s = (symbol: string) => ({ symbol }) as StockOut;
  assert.deepEqual(rankCompanies([s('ITCHOTELS'), s('ITC')], 'itc').map(x => x.symbol), ['ITC', 'ITCHOTELS']);
});

test('the stock address is read strictly and written back the same', () => {
  assert.deepEqual(companyFromAddress('/stocks/m%26m', new URLSearchParams('tab=holders')), { symbol: 'M&M', tab: 'holders', example: false });
  assert.deepEqual(companyFromAddress('/stocks/%3Cb%3E', new URLSearchParams('tab=x')), { symbol: 'INFY', tab: 'score', example: true });
  for (const path of ['/analysis', '/stocks/%', null]) assert.deepEqual(companyFromAddress(path, null), { symbol: 'INFY', tab: 'score', example: true });
  // The server reads the same part of the address, where a stray % must be "not found" and not a fault.
  assert.equal(symbolIn('m%26m'), 'M&M');
  for (const part of ['%', '%E0%A4%A', '%00', '', 'A'.repeat(21)]) assert.equal(symbolIn(part), null);
  assert.equal(companyHref('m&m', 'holders'), '/stocks/M%26M?tab=holders');
  assert.equal(companyHref('ITC'), '/stocks/ITC');
});

test('search finds lessons of both courses by title or by what they cover', () => {
  const all = COURSES.flatMap(x => x.lessons);
  const ids = (q: string) => matchLessons(q, all).map(l => l.id);
  assert.equal(ids('when to sell')[0], 'selling');
  assert.equal(ids('ipo')[0], 'ipos');
  assert.ok(ids('exit load').includes('choosing-fund'));
  assert.ok(ids('scam').includes('tips'));
  assert.ok(ids('taxes').includes('taxes'), 'the first course too');
  assert.deepEqual(ids(''), []);
  assert.deepEqual(ids('to'), [], 'too short to mean anything');
  assert.deepEqual(ids('reliance'), []);
});

test('a metric is found by what people call it', () => {
  for (const [typed, k] of [['pe', 'pe'], ['P/E', 'pe'], ['what is a good pe ratio', 'pe'], ['ROE', 'roe'], ['return on eq', 'roe'], ['debt', 'de'], ['pledged', 'promoter'], ['cagr', 'cagr'], ['net profit', 'margin']] as const) assert.deepEqual(matchMetrics(typed), [k], typed);
  for (const typed of ['', 'p', 'infosys', 'what is a good', 'tcs fa', 'persistent']) assert.deepEqual(matchMetrics(typed), [], typed);
});
