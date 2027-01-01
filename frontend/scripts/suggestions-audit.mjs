// Every company and fund the site suggests, over a wide grid of people: the facts behind docs/suggestions-audit-2027-01.md.
// It asks the real rules (lib/) for the plan and the real API for who passes, and writes down who was shown, how often and with how much.
//   node --no-warnings scripts/suggestions-audit.mjs --api http://127.0.0.1:8000 --out shown.json   [--save answers.json | --answers answers.json]
// --save keeps the API's answers and --answers reads them instead of asking, so that two versions of the rules can be held against the same evening.
import { readFileSync, writeFileSync } from 'node:fs';
import { FUND_QUERIES, overMinimum, picksFor } from '../lib/funds.ts';
import { groupOf } from '../lib/groups.ts';
import { inCompanies, KINDS, SPLIT_RULES } from '../lib/goals.ts';
import { apportion, basket, choose, goalMoney, horizonFor, splitMoney, STOCKS, stockRhythm } from '../lib/invest.ts';
import { lookCloser } from '../lib/matches.ts';
import { charges } from '../lib/paperBook.ts';
import { rulesOn, TEXT_DAY } from '../lib/rules.ts';
import { reviewPlan } from '../lib/practicePlan.ts';
import { HORIZONS, LENDERS, MIN_POSITION, pick, queries, RISKS, RULES, sizing } from '../lib/profile.ts';

const arg = (name, or) => { const i = process.argv.indexOf(`--${name}`); return i < 0 ? or : process.argv[i + 1]; };
const API = arg('api', 'http://127.0.0.1:8000'), answers = arg('answers') ? JSON.parse(readFileSync(arg('answers'), 'utf8')) : {};
const get = async path => {
  if (!(path in answers)) {
    if (arg('answers')) throw new Error(`Not among the answers: ${path}`);
    const r = await fetch(API + path);
    if (!r.ok) throw new Error(`${r.status} for ${path}`);
    answers[path] = await r.json();
  }
  return answers[path];
};
const qs = q => `?${Object.entries(q).filter(([, v]) => v !== undefined && v !== '').map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&')}`;

const AMOUNTS = {
  monthly: [100, 200, 300, 500, 700, 1_000, 1_500, 2_000, 3_000, 5_000, 7_500, 10_000, 15_000, 20_000, 25_000, 35_000, 50_000, 75_000, 1_00_000, 2_00_000, 5_00_000, 10_00_000, 25_00_000, 50_00_000],
  once: [100, 500, 1_000, 2_000, 5_000, 10_000, 15_000, 20_000, 30_000, 50_000, 75_000, 1_00_000, 1_50_000, 2_00_000, 3_00_000, 5_00_000, 7_50_000, 10_00_000, 15_00_000, 20_00_000, 25_00_000, 35_00_000, 50_00_000],
};
const YEARS = Array.from({ length: 30 }, (_, i) => i + 1);
const GOALS = [null, ...KINDS.map(k => k.id)];
const GAPS = [0, 30_000, 3_00_000]; // what the emergency fund lacks; a goal's money never asks

// ── what the API says, once ──
const SECTORS = (await get('/sectors')).map(s => s.code);
const PEOPLE = RISKS.flatMap(risk => [[], ...SECTORS.map(s => [s])].map(sectors => ({ risk, sectors })));
const pages = new Map();
for (const { risk, sectors } of PEOPLE) {
  const p = { version: 1, capital: 1_00_000, horizon: '5y', risk, sectors };
  pages.set(`${risk}|${sectors}`, await Promise.all(queries(p).map(q => get(`/stocks${qs(q)}`))));
}
const funds = {};
for (const [kind, q] of Object.entries(FUND_QUERIES)) funds[kind] = (await get(`/mf/funds${qs({ category: q.category, tracks: q.tracks, sort: 'return_3y', order: 'desc', limit: 200 })}`)).funds;
const themes = [];
for (const t of (await get('/themes')).themes) themes.push(await get(`/themes/${t.id}`));

// ── who is shown ──
const companies = {}, shownFunds = {}, lists = {}, faults = {};
const fault = (what, where) => { const f = (faults[what] ??= { times: 0, first: where }); f.times++; };
const fee = v => charges('BUY', v, TEXT_DAY).total, stamp = v => Math.round(v * rulesOn(TEXT_DAY).stampFund * 100) / 100;
const tools = { apportion, basket, fee, stamp };
const cells = { plans: 0, withCompanies: 0, profiles: 0 };

