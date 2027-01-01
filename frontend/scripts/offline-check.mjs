// Tests for real what a visitor gets without a connection, with a bad one, and across updates of the site.
// It stands between a hidden Chrome and running builds of the site, so it can slow the line, cut it, or change the
// build behind the address. No packages. One production build is enough for the speeds and the offline part:
//   NEXT_PUBLIC_API_URL=http://127.0.0.1:8014 npx next build && npx next start --port 3021 --hostname 127.0.0.1
//   node scripts/offline-check.mjs --site=http://127.0.0.1:3021 --api=http://127.0.0.1:8000 [--only=speed,offline,shared,updates]
// Built with NEXT_PUBLIC_HINDI=checked, add --hindi.
// The updates part needs two more: --next=<the same site built again> --off=<built with NEXT_PUBLIC_OFFLINE=off>.
// The builds must ask for their data at --apidoor (8014), and the browser sees the site at --door (3012).
import http from 'node:http';
import { launch, sleep } from './browser.mjs';

const args = Object.fromEntries(process.argv.slice(2).map(a => a.replace(/^--/, '').split('=')).map(([k, v]) => [k, v ?? true]));
const only = (args.only ?? 'speed,offline,shared,updates').split(',');
const DOOR = Number(args.door ?? 3012), API_DOOR = Number(args.apidoor ?? 8014);
const SITE = `http://127.0.0.1:${DOOR}`;
const LESSON = '/course/buying', OTHER = '/course/tips';

/** One line for everything the browser asks: `rtt` before each answer, and one speed shared by all of them. */
const line = { rtt: 0, kbps: 0, freeAt: 0 };
const share = async bytes => {
  if (!line.kbps) return;
  line.freeAt = Math.max(Date.now(), line.freeAt) + bytes * 8 / line.kbps;
  await sleep(Math.max(0, line.freeAt - Date.now()));
};

/** A server that passes everything on to `to`, until told to go quiet (`hang`), to hang up at once (`cut`) or to
 *  close, which Windows takes two seconds to notice. `quiet` is one address left unanswered, and `day` the day it says
 *  its prices are from, as the API does with delayed prices on. */
function door(port, to) {
  const d = { to, hang: false, cut: false, quiet: null, day: null, asked: [], bodies: [] };
  const server = http.createServer(async (req, res) => {
    d.asked.push(req.url);
    if (d.hang || req.url === d.quiet) return;
    if (d.cut) { req.socket.destroy(); return; }
    await sleep(line.rtt);
    const on = new URL(d.to);
    const up = http.request({ host: on.hostname, port: on.port, path: req.url, method: req.method, headers: { ...req.headers, host: on.host } }, async back => {
      res.writeHead(back.statusCode, { ...back.headers, ...(port === API_DOOR ? { 'access-control-allow-origin': '*' } : {}), ...(d.day ? { 'x-prices-as-of': d.day, 'access-control-expose-headers': 'X-Prices-As-Of' } : {}) });
      for await (const chunk of back) for (let i = 0; i < chunk.length; i += 4096) { const part = chunk.subarray(i, i + 4096); await share(part.length); res.write(part); }
      res.end();
    });
    up.on('error', () => res.destroy());
    // Not before this line: what is read before it is passed on would be missing there.
    if (req.method === 'POST') { const b = { url: req.url, text: '' }; d.bodies.push(b); req.on('data', c => { b.text += c; }); }
    req.pipe(up);
  });
  d.open = () => new Promise(r => server.listen(port, '127.0.0.1', r));
  d.drop = () => server.closeAllConnections();
  d.shut = () => new Promise(r => { server.close(r); server.closeAllConnections(); });
  return d;
}

// Notes the moment there is a lesson to read, counted from the start of the navigation.
const before = `new MutationObserver((_, o) => { if (document.querySelector('.cp-body p')) { window.__read = Math.round(performance.now()); o.disconnect(); } }).observe(document, { childList: true, subtree: true });`;
const phone = { width: 375, height: 812, before };

