// What somebody with a cheap phone on mobile data waits for: when they can read the page, when a tap is answered, what makes the page
// stand still, and how much it jumps. page-speed.mjs counts what a page downloads; this one is about the waiting.
// It needs a running site, an API and an installed Chrome, and no packages:
//   npx next build && npx next start --port 3009 --hostname 127.0.0.1
//   node scripts/slow-phone.mjs --site=http://127.0.0.1:3009                                     about two minutes
//   node scripts/slow-phone.mjs --site=http://127.0.0.1:3009 --against=http://127.0.0.1:3010     the same pages of an older build beside it
// [--runs=3] [--cpu=6] [--page=funds,goals] [--jobs=3] [--out=file.json] [--moves: what moved] [--shots=folder: the first screen over time]
// Phone: 375 × 812, processor 6 times slower. Line: 1.6 Mbit/s, 150 ms before each answer. A new visitor, nothing kept from before.
// Each number is the middle one of the runs, in milliseconds from the tap on a link:
//   words     the page's own title is there, or the first line of a lesson
//   screen    the first screen has no grey placeholder left
//   answers   the page's first control works: a tap sooner than this does nothing
//   tap       how long a tap on it takes, from the finger to the changed picture, once the page is quiet
//   longest   the longest time the page stood still      blocked   all such time over 50 ms a piece
//   shift     how much moved without being asked (Google calls 0.1 good and 0.25 poor)
// Compare two builds only side by side (--against): on a busy computer the same build differs from hour to hour.
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { launch, sleep } from './browser.mjs';

const args = Object.fromEntries(process.argv.slice(2).map(a => a.replace(/^--/, '').split('=')).map(([k, v]) => [k, v ?? true]));
const SITES = { ...(args.against ? { before: args.against } : {}), now: args.site ?? 'http://127.0.0.1:3009' };
const RUNS = Number(args.runs ?? 3), CPU = Number(args.cpu ?? 6), JOBS = Number(args.jobs ?? 3);
const LINE = { latency: 150, downloadThroughput: 1.6e6 / 8, uploadThroughput: 750e3 / 8 };

// Made-up people with something saved, in the shapes of lib/holdings.ts and lib/paperBook.ts.
const SHARES = [['INFY', 12, 1120], ['ITC', 60, 310], ['HDFCBANK', 20, 810], ['TCS', 5, 2650], ['RELIANCE', 15, 1180], ['LT', 4, 4010], ['SBIN', 12, 1015], ['SUNPHARMA', 8, 2080]];
const FUNDS = [[122639, 'Parag Parikh Flexi Cap Fund', 40000, 520], [120716, 'UTI Nifty 50 Index Fund', 30000, 190]];
const OWNS = { version: 1, cash: 25000, nextId: 11, holdings: [
  ...SHARES.map(([symbol, qty, avg], i) => ({ id: i + 1, kind: 'stock', symbol, qty, avg })),
  ...FUNDS.map(([code, name, invested, units], i) => ({ id: 9 + i, kind: 'fund', code, name, invested, units, value: null }))] };
const day = '2026-11-02T05:00:00.000Z';
const PRACTICE = { version: 1, startedAt: day, startCash: 100000, cash: 21000, nextId: 9,
  positions: SHARES.slice(0, 6).map(([symbol, , avg]) => ({ symbol, name: symbol, sector: null, qty: Math.floor(10000 / avg), avgCost: avg, buyCharges: 12, stopPct: null, openedAt: '2026-11-02' })),
  trades: SHARES.slice(0, 6).map(([symbol, , avg], i) => ({ id: i + 1, at: day, symbol, side: 'BUY', qty: Math.floor(10000 / avg), price: avg, charges: 12, reason: 'order', pnl: null })),
  funds: [{ code: 120716, name: 'UTI Nifty 50 Index Fund', category: 'Index fund', units: 62, cost: 9999.5, buyCharges: 0.5, nav: 161, navDate: '2026-11-02', openedAt: '2026-11-02' }],
  fundTrades: [{ id: 7, at: day, code: 120716, name: 'UTI Nifty 50 Index Fund', side: 'BUY', units: 62, nav: 161, navDate: '2026-11-02', amount: 10000, charges: 0.5, pnl: null }] };

