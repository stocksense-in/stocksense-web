// node --test lib/offline.test.ts
// Runs the worker's real file with a pretend browser around it. scripts/offline-check.mjs does the same with a real one.
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';

import { lessonHref, movedTo } from './addresses.ts';
import { COURSES } from './course.ts';
import { PATHS } from './nav.ts';
import { CACHE_PREFIX, KEPT_DATA, OFFLINE_FALLBACK, OFFLINE_PAGES, offlineOn, under, workerConfig, workerSource } from './offline.ts';
import { SHARE_TARGET, SHARED } from './shared.ts';

const file = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const SITE = 'https://x.in', API = 'https://api.x.in';
const lessons = COURSES.flatMap(c => c.lessons).map(l => lessonHref(l.id));
const config = (version = 'one', more: Partial<Parameters<typeof workerConfig>[0]> = {}) =>
  ({ ...workerConfig({ version, paths: OFFLINE_PAGES.map(p => PATHS[p]), lessons, api: API, share: { path: SHARE_TARGET.action, to: SHARED, hold: 30 }, ...more }), wait: 30 });

type Answer = Response | 'gone' | 'hangs';
type Handler = (event: Record<string, unknown>) => void;

/** A browser with one worker's file in it. `store` can be handed on to the next version. */
function browser(code: string, answers: (url: string) => Answer, store = new Map<string, Map<string, Response>>()) {
  const full = (k: string | { url: string }) => new URL(typeof k === 'string' ? k : k.url, SITE).href;
  const cache = (name: string) => {
    const m = store.get(name)!;
    return { match: async (k: string) => m.get(full(k))?.clone(), put: async (k: string, r: Response) => { m.set(full(k), r); } };
  };
  const caches = {
    open: async (n: string) => { if (!store.has(n)) store.set(n, new Map()); return cache(n); },
    has: async (n: string) => store.has(n), keys: async () => [...store.keys()], delete: async (n: string) => store.delete(n),
    match: async (k: string, { cacheName }: { cacheName: string }) => (store.has(cacheName) ? cache(cacheName).match(k) : undefined),
  };
  const asked: string[] = [], on: Record<string, Handler[]> = {};
  let removed = false;
  const fetch = (r: string | { url: string }) => {
    const url = full(r); asked.push(url);
    const a = answers(url);
    return a === 'hangs' ? new Promise(() => {}) : a === 'gone' ? Promise.reject(new TypeError('no connection')) : Promise.resolve(a.clone());
  };
  const self = {
    addEventListener: (n: string, h: Handler) => { (on[n] ??= []).push(h); }, location: new URL(`${SITE}/sw.js`), skipWaiting: async () => {},
    clients: { claim: async () => {} }, registration: { unregister: async () => { removed = true; } },
  };
  class Redirecting extends Response { static redirect(to: string, status = 302) { return new Response(null, { status, headers: { location: to } }); } } // Node wants a full address here, browsers don't
  vm.runInNewContext(code, { self, caches, fetch, URL, Response: Redirecting, Promise, setTimeout, clearTimeout });
  const run = async (name: string, event: Record<string, unknown> = {}) => {
    const waits: Promise<unknown>[] = [];
    let answer: Promise<Response> | undefined;
    for (const h of on[name] ?? []) h({ ...event, waitUntil: (p: Promise<unknown>) => waits.push(p), respondWith: (p: Promise<Response>) => { answer = p; } });
    return { answer, done: () => Promise.all(waits) };
  };
  const ask = async (url: string, mode = 'cors') => (await run('fetch', { request: { url: full(url), method: 'GET', mode } })).answer;
  return {
    store, asked, run, ask, removed: () => removed, open: (path: string) => ask(path, 'navigate'),
    start: async () => { await (await run('install')).done(); await (await run('activate')).done(); },
  };
}

const page = (path: string, tag = 'a') => new Response(`<p>${path} ${tag}</p><script src="/_next/static/chunks/${tag}.js"></script><link href="/_next/static/f.woff2?dpl=9">`, { headers: { etag: `${path}${tag}` } });
const up = (tag = 'a') => (url: string): Answer => {
  const { origin, pathname } = new URL(url);
  return origin === API ? Response.json({ from: pathname, tag }) : pathname.startsWith('/_next') ? new Response(pathname) : page(pathname, tag);
};
const code = (version = 'one') => workerSource(config(version), file('offline/worker.js'));
const body = async (r: Promise<Response> | undefined) => (await r)!.text();