async function until(tab, fn, most = 20000, ...a) {
  for (const end = Date.now() + most; Date.now() < end; await sleep(50)) {
    const v = await tab.run(fn, ...a).catch(() => null); // the page may be changing under us
    if (v) return v;
  }
  return null;
}
const readable = tab => until(tab, () => window.__read ?? null);
// Chrome answers only once the page has begun to arrive, which on a dead line is never. So it isn't waited for.
const visit = async (tab, url) => { tab.cdp('Page.navigate', { url: url.startsWith('about:') ? url : SITE + url }).catch(() => {}); await sleep(200); };
const words = tab => tab.run(() => document.querySelector('main')?.innerText ?? '');
const kept = tab => tab.run(async () => (await caches.keys()).filter(k => k.startsWith('stocksense-')));
const ready = tab => until(tab, async () => !!navigator.serviceWorker?.controller && (await caches.keys()).some(k => k.startsWith('stocksense-')), 60000);

let failed = 0;
const check = (name, ok, more = '') => { if (!ok) { failed++; process.exitCode = 1; } console.log(`${ok ? 'ok  ' : 'FAIL'}  ${name}${ok || !more ? '' : `\n        ${String(more).slice(0, 400)}`}`); };

const site = door(DOOR, args.site), api = door(API_DOOR, args.api ?? 'http://127.0.0.1:8000');
await site.open(); await api.open();
const browser = await launch();

async function speed() {
  const rows = [];
  for (let i = 0; i < Number(args.runs ?? 3); i++) {
    const tab = await browser.open({ ...phone, slow: 6 });
    Object.assign(line, { rtt: 560, kbps: 1440 }); // what Chrome calls slow 4G
    site.asked.length = 0;
    const row = {};
    await visit(tab, LESSON); row.first = await readable(tab);
    const [keeps] = await Promise.all([args.plain ? null : ready(tab), tab.settle(60000)]);
    row.asked = site.asked.length;
    await sleep(1000);
    await visit(tab, 'about:blank');
    await visit(tab, LESSON); row.second = await readable(tab);
    await tab.settle();
    await visit(tab, 'about:blank');
    site.hang = true;
    await visit(tab, LESSON); row.hanging = keeps ? await readable(tab) : null;
    site.hang = false; site.cut = true; site.drop();
    await visit(tab, 'about:blank');
    await visit(tab, LESSON); row.offline = keeps ? await readable(tab) : null;
    Object.assign(line, { rtt: 0, kbps: 0 }); site.cut = false;
    await tab.close();
    rows.push(row);
  }
  console.log('Milliseconds until a lesson can be read; slow 4G (560 ms, 1.4 Mbit/s), processor 6 times slower. `asked` is requests on the first visit.');
  console.table(rows);
}

/** Clicks the first link, button or answer whose words match. */
const press = (tab, text) => tab.run(t => {
  const el = [...document.querySelectorAll('main a, main button, main label')].find(e => e.innerText.trim().startsWith(t) && !e.disabled);
  el?.scrollIntoView({ block: 'center' }); el?.click(); return !!el;
}, text);
const says = (tab, text, most = 15000) => until(tab, t => document.querySelector('main')?.innerText.includes(t), most, text);
const at = tab => tab.run(() => location.pathname + location.search);
/** Rupee figures in what a page shows. */
const figures = async tab => (await words(tab)).match(/₹\s?[\d,.]+|[+−-][\d.]+%/g) ?? [];
const cut = (tab, offline) => tab.cdp('Network.emulateNetworkConditions', { offline, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });

