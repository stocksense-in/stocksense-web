// What a page costs a cheap phone on a weak connection: how much it downloads, in how many requests, and how long it takes.
// It needs a running site and an installed Chrome, and no packages:
//   npx next build && npx next start --port 3009 --hostname 127.0.0.1
//   node scripts/page-speed.mjs http://127.0.0.1:3009 --quick     sizes and counts only, one visit to each page: under a minute
//   node scripts/page-speed.mjs http://127.0.0.1:3009             times too: five visits, 4 times slower processor, slow 4G
// [--runs=5] [--cpu=6] [--page=/dashboard] [--out=file.json] [--list: every file of each page]
// Each number is the middle one of the visits. Sizes hardly move between runs; times do on a busy computer, so trust sizes first.
// `full` is when the last grey placeholder gave way to its figures; the largest paint is often the first card's text, long before.
// The site it measures sends gzip over HTTP/1.1. The real one sends Brotli over HTTP/2, which is about a tenth smaller.
import { writeFileSync } from 'node:fs';
import { launch, sleep } from './browser.mjs';

const args = Object.fromEntries(process.argv.slice(2).filter(a => a.startsWith('--')).map(a => a.slice(2).split('=')).map(([k, v]) => [k, v ?? true]));
const site = process.argv.slice(2).find(a => a.startsWith('http')) ?? 'http://127.0.0.1:3000';
const quick = !!args.quick, RUNS = Number(args.runs ?? (quick ? 1 : 5)), CPU = Number(args.cpu ?? 4);
/** What Chrome's own tools call slow 4G: 1.4 Mbit/s, and over half a second before each answer begins. */
const SLOW_4G = { latency: 562.5, downloadThroughput: 1.6e6 / 8 * 0.9, uploadThroughput: 750e3 / 8 * 0.9 };

const PAGES = {
  landing: '/', home: '/dashboard', lesson: '/course/buying', stock: '/stocks/INFY', fund: '/funds/122639', plan: '/invest',
  themes: '/themes', theme: '/themes/defence', screener: '/screener', spot: '/spot-the-trouble', metric: '/learn/return-on-equity', practice: '/paper-trading',
  etfs: '/etfs', etf: '/etfs/NIFTYBEES',
};
const pages = Object.entries(PAGES).filter(([, url]) => !args.page || url === args.page);

/** Runs in the page before its own scripts. */
const WATCH = `window.__m={cls:0,long:0,longest:0,lcp:0,full:0};
window.__asked=new Set();{const f=window.fetch;window.fetch=function(u){__asked.add(new URL(u?.url??u,location.href).href);return f.apply(this,arguments)}}
new PerformanceObserver(l=>{for(const e of l.getEntries())if(!e.hadRecentInput)__m.cls+=e.value}).observe({type:'layout-shift',buffered:true});
new PerformanceObserver(l=>{for(const e of l.getEntries()){__m.long+=Math.max(0,e.duration-50);__m.longest=Math.max(__m.longest,e.duration)}}).observe({type:'longtask',buffered:true});
addEventListener('DOMContentLoaded',()=>{const look=()=>{if(document.querySelector('main .nx-skel, main [aria-busy="true"]'))__m.waiting=true;else if(__m.waiting!==false){__m.waiting=false;__m.full=performance.now()}};look();new MutationObserver(look).observe(document.body,{childList:true,subtree:true})});
new PerformanceObserver(l=>{for(const e of l.getEntries()){__m.lcp=e.startTime;__m.what=(e.element?.tagName??'')+'.'+(e.element?.className??'')}}).observe({type:'largest-contentful-paint',buffered:true});`;

const KINDS = { Document: 'html', Script: 'js', Stylesheet: 'css', Font: 'font', Image: 'img' };
/** Next asks ahead for the pages that links lead to; those come after this page and are counted apart. */
const kindOf = l => (l.url.includes('_rsc=') ? 'ahead' : KINDS[l.type] ?? (/Fetch|XHR/.test(l.type) || !l.url.startsWith(site) ? 'data' : 'other'));
/** Answers that came over the line more than once: lib/ahead.ts asked in one way, and the page in another. */
const twice = loads => [...new Set(loads.filter((l, i) => l.kind === 'data' && l.bytes && loads.findIndex(o => o.url === l.url && o.bytes) < i).map(l => l.url))];

