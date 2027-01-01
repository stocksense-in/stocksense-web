// Goes over every page of the new look and lists what falls short: phones, keyboard, screen readers, contrast, motion, console.
// It needs a running site and an installed Chrome, and no packages:
//   npx next build && npx next start --port 3009 --hostname 127.0.0.1
//   node scripts/ui-audit.mjs http://127.0.0.1:3009 [--only=look,keys,dialogs,motion,speed] [--page=/screener] [--part=1/4] [--out=file.json] [--shots=folder]
// Pages come from app/ (a new page is covered the day it is added); STATES adds the views behind an address's query, and
// lessons and metric pages come from lib/. `--part` takes every fourth view, to run parts side by side. `classic` in --only looks for blank pages in the classic look.
import { mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { lessonHref, METRIC_SLUGS, metricHref } from '../lib/addresses.ts';
import { COURSES, LESSONS } from '../lib/course.ts';
import { launch, sleep } from './browser.mjs';
import { face, focusNow, look, tabStops } from './ui-checks.mjs';

const args = Object.fromEntries(process.argv.slice(2).filter(a => a.startsWith('--')).map(a => /^--([^=]+)(?:=(.*))?$/s.exec(a)).map(([, k, v]) => [k, v ?? true]));
const site = process.argv.slice(2).find(a => a.startsWith('http')) ?? 'http://127.0.0.1:3000';
const only = args.only?.split(',') ?? ['look', 'keys', 'dialogs', 'motion', 'classic'];
const WIDTHS = [375, 768, 1440], AT_ONCE = Number(args.jobs ?? 4);

const app = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'app');
const PAGES = readdirSync(app, { recursive: true }).filter(f => path.basename(f) === 'page.tsx').map(f => `/${path.dirname(f).replaceAll('\\', '/').replace(/^\.$/, '')}`).filter(p => p !== '/ui-gallery' && !p.includes('[')).sort(); // [symbol] and the like are in STATES
const STATES = [
  ...COURSES.flatMap(c => c.lessons).map(l => lessonHref(l.id)), ...Object.keys(METRIC_SLUGS).map(metricHref), '/course/no-such', '/learn/no-such', '/themes/no-such', '/funds/999999',
  '/no-such-page', '/stocks/INFY', ...['checklist', 'financials', 'holders', 'dividends', 'events', 'calls', 'peers', 'news'].map(t => `/stocks/INFY?tab=${t}`), '/stocks/NOSUCHCO', '/stocks/M%26M',
  '/funds?kind=index', '/funds/148928', '/course/choosing-fund', '/themes/defence', '/compare?s=INFY,TCS,WIPRO', '/tip-check?s=INFY', '/screener?sector=IT&min_roe=15',
  '/etfs?kind=gold', '/etfs/NIFTYBEES', '/etfs/MONQ50', '/etfs/LICMFGOLD', '/etfs/LIQUIDBEES', '/etfs/HYBRIDETF', '/etfs/NO-SUCH', '/tip-check?s=MAFANG',
];
const day = '2026-06-02', at = `${day}T05:00:00.000Z`;
const longAgo = Object.fromEntries(LESSONS.map(l => [l.id, { on: day, step: 0, asked: [] }]));
/** Someone who has used the site for a while. */
const USED = {
  'stocksense.course': { version: 1, done: LESSONS.map(l => l.id), best: Object.fromEntries(LESSONS.map(l => [l.id, 3])), last: LESSONS.at(-1).id },
  'stocksense.recall': { version: 1, lessons: longAgo, round: null, later: null },
  'stocksense.watchlist': ['INFY', 'TCS', 'HDFCBANK'],
  'stocksense.profile': { version: 1, capital: 50000, horizon: '5y', risk: 'moderate', sectors: [] },
  'stocksense.screens': [{ name: 'Low debt and steady', query: 'max_de=0.5&min_roe=15' }],
  'stocksense.goals': { version: 1, nextId: 3, monthlyBudget: 20000, goals: [
    { id: 1, kind: 'house', name: 'Home down payment', target: 2000000, years: 7, saved: 100000 },
    { id: 2, kind: 'emergency', name: 'Emergency fund', target: 300000, years: 1, saved: 50000 }] },
  'stocksense.holdings': { version: 1, cash: 20000, nextId: 5, holdings: [
    { id: 1, kind: 'stock', symbol: 'INFY', qty: 20, avg: 1400, bought: day }, { id: 2, kind: 'stock', symbol: 'TCS', qty: 5, avg: 3300 }, { id: 3, kind: 'stock', symbol: 'HDFCBANK', qty: 10, avg: 900 },
    { id: 4, kind: 'fund', code: 148928, name: 'Mirae Asset NYSE FANG + ETF Fund of Fund', invested: 20000, units: 500, value: null }] },
  'stocksense.spot': { v: 1, now: { id: 'c2', picks: ['interest'], step: 'read' }, read: { c1: ['loss'] } },
  'stocksense.paper': { version: 1, startedAt: at, startCash: 100000, cash: 61000, nextId: 5,
    positions: [{ symbol: 'INFY', name: 'Infosys', sector: 'IT Services', qty: 10, avgCost: 1450, buyCharges: 18, stopPct: 8, openedAt: day }, { symbol: 'ITC', name: 'ITC', sector: 'FMCG', qty: 30, avgCost: 410, buyCharges: 14, stopPct: null, openedAt: day }],
    trades: [{ id: 1, at, symbol: 'INFY', side: 'BUY', qty: 10, price: 1450, charges: 18, reason: 'order', pnl: null }, { id: 2, at, symbol: 'ITC', side: 'BUY', qty: 30, price: 410, charges: 14, reason: 'order', pnl: null },
      { id: 3, at, symbol: 'TCS', side: 'BUY', qty: 3, price: 3500, charges: 14, reason: 'order', pnl: null }, { id: 4, at: '2026-08-03T05:00:00.000Z', symbol: 'TCS', side: 'SELL', qty: 3, price: 3300, charges: 30, reason: 'order', pnl: -644 }] },
};
const seed = Object.fromEntries(Object.entries(USED).map(([k, v]) => [k, JSON.stringify(v)]));
// Git Bash turns /ipo into C:/Program Files/Git/ipo before this script sees it.
const page = args.page?.replace(/^[A-Z]:\/.*?\/Git(?=\/)/i, '').replace(/^(?!\/)/, '/'), [part, parts] = (args.part ?? '1/1').split('/').map(Number);
const VIEWS = [...PAGES, ...STATES].map(url => ({ url, id: url }))
  .concat(['/dashboard', '/course', '/course/recall', '/course/buying', '/paper-trading', '/checkup', '/goals', '/goals?goal=1', '/what-changed', '/invest', '/premium', '/screener', '/profile', '/first-order', '/first-sip', '/first-sip?goal=1', '/sell', '/spot-the-trouble'].map(url => ({ url, id: `${url} (used)`, seed })))
  .concat([ // what shows only after something is pressed or typed: a button's words, or [a field, what to put in it]
    { url: '/tip-check', id: '/tip-check (message)', steps: ['Try it with a made-up message'] },
    { url: '/checkup', id: '/checkup (table read)', seed, steps: ['Add a holding', 'Whole list', ['dialog textarea', 'Infosys Ltd\t10\t1450.50\nITC\t90\t388.15\nTata\t5\t300'], 'Read what I pasted', 'Use these columns'] },
  ])
  .filter(v => !page || v.url === page || v.id === page)
  .filter((_, i) => i % parts === part - 1);
