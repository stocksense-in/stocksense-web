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
  const go = () => {
    const el = document.getElementById(id);
    if (!waiting) return;
    if (!el && Date.now() < until) { setTimeout(go, 50); return; }
    waiting = false;
    el?.focus();
  };
  waiting = true;
  setTimeout(go);
}

/** Where a control was: everything around it up to its dialog or the page, with what stood after and before each. */
type Place = [el: Element, after: Element | null, before: Element | null];
const placesOf = (el: Element | null): Place[] => (el ? [[el, el.nextElementSibling, el.previousElementSibling], ...(el.matches('dialog, main') ? [] : placesOf(el.parentElement))] : []);
const there = (el: Element | null | undefined) => !!el?.isConnected && el.checkVisibility();

/** The nearest part with a name; or else what stood beside the part that went, from its heading. */
function nearest(places: Place[]) {
  const at = places.findIndex(p => there(p[0]));
  if (at < 0) return null;
  const beside = places[at - 1]?.slice(1).find(there);
  return places.slice(at).find(p => p[0].matches(NAMED))?.[0] ?? (beside?.matches(NAMED) ? beside : [...beside?.querySelectorAll('h1, h2, h3, h4') ?? []].find(there) ?? beside) ?? places[places.length - 1][0];
}

/** Rendered once by the shell. */
export function KeepFocus() {
  useEffect(() => {
    let last: Element | null = null, around: Place[] = [], page: Place[] = [], timer: ReturnType<typeof setInterval> | undefined, n = 0;
    const look = () => {
      if (++n > LOOKS) clearInterval(timer);
      const now = document.activeElement;
      if (waiting || !last || (now && now !== document.body)) return;
      if (there(last) && !last.matches(':disabled')) { (last as HTMLElement).focus({ preventScroll: true }); return; } // it was hidden for a moment and is back
      const open = [...document.querySelectorAll('dialog[open]')].at(-1);
      for (const el of [open ? nearest(around) ?? open : nearest(around.at(-1)?.[0].matches('dialog') ? page : around), document.getElementById('content')] as (HTMLElement | null)[]) {
        if (!el) continue;
        if (!el.hasAttribute('tabindex')) el.tabIndex = -1;
        el.focus({ preventScroll: true });
        if (document.activeElement === el) return;
      }
    };
    const on = (e: Event) => {
      if (e.type === 'focusin') {
        last = e.target as Element;
        around = placesOf(last);
        if (!last.closest('dialog')) page = around; // where a dialog was opened from, for when that button is gone too
        return;
      }
      clearInterval(timer);
      if (e.type !== 'click') waiting = false;
      if (e.type === 'pointerdown') { keys = false; last = null; return; } // a button that takes the press takes the focus next
      if (e.type === 'keydown') keys = true;
      n = 0;
      timer = setInterval(look, LOOK_MS);
    };
    const all = ['focusin', 'keydown', 'pointerdown', 'click'];
    for (const t of all) document.addEventListener(t, on, true);
    return () => { clearInterval(timer); for (const t of all) document.removeEventListener(t, on, true); };
  }, []);
  return null;
}