/** Each page, what is saved, and the control somebody would tap first: a selector inside <main>, and the words on it where the selector isn't enough. */
const PAGES = {
  home: { url: '/dashboard' },
  company: { url: '/stocks/INFY', tap: '[role="tab"]:not([aria-selected="true"])' },
  fund: { url: '/funds/122639' },
  funds: { url: '/funds' },
  screener: { url: '/screener' },
  invest: { url: '/invest' },
  'first order': { url: '/first-order' },
  goals: { url: '/goals' },
  'what I own': { url: '/checkup', seed: { 'stocksense.holdings': JSON.stringify(OWNS) } },
  practice: { url: '/paper-trading', seed: { 'stocksense.paper': JSON.stringify(PRACTICE) } },
  'a tip': { url: '/tip-check' },
  lesson: { url: '/course/buying' },
};

/** Runs in the page before its own scripts. */
function watch() {
  const m = window.__m = { words: 0, screen: 0, answers: 0, cls: 0, longest: 0, blocked: 0, lcp: 0, moved: [], tasks: [], taps: [] };
  const see = (type, fn, more = {}) => new PerformanceObserver(l => l.getEntries().forEach(fn)).observe({ type, buffered: true, ...more });
  const nameOf = n => { const e = n?.nodeType === 1 ? n : n?.parentElement; return e ? `${e.tagName.toLowerCase()}.${String(e.className?.baseVal ?? e.className).slice(0, 40)} “${(e.textContent ?? '').trim().slice(0, 30)}”` : 'gone'; };
  see('layout-shift', e => { if (e.hadRecentInput) return; m.cls += e.value; m.moved.push({ at: Math.round(e.startTime), by: +e.value.toFixed(3), what: e.sources.slice(0, 3).map(s => `${nameOf(s.node)} ${Math.round(s.previousRect.y)}→${Math.round(s.currentRect.y)} (${Math.round(s.previousRect.height)}→${Math.round(s.currentRect.height)})`) }); });
  see('longtask', e => { m.longest = Math.max(m.longest, e.duration); m.blocked += Math.max(0, e.duration - 50); m.tasks.push([Math.round(e.startTime), Math.round(e.duration)]); });
  see('largest-contentful-paint', e => { m.lcp = e.startTime; });
  see('event', e => { if (e.interactionId) m.taps.push(e.duration); }, { durationThreshold: 16 });
  const onScreen = e => { const r = e.getBoundingClientRect(); return r.height > 0 && r.width > 0 && r.top < innerHeight && r.bottom > 0; };
  window.__control = () => [...document.querySelectorAll(window.__tap ?? 'main button, main input, main select, main textarea, main summary')].filter(e => e.closest('main')).find(e => !e.disabled && e.getBoundingClientRect().height > 0);
  const look = () => {
    const now = performance.now(), main = document.querySelector('main');
    if (main) {
      if (!m.words && [...main.querySelectorAll('h1')].some(h => onScreen(h) && h.textContent.trim())) m.words = now;
      // A placeholder can come back, when one part gives way to another that waits too: the last time counts.
      const waits = [...main.querySelectorAll('.nx-skel, [aria-busy="true"]')].some(onScreen);
      if (waits || !m.words) m.screen = 0; else if (!m.screen) m.screen = now;
      if (!m.answers) { const c = window.__control(); if (c && Object.keys(c).some(k => k.startsWith('__reactProps$'))) m.answers = now; }
    }
    if (now < 60_000) requestAnimationFrame(look);
  };
  requestAnimationFrame(look);
}

const middle = list => list.toSorted((a, b) => a - b)[Math.floor(list.length / 2)];
const KINDS = { Document: 'html', Script: 'js', Stylesheet: 'css', Font: 'font', Image: 'img' };

