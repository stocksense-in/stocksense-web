// node --test lib/addresses.test.ts
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { fundFromPath, fundHref, fundsAddress, fundSlug, lessonFromPath, lessonHref, lessonPartHref, METRIC_SLUGS, metricFromPath, metricHref, movedTo, RECALL_HREF } from './addresses.ts';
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
