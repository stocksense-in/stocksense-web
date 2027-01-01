// node --test lib/addresses.test.ts
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { fundFromPath, fundHref, fundsAddress, fundSlug, lessonFromPath, lessonHref, lessonPartHref, METRIC_SLUGS, metricFromPath, metricHref, movedTo, RECALL_HREF, settle } from './addresses.ts';
import { companyFromAddress, companyHref } from './company.ts';
import { lessonById } from './course.ts';
import { themeHref, themeId } from './themes.ts';

test('a fund’s address says which fund it is', () => {
  assert.equal(fundHref({ code: 122639, name: 'Parag Parikh Flexi Cap Fund' }), '/funds/122639-parag-parikh-flexi-cap');
  assert.equal(fundHref({ code: 5 }), '/funds/5');
  assert.equal(fundHref({ code: 5, name: 'X' }, 'category=Flexi+Cap&page=2'), '/funds/5-x?category=Flexi+Cap&page=2');
  assert.equal(fundSlug('HSBC Income Plus Arbitrage Active FOF (erstwhile HSBC Managed Solution India - Conservative Plan)'), 'hsbc-income-plus-arbitrage-active-fof');
  assert.equal(fundSlug('Nippon India ETF Nifty 50 & Children’s “Gift” <b>'), 'nippon-india-etf-nifty-50-and-childrens-gift-b');
  assert.equal(fundSlug('Fund'), 'fund');
  assert.ok(fundSlug('word '.repeat(40)).length <= 60);
  assert.equal(fundSlug('हिंदी'), '');
  assert.equal(fundsAddress('category=Flexi+Cap&code=122639', 'Parag Parikh Flexi Cap Fund'), '/funds/122639-parag-parikh-flexi-cap?category=Flexi+Cap');
  assert.equal(fundsAddress('code=5'), '/funds/5');
  assert.equal(fundsAddress('q=hdfc'), '/funds?q=hdfc');
  assert.equal(fundsAddress(''), '/funds');
  assert.equal(fundFromPath('/funds/122639-parag-parikh-flexi-cap'), 122639);
  assert.equal(fundFromPath('/funds/122639'), 122639);
  for (const p of ['/funds', '/funds/0', '/funds/abc', '/funds/122639x', '/funds/12345678', '/funds/5/6', null]) assert.equal(fundFromPath(p), null, String(p));
});

test('addresses are read back as they are written', () => {
  for (const s of ['INFY', 'M&M', 'BAJAJ-AUTO']) assert.equal(companyFromAddress(companyHref(s), null).symbol, s);
  assert.equal(themeId(themeHref('ev-batteries')), 'ev-batteries');
  assert.equal(themeId('/themes'), null);
  assert.equal(lessonFromPath(lessonHref('small-companies')), 'small-companies');
  assert.equal(lessonFromPath('/course'), null);
  assert.equal(lessonFromPath('/course/a/b'), null);
  for (const [k, slug] of Object.entries(METRIC_SLUGS)) { assert.match(slug, /^[a-z]+(-[a-z]+)+$/); assert.equal(metricFromPath(metricHref(k as 'pe')), k); }
  assert.equal(metricHref('pe'), '/learn/pe-ratio');
  assert.equal(metricFromPath('/learn'), null);
  assert.equal(metricFromPath('/learn/toString'), undefined); // an address we don't have, not the list
});

test('a part of a lesson has an address, and no lesson takes the ones the course uses itself', () => {
  assert.equal(lessonPartHref('buying', 2), '/course/buying#part-2');
  assert.equal(lessonPartHref('buying', 0), '/course/buying');
  for (const id of ['hi', RECALL_HREF.slice('/course/'.length)]) assert.equal(lessonById(id), undefined, id);
});

test('old addresses lead to the new ones, with the rest of their query', () => {
  const moved = (address: string) => { const u = new URL(address, 'http://x'); return movedTo(u.pathname, u.searchParams); };
  assert.equal(moved('/analysis?s=infy'), '/stocks/INFY');
  assert.equal(moved('/analysis?s=M%26M&tab=holders'), '/stocks/M%26M?tab=holders');
  assert.equal(moved('/funds?code=122639'), '/funds/122639');
  assert.equal(moved('/funds?category=Flexi+Cap&page=2&code=122639'), '/funds/122639?category=Flexi+Cap&page=2');
  assert.equal(moved('/course?lesson=buying'), '/course/buying');
  assert.equal(moved('/themes?t=Railways'), '/themes/railways');
});

