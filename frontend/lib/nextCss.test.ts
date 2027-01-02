// node --test lib/nextCss.test.ts
// The new interface must not leak into the classic one, and its colours must stay readable.
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

const root = new URL('../', import.meta.url);
const read = (p: string) => readFileSync(new URL(p, root), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const dir = new URL('components/next/pages', root);
const pages = (existsSync(dir) ? readdirSync(dir) : []).filter(f => f.endsWith('.css')).map(f => `components/next/pages/${f}`);

/** The selectors (or at-rules) that open a block at the top level of a stylesheet. */
function topLevel(css: string): string[] {
  const out: string[] = [];
  let depth = 0, from = 0;
  for (let i = 0; i < css.length; i++) {
    if (css[i] === '{' && depth++ === 0) out.push(css.slice(from, i).trim());
    else if (css[i] === '}' && --depth === 0) from = i + 1;
  }
  assert.equal(depth, 0, 'unbalanced braces');
  return out;
}

test('every rule is scoped to an interface', () => {
  for (const file of ['app/next.css', ...pages]) {
    for (const block of topLevel(read(file))) {
      if (block.startsWith('@keyframes')) { assert.match(block, /^@keyframes nx-/, `${file}: ${block}`); continue; }
      for (const s of block.split(/,(?![^(]*\))/)) assert.match(s.trim(), /^(:where\()?\[data-ui="(next|classic)"\]/, `${file}: ${s}`);
    }
  }
});

test('nothing is set smaller than 13px, apart from type inherited from classic pages', () => {
  for (const file of ['app/next.css', ...pages]) {
    const css = read(file).split('.nx-legacy {')[0];
    for (const [, px] of css.matchAll(/font-size: ([\d.]+)px/g)) assert.ok(Number(px) >= 13, `${file}: ${px}px`);
    for (const [, rem] of css.matchAll(/(?:font-size|--nx-t-\w+): ([\d.]*)rem/g)) assert.ok(Number(rem) * 16 >= 13, `${file}: ${rem}rem`);
  }
});

test('text grows with the size chosen in the browser', () => {
  // The classic stylesheet fixes the root at 13px: without this line every rem below would be smaller, and none would follow the browser.
  assert.match(read('app/next.css'), /\[data-ui="next"\] \{\s*font-size: 100%;/);
  assert.equal([...read('app/next.css').matchAll(/--nx-t-\w+: [\d.]*(px|rem)/g)].filter(m => m[1] === 'px').length, 0);
  // In px only where the drawing around it is measured in px too: the words on a chart's axes.
  for (const file of ['app/next.css', ...pages]) for (const [rule] of read(file).split('.nx-legacy {')[0].matchAll(/[^{};]*\{[^{}]*font-size: [\d.]+px/g)) assert.match(rule, /text \{/, `${file}: ${rule.trim()}`);
});

const lum = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(v => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

test('text and controls meet WCAG AA in both themes', () => {
  const css = read('app/next.css');
  const tokens = (block: string) => Object.fromEntries([...block.matchAll(/--nx-([\w-]+): (#[0-9A-F]{6})/gi)].map(m => [m[1], m[2]]));
  const darkAt = css.indexOf('&[data-theme="dark"] {');
  const light = tokens(css.slice(0, darkAt));
  const dark = { ...light, ...tokens(css.slice(darkAt, css.indexOf('color-scheme: dark'))) };
  for (const [name, t] of Object.entries({ light, dark })) {
    const check = (fg: string, bg: string, min: number) => {
      const c = contrast(t[fg], t[bg]);
      assert.ok(c >= min, `${name}: ${fg} on ${bg} is ${c.toFixed(2)}`);
    };
    for (const fg of ['ink', 'ink-2', 'ink-3', 'brass', 'gain', 'loss', 'alert']) for (const bg of ['canvas', 'surface', 'sunken', 'brass-tint', 'alert-tint']) check(fg, bg, 4.5);
    for (const k of ['gain', 'loss']) check(k, `${k}-tint`, 4.5);
    check('surface', 'ink', 4.5);
    check('surface', 'ink-2', 4.5);
    for (const k of ['line-strong', 'brass-fill', 's1', 's2', 's3', 's4']) check(k, 'surface', 3);
    check('line-strong', 'canvas', 3);
  }
});

test('a page loads the stylesheet of every class it uses', () => {
  // Styles stay once loaded, so a class from another page's file works only for people who came from that page.
  const files = readdirSync(new URL('components/next', root), { recursive: true }).map(f => `components/next/${String(f).replaceAll('\\', '/')}`);
  const homes = new Map<string, Set<string>>();
  for (const css of ['app/next.css', ...files.filter(f => f.endsWith('.css'))])
    for (const [, c] of read(css).matchAll(/\.([a-z][\w-]*-[\w-]+)/g)) homes.set(c, (homes.get(c) ?? new Set()).add(css));
  const reach = (file: string, seen = new Set<string>()): Set<string> => {
    if (seen.has(file)) return seen;
    seen.add(file);
    if (file.endsWith('.css')) return seen;
    for (const [, from] of read(file).matchAll(/(?:from|import\(|import) ?'(\.[^']+)'/g)) {
      const at = new URL(from, new URL(file, root)).href.slice(root.href.length);
      const found = [at, `${at}.tsx`, `${at}.ts`].find(f => /\.\w+$/.test(f) && existsSync(new URL(f, root)));
      if (found) reach(found, seen);
    }
    return seen;
  };
  for (const page of files.filter(f => /pages\/\w+Page\.tsx$/.test(f))) {
    const seen = reach(page);
    for (const file of seen) {
      if (!file.endsWith('.tsx')) continue;
      for (const [, c] of read(file).matchAll(/(?<=['"`\s])([a-z][a-z\d]*-[\w-]+)(?=['"`\s])/g)) {
        const from = homes.get(c);
        if (from) assert.ok(from.has('app/next.css') || [...from].some(f => seen.has(f)), `${page}: ${file} uses .${c}, which only ${[...from].join(', ')} has. Import that file, or move the class to app/next.css.`);
      }
    }
  }
});