function seeCompany(m, where, each, shares) {
  const s = m.stock, c = (companies[s.symbol] ??= {
    name: s.name, sector: s.sector, cap: s.market_cap, price: s.price, pe: s.pe, score: s.score, high: s.week52_high, low: s.week52_low, de: s.de, roe: s.roe, margin: s.margin, cagr: s.cagr, updated: s.updated_at, pe_from: s.pe_from, pe_to: s.pe_to,
    times: 0, plans: 0, profiles: 0, least: Infinity, most: 0, none: 0, risks: {}, reasons: m.reasons, idea: s.idea, closer: lookCloser(s, LENDERS.has(s.sector), each),
  });
  c.times++; c[where.in]++; c.risks[where.risk] = (c.risks[where.risk] ?? 0) + 1;
  c.least = Math.min(c.least, each); c.most = Math.max(c.most, each);
  if (shares < 1 && each >= MIN_POSITION) { c.none++; fault('a company is listed whose one share costs more than its part', `${s.symbol} at ₹${s.price}, part ₹${each}: ${where.says}`); }
  if (!m.reasons.length) fault('a company is listed without a reason of its own', `${s.symbol}: ${where.says}`);
}

const memo = new Map(); // the same companies come back for the same risk, sectors, number of them and money for each
function companiesFor(capital, years, risk, sectors, atLeast = 0) {
  const p = { version: 1, capital, horizon: horizonFor(years), risk, sectors }, { holdings, perStock } = sizing(p), key = `${risk}|${sectors}|${Math.max(holdings, atLeast)}|${perStock}`;
  if (!memo.has(key)) memo.set(key, pick(pages.get(`${risk}|${sectors}`).flatMap(x => x.results), p, Math.max(holdings, atLeast), { groupOf, affordable: true }));
  return { holdings, perStock, matches: memo.get(key).map(m => ({ ...m, shares: m.stock.price ? Math.floor(perStock / m.stock.price) : 0 })) };
}

function onePlan(money, says, sectors = []) {
  cells.plans++;
  const { slices } = splitMoney(money, SPLIT_RULES), { mode, risk, years } = money;
  if (slices.reduce((a, s) => a + s.amount, 0) !== money.amount) fault('the parts do not add up to the amount', says);
  const found = {};
  for (const s of slices) {
    if (s.kind === STOCKS) {
      cells.withCompanies++;
      const rhythm = mode === 'monthly' ? stockRhythm(s.amount) : null;
      const r = companiesFor(rhythm ? rhythm.perBuy * RULES[risk].holdings : s.amount, years, risk, sectors);
      lists[`${risk}|${sectors}|${r.holdings}|${r.perStock}`] = r.matches.map(m => m.stock.symbol);
      for (const m of r.matches) seeCompany(m, { in: 'plans', risk, says }, r.perStock, m.shares);
      if (r.matches.length < r.holdings) fault('fewer companies pass than the money is shared between', `${r.matches.length} of ${r.holdings}: ${says}`);
      found[s.kind] = { companies: r.matches.map(({ stock: c }) => ({ symbol: c.symbol, name: c.name, sector: c.sector, price: c.price })), holdings: r.holdings, every: rhythm?.every };
      continue;
    }
    const { picks } = picksFor(funds[s.kind], FUND_QUERIES[s.kind], s.amount), c = choose(picks, s.amount);
    if (!c) { fault(`no fund passes: ${s.kind}`, says); found[s.kind] = 'none'; continue; }
    if (c.belowMin) fault(`the fund asks for more than the part: ${s.kind}`, `₹${s.amount}, ${c.pick.fund.name} asks for ₹${overMinimum(c.pick.fund, s.amount)}: ${says}`);
    found[s.kind] = { code: c.pick.fund.code, name: c.pick.fund.name, category: c.pick.fund.category, nav: c.pick.fund.nav, navDate: c.pick.fund.nav_date, min: c.pick.fund.min_investment };
    picks.forEach(p => {
      const f = (shownFunds[`${s.kind}|${p.fund.code}`] ??= { code: p.fund.code, name: p.fund.name, amc: p.fund.amc, kind: s.kind, min: p.fund.min_investment, age: p.fund.age_years, first: 0, listed: 0, least: Infinity, most: 0, reason: p.reason });
      f.listed++;
      if (p === c.pick) { f.first++; f.least = Math.min(f.least, s.amount); f.most = Math.max(f.most, s.amount); }
    });
  }
  const r = reviewPlan(slices, found, tools);
  if (Math.round(r.total * 100) !== money.amount * 100) fault('the practice orders do not add up to the amount', `${r.total}: ${says}`);
  const houses = slices.filter(s => found[s.kind]?.code).map(s => shownFunds[`${s.kind}|${found[s.kind].code}`].amc);
  if (houses.length > 2 && new Set(houses).size === 1) fault('every fund of the plan is from one fund house', `${houses[0]}: ${says}`);
}

