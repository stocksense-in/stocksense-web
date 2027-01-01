// Uses the finished site the way people do, in a real browser on a phone's width, and fails when somebody would be stuck: a
// button that does nothing, saved work that is lost, a link to nowhere, an error in the console.
//   npm run journeys                          builds the site, starts it and an API of its own, walks every journey, stops both
//   npm run journeys -- --no-build            uses the last build
//   npm run journeys -- --only=plan,search    these journeys only; add --phase=up or --phase=down for one half
//   npm run journeys -- --times=10            ten times over, then says which failed now and then
//   npm run journeys -- --now=2027-03-31T10:00+05:30   as if it were then, in the browser: a market day, a year's last evening
//   npm run journeys -- --keys --only=sell   without a mouse: Tab, arrows, Enter and Space, and what would stop such a person (journeys/keyboard.mjs)
//   npm run journeys -- --looks --width=320   looks at every step's screen too, as ui-audit.mjs does; --dark, --text=200 (larger text), --forced (high contrast colours of the system, and reduced motion), --looks=contrast,small; --film=folder keeps a picture of each step, and its words in the order a screen reader meets them
//   … --jobs=4   how many side by side   --shots=folder   where pictures of failures go   --say   prints each step
// It needs Chrome (BROWSER_PATH), and a Python with backend/requirements-api.txt: PYTHON, or backend/.venv. The API answers from
// backend/data and made-up news and closes (backend/tests/journeys_api.py), so nothing outside this computer is asked.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, sleep } from './browser.mjs';
import { JOURNEYS } from './journeys/list.mjs';
import { KEYBOARD } from './journeys/keyboard.mjs';
import { aheadBy, person } from './journeys/person.mjs';

const args = Object.fromEntries(process.argv.slice(2).map(a => a.replace(/^--/, '').split('=')).map(([k, v]) => [k, v ?? true]));
const front = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), back = path.join(front, '..', 'backend');
const SITE_PORT = Number(args.port ?? 3002), API_PORT = Number(args['api-port'] ?? 8003);
const site = `http://127.0.0.1:${SITE_PORT}`, api = `http://127.0.0.1:${API_PORT}`;
const times = Number(args.times ?? 1), jobs = Number(args.jobs ?? 4), shots = args.shots ?? path.join(tmpdir(), 'stocksense-journeys');
const LONGEST = args.keys || args.looks ? 300_000 : 120_000; // one journey, with every wait in it
const LOOKS = ['sideways', 'cut', 'overlap', 'small', 'small-main', 'contrast', 'heading', 'label', 'picture', 'scroll'];

const chosen = JOURNEYS.filter(j => !args.only || args.only.split(',').includes(j.id));
if (!chosen.length) { console.error(`No such journey. There are: ${JOURNEYS.map(j => j.id).join(', ')}`); process.exit(1); }

const started = [];
/** Starts a program of our own and keeps what it says, for when it won't start. */
function start(name, command, argv, options) {
  const child = spawn(command, argv, { ...options, stdio: ['ignore', 'pipe', 'pipe'] });
  const it = { name, child, said: '' };
  for (const s of [child.stdout, child.stderr]) s.setEncoding('utf8').on('data', d => { it.said = (it.said + d).slice(-4000); });
  child.on('error', e => { it.said += e.message; });
  started.push(it);
  return it;
}
async function stop(it) {
  if (it.child.exitCode !== null || !it.child.pid) return;
  const gone = new Promise(r => it.child.once('exit', r));
  // On Windows a virtual environment's Python runs the real one as a child, which would be left behind.
  if (process.platform === 'win32') spawnSync('taskkill', ['/F', '/T', '/PID', String(it.child.pid)]); else it.child.kill();
  await Promise.race([gone, sleep(5000)]);
}
async function answers(it, url) {
  for (const end = Date.now() + 60_000; Date.now() < end; await sleep(200)) {
    if (it.child.exitCode !== null) break;
    if (await fetch(url).then(r => r.ok, () => false)) return;
  }
  throw new Error(`${it.name} didn’t start.\n${it.said}`);
}
const free = async url => { if (await fetch(url).then(() => true, () => false)) throw new Error(`Something already answers at ${url}. Stop it, or choose others with --port and --api-port.`); };

// A git worktree has no Python of its own; the checkout it came from does.
const shared = spawnSync('git', ['rev-parse', '--path-format=absolute', '--git-common-dir'], { cwd: front, encoding: 'utf8' }).stdout?.trim();
const homes = [back, ...(shared ? [path.join(shared, '..', 'backend')] : [])];
const python = process.env.PYTHON ?? homes.flatMap(h => ['Scripts/python.exe', 'bin/python'].map(p => path.join(h, '.venv', p))).find(p => existsSync(p)) ?? 'python';
const next = path.join(front, 'node_modules', 'next', 'dist', 'bin', 'next');
// No accounts and no database: the build must not pick them up from a .env.local either.
const env = { ...process.env, NEXT_PUBLIC_API_URL: api, NEXT_PUBLIC_SUPABASE_URL: '', NEXT_PUBLIC_SUPABASE_ANON_KEY: '', NEXT_PUBLIC_UI: '', NEXT_TELEMETRY_DISABLED: '1' };

