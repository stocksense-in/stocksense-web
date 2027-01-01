// Fails when a page's first load has grown past its limit. Needs only a build, no server, browser or API, so CI runs it after one:
//   npm run build && npm run sizes
// It counts what the built HTML of each page names: its scripts, styles and fonts, compressed as `next start` does. What a page fetches
// later (answers from the API, code for sheets and tabs) isn't here; scripts/page-speed.mjs measures that in a browser.
//
// Limits are kB, set on 25 December 2026 about 6% above what the page weighed then (styles 20%). When one fails, look first for a module the page
// shouldn't load as it opens: a data file, a long text or another page's rules, brought in for one small function (docs/ui/design-system.md,
// "Speed"). Raise a limit only for something the page needs at once.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

/** Scripts and styles. */
const LIMITS = {
  '/about': [171, 14],
  '/analysis': [200, 16],
  '/checkup': [259, 19],
  '/compare': [203, 18],
  '/course': [221, 14],
  '/course/buying': [221, 14],
  '/crash': [190, 16],
  '/dashboard': [204, 16],
  '/disclaimer': [167, 14],
  '/find-by-work': [186, 16],
  '/first-order': [206, 19],
  '/first-sip': [229, 20],
  '/funds': [211, 17],
  '/geopolitics-engine': [178, 14],
  '/goals': [245, 17],
  '/how-it-works': [179, 14],
  '/': [188, 16],
  '/invest': [206, 16],
  '/ipo': [187, 15],
  '/learn': [191, 15],
  '/login': [167, 13],
  '/offline': [150, 11],
  '/paper-trading': [254, 16],
  '/premium': [199, 18],
  '/privacy': [167, 14],
  '/profile': [180, 15],
  '/rhp-analyser': [177, 14],
  '/screener': [194, 15],
  '/sell': [220, 22],
  '/spot-the-trouble': [190, 16],
  '/terms': [167, 14],
  '/themes': [181, 16],
  '/tip-check': [235, 18],
  '/what-changed': [218, 14],
};
/** Every page that isn't named above, such as a new one. */
const OTHERS = [230, 19];
const FONTS = 52, HTML = 15;

const dir = process.argv.slice(2).find(a => !a.startsWith('--')) ?? '.next', app = join(dir, 'server/app');
const size = new Map();
const zipped = file => { if (!size.has(file)) size.set(file, gzipSync(readFileSync(join(dir, 'static', file))).length); return size.get(file); };
const raw = file => readFileSync(join(dir, 'static', file)).length;
const kB = n => Math.round(n / 100) / 10;

const pages = readdirSync(app, { recursive: true, encoding: 'utf8' }).map(f => f.replaceAll('\\', '/'))
  .filter(f => f.endsWith('.html') && !f.startsWith('_') && f !== 'ui-gallery.html').sort();
const rows = {}, over = [], unknown = new Set(Object.keys(LIMITS)), told = new Set();
for (const file of pages) {
  // The scripts marked noModule are for browsers from before 2018; the others never fetch them.
  const html = readFileSync(join(app, file), 'utf8').replace(/<script[^>]* noModule[^>]*>/gi, ''), path = `/${file.replace(/\.html$/, '')}`.replace(/^\/index$/, '/');
  const named = end => [...new Set([...html.matchAll(new RegExp(`/_next/static/((?:chunks|media)/[^"\\\\?]+\\.${end})`, 'g'))].map(m => m[1]))];
  const sum = (files, of) => kB(files.reduce((n, f) => n + of(f), 0));
  const got = { scripts: sum(named('js'), zipped), styles: sum(named('css'), zipped), fonts: sum(named('woff2'), raw), html: kB(gzipSync(html).length) };
  // Every lesson is the same page with other words, so all of them are one line when it is too heavy.
  const key = /^\/course\/./.test(path) ? '/course/buying' : path;
  unknown.delete(key);
  const [scripts, styles] = LIMITS[key] ?? OTHERS, most = { scripts, styles, fonts: FONTS, html: HTML };
  if (path === key) rows[path] = Object.fromEntries(Object.entries(got).map(([k, v]) => [k, `${v} of ${most[k]}`]));
  for (const k of Object.keys(most)) if (got[k] > most[k] && !told.has(key + k)) { told.add(key + k); over.push(`${path}: ${k} ${k === 'html' ? 'is' : 'are'} ${got[k]} kB, and the limit is ${most[k]}`); }
}
if (process.argv.includes('--table') || over.length) console.table(rows);
if (!pages.length) over.push(`No built pages in ${app}. Run npm run build first`);
for (const p of unknown) over.push(`${p} has a limit but is no longer built as a page. Take it out of scripts/page-size.mjs`);
if (over.length) {
  console.error(`\nToo heavy for a cheap phone:\n${over.map(o => `  ${o}`).join('\n')}\n\nscripts/page-size.mjs says what to look for.`);
  process.exit(1);
}
console.log(`${pages.length} pages within their size limits`);
