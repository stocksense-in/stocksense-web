// Walks the site on a phone as four beginners and counts what each screen asks of them: how tall it is, how many things
// can be pressed, how far down the thing they need is, and which market words they meet. The report is docs/ui/beginner-path.md.
//   node scripts/path-walk.mjs http://127.0.0.1:3011 [--who=student,saver,tip,owner] [--shots=folder] [--json=file]
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { launch, sleep } from './browser.mjs';
import { WALKS } from './path-walks.mjs';

const args = Object.fromEntries(process.argv.slice(2).filter(a => a.startsWith('--')).map(a => a.slice(2).split('=')).map(([k, v]) => [k, v ?? true]));
const site = process.argv.slice(2).find(a => a.startsWith('http')) ?? 'http://127.0.0.1:3000';
const WIDTH = 375, HEIGHT = 812;

/** Words a beginner wouldn't know. One is counted once a screen, however often it is there. */
const TERMS = ['NAV', 'P/E', 'ROE', 'return on equity', 'debt to equity', 'net margin', 'market value', 'dividend yield', 'dividend', 'demat', 'intraday', 'delivery', 'NIFTY', 'SENSEX', 'VIX', 'breadth',
  'block deal', 'bulk deal', 'promoter', 'pledge', 'repo rate', 'expense ratio', 'direct plan', 'regular plan', 'exit load', 'SIP', 'index fund', 'debt fund', 'equity', 'large-cap', 'mid-cap', 'small-cap', 'flexi cap',
  'stop loss', 'limit order', 'market order', 'STT', 'T\\+1', 'ISIN', 'fundamentals', 'sector', 'basis points', 'CPI', 'GDP', 'forex', 'fiscal', 'quarter', 'consolidated', 'EPS', 'ASM', 'GSM', 'extra watch', 'corporate action',
  'bonus', 'split', 'IPO', 'SME', 'prospectus', 'volatility', '52-week', 'yield', 'liquid fund', 'gilt', 'rolling', 'XIRR', 'short-term gain', 'long-term gain', 'KYC', 'folio', 'AMFI', 'SEBI', 'contract note', 'pump and dump', 'operator', 'upper circuit', 'crore'];

/** Runs in the page. */
function measure(terms, H) {
  const seen = e => e.checkVisibility({ visibilityProperty: true, opacityProperty: true }) && e.getClientRects().length > 0 && !e.closest('.nx-sr, [aria-hidden="true"]');
  const dialog = document.querySelector('dialog[open]');
  const root = dialog ?? document.querySelector('main');
  const all = [...root.querySelectorAll('a[href], button:not(:disabled), input, select, textarea, summary')].filter(seen);
  const groups = new Set();
  const choices = all.filter(e => {
    if (e.type === 'radio') { if (groups.has(e.name)) return false; groups.add(e.name); }
    return !e.classList.contains('nx-infotip');
  });
  const bar = document.querySelector('.nx-tabbar'), foot = bar && seen(bar) ? bar.getBoundingClientRect().height : 0;
  const stuck = e => { for (let p = e; p && p !== document.body; p = p.parentElement) if (getComputedStyle(p).position === 'fixed') return true; return false; };
  const top = e => (stuck(e) ? 0 : e.getBoundingClientRect().top + scrollY);
  const down = e => (stuck(e) ? 0 : +(Math.max(0, e.getBoundingClientRect().bottom + scrollY - (H - foot)) / H).toFixed(1));
  const primary = [...root.querySelectorAll('.nx-btn-primary')].filter(seen);
  const text = root.innerText ?? '';
  const more = [...document.querySelectorAll('.nx-subnav a, .nx-sibnav a, .nx-tabbar a')].filter(seen).length;
  return {
    title: (dialog?.querySelector('h2') ?? document.querySelector('h1'))?.innerText.trim(), url: location.pathname + location.search,
    tall: +((dialog ? dialog.scrollHeight : document.documentElement.scrollHeight) / H).toFixed(1),
    choices: choices.length, first: choices.filter(e => top(e) < H - foot).length, nav: more,
    main: primary.map(e => e.innerText.trim()), mainAt: primary.length ? Math.min(...primary.map(down)) : null,
    words: text.split(/\s+/).filter(Boolean).length,
    terms: terms.filter(t => new RegExp(`(?<![\\w/])${t}s?(?![\\w/])`, t === t.toUpperCase() ? '' : 'i').test(text)),
    sections: [...root.querySelectorAll('h2')].filter(seen).map(h => h.innerText.trim()),
  };
}

