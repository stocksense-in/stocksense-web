// Somebody using the site: they find things by what is written on them, press and type, and wait for what should appear.
// Names and roles are the ones Chrome gives a screen reader, so a control nobody can name can't be found here either.
import { sleep } from '../browser.mjs';
import { look } from '../ui-checks.mjs';
import { keyboard } from './keyboard.mjs';

/** For the start of every page: its clock is this much ahead, and still running. */
export const aheadBy = ms => `{const Real=Date;Date=class extends Real{constructor(...a){if(a.length)super(...a);else super(Real.now()+${ms})}static now(){return Real.now()+${ms}}}}`;

const PRESSABLE = ['button', 'link', 'tab', 'radio', 'checkbox', 'switch', 'option', 'menuitem', 'DisclosureTriangle'];
const FIELDS = ['textbox', 'searchbox', 'combobox', 'spinbutton'];

const plain = s => (s ?? '').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[\s\u00a0\u202f]+/g, ' ').trim();
/** A string is met by the whole name, or else by its start, so that "Reading a company" finds "Reading a company 5 min". */
const fits = (name, want) => (want instanceof RegExp ? want.test(name) : name.toLowerCase().startsWith(plain(want).toLowerCase()));
const say = w => (typeof w === 'function' ? 'the right address' : w instanceof RegExp ? String(w) : `“${w}”`);

/** Runs in the page: where to press `this`, or why it can't be pressed yet. */
async function placeOf(pressing) {
  const seen = this.nodeType === 1 ? this : this.parentElement;
  let el = seen;
  // A radio or a file field is often a hidden box inside the label people press.
  if (el instanceof HTMLInputElement && /radio|checkbox/.test(el.type) && el.labels?.[0]) el = el.labels[0];
  if (!el.isConnected) return { why: 'it went away' };
  const live = n => Object.keys(n).some(k => k.startsWith('__reactFiber$'));
  if (!live(seen)) return { why: 'its script hasn’t started' };
  el.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' });
  const box = () => { const r = [...el.getClientRects()].find(x => x.width > 1 && x.height > 1); return r && [r.x + r.width / 2, r.y + r.height / 2]; };
  const a = box();
  await new Promise(r => setTimeout(r, 40));
  const b = box();
  if (!a || !b) return { why: 'it has no size' };
  if (Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) > 1) return { why: 'it is moving' };
  const top = document.elementFromPoint(b[0], b[1]);
  if (!top) return { why: 'it is off the screen' };
  if (!el.contains(top) && !top.contains(el)) return { why: `it is covered by ${top.tagName.toLowerCase()} “${top.textContent.trim().slice(0, 50)}”` };
  // A phone can show a part of a page that is laid out larger, and a press counts from the edge of the screen.
  const v = window.visualViewport, on = { x: (b[0] - v.offsetLeft) * v.scale, y: (b[1] - v.offsetTop) * v.scale };
  if (!pressing) return on;
  // Whether the press gets there: a page that is still filling up can move between here and the press.
  window.__missed = null;
  window.addEventListener('click', e => {
    if (!el.isConnected || el.contains(e.target) || e.target === top) return;
    const other = e.target.closest('a[href], button, input, select, textarea, summary, label');
    window.__missed = other ? `“${(other.innerText || other.name || other.tagName).trim().slice(0, 50)}”` : 'nothing';
  }, { capture: true, once: true });
  return on;
}

/** Runs in the page: whether `this` can be seen without scrolling. */
function inView() {
  const r = (this.labels?.[0] ?? this).getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2;
  const top = r.width && r.height && document.elementFromPoint(x, y);
  return !!top && (this.contains(top) || top.contains(this));
}

