// How much "Fits my profile" and a plan's companies change from one evening to the next: reads what
// `python -m stocksense pick-replay <answers> <folder>` (backend) wrote and runs the site's own rule on each evening.
//   node --no-warnings scripts/suggestions-churn.mjs <folder>
import { readdirSync, readFileSync } from 'node:fs';
import { groupOf } from '../lib/groups.ts';
import { pick, queries, RISKS } from '../lib/profile.ts';

const SIZES = { conservative: [8, 12], moderate: [2, 5, 10], aggressive: [2, 5, 7] };
const dir = process.argv[2], days = readdirSync(dir).filter(f => f.endsWith('.json')).sort();
const evenings = days.map(f => JSON.parse(readFileSync(`${dir}/${f}`, 'utf8')));
const path = q => `/stocks?${Object.entries(q).filter(([, v]) => v !== undefined && v !== '').map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&')}`;

for (const risk of RISKS) for (const n of SIZES[risk]) {
  const p = { version: 1, capital: n * 10_000, horizon: '5y', risk, sectors: [] };
  const lists = evenings.map(a => pick(queries(p).flatMap(q => a[path(q)].results), p, n, { groupOf }).map(m => m.stock.symbol));
  const left = lists.slice(1).map((l, i) => lists[i].filter(s => !l.includes(s)).length);
  console.log(`${risk}, ${n} companies: left each evening ${left.join(' ')}; ${(left.reduce((a, b) => a + b, 0) / left.length).toFixed(2)} on average; ${new Set(lists.flat()).size} different ones; last: ${lists.at(-1).join(' ')}`);
}