/** Finds what the person would press by its words, and says how far down it is. */
function find(words, H, sel) {
  const root = document.querySelector('dialog[open]') ?? document;
  const list = [...root.querySelectorAll(sel ?? 'a[href], button, label, summary')].filter(e => e.checkVisibility({ visibilityProperty: true }) && e.getClientRects().length);
  const name = e => (e.getAttribute('aria-label') ?? e.innerText).replace(/\s+/g, ' ').trim();
  const stuck = e => { for (let p = e; p && p !== document.body; p = p.parentElement) if (getComputedStyle(p).position === 'fixed') return true; return false; };
  list.sort((a, b) => b.matches('.nx-btn-primary') - a.matches('.nx-btn-primary'));
  const e = list.find(x => name(x) === words) ?? list.find(x => name(x).startsWith(words)) ?? list.find(x => name(x).includes(words));
  if (!e) return null;
  const bar = document.querySelector('.nx-tabbar'), foot = bar?.getClientRects().length ? bar.getBoundingClientRect().height : 0;
  const r = e.getBoundingClientRect();
  const at = stuck(e) ? 0 : +(Math.max(0, r.bottom + scrollY - (H - foot)) / H).toFixed(1);
  window.__found = e;
  return { at, name: name(e).slice(0, 80) };
}

const browser = await launch(), out = [];
if (args.shots) mkdirSync(args.shots, { recursive: true });
for (const w of WALKS.filter(x => !args.who || args.who.split(',').includes(x.id))) {
  const tab = await browser.open({ width: WIDTH, height: HEIGHT, seed: w.seed ?? {} });
  const screens = [];
  let n = 0;
  const me = {
    tab,
    async see(name) {
      await tab.settle(12000); await sleep(250);
      const y = await tab.run(() => { const y = scrollY; return y; });
      const m = await tab.run(measure, TERMS, HEIGHT);
      screens.push({ name, startsAt: +(y / HEIGHT).toFixed(1), ...m });
      if (args.shots) {
        const h = Math.min(await tab.run(() => document.documentElement.scrollHeight), 9000);
        const { data } = await tab.cdp('Page.captureScreenshot', { format: 'jpeg', quality: 60, captureBeyondViewport: true, clip: { x: 0, y: 0, width: WIDTH, height: h, scale: 0.8 } });
        writeFileSync(path.join(args.shots, `${w.id}-${String(++n).padStart(2, '0')}-${name.replace(/\W+/g, '-')}.jpg`), Buffer.from(data, 'base64'));
      }
    },
    async press(words, { sel, quiet } = {}) {
      const f = await tab.run(find, words, HEIGHT, sel);
      if (!f) { const s = screens.at(-1); if (s) s.missing = [...(s.missing ?? []), words]; console.log(`${w.id}: nothing called “${words}” on ${s?.name}`); return false; }
      if (!quiet) { const s = screens.at(-1); s.pressed = [...(s.pressed ?? []), `${f.name} (${f.at})`]; }
      await tab.run(() => { window.__found.scrollIntoView({ block: 'center', behavior: 'instant' }); window.__found.click(); });
      await sleep(350); await tab.settle(12000);
      return true;
    },
    async type(sel, text, { enter } = {}) {
      await tab.run(s => { const e = (document.querySelector('dialog[open]') ?? document).querySelector(s); e.focus(); e.select?.(); }, sel);
      await tab.cdp('Input.insertText', { text });
      await sleep(400);
      if (enter) { await tab.key('Enter'); await sleep(400); }
      const s = screens.at(-1); s.typed = [...(s.typed ?? []), text.slice(0, 30)];
      await tab.settle(8000);
    },
    go: url => tab.goto(site + url),
  };
  try { await w.walk(me); } catch (e) { console.log(`${w.id} stopped: ${e.message.slice(0, 300)}`); }
  if (tab.console.length) console.log(w.id, 'console', tab.console.slice(0, 5));
  await tab.close();
  out.push({ id: w.id, who: w.who, screens });
  console.log(`\n## ${w.who}`);
  for (const s of screens) console.log(`${s.name} | ${s.title} | ${s.url} | tall ${s.tall} | choices ${s.first}/${s.choices} | words ${s.words} | main ${JSON.stringify(s.main)} @${s.mainAt} | pressed ${(s.pressed ?? []).join(' > ')} | terms ${s.terms.length}: ${s.terms.join(', ')}`);
}
if (args.json) writeFileSync(args.json, JSON.stringify(out, null, 1));
await browser.close();