async function offline() {
  console.log('\nWithout a connection (both servers are really gone)');
  const tab = await browser.open(phone);
  await visit(tab, LESSON); await readable(tab);
  check('the lessons are kept after one visit', await ready(tab), 'no worker took over');
  await sleep(4500); // search and the way back from “Try it” come a little after the page
  check('the policy in lib/headers.ts blocks nothing', !tab.console.some(c => /Content Security|Refused/i.test(c)), tab.console.join('\n'));
  // Used before, so the browser has seen their prices and answers.
  for (const p of ['/dashboard', '/stocks/INFY', '/first-order']) { await visit(tab, p); await tab.settle(); }
  check('with a connection the home page has figures', (await visit(tab, '/dashboard'), await tab.settle(), (await figures(tab)).length > 0));
  // A finished lesson comes back after two days: finished here, noted by the lesson's page, then moved to long ago.
  await tab.run(() => { const c = JSON.parse(localStorage.getItem('stocksense.course')) ?? {}; localStorage.setItem('stocksense.course', JSON.stringify({ ...c, done: ['why-invest'], best: { ...c.best, 'why-invest': 3 } })); });
  await visit(tab, LESSON);
  check('a lesson’s page notes what is finished', await until(tab, () => !!JSON.parse(localStorage.getItem('stocksense.recall'))?.lessons['why-invest']));
  await tab.run(() => { const r = JSON.parse(localStorage.getItem('stocksense.recall')); r.lessons['why-invest'].on = '2020-01-01'; localStorage.setItem('stocksense.recall', JSON.stringify(r)); });
  await sleep(5000); // what a page loads late is kept after four seconds
  await visit(tab, '/course'); await says(tab, 'kept on this device');
  check('the list says the lessons are on the device', (await words(tab)).includes('kept on this device'));

  await tab.cdp('Network.clearBrowserCache'); // so that only what we keep can help
  await site.shut(); await api.shut();
  await visit(tab, LESSON);
  check('a lesson opens by its address', await readable(tab));
  await press(tab, 'All lessons');
  check('on to the list of lessons', await says(tab, 'After your first buy'), await words(tab));
  await visit(tab, OTHER);
  check('a lesson never opened before opens', await readable(tab));
  await visit(tab, 'about:blank'); await visit(tab, '/course?lesson=sips');
  check('an old lesson address leads to the new one', await readable(tab) && await at(tab) === '/course/sips', await at(tab));
  await visit(tab, OTHER); await readable(tab);
  const quiz = await tab.run(() => { for (const f of document.querySelectorAll('.cp-quiz fieldset')) f.querySelector('input').click(); document.querySelector('.cp-quiz form')?.requestSubmit(); return document.querySelectorAll('.cp-quiz fieldset').length; });
  check('its quiz can be answered and is marked', quiz === 3 && await says(tab, 'of 3.'));
  // Next.js asks for the next lesson first, and only when that has failed loads the page we kept: up to two seconds here.
  await press(tab, 'Lesson');
  check('from lesson to lesson by its links', await until(tab, was => location.pathname !== was && !!document.querySelector('.cp-body p'), 10000, OTHER), await at(tab));

  await visit(tab, '/course/recall');
  check('looking back at a finished lesson asks its question', await until(tab, () => document.querySelectorAll('.rc input[type=radio]').length === 3), await words(tab));

  await visit(tab, '/crash');
  check('the crash exercise starts', await says(tab, 'Put your money in') && await press(tab, 'Start with') && await says(tab, 'Hold'), await words(tab));
  check('and goes on', await press(tab, 'Hold') && await sleep(500) === undefined && (await words(tab)).includes('₹'), await words(tab));

  await visit(tab, '/first-order');
  check('the rehearsal shows no price it had before', await says(tab, 'couldn’t load a price') && !(await words(tab)).includes('Infosys'), await words(tab));
  check('and goes on with a made-up company', await press(tab, 'Use a made-up company') && await says(tab, 'Not a real share') && await press(tab, 'Open the order screen') && await says(tab, 'A made-up company'), await words(tab));

  await visit(tab, '/first-order?from=course&lesson=buying');
  check('“Try it” leads there and back', await until(tab, () => document.querySelector('.cp-return a')?.innerText, 8000) && await says(tab, 'made-up'), await words(tab));
  await tab.run(() => document.querySelector('.nx-only-phone [aria-label="Search"]').click()); await sleep(800);
  await tab.cdp('Input.insertText', { text: 'mistakes' });
  check('search still finds lessons', await until(tab, () => /lesson \d/.test(document.querySelector('.nx-search')?.innerText ?? ''), 8000), await tab.run(() => document.querySelector('.nx-search')?.innerText));

  for (const p of ['/dashboard', '/stocks/INFY', '/funds', '/paper-trading', '/', '/no-such-page']) {
    await visit(tab, p);
    check(`${p} says it needs a connection, shows no figure, and keeps its address`, await says(tab, 'needs a connection') && (await figures(tab)).length === 0 && await at(tab) === p, await words(tab));
  }
  await press(tab, 'The lessons of both courses');
  check('with a way to what works', await says(tab, 'Your first trade'), await words(tab));
  await tab.run(() => [...document.querySelectorAll('nav a')].find(a => a.innerText.trim() === 'Home').click());
  check('a link in the app to the home page ends there too', await says(tab, 'needs a connection'), await words(tab));

  // The Hindi lessons are kept when they are public (NEXT_PUBLIC_HINDI=checked), and aren't there at all otherwise.
  const hindi = await tab.run(async () => (await Promise.all((await caches.keys()).map(async k => (await (await caches.open(k)).keys()).map(r => new URL(r.url).pathname)))).flat().filter(p => p.startsWith('/course/hi')).length);
  check(args.hindi ? 'the Hindi list and its nine lessons are kept' : 'no Hindi page is kept', hindi === (args.hindi ? 10 : 0), hindi);
  await visit(tab, '/course/hi/buying');
  if (args.hindi) {
    check('a Hindi lesson opens, in Hindi', await until(tab, () => /[\u0900-\u097F]{3}/.test(document.querySelector('.cp-body p')?.innerText ?? '')), await words(tab));
    await visit(tab, '/course/hi');
    check('and the Hindi list, which says it is on the device', await says(tab, 'बिना इंटरनेट के भी खुलते हैं'), await words(tab));
  } else check('and its address says it needs a connection', await says(tab, 'needs a connection'), await words(tab));

  const stored = await tab.run(async () => (await Promise.all((await caches.keys()).map(async k => (await (await caches.open(k)).keys()).map(r => r.url)))).flat());
  const apiKept = stored.filter(u => !u.startsWith(SITE));
  check('one answer of the API is kept, and it is history', apiKept.length === 1 && apiKept[0].endsWith('/learn/crashes'), stored.join('\n'));
  console.log(`      ${stored.length} files kept`);

  await visit(tab, LESSON); await readable(tab); await cut(tab, true);
  check('the page says there is no connection when the phone knows it', await until(tab, () => document.querySelector('.nx-offline')?.innerText.includes('No connection'), 3000));
  await visit(tab, '/dashboard'); await says(tab, 'needs a connection'); await cut(tab, true);
  await site.open(); await api.open(); await cut(tab, false);
  check('once it is back, the page that was asked for loads by itself', await until(tab, () => !!document.querySelector('[data-shell]'), 10000));

  console.log('\nA line that is up but answers nothing');
  await visit(tab, '/course'); await tab.settle();
  site.hang = api.hang = true;
  await visit(tab, LESSON);
  check('a lesson opens', await readable(tab));
  await press(tab, 'All lessons'); check('on to the list', await says(tab, 'After your first buy'));
  await tab.run(() => document.querySelectorAll('.cp-groups a')[5].click()); check('and to another lesson', await until(tab, () => !!document.querySelector('.cp-body p')));
  await visit(tab, '/crash'); check('the crash exercise loads', await says(tab, 'one decision') && (await says(tab, 'Put your money in') || await says(tab, 'Hold')), await words(tab));
  site.hang = api.hang = false;

  console.log('\nDelayed prices, a day after the visit that kept the crash history');
  // Every day the page ever names is noted: a wrong one may be put right again a moment later.
  const late = await browser.open({ ...phone, before: `window.__days = []; new MutationObserver(() => { const d = document.querySelector('.nx-late')?.textContent.match(/\\d+ November/)?.[0]; if (d && d !== window.__days.at(-1)) window.__days.push(d); }).observe(document, { childList: true, subtree: true, characterData: true });` });
  const days = () => late.run(() => window.__days.join(', '));
  api.day = '2026-11-24';
  await visit(late, '/crash'); await ready(late); await late.settle(); await sleep(2000);
  check('the page names the day', await days() === '24 November', await days());
  api.day = '2026-11-25'; api.quiet = '/learn/crashes'; api.asked.length = 0;
  await late.cdp('Network.clearBrowserCache');
  await visit(late, '/crash');
  check('the kept history opens', await until(late, () => /Put your money in|Hold/.test(document.querySelector('main')?.innerText ?? '')) && api.asked.includes(api.quiet), await words(late));
  await sleep(6000);
  check('and never puts its own day on newer prices', await days() === '25 November', await days());
  api.day = api.quiet = null;
  await late.close();

  console.log('\nThe classic look');
  const old = await browser.open({ ...phone, seed: { 'stocksense.ui': 'classic' } });
  await visit(old, '/course'); await ready(old); await old.settle(); await sleep(9000);
  await old.cdp('Network.clearBrowserCache');
  await site.shut(); await api.shut();
  await visit(old, '/course');
  check('its lessons open', await until(old, () => /Why|lesson/i.test(document.querySelector('[data-shell="classic"] .content')?.innerText ?? ''), 8000), await old.run(() => document.body.innerText));
  await visit(old, '/dashboard');
  check('other pages say they need a connection', await until(old, () => document.body.innerText.includes('needs a connection') && document.querySelector('main').offsetHeight > 0, 8000));
  await site.open(); await api.open();
  await old.close(); await tab.close();
}