export function person(tab, { site, api, patience = 15000, note = () => {}, keys = false, looks = false }) {
  const me = { tab, links: new Map(), faults: [], step: 'arriving' };
  // Chrome's advice on timing, not a fault: Next asks for a page's styles early, and a slow computer uses them late.
  const allowed = [/was preloaded using link preload but not used/];
  const node = (id, fn, ...args) => tab.cdp('DOM.resolveNode', { backendNodeId: id })
    .then(({ object }) => tab.cdp('Runtime.callFunctionOn', { objectId: object.objectId, functionDeclaration: String(fn), arguments: args.map(value => ({ value })), returnByValue: true, awaitPromise: true }))
    .then(r => { if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text); return r.result.value; });

  /** Tries until it works or patience runs out; `fn` gives a result, or throws what is still missing. */
  async function until(what, fn, most = patience) {
    me.step = what; note(what); tab.trail.push({ at: Date.now(), what: `— ${what}` });
    const end = Date.now() + most;
    for (let last; ;) {
      try { return await fn(); } catch (e) { last = e; }
      if (Date.now() > end) throw new Error(`${what}: ${last.message}`);
      await sleep(80);
    }
  }

  /** What a screen reader would list, in the page's order. */
  async function things() {
    const { nodes } = await tab.cdp('Accessibility.getFullAXTree');
    const byId = new Map(nodes.map(n => [n.nodeId, n]));
    const order = [], walk = id => { const n = byId.get(id); if (n) { order.push(n); n.childIds?.forEach(walk); } }; // Chrome lists them level by level
    walk(nodes[0]?.nodeId);
    return order.filter(n => !n.ignored && n.backendDOMNodeId).map(n => ({
      id: n.backendDOMNodeId, role: n.role?.value, name: plain(n.name?.value), value: n.value?.value,
      ...Object.fromEntries((n.properties ?? []).map(p => [p.name, p.value?.value])),
      within: () => { const up = []; for (let p = byId.get(n.parentId); p; p = byId.get(p.parentId)) if (!p.ignored) up.push(plain(p.name?.value)); return up; },
    }));
  }

  async function find(want, { roles, inside, nth = 0 }) {
    const all = (await things()).filter(t => roles.includes(t.role) && fits(t.name, want) && (!inside || t.within().some(n => n && fits(n, inside))));
    const exact = want instanceof RegExp ? [] : all.filter(t => t.name.toLowerCase() === plain(want).toLowerCase());
    const alike = exact.length ? exact : all;
    // Of several alike, people press the one in front of them.
    let found = alike.at(nth);
    if (!nth && alike.length > 1) for (const t of alike.slice(0, 5)) if (await node(t.id, inView).catch(() => false)) { found = t; break; }
    if (!found) throw new Error('it isn’t on the screen');
    if (found.disabled) throw new Error('it is greyed out');
    return found;
  }

  const hands = keys ? keyboard({ tab, node, me, note }) : null;
  async function click(id, role) {
    await noteWidth();
    if (hands) return hands.press(id, role);
    const at = await node(id, placeOf, true);
    if (at.why) throw new Error(at.why);
    const p = { x: at.x, y: at.y, button: 'left', clickCount: 1 };
    await tab.cdp('Input.dispatchMouseEvent', { type: 'mouseMoved', x: at.x, y: at.y });
    await tab.cdp('Input.dispatchMouseEvent', { type: 'mousePressed', ...p });
    await tab.cdp('Input.dispatchMouseEvent', { type: 'mouseReleased', ...p });
    const hit = await tab.run(() => { const m = window.__missed; window.__missed = null; return m; }).catch(() => null); // no answer: the press led to another page
    if (hit && hit !== 'nothing') me.faults.push(`${me.step}: the page moved under the finger, and ${hit} was pressed`);
    if (hit) throw new Error('the page moved as it was pressed');
  }

  /** Remembers every link to our own pages, and checks links to a part of this page now. */
  /** A page wider than the screen has to be dragged about on a phone, and part of it is out of sight. */
  async function noteWidth() {
    const { at, wide } = await tab.run(() => ({ at: location.pathname, wide: location.protocol === 'about:' ? 0 : document.documentElement.scrollWidth })).catch(() => ({ wide: 0 }));
    if (wide > tab.width) me.faults.push(`${at}: the page is ${wide} px wide on a screen of ${tab.width}, while ${me.step}`);
  }
  /** With `looks`: everything a script can see wrong on the screen of each step, the steps behind a button included. */
  let shown = '';
  async function noteLook() {
    // Once it stands still: words that are fading in have no colour of their own yet.
    const state = await tab.run(async () => {
      for (const end = Date.now() + 1500; Date.now() < end && document.getAnimations().some(a => a.playState === 'running' && a.effect?.getComputedTiming().iterations !== Infinity);) await new Promise(r => setTimeout(r, 50));
      return document.querySelector('h1') ? location.pathname + document.body.innerText.length + (document.querySelector('dialog[open]')?.innerText.length ?? '') : '';
    }).catch(() => '');
    if (!state || state === shown) return;
    shown = state;
    await me.film?.();
    let list = await tab.run(look, looks).catch(() => []);
    // A fault that is gone in a moment was something on its way in.
    if (list.length) { await sleep(700); const again = new Set((await tab.run(look, looks).catch(() => [])).map(f => f.kind + f.el + f.what)); list = list.filter(f => again.has(f.kind + f.el + f.what)); }
    for (const f of list) {
      const what = `${await tab.run(() => location.pathname)}: ${f.kind} ${f.el} ${f.what}`;
      if (!me.faults.includes(what)) me.faults.push(what);
    }
  }
  async function noteLinks() {
    await noteWidth();
    if (looks) await noteLook();
    const { at, hrefs, lost } = await tab.run(() => {
      const mine = [...document.querySelectorAll('a[href]')].filter(a => a.origin === location.origin);
      const here = a => a.pathname === location.pathname && a.search === location.search && a.hash.length > 1;
      return {
        at: location.pathname,
        hrefs: [...new Set(mine.map(a => a.pathname + a.search))].filter(h => h !== location.pathname + location.search),
        lost: mine.filter(here).filter(a => !document.getElementById(decodeURIComponent(a.hash.slice(1)))).map(a => `“${a.textContent.trim()}” leads to ${a.hash}, which isn’t on the page`),
      };
    }).catch(() => ({ hrefs: [], lost: [] })); // between two pages
    for (const h of hrefs) if (!me.links.has(h)) me.links.set(h, at);
    me.faults.push(...lost.map(what => `${at}: ${what}`));
  }

  /** Cuts the page off from the API, or lets it through again, as a phone in a lift does. */
  me.cutOff = async off => {
    me.step = off ? 'losing the connection' : 'getting the connection back'; note(me.step);
    await tab.cdp('Network.setBlockedURLs', { urls: off ? [`${api}/*`] : [] });
    if (off) allowed.push(/ERR_BLOCKED_BY_CLIENT/, /^inspector /);
  };

  /** No connection at all: neither the site nor the API. */
  me.noConnection = async off => {
    me.step = off ? 'losing every connection' : 'getting the connection back'; note(me.step);
    await tab.offline(off);
    if (off) allowed.push(/ERR_INTERNET_DISCONNECTED/);
  };

  /** Every answer takes this long to start, as on a weak signal; 0 is as usual. */
  me.slow = async ms => {
    me.step = ms ? 'on a weak signal' : 'with a good signal again'; note(me.step);
    await tab.cdp('Network.emulateNetworkConditions', { offline: false, latency: ms, downloadThroughput: -1, uploadThroughput: -1 });
  };

  /** Comes back after some days: every page from now on has a later clock. */
  me.later = async days => {
    me.step = `coming back after ${days} days`; note(me.step);
    await tab.cdp('Page.addScriptToEvaluateOnNewDocument', { source: aheadBy(days * 86_400_000) });
  };

  const act = async (what, fn) => { await noteLinks(); return until(what, fn); };

  Object.assign(me, {
    things,
    /** Types an address. */
    async go(path) {
      me.step = `opening ${path}`; note(me.step);
      await noteLinks();
      const { errorText } = await tab.cdp('Page.navigate', { url: site + path });
      if (errorText) throw new Error(`opening ${path}: ${errorText}`);
      await until(`opening ${path}`, async () => { if (!await tab.run(() => document.readyState !== 'loading' && !!document.querySelector('h1'))) throw new Error('no heading'); });
    },
    async reload() {
      me.step = 'reloading';
      await tab.run(() => { window.__before = true; });
      await tab.cdp('Page.reload');
      await until('reloading', async () => { if (await tab.run(() => window.__before || document.readyState === 'loading')) throw new Error('it is still the old page'); });
    },
    back: () => act('pressing Back', () => tab.run(() => { history.back(); })),
    /** Presses a button, link, tab, choice… by its name. `inside` is the name of a dialog or section around it, and `under`
     *  what it may be folded away beneath: that is opened first when it is closed. */
    press: (name, { role, inside, nth, under } = {}) => act(`pressing ${say(name)}${inside ? ` in ${say(inside)}` : ''}`, async () => {
      let it;
      try { it = await find(name, { roles: role ? [role] : PRESSABLE, inside, nth }); } catch (e) {
        const fold = under && await find(under, { roles: ['button', 'DisclosureTriangle'] }).catch(() => null);
        if (fold && !fold.expanded) await click(fold.id, fold.role);
        throw e;
      }
      await click(it.id, it.role);
    }),
    has: async (name, o = {}) => { try { await find(name, { roles: o.role ? [o.role] : PRESSABLE, ...o }); return true; } catch { return false; } },
    /** Empties a field and types in it. */
    type: (label, value, { inside, nth } = {}) => act(`typing in ${say(label)}`, async () => {
      const f = await find(label, { roles: FIELDS, inside, nth });
      if (hands) await hands.type(f.id, value);
      else {
        await click(f.id);
        await node(f.id, function () { this.focus(); this.select?.(); });
        await tab.cdp('Input.insertText', { text: String(value) });
      }
      const got = await node(f.id, function () { return this.value; });
      if (got.replace(/[,\s]/g, '') !== String(value).replace(/[,\s]/g, '')) throw new Error(`it holds “${got}”`);
    }),
    /** Picks from a drop-down list. */
    pick: (label, option, { inside } = {}) => act(`picking ${say(option)} in ${say(label)}`, async () => {
      const f = await find(label, { roles: ['combobox', 'listbox', 'MenuListPopup'], inside });
      if ((await node(f.id, placeOf)).why) throw new Error((await node(f.id, placeOf)).why);
      if (hands) await hands.reach(f.id);
      const done = await node(f.id, function (text) {
        const o = [...this.options].find(x => x.label.toLowerCase().startsWith(text.toLowerCase()));
        if (!o) return `it offers ${[...this.options].map(x => x.label).join(', ')}`;
        Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(this, o.value);
        this.dispatchEvent(new Event('input', { bubbles: true })); this.dispatchEvent(new Event('change', { bubbles: true }));
        return '';
      }, option);
      if (done) throw new Error(done);
    }),
    /** Hands the page a file, as its file button would. */
    give: file => act(`choosing ${file.split(/[\\/]/).pop()}`, async () => {
      const { result } = await tab.cdp('Runtime.evaluate', { expression: 'document.querySelector("dialog[open] input[type=file]") ?? document.querySelector("input[type=file]")' });
      if (!result.objectId) throw new Error('no file field');
      if (await tab.run(() => (document.querySelector('dialog[open] input[type=file]') ?? document.querySelector('input[type=file]')).disabled)) throw new Error('it isn’t ready for a file');
      if (!await tab.run(() => { const i = document.querySelector('dialog[open] input[type=file]') ?? document.querySelector('input[type=file]'); return Object.keys(i).some(k => k.startsWith('__reactFiber$')); })) throw new Error('its script hasn’t started');
      if (hands) {
        const { node: field } = await tab.cdp('DOM.describeNode', { objectId: result.objectId });
        if (await node(field.backendNodeId, function () { return this.tabIndex >= 0 && this.checkVisibility(); })) await hands.reach(field.backendNodeId);
      }
      await tab.cdp('DOM.setFileInputFiles', { files: [file], objectId: result.objectId });
      if (hands) { await hands.keeps(await tab.run(() => location.pathname), 'once the file is chosen'); await hands.heard(); }
    }),
    key: async (key, o) => { me.step = `pressing the ${key} key`; note(me.step); if (hands && key === 'Escape') await hands.escape(); else await tab.key(key, o); },
    /** Types into whatever has the focus. */
    write: async text => { me.step = `typing “${text}”`; note(me.step); await tab.cdp('Input.insertText', { text }); },
    /** Waits until the page says this. */
    sees: (want, most) => until(`waiting to see ${say(want)}`, async () => {
      const text = plain(await tab.run(() => document.body?.innerText ?? ''));
      if (!(want instanceof RegExp ? want.test(text) : text.toLowerCase().includes(plain(want).toLowerCase()))) throw new Error('it never came');
      return want instanceof RegExp ? want.exec(text) : true;
    }, most),
    gone: want => until(`waiting for ${say(want)} to go`, async () => {
      const text = plain(await tab.run(() => document.body?.innerText ?? ''));
      if (want instanceof RegExp ? want.test(text) : text.toLowerCase().includes(plain(want).toLowerCase())) throw new Error('it is still there');
    }),
    /** Waits for something that can be pressed, without pressing it. */
    shown: (want, o = {}) => until(`waiting for ${say(want)} to be there`, () => find(want, { roles: PRESSABLE, ...o })),
    /** Waits until the focus is in the open sheet with this title; or, without one, on the control with this name and in no sheet. */
    focusIn: title => until(`waiting for the focus in the sheet ${say(title)}`, async () => {
      const at = await tab.run(() => { const d = [...document.querySelectorAll('dialog[open]')].at(-1), by = d?.getAttribute('aria-labelledby'); return { title: d && (d.getAttribute('aria-label') ?? document.getElementById(by)?.textContent ?? ''), in: !!d?.contains(document.activeElement) && document.activeElement.checkVisibility() }; });
      if (!fits(at.title ?? '', title)) throw new Error(at.title ? `the sheet open is “${at.title}”` : 'no sheet is open');
      if (!at.in) throw new Error('the focus is behind it');
    }),
    focusAt: name => until(`waiting for the focus on ${say(name)}`, async () => {
      const at = await tab.run(() => { const e = document.activeElement; return { open: !!document.querySelector('dialog[open]'), name: e === document.body ? '' : e.getAttribute('aria-label') ?? e.innerText.replace(/\s+/g, ' ').trim() }; });
      if (at.open) throw new Error('a sheet is still open');
      if (!fits(at.name, name)) throw new Error(at.name ? `it is on “${at.name.slice(0, 60)}”` : 'it is nowhere');
    }),
    /** Waits until the field the page sends somebody back to has the focus, is marked wrong, and its message belongs to it. */
    sentBack: (field, why) => until(`waiting to be sent back to ${say(field)}`, async () => {
      const at = await tab.run(() => { const e = document.activeElement; return { name: (e?.getAttribute('aria-label') || e?.labels?.[0]?.textContent || '').trim(), wrong: e?.getAttribute('aria-invalid') === 'true', why: (e?.getAttribute('aria-describedby') ?? '').split(' ').map(i => document.getElementById(i)?.textContent ?? '').join(' ') }; });
      if (!fits(at.name, field)) throw new Error(`the focus is at “${at.name}”`);
      if (!at.wrong) throw new Error('the field isn’t marked as wrong');
      if (!plain(at.why).toLowerCase().includes(plain(why).toLowerCase())) throw new Error(`its message is “${at.why}”`);
    }),
    heading: want => until(`waiting for the heading ${say(want)}`, () => find(want, { roles: ['heading'] })),
    /** Waits for the address to be this one. */
    arrives: want => until(`waiting to arrive at ${say(want)}`, async () => {
      const at = await tab.run(() => location.pathname + location.search);
      if (!(want instanceof RegExp ? want.test(at) : typeof want === 'function' ? want(at) : at === want)) throw new Error(`the address is ${at}`);
      return at;
    }),
    /** Any other fact about the page: `fn` runs there and gives a truthy value once it holds. */
    holds: (what, fn, ...args) => until(what, async () => { const v = await tab.run(fn, ...args); if (!v) throw new Error('it doesn’t hold'); return v; }),
    /** What the browser has saved for the site: { key: value }. */
    kept: () => tab.run(() => Object.fromEntries(Object.entries({ ...localStorage }))),
    /** A console line or a failed request this journey means to cause. */
    expects: pattern => { allowed.push(pattern); },
    /** What went wrong on the way without stopping anyone. */
    async leaves({ apiDown = false } = {}) {
      await noteLinks();
      for (const end = Date.now() + 3000; Date.now() < end && Date.now() - tab.quietSince < 700;) await sleep(50); // lets a late error arrive
      const meant = s => allowed.some(p => p.test(s)) || (apiDown && s.includes(api));
      return [...new Set([
        ...me.faults,
        ...tab.console.filter(c => !meant(c)).map(c => `console: ${c}`),
        ...tab.refused.filter(r => !meant(`${r.status} ${r.url}`)).map(r => `answered ${r.status}: ${r.url}`),
        ...tab.failed.filter(f => !meant(f)).map(f => `failed: ${f}`),
      ])];
    },
    /** For the report: what was on the screen. */
    async looksLike() {
      const at = await tab.run(() => location.pathname + location.search).catch(() => '?');
      const list = (await things().catch(() => [])).filter(t => ['heading', 'alert', ...PRESSABLE, ...FIELDS].includes(t.role) && t.name).map(t => `${t.role} “${t.name.slice(0, 70)}”${t.disabled ? ' (greyed out)' : ''}`);
      return `at ${at}, with:\n      ${list.slice(0, 60).join('\n      ')}`;
    },
  });
  return me;
}
