// Somebody who has only the keys: Tab and Shift+Tab to get somewhere, the arrows within a group of choices, Enter and Space to
// press. Used by `npm run journeys -- --keys`, so every journey can be walked without a mouse. Next to getting through, it
// notices what would stop such a person: a control Tab never reaches, focus that can't be seen or is covered, focus that is lost
// when a step or a sheet opens or closes, and words read out on every key while they type.
import { sleep } from '../browser.mjs';
import { face, focusNow } from '../ui-checks.mjs';

/** Runs at the start of every page: keeps what a screen reader would be told to read out. */
function listen() {
  window.__said = [];
  const LIVE = '[aria-live="polite"], [aria-live="assertive"], [role="status"]:not([aria-live="off"]), [role="alert"], output:not([aria-live="off"])';
  const words = el => el.textContent.trim().replace(/\s+/g, ' ');
  const last = new WeakMap();
  const tell = el => { const t = words(el); if (last.get(el) === t) return; last.set(el, t); if (t) window.__said.push(t.slice(0, 200)); };
  new MutationObserver(all => {
    const now = new Set();
    for (const m of all) {
      const at = (m.target.nodeType === 1 ? m.target : m.target.parentElement)?.closest(LIVE);
      if (at?.getAttribute('aria-atomic') === 'false') { for (const n of m.addedNodes) { const t = n.textContent.trim().replace(/\s+/g, ' '); if (t) window.__said.push(t); } } else if (at) now.add(at);
      for (const n of m.addedNodes) if (n.nodeType === 1) for (const a of [n, ...n.querySelectorAll('[role="alert"]')]) if (a.matches('[role="alert"]')) now.add(a);
    }
    for (const el of now) if (el.isConnected) tell(el);
  }).observe(document, { subtree: true, childList: true, characterData: true });
}
export const KEYBOARD = `(${face})();(${listen})();`;

/** Where the keys are now, in words. */
const here = () => { const e = document.activeElement; return !e || e === document.body ? '' : `${e.tagName.toLowerCase()} “${(e.getAttribute('aria-label') || e.labels?.[0]?.textContent || e.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 60)}”`; };

export function keyboard({ tab, node, me, note }) {
  const fault = what => { const f = `${me.step}: ${what}`; if (!me.faults.includes(f)) me.faults.push(f); };

  /** Goes to a control, or says why the keys don't get there. */
  async function reach(id) {
    const start = await node(id, function () {
      const el = window.__want = this, now = document.activeElement;
      window.__plain = new Map([[el, window.__face(el)]]);
      el.scrollIntoView({ block: 'nearest', behavior: 'instant' });
      const before = now && now !== document.body && !now.contains(el) && !!(now.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_PRECEDING);
      return { there: now === el, back: before, stops: document.querySelectorAll('a[href], button, input, select, textarea, summary, [tabindex="0"]').length };
    });
    if (start.there) return;
    for (let i = 0, last = ''; i < start.stops + 5; i++) {
      await tab.key('Tab', { shift: start.back });
      // With reduced motion every change still takes a moment (1 ms), so the next frame is the first that shows it.
      await tab.run(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
      const now = await tab.run(focusNow);
      for (const m of now?.marks ?? []) if (!/looks the same/.test(m)) fault(`at ${now.el} “${now.what}” focus is ${m}`);
      const at = await tab.run(() => {
        const el = document.activeElement, want = window.__want;
        if (el === want) return 'there';
        const group = e => (e.type === 'radio' ? `radio ${e.name}` : e.closest('[role="radiogroup"], [role="tablist"]'));
        const mine = /radio|tab/.test(want.getAttribute('role') ?? want.type ?? '') && group(want);
        return mine && el && el !== document.body && group(el) === mine ? 'group' : '';
      });
      if (at === 'there') {
        if (now?.marks.some(m => /looks the same/.test(m))) fault(`${now.el} “${now.what}” looks the same with focus as without`);
        return;
      }
      if (at === 'group') {
        // Within a group the arrows go on, choosing as they go.
        for (let n = 0; n < 40; n++) {
          await tab.key('ArrowDown');
          if (await tab.run(() => document.activeElement === window.__want)) return;
          const stuck = await tab.run(here);
          if (stuck === last) break;
          last = stuck;
        }
      }
    }
    throw new Error(`the Tab key doesn’t get there (from ${start.back ? 'below' : 'above'})`);
  }

  /** Focus must stay somewhere. React may put it there a moment later. */
  async function keeps(from, what) {
    const end = Date.now() + 1200;
    for (await sleep(120); ; await sleep(60)) {
      const now = await tab.run(() => ({ at: location.pathname, lost: !document.activeElement || document.activeElement === document.body || !document.activeElement.checkVisibility(), stray: !!document.querySelector('dialog[open]') && !document.activeElement?.closest('dialog[open]') })).catch(() => null);
      if (!now || now.at !== from) return; // another page: Next reads out its title
      if (!now.lost && !now.stray) break;
      if (Date.now() > end) { fault(now.stray ? 'a dialog opened and focus stayed behind it' : `focus is lost ${what}`); return; }
    }
    note(`    focus: ${await tab.run(here)}`);
  }
  const heard = async () => { const said = await tab.run(() => window.__said.splice(0)).catch(() => []); for (const s of said) note(`    read out: ${s}`); return said; };

  return {
    /** Goes there and presses it. */
    async press(id, role) {
      const from = await tab.run(() => location.pathname);
      if (role === 'option') {
        for (let n = 0; ; n++) {
          if (await node(id, function () { const f = document.activeElement; return f?.getAttribute('aria-activedescendant') === this.id && !!this.id; })) break;
          if (n > 60) throw new Error('the arrow keys don’t get to it');
          await tab.key('ArrowDown');
        }
        await tab.key('Enter');
      } else {
        await reach(id);
        const kind = await tab.run(() => { const e = document.activeElement, r = e.getAttribute('role') ?? e.type; return { space: /radio|checkbox|switch/.test(r), on: (e.type === 'radio' && e.checked) || e.getAttribute('aria-selected') === 'true' }; });
        if (!kind.on) await tab.key(kind.space ? ' ' : 'Enter');
      }
      await keeps(from, 'once it is pressed');
      await heard();
    },
    /** Goes to a field and types letter by letter. */
    async type(id, value) {
      await reach(id);
      await node(id, function () { this.select?.(); });
      await heard();
      let times = 0;
      for (const c of String(value)) {
        await tab.cdp('Input.insertText', { text: c });
        await sleep(25);
        if ((await heard()).length) times++;
      }
      await sleep(150); await heard();
      if (times > 3 && times > String(value).length / 4) fault(`something is read out ${times} times while ${String(value).length} letters are typed`);
    },
    reach, heard, keeps,
    /** Escape closes what is open, and focus goes back to where it was. */
    async escape() {
      const from = await tab.run(() => location.pathname);
      await tab.key('Escape');
      await keeps(from, 'after Escape');
    },
  };
}
