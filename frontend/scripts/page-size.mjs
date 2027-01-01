// Fails when a page's first load has grown past its limit. Needs only a build, no server, browser or API, so CI runs it after one:
//   npm run build && npm run sizes
// It counts what the built HTML of each page names: its scripts, styles and fonts, compressed as `next start` does. What a page fetches
// later (answers from the API, code for sheets and tabs) isn't here; scripts/page-speed.mjs measures that in a browser.
//
// Limits are kB, set on 2 January 2027 about 5% above what the page weighed then. When one fails, look first for a module the page
// shouldn't load as it opens: a data file, a long text or another page's rules, brought in for one small function (docs/ui/design-system.md,
// "Speed"). Raise a limit only for something the page needs at once. After making a page lighter, lower its limit too (--table shows them all).
//
// A dynamic() inside a page that is itself loaded with one is left out of the HTML, even for what the page shows first. Such a part isn't counted
// here, and the offline copy doesn't get it either: see "Speed" before moving something the page opens with.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

/** Scripts and styles. */
const LIMITS = {
  '/about': [172, 14],
  '/analysis': [198, 15],
  '/checkup': [214, 15],
  '/compare': [196, 16],
  '/course': [198, 13],
  '/course/buying': [198, 13],
  '/crash': [187, 16],
  '/dashboard': [203, 16],
  '/disclaimer': [168, 14],
  '/etfs': [183, 14],
  '/find-by-work': [190, 14],
  '/first-order': [202, 18],
  '/first-sip': [200, 19],
  '/funds': [206, 16],
  '/geopolitics-engine': [178, 13],
  '/goals': [205, 17],
  '/how-it-works': [180, 14],
  '/': [188, 15],
  '/invest': [201, 16],
  '/ipo': [187, 14],
  '/learn': [189, 14],
  '/login': [168, 13],
  '/offline': [149, 10],
  '/paper-trading': [207, 15],
  '/premium': [206, 17],
  '/privacy': [168, 14],
  '/profile': [188, 14],
  '/rhp-analyser': [178, 14],
  '/screener': [196, 15],
  '/sell': [200, 20],
  '/spot-the-trouble': [187, 16],
  '/terms': [168, 14],
  '/themes': [179, 15],
  '/tip-check': [181, 16],
  '/what-changed': [199, 14],
};
/** Every page that isn't named above, such as a new one: no heavier than the heaviest of these. */
const OTHERS = [214, 20];
const FONTS = 49, HTML = 14;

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
