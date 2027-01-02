// What a script can see in a page of the new look. Each function runs inside the page, so it carries everything it uses.
// Each returns faults as { kind, el, what }: `el` says which part of the interface, so that the same fault on many pages reads as one cause.

/** Everything that needs only the page as it stands. `only` picks some kinds. */
export function look(only) {
  const out = [], vw = document.documentElement.clientWidth, phone = vw < 768;
  const root = document.querySelector('dialog[open]') ?? document.body;
  const want = k => !only || only.includes(k);
  const name = el => {
    const one = e => e.tagName.toLowerCase() + [...e.classList].filter(c => !/^(on|off)$/.test(c)).slice(0, 3).map(c => `.${c}`).join('');
    const up = []; let p = el;
    while (p && p !== document.body && up.length < 3) { if (p === el || p.classList.length) up.unshift(one(p)); p = p.parentElement; }
    return up.join(' ');
  };
  const words = el => (el.getAttribute?.('aria-label') || el.textContent || el.id || '').trim().replace(/\s+/g, ' ').slice(0, 60);
  const add = (kind, el, what = '') => { if (want(kind)) out.push({ kind, el: typeof el === 'string' ? el : name(el), what: `${what}${typeof el === 'string' ? '' : ` “${words(el)}”`}`.trim() }); };
  // Words only for screen readers are clipped away on purpose.
  const clipped = el => { for (let p = el; p && p !== document.body; p = p.parentElement) if (/inset\((50|100)%/.test(getComputedStyle(p).clipPath)) return true; return false; };
  const hidden = el => clipped(el) || !el.checkVisibility({ opacityProperty: true, visibilityProperty: true, contentVisibilityAuto: true });
  const seen = el => { if (hidden(el)) return false; const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
  const all = [...root.querySelectorAll('*')].filter(e => !['SCRIPT', 'STYLE', 'OPTION'].includes(e.tagName));

  // sideways
  if (document.documentElement.scrollWidth > vw + 1) add('sideways', 'page', `${document.documentElement.scrollWidth - vw}px wider than the screen`);
  const clips = el => { for (let p = el.parentElement; p && p !== document.documentElement; p = p.parentElement) if (getComputedStyle(p).overflowX !== 'visible') return true; return false; };
  for (const el of all) { const r = el.getBoundingClientRect(); if (r.right > vw + 1 && r.width > 0 && !el.closest('svg') && !clips(el) && seen(el)) { add('sideways', el, `${Math.round(r.right - vw)}px past the edge`); break; } }

  // text cut off, or on top of other text
  const texts = [];
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) {
    const n = walk.currentNode, el = n.parentElement;
    if (!n.data.trim() || !el || ['SCRIPT', 'STYLE', 'OPTION'].includes(el.tagName) || hidden(el)) continue;
    const range = document.createRange(); range.selectNodeContents(n);
    for (const r of range.getClientRects()) if (r.width > 1 && r.height > 1) texts.push({ n, el, r });
  }
  for (const el of all) {
    if (el.closest('svg') || !seen(el) || !el.textContent.trim()) continue;
    const s = getComputedStyle(el);
    if (!/hidden|clip/.test(s.overflowX + s.overflowY)) continue;
    if (el.scrollWidth > el.clientWidth + 1 && s.overflowX !== 'auto' && s.overflowX !== 'scroll') add(s.textOverflow === 'ellipsis' ? 'shortened' : 'cut', el, `${el.scrollWidth - el.clientWidth}px hidden`);
    if (el.scrollHeight > el.clientHeight + 3 && s.overflowY !== 'auto' && s.overflowY !== 'scroll' && s.textOverflow !== 'ellipsis') add('cut', el, `${el.scrollHeight - el.clientHeight}px hidden below`);
  }
  const floats = el => { for (let p = el; p && p !== document.body; p = p.parentElement) if (/fixed|sticky/.test(getComputedStyle(p).position)) return true; return false; };
  // Only the part of a text that shows can be on top of another.
  const shown = t => { let { left, right, top, bottom } = t.r; for (let p = t.el; p && p !== document.body; p = p.parentElement) if (getComputedStyle(p).overflowX !== 'visible') { const c = p.getBoundingClientRect(); left = Math.max(left, c.left); right = Math.min(right, c.right); top = Math.max(top, c.top); bottom = Math.min(bottom, c.bottom); } return right > left && bottom > top ? { ...t, r: { left, right, top, bottom, height: bottom - top } } : null; };
  const flat = texts.filter(t => !floats(t.el)).map(shown).filter(Boolean).sort((a, b) => a.r.top - b.r.top);
  const box = t => { const cut = t.r.height * .2; return { l: t.r.left + 1, r: t.r.right - 1, t: t.r.top + cut, b: t.r.bottom - cut }; };
  for (let i = 0; i < flat.length; i++) {
    const a = box(flat[i]);
    for (let j = i + 1; j < flat.length && flat[j].r.top < a.b; j++) {
      if (flat[i].n === flat[j].n) continue;
      const b = box(flat[j]);
      if (Math.min(a.r, b.r) - Math.max(a.l, b.l) > 1 && Math.min(a.b, b.b) - Math.max(a.t, b.t) > 1) {
        add('overlap', flat[j].el, `over “${flat[i].n.data.trim().slice(0, 30)}”`);
      }
    }
  }

  // size of what can be pressed, with any larger area its ::before or ::after gives it
  const PRESS = 'a[href], button, input:not([type="hidden"]), select, textarea, summary, [role="button"], [role="option"], [role="switch"], [role="tab"]';
  // In a list within a sentence ("Used in A, B and C") each link sits in a span of its own, so the words are one level up.
  const inSentence = el => {
    if (getComputedStyle(el).display !== 'inline') return false;
    const at = el.parentElement.matches('span:not([class])') ? el.parentElement : el;
    return [...at.parentElement.childNodes].some(n => n !== at && n.nodeType === 3 && /[\p{L}\d]{2}/u.test(n.data));
  };
  for (const el of root.querySelectorAll(PRESS)) {
    if (!seen(el) || el.closest('.nx-skip') || inSentence(el)) continue;
    const around = el.closest('label, .nx-input') ?? el, r = around.getBoundingClientRect();
    let w = r.width, h = r.height;
    for (const l of el.labels ?? []) { const b = l.getBoundingClientRect(); w = Math.max(w, b.width); h = Math.max(h, b.height); }
    for (const p of ['::before', '::after']) {
      const s = getComputedStyle(el, p);
      if (s.content === 'none' || s.position !== 'absolute') continue;
      if (getComputedStyle(el).position === 'static') { // it fills a box further up, such as the whole row
        let p = el.parentElement; while (p && getComputedStyle(p).position === 'static') p = p.parentElement;
        if (p && s.inset === '0px') { const b = p.getBoundingClientRect(); w = Math.max(w, b.width); h = Math.max(h, b.height); }
        continue;
      }
      const [t, ri, b, l] = [s.top, s.right, s.bottom, s.left].map(parseFloat);
      if (l < 0 && ri < 0) w = Math.max(w, r.width - l - ri);
      if (t < 0 && b < 0) h = Math.max(h, r.height - t - b);
    }
    const size = `${Math.round(w)}×${Math.round(h)}`;
    if (w < 23.5 || h < 23.5) add('small', el, size);
    else if (phone && h < 43.5) add(el.matches('.nx-btn-primary, .nx-btn-block, .nx-tabbar a, input, select, textarea') ? 'small-main' : 'under-44', el, size);
  }

  // contrast
  if (want('contrast')) {
    const cx = document.createElement('canvas').getContext('2d', { willReadFrequently: true }), known = new Map();
    const rgba = c => {
      if (!known.has(c)) { cx.clearRect(0, 0, 1, 1); cx.fillStyle = '#000'; cx.fillStyle = c; cx.fillRect(0, 0, 1, 1); const d = cx.getImageData(0, 0, 1, 1).data; known.set(c, [d[0], d[1], d[2], d[3] / 255]); }
      return known.get(c);
    };
    const over = (f, b, a) => f.slice(0, 3).map((v, i) => v * a + b[i] * (1 - a));
    const lum = c => { const [r, g, b] = c.map(v => { v /= 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g + .0722 * b; };
    const under = el => { // the colour behind an element, and how faded it is
      const chain = []; let fade = 1;
      for (let p = el; p; p = p.parentElement) { const s = getComputedStyle(p); fade *= +s.opacity; const c = rgba(s.backgroundColor); if (c[3] > 0) chain.push(c); if (c[3] > .99) break; }
      return { back: chain.reverse().reduce((b, c) => over(c, b, c[3]), [255, 255, 255]), fade };
    };
    const judge = (el, colour, label) => {
      const { back, fade } = under(el), c = rgba(colour), f = over(c, back, c[3] * fade);
      const [a, b] = [lum(f), lum(back)].sort((x, y) => y - x), ratio = (a + .05) / (b + .05);
      if (ratio < 4.495) add('contrast', el, `${ratio.toFixed(2)}:1 ${label}`);
    };
    const done = new Set();
    for (const { el } of texts) {
      if (done.has(el) || el.closest(':disabled, [aria-disabled="true"], [inert]')) continue;
      done.add(el);
      const s = getComputedStyle(el);
      judge(el, el.closest('svg') ? s.fill : s.color, '');
    }
    for (const el of root.querySelectorAll('input, textarea')) if (seen(el) && el.placeholder && !el.value) judge(el, getComputedStyle(el, '::placeholder').color, 'placeholder');
  }

  // headings
  const heads = [...root.querySelectorAll('h1, h2, h3, h4, h5, h6')].filter(h => h.checkVisibility({ visibilityProperty: true }));
  if (root === document.body) {
    const ones = heads.filter(h => h.tagName === 'H1');
    if (ones.length !== 1) add('heading', 'page', `${ones.length} main headings`);
  }
  let last = 0; const said = new Set();
  for (const h of heads) {
    const level = +h.tagName[1], key = `${level}${h.textContent.trim()}`;
    if (!h.textContent.trim()) add('heading', h, 'empty');
    if (last && level > last + 1) add('heading', h, `jumps from ${last} to ${level}`);
    if (said.has(key)) add('heading', h, 'repeated');
    said.add(key); last = level;
  }

  // fields without a label, pictures and charts without words
  for (const el of root.querySelectorAll('input:not([type="hidden"]), select, textarea'))
    if (el.checkVisibility() && !el.labels?.length && !el.getAttribute('aria-label') && !el.getAttribute('aria-labelledby')) add('label', el);
  for (const el of root.querySelectorAll('img, svg, canvas')) {
    if (!seen(el) || el.closest('[aria-hidden="true"]') && el.getBoundingClientRect().width < 60) continue;
    const told = e => e.getAttribute('aria-label') || e.getAttribute('aria-labelledby') || e.getAttribute('alt') || e.querySelector(':scope > title');
    const holder = el.closest('[role="img"], [role="group"], figure');
    if (el.closest('[aria-hidden="true"]') && (!holder || told(holder))) { if (!holder && el.getBoundingClientRect().height > 60) add('picture', el, 'hidden, and nothing says what it shows'); continue; }
    if (told(el) || (holder && told(holder)) || el.alt === '' || el.closest('button, a')) continue;
    add('picture', el);
  }

  // boxes that scroll but can't be reached from the keyboard (some browsers do it themselves; Safari doesn't)
  for (const el of all) {
    const s = getComputedStyle(el);
    if (!((/auto|scroll/.test(s.overflowX) && el.scrollWidth > el.clientWidth + 1) || (/auto|scroll/.test(s.overflowY) && el.scrollHeight > el.clientHeight + 1)) || !seen(el) || el.matches('[role="listbox"]')) continue; // a listbox is moved through from its field
    if (el.tabIndex < 0 && !el.querySelector('a[href], button, input, select, textarea, summary, [tabindex="0"]')) add('scroll', el, 'scrolls, but not from the keyboard');
  }

  // movement that goes on when the person asked for less
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
    for (const el of all) for (const p of [undefined, '::before', '::after', '::backdrop']) {
      const s = getComputedStyle(el, p), secs = v => Math.max(...v.split(',').map(parseFloat));
      if ((s.animationName !== 'none' && secs(s.animationDuration) > .01) || (s.transitionProperty !== 'none' && secs(s.transitionDuration) > .01)) { add('motion', el, `${s.animationName !== 'none' ? s.animationName : `transition of ${s.transitionProperty}`} ${s.animationName !== 'none' ? s.animationDuration : s.transitionDuration}`); break; }
    }
    if (getComputedStyle(document.documentElement).scrollBehavior === 'smooth') add('motion', 'page', 'smooth scrolling');
  }
  return out;
}

/** Marks everything the Tab key should reach, before walking through it. */
export function tabStops() {
  const root = document.querySelector('dialog[open]') ?? document.body;
  document.activeElement?.blur();
  let n = 0;
  for (const el of root.querySelectorAll('a[href], button, input:not([type="hidden"]), select, textarea, summary, [tabindex]'))
    if (el.tabIndex >= 0 && !el.disabled && !(el.type === 'radio' && !el.checked) && el.checkVisibility({ visibilityProperty: true })) { el.dataset.stop = String(n++); }
  // Every colour that could mark focus, when nothing is focused.
  window.__plain = new Map([...root.querySelectorAll('[data-stop]')].map(el => [el, window.__face?.(el)]));
  return n;
}

/** How a control looks, for telling whether focus changed anything. */
export function face() {
  window.__face = el => { const s = getComputedStyle(el), b = getComputedStyle(el.closest('.nx-input') ?? el); return [b.outlineStyle === 'none' ? '' : b.outlineColor, s.outlineStyle === 'none' || !parseFloat(s.outlineWidth) ? '' : s.outlineColor, b.boxShadow, b.borderColor].join('|'); };
}

/** The control that has focus now: can it be seen, and is its ring whole? */
export function focusNow() {
  const el = document.activeElement;
  if (!el || el === document.body) return null;
  const s = getComputedStyle(el), plain = window.__plain?.get(el), marks = [];
  const label = `${el.tagName.toLowerCase()}${[...el.classList].slice(0, 2).map(c => `.${c}`).join('')}`;
  const what = (el.getAttribute('aria-label') || el.textContent || el.id).trim().replace(/\s+/g, ' ').slice(0, 50);
  if (plain !== undefined && plain === window.__face(el)) marks.push('looks the same with focus');
  const r = el.getBoundingClientRect();
  const at = [[.5, .5], [.1, .5], [.9, .5], [.5, .15], [.5, .85]].map(([x, y]) => [r.left + r.width * x, r.top + r.height * y]).filter(([x, y]) => x > 0 && y > 0 && x < innerWidth && y < innerHeight);
  const top = at.map(([x, y]) => document.elementFromPoint(x, y));
  const mine = t => t && (el.contains(t) || t.contains(el) || el.closest('label, .nx-input')?.contains(t));
  if (r.width > 1 && !el.closest('.nx-sr')) {
    if (!at.length) marks.push('off the screen');
    else if (!top.some(mine)) marks.push(`covered by ${top.find(Boolean)?.closest('[class]')?.className}`);
  }
  if (s.outlineStyle !== 'none' && parseFloat(s.outlineWidth)) {
    const grow = parseFloat(s.outlineWidth) + parseFloat(s.outlineOffset), sides = new Set();
    if (grow > 0.5) for (let p = el.parentElement; p && p !== document.body && !p.querySelector(':scope dialog[open]')?.contains(el); p = p.parentElement) { // what a dialog is written in doesn't clip it
      const o = getComputedStyle(p);
      if (o.overflowX === 'visible' && o.overflowY === 'visible') continue;
      const c = p.getBoundingClientRect();
      if (r.left - grow < c.left - .5) sides.add('left'); if (r.right + grow > c.right + .5) sides.add('right');
      if (r.top - grow < c.top - .5) sides.add('top'); if (r.bottom + grow > c.bottom + .5) sides.add('bottom');
      if (sides.size) { marks.push(`ring cut off at the ${[...sides].join(' and ')} by ${p.className || p.tagName}`); break; }
    }
  }
  return { stop: el.dataset.stop ?? null, el: label, what, marks };
}