test('every page that works offline exists, and every lesson lies under one of them', () => {
  for (const p of OFFLINE_PAGES) assert.ok(existsSync(new URL(`../app${PATHS[p]}/page.tsx`, import.meta.url)));
  assert.ok(existsSync(new URL(`../app${OFFLINE_FALLBACK}/page.tsx`, import.meta.url)));
  const c = config();
  assert.deepEqual(c.pages, ['/course', '/crash', '/first-order']);
  for (const k of c.keep) assert.ok(under(c.pages, k), k);
  assert.equal(under(c.pages, '/courses'), false);
  assert.deepEqual(c.keep, [...c.pages, ...lessons]);
  assert.deepEqual(config('one', { lessons: ['/course/tips?x=1', '/course#a'] }).keep, [...c.pages, '/course/tips']);
});

test('no answer of the API is kept but finished history, and nothing else says otherwise', async () => {
  assert.deepEqual(KEPT_DATA, ['/learn/crashes']);
  const b = browser(code(), up());
  await b.start();
  for (const p of ['/stocks/INFY', '/market/indices', '/mf/funds/1', '/learn/crashes?x=1', '/learn/sip-history', '/stocks/search?q=a'])
    assert.equal(await b.ask(API + p), undefined, `${p} is touched`);
  assert.deepEqual([...b.store.get('stocksense-one')!.keys()].filter(k => !k.startsWith(SITE)), [`${API}/learn/crashes`]);
  // Every fall in it was over long before the 30 days that SEBI asks for.
  const { episodes } = JSON.parse(file('../backend/data/crash_replay.json')) as { episodes: { path: [string, number][]; end: string }[] };
  for (const e of episodes) assert.ok(e.path.at(-1)![0] < '2026-01-01' && e.end < '2026-01-01');
});

test('a page is kept whole, with the files it names', async () => {
  const b = browser(code(), up());
  await b.start();
  const keys = [...b.store.get('stocksense-one')!.keys()].map(k => k.replace(SITE, ''));
  for (const k of ['/course', '/crash', '/first-order', OFFLINE_FALLBACK, '/_next/static/chunks/a.js', '/_next/static/f.woff2?dpl=9']) assert.ok(keys.includes(k), k);
  const broken = browser(code(), url => (url.endsWith('a.js') ? new Response('', { status: 404 }) : up()(url)));
  await assert.rejects(broken.start()); // the version before stays in charge
  // Cut off half way, the next try goes on from there.
  let line = 5;
  const store = new Map<string, Map<string, Response>>();
  await assert.rejects(browser(code(), url => (line-- > 0 ? up()(url) : 'gone'), store).start());
  const again = browser(code(), up(), store);
  await again.start();
  assert.ok(!again.asked.includes(`${SITE}/course`) && again.asked.includes(`${SITE}/course/tips`));
});

test('the network is asked first, and what is kept is shown when it fails, breaks or takes too long', async () => {
  let now: (url: string) => Answer = up();
  const b = browser(code(), url => now(url));
  await b.start();
  now = up('newer');
  assert.match(await body(b.open('/course?x=1')), /newer/);
  now = up();
  await b.open('/course');
  await new Promise(r => setTimeout(r, 5));
  for (const bad of ['gone', 'hangs', new Response('', { status: 503 })] as Answer[]) {
    now = () => bad;
    assert.match(await body(b.open('/course?x=1')), /\/course/);
    assert.match(await body(b.ask(`${API}/learn/crashes`)), /learn\/crashes/);
  }
  now = () => new Response('not here', { status: 404 });
  assert.equal(await body(b.open('/course')), 'not here');
});

test('every other page is never kept, and gives way to the note that it needs a connection', async () => {
  let now: (url: string) => Answer = up();
  const b = browser(code(), url => now(url));
  await b.start();
  assert.match(await body(b.open('/dashboard')), /\/dashboard/);
  now = () => 'gone';
  assert.match(await body(b.open('/dashboard')), /\/offline/);
  assert.match(await body(b.open('/courses')), /\/offline/);
  assert.equal(await b.ask('/dashboard?_rsc=1'), undefined);
  await assert.rejects(b.ask('/course?_rsc=1')!.then(r => r)); // Next.js then loads the page, which is kept
});