const MARK = 'MARKED-7731', SAYS = `Buy INFY now, guaranteed double. ${MARK}`;
/** As a phone posts a shared message: a form, sent to the address in the manifest. */
const shareWith = (tab, text) => tab.run(words => {
  const form = Object.assign(document.createElement('form'), { method: 'POST', action: '/tip-check/shared', enctype: 'multipart/form-data' });
  form.append(Object.assign(document.createElement('input'), { type: 'hidden', name: 'text', value: words }));
  document.body.append(form); setTimeout(() => form.submit());
}, text);
const inBox = (tab, most = 15000) => until(tab, w => document.querySelector('textarea')?.value === w, most, SAYS);
/** Everything that left the browser, to the site and to the API. */
const left = () => [...site.asked, ...api.asked, ...site.bodies.map(b => b.text), ...api.bodies.map(b => b.text)].filter(x => decodeURIComponent(x).includes(MARK));

async function shared() {
  console.log('\nA message shared from another app');
  const tab = await browser.open(phone);
  await visit(tab, '/tip-check'); await tab.settle();
  await shareWith(tab, SAYS);
  check('without the worker the page says what happened', await says(tab, 'dropped it without opening or keeping it'), `${await tab.run(() => location.href)} ${await words(tab)} ${tab.console.join()}`);
  check('it was in the body of one request and in no address', site.bodies.length === 1 && left().length === 1 && !site.asked.some(u => u.includes(MARK)), left().join('\n'));
  await visit(tab, LESSON); await ready(tab);
  for (const d of [site, api]) { d.asked.length = 0; d.bodies.length = 0; }
  await shareWith(tab, SAYS);
  check('with it the message is in the box', await inBox(tab));
  check('the address holds nothing of it', await at(tab) === '/tip-check' && await tab.run(() => location.hash === ''));
  await says(tab, 'Infosys Limited'); await press(tab, 'Infosys'); await says(tab, 'The figures behind this'); await sleep(1000);
  check('nothing of it left the browser, and nothing was posted', !left().length && !site.bodies.length && !api.bodies.length, [...left(), ...[...site.bodies, ...api.bodies].map(b => b.url)].join('\n'));
  check('only the symbol of the share that was tapped did', api.asked.some(u => u.includes('INFY')), api.asked.join('\n'));
  check('nor is it kept', await tab.run(async mark => {
    const caught = []; for (const n of await caches.keys()) { const c = await caches.open(n); for (const r of await c.keys()) if (r.url.includes('shared') || (await (await c.match(r)).text()).includes(mark)) caught.push(r.url); }
    return !caught.length && !JSON.stringify({ ...localStorage, ...sessionStorage }).includes(mark) && !(await indexedDB.databases()).length;
  }, MARK));
  check('no error on the way', !tab.console.some(c => /Content Security|exception/i.test(c)), tab.console.join('\n'));
  await tab.close();
}

