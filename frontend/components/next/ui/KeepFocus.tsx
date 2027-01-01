'use client';
// Keeps somebody's place when the button they pressed goes away with the press ("No, thanks", "Try again", the last of a list). The browser
// then has focus nowhere, and a screen reader falls silent or starts at the top of the page. This moves it to the nearest part of the page
// that is still there. A page that knows a better place says so with focusOn(), and that one wins.
import { useEffect } from 'react';

const NAMED = '[role="region"], [role="group"][aria-label], section[aria-labelledby], section[aria-label], form[aria-label], fieldset';
const LOOK_MS = 150, LOOKS = 80; // twelve seconds: what came in the button's place can itself give way to the answer

let keys = false, waiting = false;
/** Whether the last thing somebody used was the keyboard. */
export const byKeyboard = (): boolean => keys;

/** Moves focus once the change that shows the element is on the page. That can take a while: a step's code may still be on its way.
 *  Whoever presses something else meanwhile keeps the place they chose. */
export function focusOn(id: string) {
  const until = Date.now() + 15_000;
  let timer: ReturnType<typeof setTimeout>;
  const stop = () => { waiting = false; clearTimeout(timer); for (const n of ['keydown', 'pointerdown']) document.removeEventListener(n, stop, true); };
  const go = () => {
    const el = document.getElementById(id);
    if (!el && Date.now() < until) { timer = setTimeout(go, 50); return; }
    stop();
    el?.focus();
  };
  waiting = true;
  timer = setTimeout(() => { for (const n of ['keydown', 'pointerdown']) document.addEventListener(n, stop, true); go(); });
}

/** Where a control was: everything around it up to its dialog or the page, with what stood before and after each. */
interface Place { el: HTMLElement; before: Element | null; after: Element | null }
const placesOf = (el: Element): Place[] => {
  const all: Place[] = [];
  for (let p = el as HTMLElement | null; p; p = p.parentElement) { all.push({ el: p, before: p.previousElementSibling, after: p.nextElementSibling }); if (p.matches('dialog, main')) break; }
  return all;
};
const there = (el: Element | null): el is HTMLElement => el instanceof HTMLElement && el.isConnected && el.checkVisibility();

/** The nearest part with a name; or else what stood beside the part that went, from its heading. */
function nearest(places: Place[]): HTMLElement | null {
  const at = places.findIndex(p => there(p.el));
  if (at < 0) return null;
  const named = places.slice(at).find(p => p.el.matches(NAMED));
  if (named) return named.el;
  const beside = at > 0 ? [places[at - 1].after, places[at - 1].before].find(there) : undefined;
  return (beside && (beside.matches(NAMED) ? beside : [...beside.querySelectorAll('h1, h2, h3, h4')].find(there) ?? beside)) ?? places[places.length - 1].el;
}

/** Rendered once by the shell. */
export function KeepFocus() {
  useEffect(() => {
    let last: Element | null = null, around: Place[] = [], page: Place[] = [], timer: ReturnType<typeof setInterval> | undefined;
    const at = (e: FocusEvent) => {
      last = e.target as Element;
      around = placesOf(last);
      if (!last.closest('dialog')) page = around; // where a dialog was opened from, for when that button is gone too
    };
    const look = () => {
      if (waiting || !last || (document.activeElement && document.activeElement !== document.body)) return;
      if (there(last) && !last.matches(':disabled')) return; // it is still there: they pressed beside it
      const open = [...document.querySelectorAll<HTMLElement>('dialog[open]')].at(-1);
      const to = (open ? nearest(around) ?? open : last.closest('dialog') || around.at(-1)?.el.matches('dialog') ? nearest(page) : nearest(around)) ?? document.getElementById('content');
      for (const el of [to, document.getElementById('content')]) {
        if (!el) continue;
        if (!el.hasAttribute('tabindex')) el.tabIndex = -1;
        el.focus({ preventScroll: true });
        if (document.activeElement === el) return;
      }
    };
    const used = (e: Event) => {
      if (e.type === 'keydown') keys = true;
      if (e.type === 'pointerdown') { keys = false; last = null; clearInterval(timer); return; } // a button that takes the press takes the focus next
      clearInterval(timer);
      let n = 0;
      timer = setInterval(() => { look(); if (++n >= LOOKS) clearInterval(timer); }, LOOK_MS);
    };
    document.addEventListener('focusin', at);
    for (const n of ['keydown', 'pointerdown', 'click']) document.addEventListener(n, used, true);
    return () => {
      clearInterval(timer);
      document.removeEventListener('focusin', at);
      for (const n of ['keydown', 'pointerdown', 'click']) document.removeEventListener(n, used, true);
    };
  }, []);
  return null;
}