async function visit(site, name, run, which) {
  const { url, seed = {}, tap } = PAGES[name];
  const tab = await browser.open({ width: 375, height: 812, slow: CPU, net: LINE, seed, before: `${tap ? `window.__tap=${JSON.stringify(tap)};` : ''}(${watch})();`, workers: true });
  try {
    if (args.shots && !run) await film(tab, `${name}-${which}`.replaceAll(' ', '-'));
    const settled = await tab.goto(site + url, 60_000);
    await sleep(3500); // parts that come once the page has settled are on the same bill, and can move it too
    await tab.settle(20_000);
    const m = await tab.run(() => ({ ...window.__m, fcp: performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? 0, nodes: document.querySelectorAll('*').length }));
    const kinds = {};
    for (const l of tab.loads) { const k = l.url.includes('_rsc=') ? 'ahead' : KINDS[l.type] ?? 'data'; kinds[k] = (kinds[k] ?? 0) + l.bytes; }
    const spot = await tab.run(async () => {
      const c = window.__control();
      if (!c) return null;
      c.scrollIntoView({ block: 'center', behavior: 'instant' });
      await new Promise(r => setTimeout(r, 300));
      const r = c.getBoundingClientRect();
      window.__m.taps = [];
      return { x: r.x + r.width / 2, y: r.y + Math.min(r.height / 2, 24), what: (c.innerText || c.getAttribute('aria-label') || c.name || c.id || c.tagName).slice(0, 40) };
    });
    let took = 0;
    if (spot) {
      await tab.cdp('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: spot.x, y: spot.y }] });
      await tab.cdp('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await sleep(1500);
      took = await tab.run(() => Math.max(0, ...window.__m.taps));
    }
    return { paint: m.fcp, words: Math.max(m.words, m.fcp), screen: Math.max(m.screen, m.fcp), answers: m.answers, tap: took, longest: m.longest, blocked: m.blocked, shift: m.cls, lcp: m.lcp, nodes: m.nodes, kB: tab.loads.reduce((n, l) => n + l.bytes, 0) / 1000, requests: tab.loads.length, kinds, moved: m.moved, tasks: m.tasks, on: spot?.what, settled };
  } finally { await tab.close(); }
}

/** Saves what the phone shows, each time it changes, to look at afterwards. */
async function film(tab, name) {
  mkdirSync(args.shots, { recursive: true });
  const from = Date.now();
  (async () => {
    for (let n = 0; n < 14; n++) {
      await sleep(400);
      const at = Date.now() - from, { data } = await tab.cdp('Page.captureScreenshot', { format: 'jpeg', quality: 40 }).catch(() => ({}));
      if (!data) return;
      writeFileSync(path.join(args.shots, `${name}-${String(at).padStart(5, '0')}.jpg`), Buffer.from(data, 'base64'));
    }
  })();
}

const chosen = Object.keys(PAGES).filter(p => !args.page || args.page.split(',').includes(p));
if (!chosen.length) { console.error(`No such page. There are: ${Object.keys(PAGES).join(', ')}`); process.exit(1); }
const browser = await launch(), got = new Map(chosen.flatMap(p => Object.keys(SITES).map(s => [`${p} ${s}`, []])));
try {
  // The first visit makes the server draw what it draws on demand; it would count against whichever page came first.
  for (const site of Object.values(SITES)) for (const p of chosen) { const r = await fetch(site + PAGES[p].url); if (!r.ok) throw new Error(`${site}${PAGES[p].url} answered ${r.status}`); await r.text(); }
  // One page's two builds run at the same moment, so that a busy computer slows both.
  const queue = Array.from({ length: RUNS }, (_, run) => chosen.map(p => [p, run])).flat();
  await Promise.all(Array.from({ length: JOBS }, async () => {
    for (let job; (job = queue.shift());) await Promise.all(Object.entries(SITES).map(async ([s, site]) => got.get(`${job[0]} ${s}`).push(await visit(site, job[0], job[1], s))));
  }));
} finally { await browser.close(); }

const all = {}, rows = {};
for (const [name, list] of got) {
  const r = all[name] = Object.fromEntries(Object.entries(list[0]).map(([k, v]) => [k, typeof v === 'number' ? middle(list.map(x => x[k])) : v]));
  const label = args.against ? name : name.replace(/ now$/, '');
  rows[label] = { ...Object.fromEntries(['paint', 'words', 'screen', 'answers', 'tap', 'longest', 'blocked'].map(k => [k, Math.round(r[k])])), shift: +r.shift.toFixed(3), kB: Math.round(r.kB), requests: r.requests, nodes: r.nodes, ...(list.every(x => x.settled) ? {} : { settled: 'no' }) };
}
console.log(`Milliseconds, the middle of ${RUNS} visits; processor ${CPU} times slower, 1.6 Mbit/s, 150 ms`);
console.table(rows);
if (args.moves) for (const [name, list] of got) for (const s of list.at(-1).moved.filter(x => x.by >= 0.005)) console.log(`${name}: ${s.by} at ${s.at} ms\n    ${s.what.join('\n    ')}`);
if (args.out) writeFileSync(args.out, JSON.stringify(all, null, 1));