async function updates() {
  const version = tab => tab.run(async () => (await (await fetch('/sw.js', { cache: 'no-store' })).text()).match(/"version":"(\w+)"/)?.[1] ?? null);
  const only = (v, most = 30000) => async tab => (await until(tab, async w => { const k = (await caches.keys()).filter(x => x.startsWith('stocksense-')); return k.length === 1 && k[0] === `stocksense-${w}`; }, most, v));
  if (args.next) {
    console.log('\nA new version of the site');
    const tab = await browser.open(phone);
    await visit(tab, LESSON); await ready(tab);
    const one = await version(tab);
    const idle = await browser.open(phone); await visit(idle, LESSON); await ready(idle);
    await idle.run(() => { window.__same = true; });
    site.to = args.next;
    const two = await version(tab);
    check('the builds differ', one && two && one !== two, `${one} ${two}`);
    await visit(tab, '/course');
    check('after one visit the old cache is gone and the new one is whole', await only(two)(tab), (await kept(tab)).join());
    await idle.run(() => navigator.serviceWorker.getRegistration().then(r => r.update()));
    check('a page nobody is using loads itself again', await until(idle, () => window.__same === undefined && !!document.querySelector('.cp-body p'), 30000));
    await site.shut(); await visit(tab, LESSON);
    check('offline shows the new version', await readable(tab) && await tab.run(b => document.documentElement.innerHTML.includes(b), two));
    await site.open();
    await tab.close(); await idle.close();

    console.log('\nA message shared while a new version is arriving');
    site.to = args.site;
    const mid = await browser.open(phone);
    await visit(mid, LESSON); await ready(mid);
    site.to = args.next; site.bodies.length = 0;
    await shareWith(mid, SAYS); // the browser looks for a new worker at the same time
    check('it arrives, and our server never gets it', await inBox(mid) && !site.bodies.length);
    check('and the new version takes over afterwards', await only(two)(mid));
    await shareWith(mid, SAYS);
    check('which takes the next one', await inBox(mid) && !site.bodies.length);
    await mid.close();

    console.log('\nA new version while the line is too slow for the page');
    site.to = args.site;
    const slow = await browser.open(phone);
    await visit(slow, LESSON); await ready(slow);
    site.to = args.next; line.rtt = 3000;
    await visit(slow, LESSON);
    check('the lesson is read from what is kept', (await readable(slow)) < 6000);
    check('and the new version arrives behind it', await only(two, 120000)(slow));
    line.rtt = 0; await slow.close();
  }
  if (args.off) {
    console.log('\nThe off switch');
    site.to = args.site;
    const tab = await browser.open(phone);
    await visit(tab, LESSON); await ready(tab);
    site.to = args.off;
    await visit(tab, '/course');
    const gone = () => until(tab, async () => !(await navigator.serviceWorker.getRegistrations()).length && !(await caches.keys()).length, 20000);
    check('one visit removes the worker and everything kept', await gone(), (await kept(tab)).join());
    site.bodies.length = 0; await visit(tab, '/tip-check'); await tab.settle(); await shareWith(tab, SAYS);
    check('a shared message then says it was dropped', await says(tab, 'dropped it without opening or keeping it') && !site.asked.some(u => u.includes(MARK)));
    check('and the manifest no longer asks for any', await tab.run(async () => !(await (await fetch('/manifest.webmanifest')).json()).share_target));
    await visit(tab, LESSON); check('the site goes on without it', await readable(tab) && await tab.run(() => !navigator.serviceWorker.controller));
    await sleep(4000); check('and it doesn’t come back', await gone());
    // The page's own clean-up out of the way: the file alone has to be enough.
    site.to = args.site; await visit(tab, LESSON); await ready(tab);
    site.to = args.off; await tab.run(() => navigator.serviceWorker.getRegistration().then(r => r.update()));
    check('the file alone is enough, for a browser with a page still open', await until(tab, async () => !(await caches.keys()).length, 20000));
    site.to = args.site; await tab.close();
  }
}

try {
  if (only.includes('speed')) await speed();
  if (only.includes('offline')) await offline();
  if (only.includes('shared')) await shared();
  if (only.includes('updates')) await updates();
  if (failed) console.log(`\n${failed} failed.`);
} finally {
  await browser.close();
  await site.shut().catch(() => {}); await api.shut().catch(() => {});
}