test('everything else stays where it is', () => {
  const moved = (address: string) => { const u = new URL(address, 'http://x'); return movedTo(u.pathname, u.searchParams); };
  for (const a of ['/analysis', '/analysis?s=', '/analysis?s=%2F%2Fevil.example', '/analysis?s=..%2Fx', '/funds?category=Liquid', '/funds?code=abc', '/funds?compare=1,2&code=3',
    '/course?from=course&lesson=buying', '/themes?t=%3Cscript%3E', '/paper-trading?s=INFY', '/compare?s=INFY,TCS', '/tip-check?s=INFY']) assert.equal(moved(a), null, a);
});

const LISTED = {
  companies: new Set(['INFY', 'M&M', 'BAJAJ-AUTO']), funds: new Map([[122639, 'Parag Parikh Flexi Cap Fund'], [5, 'हिंदी']]),
  etfs: new Map([['SETFGOLD', 'SBIGOLD'], ['SBIGOLD', 'SBIGOLD'], ['MOM30IETF', 'MOM30IETF']]), themes: new Set(['railways']), lessons: new Set(['buying']),
};

test('each page has one address, and every way to write it leads there', () => {
  const ways: [string, string[]][] = [
    ['/stocks/INFY', ['/stocks/infy', '/stocks/InFy', '/stocks/%49NFY', '/stocks/%69nfy']],
    ['/stocks/M%26M', ['/stocks/M&M', '/stocks/m%26m', '/stocks/%4D%26M']],
    ['/funds/122639-parag-parikh-flexi-cap', ['/funds/122639', '/funds/122639-', '/funds/122639-anything', '/funds/122639-Parag-Parikh-Flexi-Cap', '/funds/122639-parag-parikh-flexi%2Dcap', '/funds/122639-%E0%A4%A']],
    ['/funds/5', ['/funds/5-x']],
    ['/etfs/SBIGOLD', ['/etfs/sbigold', '/etfs/SETFGOLD', '/etfs/setfgold']],
    ['/themes/railways', ['/themes/Railways']],
    ['/learn/pe-ratio', ['/learn/PE-Ratio']],
    ['/course/buying', ['/course/Buying']],
    ['/course/hi/buying', ['/course/hi/BUYING']],
  ];
  for (const [one, others] of ways) {
    for (const picture of ['', '/opengraph-image', '/opengraph-image-1abc']) {
      assert.equal(settle(one + picture, LISTED), null, one + picture);
      for (const o of others) assert.deepEqual(settle(o + picture, LISTED), { go: one + picture }, o + picture);
    }
  }
});

test('a page that doesn’t exist has one address too, however it is asked for', () => {
  const same = (area: string, asked: string[]) => { assert.equal(settle(`/${area}/${asked[0]}`, LISTED), null); for (const a of asked.slice(1)) assert.deepEqual(settle(`/${area}/${a}`, LISTED), { none: `/${area}/${asked[0]}` }, a); };
  same('stocks', ['-', 'NOSUCH', 'nosuch', 'A-B_C']);
  same('stocks', ['~', '%', '%E0%A4%A', 'A'.repeat(21), 'INFY.rsc', 'a%2Fb']);
  same('funds', ['9999999', '7', '7-anything']);
  same('funds', ['0', 'abc', '122639x', '12345678']);
  same('etfs', ['-', 'INFY', 'nosuch']);
  same('etfs', ['~', 'A%20B', 'A'.repeat(21)]);
  same('themes', ['none', 'nosuch', 'NoSuch']);
  same('themes', ['0', '%3Cscript%3E']);
  same('learn', ['none', 'toString', 'pe', '%']);
  same('course', ['none', 'nosuch']);
  same('course', ['0', 'No%20such']);
  same('course/hi', ['none', 'nosuch']);
  assert.deepEqual(settle('/stocks/NOSUCH/opengraph-image', LISTED), { none: '/stocks/-/opengraph-image' });
});

test('while the lists aren’t known nothing is said to be missing, and a fund is still drawn once', () => {
  const unknown = { lessons: LISTED.lessons };
  for (const p of ['/stocks/NEWONE', '/funds/7', '/etfs/NEWONE', '/themes/newone']) assert.equal(settle(p, unknown), null, p);
  assert.deepEqual(settle('/stocks/newone', unknown), { go: '/stocks/NEWONE' });
  assert.deepEqual(settle('/funds/7-anything', unknown), { draw: '/funds/7' });
  assert.deepEqual(settle('/funds/7-anything/opengraph-image', unknown), { draw: '/funds/7/opengraph-image' });
});

test('the lists themselves, the sitemaps and the course’s own pages are left alone', () => {
  for (const p of ['/stocks', '/funds', '/etfs', '/etfs/sitemap.xml', '/themes', '/course', '/course/hi', '/course/recall', '/stocks/sitemap.xml', '/funds/sitemap.xml', '/themes/sitemap.xml', '/learn', '/screener', '/stocks/INFY/more/of/it', '/'])
    assert.equal(settle(p, LISTED), null, p);
});