async function visit(url) {
  const tab = await browser.open({ width: 375, height: 812, slow: quick ? 1 : CPU, net: quick ? null : SLOW_4G, before: WATCH, workers: true });
  try {
    const settled = await tab.goto(site + url, 60_000);
    await sleep(quick ? 2600 : 4000); // what is fetched once the page has settled counts too: it is on the same bill
    await tab.settle(20_000);
    const m = await tab.run(() => ({ ...window.__m, fcp: performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? 0, nodes: document.querySelectorAll('*').length,
      unused: [...document.querySelectorAll('link[rel=preload][as=fetch]')].map(l => l.href).filter(u => !window.__asked.has(u)) }));
    const out = { requests: tab.loads.length, bytes: 0, size: 0, fcp: Math.round(m.fcp), lcp: Math.round(m.lcp), full: Math.round(m.full), cls: +m.cls.toFixed(3), blocked: Math.round(m.long), longest: Math.round(m.longest), nodes: m.nodes, what: m.what, unused: m.unused, settled };
    // The offline lessons' worker fetches by itself, after the page has loaded: on the bill, but not in the page's way.
    out.worker = tab.background.reduce((n, l) => n + l.bytes, 0); out.workerRequests = tab.background.length;
    for (const k of ['html', 'js', 'css', 'font', 'img', 'data', 'ahead', 'other']) out[k] = out[`${k}Size`] = 0;
    for (const l of tab.loads) { const k = kindOf(l); out[k] += l.bytes; out[`${k}Size`] += l.size; out.bytes += l.bytes; out.size += l.size; }
    out.loads = tab.loads.map(l => ({ ...l, kind: kindOf(l), url: l.url.replace(site, ''), from: +(l.from - tab.loads[0].from).toFixed(2), to: +(l.to - tab.loads[0].from).toFixed(2) }));
    return out;
  } finally { await tab.close(); }
}

const middle = list => list.toSorted((a, b) => a - b)[Math.floor(list.length / 2)];
const kB = n => +(n / 1000).toFixed(1);

const browser = await launch(), results = {};
try {
  // The first visit makes the server draw what it draws on demand; it would count against whichever page came first.
  await Promise.all(pages.map(([, url]) => fetch(site + url).then(r => { if (!r.ok) throw new Error(`${url} answered ${r.status}`); return r.text(); })));
  const visits = Object.fromEntries(pages.map(([name]) => [name, []]));
  // Round after round, so that a busy moment on this computer doesn't fall on one page alone.
  for (let i = 0; i < RUNS; i++) for (const [name, url] of pages) visits[name].push(await visit(url));
  for (const [name, list] of Object.entries(visits)) {
    results[name] = Object.fromEntries(Object.keys(list[0]).map(k => [k, typeof list[0][k] === 'number' ? middle(list.map(v => v[k])) : list[0][k]]));
    results[name].settled = list.every(v => v.settled);
  }
} finally { await browser.close(); }

if (args.out) writeFileSync(args.out, JSON.stringify(results, null, 1));
if (args.list) for (const [name, r] of Object.entries(results)) {
  console.log(`\n${name}`);
  for (const l of r.loads) console.log(`  ${String(l.from).padStart(6)}s ${String(l.to).padStart(6)}s ${l.kind.padEnd(5)} ${String(kB(l.bytes)).padStart(7)} kB ${String(kB(l.size)).padStart(7)} kB  ${l.status} ${l.url.slice(0, 110)}`);
}
console.log('kB over the line (unpacked)');
console.table(Object.fromEntries(Object.entries(results).map(([name, r]) => [name, {
  ...Object.fromEntries(['html', 'js', 'css', 'font', 'img', 'data', 'ahead'].map(k => [k, `${kB(r[k])} (${Math.round(kB(r[`${k}Size`]))})`])), all: kB(r.bytes), requests: r.requests, worker: r.workerRequests ? `${kB(r.worker)} in ${r.workerRequests}` : '',
  ...(quick ? {} : { 'first paint': r.fcp, 'largest paint': r.lcp, full: r.full, shift: r.cls, blocked: r.blocked, longest: r.longest }), nodes: r.nodes, ...(r.settled ? {} : { settled: 'no' }),
}])));
const wasted = Object.entries(results).flatMap(([name, r]) => r.unused.map(url => `${name}: ${url}`));
if (wasted.length) { console.error(`Asked for ahead (lib/ahead.ts) and never used:\n  ${wasted.join('\n  ')}`); process.exitCode = 1; }
const again = Object.entries(results).flatMap(([name, r]) => twice(r.loads).map(url => `${name}: ${url}`));
if (again.length) { console.error(`Asked for twice:\n  ${again.join('\n  ')}`); process.exitCode = 1; }