if (!VIEWS.length) throw new Error(`No view is called ${page}. They are in app/ and in STATES.`);

/** Opens a view, and presses and types what it takes to get there. */
async function visit(tab, view) {
  let ok = await tab.goto(site + view.url);
  for (const step of view.steps ?? []) {
    const done = await tab.run(step => {
      const seen = e => e.checkVisibility({ visibilityProperty: true });
      if (Array.isArray(step)) {
        const field = [...document.querySelectorAll(step[0])].find(seen);
        if (!field) return false;
        Object.getOwnPropertyDescriptor(Object.getPrototypeOf(field), 'value').set.call(field, step[1]);
        field.dispatchEvent(new Event('input', { bubbles: true }));
        return true;
      }
      const button = [...document.querySelectorAll('button:not(:disabled)')].filter(b => seen(b) && b.textContent.trim() === step).pop();
      button?.click();
      return !!button;
    }, step);
    if (!done) throw new Error(`${view.id}: nothing to press or fill for “${step}”`);
    await sleep(400);
    ok = await tab.settle();
  }
  return ok;
}

const faults = [], add = (view, width, theme, list) => { for (const f of list) faults.push({ page: view.id, width, theme, ...f }); };
const browser = await launch();

const NEED_NAME = new Set(['button', 'link', 'textbox', 'searchbox', 'combobox', 'checkbox', 'radio', 'switch', 'slider', 'spinbutton', 'tab', 'menuitem', 'option', 'image', 'img', 'dialog', 'tabpanel', 'table', 'radiogroup', 'tablist', 'listbox', 'DisclosureTriangle']);
/** Names as a screen reader gets them. */
async function names(tab) {
  const { nodes } = await tab.cdp('Accessibility.getFullAXTree');
  return nodes.filter(n => !n.ignored && NEED_NAME.has(n.role?.value) && !n.name?.value?.trim()).map(n => ({ kind: 'name', el: n.role.value, what: 'has no name' }));
}