// The clock of the pages, moved to another moment and still running.
const clock = args.now ? aheadBy(Date.parse(args.now) - Date.now()) : '';
if (args.now && !Date.parse(args.now)) { console.error('--now takes a moment, such as 2027-03-31T10:00+05:30'); process.exit(1); }

const results = [], links = new Map();
/** A page that has frozen answers nothing, not even what is on it: then say so, and go on to the next journey. */
const within = (ms, it, otherwise) => { let t; return Promise.race([it, new Promise(yes => { t = setTimeout(() => yes(otherwise), ms); })]).finally(() => clearTimeout(t)); };
/** The page as the accessibility tree has it: a line for each thing, with its role, name, value and state. */
async function reading(tab) {
  const { nodes } = await tab.cdp('Accessibility.getFullAXTree'), by = new Map(nodes.map(n => [n.nodeId, n])), out = [];
  const say = (n, depth, named) => {
    const role = n.role?.value, name = n.name?.value ?? '', quiet = n.ignored || /^(generic|none|InlineTextBox|RootWebArea|LayoutTable\w*)$/.test(role);
    if (!quiet && !(role === 'StaticText' && named.includes(name.trim()))) {
      const state = (n.properties ?? []).filter(p => /checked|pressed|expanded|selected|disabled|invalid|current|valuetext|live/.test(p.name) && !['false', false, 'off', ''].includes(p.value.value)).map(p => `${p.name}=${p.value.value}`);
      out.push('  '.repeat(depth) + [role === 'StaticText' ? '' : role, name && `“${name}”`, n.value?.value !== undefined && `= ${n.value.value}`, n.description?.value && `(${n.description.value})`, ...state].filter(Boolean).join(' '));
      depth++;
    }
    for (const id of n.childIds ?? []) if (by.has(id)) say(by.get(id), depth, quiet ? named : name || named);
  };
  say(nodes[0], 0, '');
  return out.join('\n');
}
/** One person walks one journey in a browser of their own (a context: nothing saved is shared). */
async function walk(browser, journey, phase) {
  const from = Date.now(), tab = await browser.open({ width: Number(args.width ?? 375), height: 812, fresh: true, seed: args.dark ? { 'stocksense.theme': 'dark' } : {}, before: clock + (args.keys ? KEYBOARD : '') });
  if (args.text) await tab.cdp('Page.setFontSizes', { fontSizes: { standard: 16 * Number(args.text) / 100 } });
  if (args.forced) await tab.cdp('Emulation.setEmulatedMedia', { features: [{ name: 'forced-colors', value: 'active' }, { name: 'prefers-reduced-motion', value: 'reduce' }] });
  const me = person(tab, { site, api, patience: process.env.CI ? 30_000 : 15_000, keys: !!args.keys, looks: args.looks === true ? LOOKS : args.looks?.split(',') ?? false, note: s => { if (args.say) console.log(`  ${journey.id}: ${s}`); } });
  const faults = [];
  let timer, n = 0;
  if (args.film) {
    mkdirSync(args.film, { recursive: true });
    me.film = async () => {
      // A picture of the whole page puts the browser's text size back to usual, so at another size it is of the screen only.
      const height = args.text ? 812 : await tab.run(() => (document.querySelector('dialog[open]') ? innerHeight : Math.min(4000, document.documentElement.scrollHeight)));
      const { data } = await tab.cdp('Page.captureScreenshot', { format: 'jpeg', quality: 60, captureBeyondViewport: !args.text, clip: { x: 0, y: args.text ? await tab.run(() => scrollY) : 0, width: tab.width, height, scale: 1 } });
      const name = path.join(args.film, `${journey.id}-${String(++n).padStart(2, '0')}`);
      writeFileSync(`${name}.jpg`, Buffer.from(data, 'base64'));
      writeFileSync(`${name}.txt`, await reading(tab));
    };
  }
  await tab.cdp('Runtime.addBinding', { name: '__trail' });
  await tab.cdp('Page.addScriptToEvaluateOnNewDocument', { source: `for (const n of ['online', 'offline', 'pagehide', 'click']) addEventListener(n, e => __trail(n + (n === 'click' ? ' on ' + e.target.tagName : '') + ' at ' + location.pathname + (navigator.onLine ? '' : ', offline')), true)` });
  try {
    await Promise.race([journey[phase](me), new Promise((_, no) => { timer = setTimeout(() => no(new Error(`${me.step}: the whole journey took too long`)), LONGEST); })]);
    const size = args.text && await tab.run(() => parseFloat(getComputedStyle(document.documentElement).fontSize));
    if (args.text && Math.round(size) !== Math.round(16 * args.text / 100)) faults.push(`the text was ${size}px at the end, so this wasn't a walk at ${args.text}%`);
  } catch (e) {
    faults.push(`stuck ${e.message}`);
    mkdirSync(shots, { recursive: true });
    const picture = path.join(shots, `${journey.id}-${phase}.png`);
    const { data } = await within(10_000, tab.cdp('Page.captureScreenshot', { format: 'png' }).catch(() => ({})), {});
    if (data) writeFileSync(picture, Buffer.from(data, 'base64'));
    faults.push(`it was ${await within(10_000, me.looksLike(), 'on a page that has frozen: it answers nothing')}${data ? `\n      picture: ${picture}` : ''}`);
    faults.push(`the last things that happened:\n      ${tab.trail.slice(-14).map(t => `${((t.at - from) / 1000).toFixed(2)} s  ${t.what}`).join('\n      ')}`);
  } finally { clearTimeout(timer); }
  faults.push(...await within(10_000, me.leaves({ apiDown: phase === 'down' }).catch(e => [`the tab closed: ${e.message}`]), []));
  if (phase === 'up') for (const [to, at] of me.links) if (!links.has(to)) links.set(to, at);
  await tab.close();
  results.push({ id: journey.id, phase, faults, ms: Date.now() - from });
  console.log(`${faults.length ? 'FAILED' : 'ok    '} ${journey.id}${phase === 'down' ? ', API unreachable' : ''}  ${((Date.now() - from) / 1000).toFixed(1)} s`);
  for (const f of faults) console.log(`    ${f}`);
}
const together = async (list, atOnce) => { const queue = [...list]; await Promise.all(Array.from({ length: atOnce }, async () => { for (let job; (job = queue.shift());) await job(); })); };