for (const mode of ['monthly', 'once']) for (const amount of AMOUNTS[mode]) for (const years of YEARS) for (const risk of RISKS) {
  for (const kind of GOALS) {
    const says = `₹${amount} ${mode}, ${years} years, ${risk}, ${kind ?? 'no goal'}`;
    if (kind) onePlan(mode === 'monthly' ? goalMoney({ years, saved: 0, kind }, amount, risk) : goalMoney({ years, saved: amount, kind }, 0, risk), says);
    else for (const emergencyGap of GAPS) onePlan({ amount, mode, years, risk, emergencyGap }, `${says}, emergency fund lacks ₹${emergencyGap}`);
  }
  for (const s of SECTORS) onePlan({ amount, mode, years, risk, emergencyGap: 0 }, `₹${amount} ${mode}, ${years} years, ${risk}, only ${s}`, [s]);
}
// "Fits my profile": at least eight companies, sized by the plan's part for them. Without a part it gives no share counts, so there is nothing to hold against the amount.
for (const capital of AMOUNTS.once) for (const { id } of HORIZONS) for (const { risk, sectors } of PEOPLE) {
  cells.profiles++;
  const says = `Fits my profile: ₹${capital}, ${id}, ${risk}, ${sectors[0] ?? 'any sector'}`, years = { '3m': 0.2, '1y': 1, '3y': 3, '5y': 7 }[id], part = inCompanies(capital, years, risk, false).rupees;
  if (!part) { cells.profilesUnsized = (cells.profilesUnsized ?? 0) + 1; continue; }
  const r = companiesFor(part, years, risk, sectors, 8);
  lists[`fits ${risk}|${sectors}|${Math.max(r.holdings, 8)}|${r.perStock}`] = r.matches.map(m => m.stock.symbol);
  for (const m of r.matches) seeCompany(m, { in: 'profiles', risk, says }, r.perStock, m.shares);
}
// Someone who owns the first three already gets others in their place.
const owners = {};
for (const risk of RISKS) {
  const p = { version: 1, capital: 2_00_000, horizon: '5y', risk, sectors: [] }, all = pages.get(`${risk}|`).flatMap(x => x.results), names = o => pick(all, p, 8, { groupOf, affordable: true, ...o }).map(m => m.stock.symbol);
  const before = names({}), owned = new Set(before.slice(0, 3)), after = names({ owned });
  owners[risk] = { before, after };
  if (after.some(s => owned.has(s))) fault('a company they own already is suggested again', risk);
}
const inThemes = Object.fromEntries(themes.map(t => [t.id, t.members.map(c => c.stock.symbol)]));

/** Who passes each risk's rules at all, whatever the page shows of them. */
const passing = Object.fromEntries(PEOPLE.map(({ risk, sectors }) => [`${risk}|${sectors}`, pick(pages.get(`${risk}|${sectors}`).flatMap(x => x.results), { version: 1, capital: 1e7, horizon: '5y', risk, sectors }, 1e4, { groupOf }).map(m => m.stock.symbol)]));
const totals = Object.fromEntries(PEOPLE.map(({ risk, sectors }) => [`${risk}|${sectors}`, pages.get(`${risk}|${sectors}`).map(x => [x.results.length, x.total])]));

if (arg('save')) writeFileSync(arg('save'), JSON.stringify(answers));
const out = { cells, companies, funds: shownFunds, lists, passing, totals, owners, themes: inThemes, faults };
if (arg('out')) writeFileSync(arg('out'), JSON.stringify(out, null, 1));
console.log(`${cells.plans} plans (${cells.withCompanies} with companies) and ${cells.profiles} profiles: ${Object.keys(companies).length} companies, ${new Set(Object.values(shownFunds).map(f => f.code)).size} funds, ${new Set(Object.values(lists).map(l => l.join())).size} different lists of companies`);
for (const [what, f] of Object.entries(faults)) console.log(`  ${f.times} × ${what}. First: ${f.first}`);