async function lookAt(view, width) {
  const tab = await browser.open({ width, seed: view.seed });
  try {
    if (!await visit(tab, view)) add(view, width, 'light', [{ kind: 'loading', el: 'page', what: `still loading: ${[...tab.busy.values()].map(r => r.request.url).join(' ')}` }]);
    add(view, width, 'light', [...await tab.run(look), ...await names(tab)]);
    if (args.shots) await shot(tab, view, width, 'light');
    // The theme is one attribute. Transitions would be caught half way.
    await tab.run(() => { const s = document.createElement('style'); s.textContent = '*,*::before,*::after{transition:none!important}'; document.head.append(s); document.documentElement.dataset.theme = 'dark'; });
    await sleep(50);
    add(view, width, 'dark', await tab.run(look, ['contrast']));
    if (args.shots) await shot(tab, view, width, 'dark');
    // Off in a build until they are approved, so they answer 404 too: Hindi (lib/courseLang.ts) and the legal pages (lib/legal.ts).
    const missing = /no-?such|999999|^\/(?:course\/hi|privacy|disclaimer|terms)$/i.test(view.url);
    add(view, width, 'light', tab.console.filter(c => !(missing && c.includes('404'))).map(what => ({ kind: 'console', el: 'page', what })));
    add(view, width, 'light', tab.failed.map(what => ({ kind: 'blocked', el: 'page', what })));
    if (!missing && !/^\/(login|course|profile|)$/.test(view.url) && process.env.VERBOSE) console.log(view.id, tab.api.map(a => `${a.status} ${new URL(a.url).pathname}`).join(' '));
  } finally { await tab.close(); }
}

async function shot(tab, view, width, theme) {
  const height = Math.min(await tab.run(() => document.documentElement.scrollHeight), width < 768 ? 3000 : 2200);
  const { data } = await tab.cdp('Page.captureScreenshot', { format: 'jpeg', quality: 70, captureBeyondViewport: true, clip: { x: 0, y: 0, width, height, scale: 1 } });
  writeFileSync(path.join(args.shots, `${view.id.replace(/[^\w]+/g, '_')}-${width}-${theme}.jpg`), Buffer.from(data, 'base64'));
}

/** Presses Tab from the top of the page to its end. */
async function keys(view, width) {
  const tab = await browser.open({ width, seed: view.seed });
  try {
    await visit(tab, view);
    await tab.run(face);
    const stops = await tab.run(tabStops), list = [], reached = new Set();
    let still = 0, before;
    for (let i = 0; i < Math.min(stops + 20, 700); i++) {
      await tab.key('Tab');
      const now = await tab.run(focusNow);
      if (!now) break;
      still = before !== undefined && now.stop === before ? still + 1 : 0; before = now.stop;
      if (still > 2) { list.push({ kind: 'focus-trap', el: now.el, what: now.what }); break; }
      if (now.stop !== null && reached.has(now.stop) && still === 0) break;
      if (now.stop !== null) reached.add(now.stop);
      for (const m of now.marks) list.push({ kind: /ring/.test(m) ? 'focus-cut' : 'focus-unseen', el: now.el, what: `${m} “${now.what}”` });
    }
    if (reached.size < stops && stops < 680) {
      // A page may start with focus on its heading: what is above it comes round again after the end.
      const left = await tab.run(got => [...document.querySelectorAll('[data-stop]')].filter(e => !got.includes(e.dataset.stop) && +e.dataset.stop > Math.min(...got) && e.checkVisibility()).slice(0, 5).map(e => `${e.tagName.toLowerCase()}.${e.className} “${e.textContent.trim().slice(0, 40)}”`), [...reached]);
      for (const what of left) list.push({ kind: 'focus-missed', el: 'page', what });
    }
    add(view, width, 'light', list);
  } finally { await tab.close(); }
}

