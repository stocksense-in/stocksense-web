// How good "Find by work" is: asks the questions in work-queries.mjs and prints the first companies for a person to read, with what
// was expected and didn't come, and what came and shouldn't. Needs an API with this data:
//   node --no-warnings scripts/work-quality.mjs [http://127.0.0.1:8000] [--show=5] [--only=word] [--fresh | --niches]
import { Found, Lists, muchWords } from '../lib/work.ts';
import { UNSURE, WORDS } from '../lib/workWords.ts';
import { STARTS } from '../lib/workStarts.ts';
import { FRESH } from './work-fresh.mjs';
import { NICHES } from './work-niches.mjs';
import { QUERIES } from './work-queries.mjs';

const args = process.argv.slice(2), option = name => args.find(a => a.startsWith(`--${name}=`))?.split('=')[1];
const api = args.find(a => /^http/.test(a)) ?? 'http://127.0.0.1:8000', show = Number(option('show') ?? 5), only = option('only'), list = args.includes('--fresh') ? FRESH : args.includes('--niches') ? NICHES : QUERIES;
const answer = await fetch(`${api}/stocks/work`);
if (!answer.ok) throw new Error(`${api} answered ${answer.status}`);
const work = await answer.json(), found = new Found(work), lists = new Lists(WORDS, UNSURE), has = new Set(work.companies.filter(c => c.says?.some(l => l[0] !== 'kind')).map(c => c.symbol));
let missed = 0, wrong = 0, wanted = 0, took = 0;
for (const [query, expect, never = ''] of list.filter(q => !only || q[0].includes(only))) {
  const start = performance.now(), asked = lists.ask(query, found.filed), got = found.search(asked);
  took = Math.max(took, performance.now() - start);
  const doing = got.results.filter(r => asked.buyers || r.much !== 'deal').map(r => r.company.symbol), names = s => s.split(' ').filter(Boolean);
  const gone = names(expect).filter(s => !doing.includes(s)), bad = names(never).filter(s => doing.includes(s));
  wanted += names(expect).length; missed += gone.length; wrong += bad.length;
  console.log(`\n${query}  →  ${asked.terms.map(t => t.label).join(' + ') || '(nothing to look for)'}${asked.read.length ? `, read as ${asked.read.map(r => r[1])}` : ''}${asked.unsure ? ', asks which' : ''}${got.relaxed ? `, left out: ${got.relaxed.left}` : ''}  ${doing.length} do it, ${got.results.length - doing.length} sell to them`);
  for (const r of got.results.slice(0, show)) console.log(`   ${r.company.symbol.padEnd(12)}${muchWords(r).main.padEnd(32)}${r.lines[0].text.slice(0, 90)}`);
  if (gone.length) console.log(`   MISSED ${gone.map(s => s + (has.has(s) ? '' : ' (no words)')).join(', ')}`);
  if (bad.length) console.log(`   WRONG ${bad.join(', ')}`);
}
console.log(`\n${list.length} queries. ${wanted - missed} of ${wanted} expected companies came, ${wrong} that must not did. Slowest search ${Math.round(took)} ms.`);
console.log('Examples on the page: ' + STARTS.map(s => `${s.label} ${found.search({ ...lists.ask(s.label), buyers: false }).results.filter(r => r.much !== 'deal').length}`).join(', '));