test('without a connection an old lesson address leads where our server would send it', async () => {
  let now: (url: string) => Answer = up();
  const b = browser(code(), url => now(url));
  await b.start();
  now = () => 'gone';
  for (const l of COURSES.flatMap(c => c.lessons)) {
    const res = (await b.open(`/course?lesson=${l.id}`))!;
    assert.equal(res.status, 302);
    assert.equal(new URL(res.headers.get('location')!, SITE).pathname, movedTo('/course', new URLSearchParams({ lesson: l.id })));
  }
  assert.match(await body(b.open('/course?lesson=nosuch')), /\/course/);
  assert.match(await body(b.open('/first-order?from=course&lesson=buying')), /first-order/);
});

test('a lesson the worker didn’t know is kept when it is opened', async () => {
  let now: (url: string) => Answer = up();
  const b = browser(code().replace('"/course/tips"', '"/course/why-invest"'), url => now(url));
  await b.start();
  const { answer, done } = await b.run('fetch', { request: { url: `${SITE}/course/tips`, method: 'GET', mode: 'navigate' } });
  await answer; await done();
  now = () => 'gone';
  assert.match(await body(b.open('/course/tips')), /course\/tips/);
});

test('a new version throws the old one out, and the old worker can’t bring it back', async () => {
  const one = browser(code('one'), up());
  await one.start();
  one.store.set('someone-else', new Map());
  const two = browser(code('two'), up('two'), one.store);
  await two.start();
  assert.deepEqual([...one.store.keys()].sort(), ['someone-else', 'stocksense-two']);
  const { answer, done } = await one.run('fetch', { request: { url: `${SITE}/course`, method: 'GET', mode: 'navigate' } });
  await answer; await done();
  assert.ok(!one.store.has('stocksense-one'));
});

test('a shared message stays in the worker’s memory until the page asks, once, and never goes to our server', async () => {
  const b = browser(code(), up());
  await b.start();
  const before = b.asked.length, kept = JSON.stringify([...b.store].map(([n, m]) => [n, [...m.keys()]]));
  const share = async (text: string | null) => {
    const form = new FormData();
    if (text !== null) form.set('text', text);
    return b.run('fetch', { request: text === null ? { url: SITE + SHARE_TARGET.action, method: 'POST', mode: 'navigate', formData: async () => { throw new TypeError('broken'); } } : new Request(SITE + SHARE_TARGET.action, { method: 'POST', body: form }) });
  };
  const take = async () => { let got: unknown = 'nothing'; await b.run('message', { data: { take: 'shared' }, ports: [{ postMessage: (x: unknown) => { got = x; } }] }); return got as { text: string } | null; };
  const one = await share('Buy MARKED now');
  const res = (await one.answer)!;
  assert.deepEqual([res.status, res.headers.get('location')], [303, '/tip-check#shared']);
  assert.equal((await take())!.text, 'Buy MARKED now');
  assert.equal(await take(), null, 'it is given once');
  await one.done(); // and then the worker may rest or be replaced
  const late = await share('nobody asks');
  await late.answer; await late.done();
  assert.equal(await take(), null, 'it is forgotten after a while');
  const first = await share('first'); await first.answer;
  const second = await share('second'); await second.answer; await first.done();
  assert.equal((await take())!.text, 'second');
  const broken = await share(null);
  assert.equal((await broken.answer)!.status, 303, 'even then it isn’t passed on');
  assert.equal(await take(), null);
  assert.equal(b.asked.length, before);
  assert.equal(JSON.stringify([...b.store].map(([n, m]) => [n, [...m.keys()]])), kept);
  for (const url of ['/tip-check', '/course']) assert.equal((await b.run('fetch', { request: new Request(SITE + url, { method: 'POST', body: 'x' }) })).answer, undefined, 'other posts are left alone');
});

test('the off switch removes the worker and everything of ours, and nothing else', async () => {
  assert.equal(offlineOn('off', 'production'), false);
  assert.equal(offlineOn(undefined, 'development'), false);
  assert.equal(offlineOn(undefined, 'production'), true);
  const b = browser(code(), up());
  await b.start();
  b.store.set('someone-else', new Map());
  const off = browser(file('offline/remove.js'), up(), b.store);
  await off.start();
  assert.deepEqual([...b.store.keys()], ['someone-else']);
  assert.ok(off.removed());
  assert.ok(file('offline/remove.js').includes(`'${CACHE_PREFIX}'`));
  assert.equal(await off.open('/course'), undefined); // it answers nothing
});

test('only these files are the worker’s', () => {
  assert.deepEqual(readdirSync(new URL('../offline', import.meta.url)).sort(), ['remove.js', 'worker.js']);
});