/** Presses every button once. Where a dialog opens: checks it, closes it with Escape and sees where focus went. */
async function dialogs(view, width) {
  const tab = await browser.open({ width, seed: view.seed });
  const LIST = '[...document.querySelectorAll("button:not(:disabled)")].filter(b => !b.closest(".nx-switchback, dialog") && b.checkVisibility({ visibilityProperty: true }))';
  try {
    await visit(tab, view);
    if (await tab.run(() => !!document.querySelector('dialog[open]'))) return; // the view is a dialog: the other checks look at it
    const count = await tab.run(`${LIST}.length`), list = [], opened = new Set(), tried = new Set();
    for (let i = 0; i < Math.min(count, 60); i++) {
      const label = await tab.run(`(() => { const b = ${LIST}[${i}]; if (!b) return null; b.focus(); window.__from = b; return (b.className + ' ' + (b.getAttribute('aria-label') || b.textContent)).trim().slice(0, 60); })()`);
      if (!label) break;
      const kind = label.replace(/[\d,.]+/g, '0');
      if (tried.has(kind)) continue;
      tried.add(kind);
      await tab.key('Enter');
      await sleep(350);
      const open = await tab.run(() => { const d = document.querySelector('dialog[open]'); return d ? { title: d.getAttribute('aria-label') || d.querySelector('h2')?.textContent || '', inside: d.contains(document.activeElement) } : null; });
      if (open && !opened.has(open.title)) {
        opened.add(open.title);
        await tab.settle(4000);
        if (!open.inside) list.push({ kind: 'dialog-focus', el: open.title, what: 'focus stayed outside' });
        const inDialog = (await tab.run(look)).concat(await names(tab)).map(f => ({ ...f, what: `${f.what} [in ${open.title}]` }));
        list.push(...inDialog);
        if (args.shots) await shot(tab, { id: `${view.id} dialog ${open.title}` }, width, 'light');
        await tab.run(() => { document.documentElement.dataset.theme = 'dark'; });
        await sleep(200);
        add(view, width, 'dark', (await tab.run(look, ['contrast'])).map(f => ({ ...f, what: `${f.what} [in ${open.title}]` })));
        await tab.run(() => { document.documentElement.dataset.theme = 'light'; });
        await tab.run(face); await tab.run(tabStops);
        const seen = new Set();
        for (let k = 0; k < 40; k++) {
          await tab.key('Tab');
          const now = await tab.run(focusNow);
          if (!now || (now.stop && seen.has(now.stop))) break;
          seen.add(now.stop);
          if (!await tab.run(() => !!document.activeElement.closest('dialog[open]'))) { list.push({ kind: 'dialog-focus', el: open.title, what: `Tab leaves it for ${now.el} “${now.what}”` }); break; }
          for (const m of now.marks) list.push({ kind: /ring/.test(m) ? 'focus-cut' : 'focus-unseen', el: now.el, what: `${m} “${now.what}” [in ${open.title}]` });
        }
      }
      if (open) {
        await tab.key('Escape');
        await sleep(200);
        const back = await tab.run(() => ({ open: !!document.querySelector('dialog[open]'), same: document.activeElement === window.__from, at: document.activeElement?.tagName }));
        if (back.open) list.push({ kind: 'dialog-focus', el: open.title, what: 'Escape doesn’t close it' });
        else if (!back.same) list.push({ kind: 'dialog-focus', el: open.title, what: `focus goes to ${back.at} after Escape, not to “${label}”` });
        // Its own close button takes another road through the code.
        await tab.run(() => window.__from?.focus());
        await tab.key('Enter');
        await sleep(350);
        const after = await tab.run(async () => {
          const x = document.querySelector('dialog[open] [aria-label^="Close"]');
          if (!x) return null;
          x.click();
          await new Promise(r => setTimeout(r, 250));
          return { same: document.activeElement === window.__from, at: document.activeElement?.tagName };
        });
        if (after && !after.same) list.push({ kind: 'dialog-focus', el: open.title, what: `focus goes to ${after.at} after its close button, not to “${label}”` });
      }
      // A button that changed the page: begin again from the page as it was.
      const same = await tab.run(`location.href === ${JSON.stringify(site + view.url)} && ${LIST}.length === ${count}`);
      if (!same || open) { await tab.run(s => { localStorage.clear(); for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v); }, { 'stocksense.ui': 'next', ...view.seed }); await visit(tab, view); }
    }
    add(view, width, 'light', list);
  } finally { await tab.close(); }
}