/** Asks for every link to our own pages that was on a page somebody passed. */
async function deadLinks() {
  const faults = [], todo = [...links];
  await together(todo.map(([to, at]) => async () => {
    const status = await fetch(site + to, { redirect: 'follow' }).then(async r => { await r.body?.cancel(); return r.status; }, e => e.message);
    if (status !== 200) faults.push(`${to} answers ${status}; the link is on ${at}`);
  }), 8);
  results.push({ id: 'links', phase: 'up', faults, ms: 0 });
  console.log(`${faults.length ? 'FAILED' : 'ok    '} ${todo.length} links to our own pages`);
  for (const f of faults) console.log(`    ${f}`);
  links.clear();
}

const startApi = async () => { const it = start('The API', python, [path.join('tests', 'journeys_api.py'), String(API_PORT), site], { cwd: back, env: { ...process.env, PYTHONIOENCODING: 'utf-8' } }); await answers(it, `${api}/health`); return it; };

let browser;
const began = Date.now();
try {
  await free(site); await free(api);
  if (!args['no-build']) {
    console.log('Building the site…');
    const built = spawnSync(process.execPath, [next, 'build'], { cwd: front, env, encoding: 'utf8' });
    if (built.status !== 0) throw new Error(`The site didn’t build.\n${built.stdout}\n${built.stderr}`);
  }
  const web = start('The site', process.execPath, [next, 'start', '--port', String(SITE_PORT), '--hostname', '127.0.0.1'], { cwd: front, env });
  await answers(web, `${site}/course`);
  browser = await launch();
  for (let n = 1; n <= times; n++) {
    if (times > 1) console.log(`\nRound ${n} of ${times}`);
    if (args.phase !== 'down') {
      const server = await startApi();
      await together(chosen.filter(j => j.up).map(j => () => walk(browser, j, 'up')), jobs);
      await deadLinks();
      await stop(server);
    }
    if (args.phase !== 'up') await together(chosen.filter(j => j.down).map(j => () => walk(browser, j, 'down')), jobs);
  }
} catch (e) {
  console.error(e.message);
  results.push({ id: 'start', phase: 'up', faults: [e.message], ms: 0 });
} finally {
  await browser?.close();
  for (const it of started) await stop(it);
}

const failed = results.filter(r => r.faults.length);
console.log(`\n${results.length - failed.length} of ${results.length} went through, in ${Math.round((Date.now() - began) / 1000)} s.`);
if (times > 1) for (const [name, runs] of Map.groupBy(results, r => `${r.id}${r.phase === 'down' ? ', API unreachable' : ''}`)) {
  const bad = runs.filter(r => r.faults.length).length;
  if (bad) console.log(`${name}: failed ${bad} of ${runs.length} times`);
}
process.exitCode = failed.length ? 1 : 0;