async function motion(view) {
  const tab = await browser.open({ width: 375, seed: view.seed, reduced: true });
  try {
    // While it loads too: that is when placeholders pulse.
    await tab.cdp('Page.navigate', { url: site + view.url });
    const list = [];
    for (let i = 0; i < 6; i++) { await sleep(120); list.push(...await tab.run(look, ['motion']).catch(() => [])); }
    await tab.settle();
    list.push(...await tab.run(look, ['motion']));
    add(view, 375, 'light', [...new Map(list.map(f => [f.el + f.what.split('“')[0], f])).values()]);
  } finally { await tab.close(); }
}

/** One cold visit on a phone four times slower than this computer. */
async function speed(view) {
  const before = `window.__cls=0;window.__long=0;window.__moved=[];new PerformanceObserver(l=>{for(const e of l.getEntries())if(!e.hadRecentInput){window.__cls+=e.value;for(const s of e.sources)window.__moved.push([e.value.toFixed(3),Math.round(e.startTime)+'ms',(s.node?.nodeType===1?s.node:s.node?.parentElement)?.className,s.previousRect.top+'+'+s.previousRect.height+' to '+s.currentRect.top+'+'+s.currentRect.height].join(' '))}}).observe({type:'layout-shift',buffered:true});new PerformanceObserver(l=>{for(const e of l.getEntries())window.__long+=Math.max(0,e.duration-50)}).observe({type:'longtask',buffered:true});new PerformanceObserver(l=>{for(const e of l.getEntries())window.__lcp=e.startTime}).observe({type:'largest-contentful-paint',buffered:true});`;
  const tab = await browser.open({ width: Number(args.width ?? 375), height: 812, seed: view.seed, slow: 4, before });
  try {
    await tab.goto(site + view.url);
    await sleep(1000);
    const m = await tab.run(() => ({ cls: +window.__cls.toFixed(3), blocked: Math.round(window.__long), lcp: Math.round(window.__lcp ?? 0), moved: window.__moved.slice(0, 6), nodes: document.querySelectorAll('*').length }));
    speeds.push({ page: view.id, js: Math.round(tab.scripts / 1024), data: Math.round(tab.api.reduce((s, a) => s + a.bytes, 0) / 1024), calls: tab.api.length, ...m });
  } finally { await tab.close(); }
}
const speeds = [];

/** A page nobody can read in the classic look: nothing on it, or all of it hidden. */
async function classic(view) {
  const tab = await browser.open({ width: 375, seed: { ...view.seed, 'stocksense.ui': 'classic' } });
  try {
    await tab.goto(site + view.url);
    if (await tab.run(() => document.body.innerText.trim().length) < 200) add(view, 375, 'classic', [{ kind: 'blank', el: 'page', what: 'nothing to read in the classic look' }]);
  } finally { await tab.close(); }
}

const jobs = [];
for (const v of VIEWS) {
  if (only.includes('look')) for (const w of WIDTHS) jobs.push(() => lookAt(v, w));
  if (only.includes('keys')) for (const w of [375, 1440]) jobs.push(() => keys(v, w));
  if (only.includes('dialogs')) for (const w of [375, 1440]) jobs.push(() => dialogs(v, w));
  if (only.includes('motion')) jobs.push(() => motion(v));
  if (only.includes('classic')) jobs.push(() => classic(v));
}
if (args.shots) mkdirSync(args.shots, { recursive: true });
try {
  await Promise.all(Array.from({ length: AT_ONCE }, async () => { for (let j; (j = jobs.shift());) await j().catch(e => { console.error(`could not finish: ${e.message}`); process.exitCode = 1; }); }));
  if (only.includes('speed')) for (const v of VIEWS.filter(v => !v.steps)) await speed(v); // one at a time, so that they don't slow each other
} finally { await browser.close(); }

if (args.out) writeFileSync(args.out, JSON.stringify({ faults, speeds }, null, 1));
if (speeds.length) console.table(speeds.map(({ moved, ...s }) => ({ ...s, moved: moved[0] ?? '' })));
const kinds = Map.groupBy(faults, f => f.kind);
console.log(`${VIEWS.length} views.`);
for (const [kind, list] of [...kinds].sort((a, b) => b[1].length - a[1].length)) {
  const causes = [...Map.groupBy(list, f => f.el)].sort((a, b) => new Set(b[1].map(f => f.page)).size - new Set(a[1].map(f => f.page)).size);
  console.log(`\n${kind}: ${list.length} found, ${causes.length} parts, ${new Set(list.map(f => f.page)).size} views`);
  for (const [el, l] of causes.slice(0, Number(args.top ?? 12))) console.log(`  ${new Set(l.map(f => f.page)).size} views  ${el}  ${l[0].what}  (${l[0].page}, ${l[0].width}, ${l[0].theme})`);
}
