'use client';
// Bringing in a whole list, from a broker's file or a pasted table. It is read here in the browser: the only request is
// for the list of every company and fund, asked for before a file is chosen and the same for everybody. What was read is
// shown before anything is saved. Reading and matching are in lib/sheetFile.ts and lib/bringIn.ts.
import { useCallback, useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { api, fmtRupees } from '@/lib/api';
import {
  type Answer, askedTable, canPlace, type Choice, choiceKey, chosen, type Directory, type Field, FIELDS, find, indexOf, type Item, type Line, matchLines, type Read, readBy, type Reading, readTables, settle,
} from '@/lib/bringIn';
import { alreadyIn, type Bringing, hasVirtual, type HoldingsState, MAX_HOLDINGS } from '@/lib/checkup';
import { etfHref } from '@/lib/links';
import { planWords } from '@/lib/regular';
import { LIMITS, openFile, openText, type Opened, type Table } from '@/lib/sheetFile';
import { Badge } from '../../ui/Badge';
import { Button } from '../../ui/Button';
import { Disclosure } from '../../ui/Disclosure';
import { RupeeInput, Select, TextArea } from '../../ui/Field';
import { Icon } from '../../ui/Icon';
import { Link } from '../../ui/Link';
import { ErrorState } from '../../ui/State';
import { Picker } from './Picker';

export type OnBring = (items: Item[], how: Bringing) => void;
type Step = { is: 'start' } | { is: 'columns'; table: Table; sample: Table; guess: (Field | null)[] } | { is: 'review'; read: Read };

export function BringIn({ s, onBring }: { s: HoldingsState; onBring: OnBring }) {
  const [directory, setDirectory] = useState<Directory | null | undefined>(undefined);
  const [attempt, setAttempt] = useState(0);
  const [step, setStep] = useState<Step>({ is: 'start' });
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const top = useRef<HTMLDivElement>(null), input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const ctl = new AbortController();
    api.directory(ctl.signal).then(d => { if (!ctl.signal.aborted) setDirectory(d); });
    return () => ctl.abort();
  }, [attempt]);
  const index = useMemo(() => (directory ? indexOf(directory) : null), [directory]);

  const go = (next: Step) => { setError(null); setStep(next); requestAnimationFrame(() => { top.current?.focus(); top.current?.scrollIntoView({ block: 'nearest' }); }); };
  const take = (r: Reading, tables: Table[]) => {
    if (r.is === 'no') setError(r.why);
    else if (r.is === 'ask') go({ is: 'columns', table: askedTable(tables), sample: r.sample, guess: r.guess });
    else go({ is: 'review', read: r.read });
  };
  const open = (o: Opened) => (o.ok ? take(readTables(o.tables), o.tables) : setError(o.why));
  const pick = async (f: File | undefined) => {
    if (!f || busy) return;
    setBusy(true);
    setError(null);
    try {
      // One byte over is enough for openFile() to say that it is too large.
      open(await openFile(new Uint8Array(await f.slice(0, LIMITS.bytes + 1).arrayBuffer())));
    } catch { setError('This browser couldn’t open the file. Try again, or paste the table.'); }
    setBusy(false);
    if (input.current) input.current.value = ''; // so that the same file can be chosen again
  };

  if (directory === null) return <ErrorState title="We couldn’t load the list of companies and funds" onRetry={() => { setDirectory(undefined); setAttempt(a => a + 1); }}>We need it to recognise what you hold. Nothing you have saved is lost. Check your connection and try again.</ErrorState>;

  return (
    <div ref={top} tabIndex={-1} className="nx-stack cu-bring">
      {step.is === 'start' ? (
        <>
          <p>Use the holdings file from your broker, or paste the table. You’ll see what we read before anything is saved.</p>
          <p className="cu-private"><Icon name="check" size={18} /><span><strong>The file never leaves this browser.</strong> We keep only names, numbers held and amounts, and skip account numbers, PANs and people’s names. For prices, we then ask our server about the shares and funds by name, never the amounts.</span></p>
          <div>
            <input ref={input} type="file" id="cu-file" className="nx-sr cu-file" accept=".csv,.tsv,.txt,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" onChange={e => pick(e.target.files?.[0])} disabled={!index} aria-describedby={error ? 'cu-file-wrong' : undefined} aria-invalid={error ? true : undefined} />
            <label htmlFor="cu-file" className="nx-btn nx-btn-primary nx-btn-block" aria-disabled={busy || !index}>{busy ? 'Reading…' : index ? 'Choose a CSV or Excel file' : 'Getting ready…'}</label>
          </div>
          <TextArea label="Or paste the table" rows={4} spellCheck={false} value={text} onChange={e => { setText(e.target.value); setError(null); }} hint="One holding on each line: its name, how many you hold, and the average price." placeholder={'Infosys Ltd   10   1,450.50'} />
          <Button block disabled={!text.trim() || !index} onClick={() => open(openText(text))}>Read what I pasted</Button>
          {error ? <p className="nx-error" id="cu-file-wrong" role="alert"><Icon name="alert" size={16} />{error}</p> : null}
          <Disclosure summary="Where to find the file">
            <p><strong>Zerodha.</strong> In Console, open Portfolio, then Holdings, and choose XLSX beside Download.</p>
            <p><strong>Groww.</strong> In your profile, open Reports. Under Holdings, choose the statement for stocks or the one for mutual funds.</p>
            <p><strong>Upstox.</strong> Open Reports, then Holdings, and pick a date. Download it as Excel. It leaves out the price you paid, so we’ll ask you for that.</p>
            <p><strong>Angel One.</strong> In Portfolio, choose Equity or Mutual Funds, then the download button at the top right.</p>
            <p>Another broker’s file works too if it has a line for each holding. A statement from CAMS, KFintech, NSDL or CDSL (a CAS) is a PDF with a password. We don’t read those, and never ask for its password or your PAN.</p>
          </Disclosure>
        </>
      ) : step.is === 'columns' ? <WhichColumn key={step.sample.join()} sample={step.sample} guess={step.guess} error={error} back={() => go({ is: 'start' })} onUse={fields => take(readBy(step.table, fields), [step.table])} />
        : index ? <Review s={s} read={step.read} index={index} onBring={onBring} back={() => go({ is: 'start' })} /> : null}
    </div>
  );
}

// ── which column is which ───────────────────────────────────────────────────

function WhichColumn({ sample, guess, error, onUse, back }: { sample: Table; guess: (Field | null)[]; error: string | null; onUse: (fields: (Field | null)[]) => void; back: () => void }) {
  const [fields, setFields] = useState(guess);
  const [said, setSaid] = useState<string | null>(null);
  const has = (...f: Field[]) => f.some(x => fields.includes(x));
  const go = () => (!has('name', 'symbol', 'isin') ? setSaid('Say which column has the company or fund.') : !has('qty', 'value') ? setSaid('Say which column has the number of shares or units.') : onUse(fields));
  return (
    <>
      <h3>Which column is which?</h3>
      <p>We found a table without headings we know. We’ve filled in what each column looks like. Check it, because we can’t tell a quantity from a price by itself.</p>
      <ul className="cu-columns">
        {fields.map((f, i) => (
          <li key={i}>
            <Select label={`Column ${i + 1}`} value={f ?? 'none'} options={[{ id: 'none', label: 'Leave it out' }, ...FIELDS]}
              onChange={v => { setSaid(null); setFields(old => old.map((x, n) => (n === i ? (v === 'none' ? null : v as Field) : x === v ? null : x))); }} />
            <p className="nx-note">{sample.map(r => r[i]).filter(Boolean).slice(0, 3).join('; ') || 'Empty'}</p>
          </li>
        ))}
      </ul>
      {said ?? error ? <p className="nx-error" role="alert"><Icon name="alert" size={16} />{said ?? error}</p> : null}
      <div className="nx-row"><Button variant="primary" onClick={go}>Use these columns</Button><Button variant="quiet" onClick={back}>Start again</Button></div>
    </>
  );
}

// ── looking it over ─────────────────────────────────────────────────────────

const FIRST = 20;
const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString('en-IN')} ${n === 1 ? one : many}`;
const choiceName = (c: Choice) => (c.kind === 'stock' ? c.name : `${c.name} (${c.plan === 'regular' ? 'Regular' : 'Direct'})`);

/** What the line says you hold, in the file's own figures. */
function figures(l: Line, c: Choice | null | undefined): string {
  const units = c?.kind === 'fund';
  const qty = l.counts ? null : l.qty === null ? null : units ? plural(l.qty, 'unit') : plural(l.qty, 'share');
  const paid = l.avg !== null ? `${fmtRupees(l.avg)} each on average` : l.invested !== null ? `${fmtRupees(Math.round(l.invested), 0)} put in` : null;
  return [qty, paid].filter(Boolean).join(', ');
}

function Review({ s, read, index, onBring, back }: { s: HoldingsState; read: Read; index: ReturnType<typeof indexOf>; onBring: OnBring; back: () => void }) {
  const lines = useMemo(() => matchLines(read.lines, index, planWords), [read, index]);
  const [answers, setAnswers] = useState<Record<number, Answer>>({});
  const [mode, setMode] = useState<'replace' | 'add' | null>(null);
  const [both, setBoth] = useState<'file' | 'sum' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [all, setAll] = useState(false);
  const answer = useCallback((id: number, a: Answer) => { setError(null); setAnswers(old => ({ ...old, [id]: { ...old[id], ...a } })); }, []);

  const settled = lines.map(l => ({ l, ...settle(l, answers[l.id]) }));
  const items = settled.flatMap(x => x.item ?? []), open = settled.filter(x => x.want).length;
  // A line keeps its place while it is being answered.
  const decide = lines.filter(l => l.status === 'unsure' || (l.status === 'matched' && settle(l, undefined).want));
  const missing = lines.filter(l => l.status === 'missing'), sure = lines.filter(l => l.status === 'matched' && !decide.includes(l));
  const shown = all ? sure : sure.slice(0, FIRST);
  const had = s.holdings.length > 0, twice = alreadyIn(s, items);

  const save = () => {
    if (had && !mode) return setError('Choose whether to replace your list or add to it.');
    if (had && mode === 'add' && twice.length && !both) return setError('Choose what to do with the ones that are in both.');
    onBring(items, !had || mode === 'replace' ? { mode: 'replace' } : { mode: 'add', both: both ?? 'sum' });
  };
  const names = (xs: { name: string }[]) => `${xs.slice(0, 3).map(x => x.name).join(', ')}${xs.length > 3 ? ` and ${xs.length - 3} more` : ''}`;

  return (
    <>
      <div>
        <h3>What we read</h3>
        <p role="status">{plural(lines.length, 'holding')}: {sure.length + decide.filter(l => l.status === 'matched').length} matched, {lines.filter(l => l.status === 'unsure').length} not certain, {missing.length} not found. Nothing is saved yet.</p>
        {read.skipped ? <p className="nx-note">We skipped {plural(read.skipped, 'line')} that {read.skipped === 1 ? 'isn’t' : 'aren’t'} a holding: totals, notes, or shares already sold.</p> : null}
        {read.repeated ? <p className="nx-note">{plural(read.repeated, 'line')} {read.repeated === 1 ? 'was' : 'were'} in the file twice, on another sheet. We counted {read.repeated === 1 ? 'it' : 'them'} once.</p> : null}
      </div>

      {decide.length ? <Group title={`For you to settle (${decide.length})`} note="We don’t guess. What you leave open isn’t brought in.">
        {decide.map(l => <Undecided key={l.id} l={l} a={answers[l.id]} index={index} answer={answer} />)}
      </Group> : null}

      {missing.length ? <Group title={`Not found (${missing.length})`} note="These stay out, so the total will be lower than your broker’s.">
        {missing.map(l => <Missing key={l.id} l={l} a={answers[l.id]} index={index} answer={answer} />)}
      </Group> : null}

      {sure.length ? <Group title={`Matched (${sure.length})`}>
        {shown.map(l => {
          const c = l.choices[0], out = answers[l.id]?.choice === null;
          return (
            <li key={l.id} className="cu-line" data-out={out || undefined}>
              <div><strong>{choiceName(c)}</strong><Said l={l} c={c} /><small>{figures(l, c)}</small><small>{l.why}</small></div>
              <Button size="sm" variant="quiet" aria-label={`${out ? 'Put back' : 'Leave out'} ${choiceName(c)}`} onClick={() => answer(l.id, { choice: out ? undefined : null })}>{out ? 'Put back' : 'Leave out'}</Button>
            </li>
          );
        })}
      </Group> : null}
      {sure.length > FIRST ? <Button size="sm" onClick={() => setAll(a => !a)}>{all ? `Show the first ${FIRST}` : `Show all ${sure.length}`}</Button> : null}

      {had ? (
        <Choose title="You already have a list. What should happen to it?" value={mode} onChange={v => { setMode(v); setError(null); }} options={[
          { id: 'add', label: 'Add to it', hint: `The ${plural(s.holdings.length, 'holding')} you have stay.${hasVirtual(s) ? ' Virtual shares give way to real ones of the same company.' : ''}` },
          { id: 'replace', label: 'Replace it', hint: replaceHint(s, items) },
        ]} />
      ) : null}
      {had && mode === 'add' && twice.length ? (
        <Choose title={`${plural(twice.length, 'holding is', 'holdings are')} in both: ${names(twice)}`} value={both} onChange={v => { setBoth(v); setError(null); }} options={[
          { id: 'file', label: 'Use the file’s figures', hint: 'When it is the same account, and the file is newer.' },
          { id: 'sum', label: 'Add the two together', hint: 'When you hold them in two different accounts.' },
        ]} />
      ) : null}

      <div className="cu-save">
        {open ? <p className="nx-note">{plural(open, 'line')} still open. {open === 1 ? 'It' : 'They'} won’t be brought in unless you settle {open === 1 ? 'it' : 'them'}.</p> : null}
        {items.length > MAX_HOLDINGS ? <p className="nx-note">The list holds up to {MAX_HOLDINGS} holdings. The last ones won’t fit.</p> : null}
        {error ? <p className="nx-error" role="alert"><Icon name="alert" size={16} />{error}</p> : null}
        <Button variant="primary" block disabled={!items.length} onClick={save}>{items.length ? `Bring in ${plural(items.length, 'holding')}` : 'Nothing to bring in yet'}</Button>
        <Button variant="quiet" block onClick={back}>Start again</Button>
      </div>
    </>
  );
}

/** What replacing would take away, so that nobody loses the funds they typed to a file of shares. */
function replaceHint(s: HoldingsState, items: Item[]): string {
  const gone = s.holdings.filter(h => !items.some(i => (h.kind === 'stock' ? i.kind === 'stock' && i.symbol === h.symbol : i.kind === 'fund' && i.code === h.code && i.plan === h.plan)));
  const shares = gone.filter(h => h.kind === 'stock').length, funds = gone.length - shares;
  const cash = s.cash > 0 ? (s.cashFrom ? ' Practice cash goes too.' : ' Your cash stays.') : '';
  if (!gone.length) return `Everything in your list is in the file too.${cash}`;
  return `Takes away ${[shares ? plural(shares, 'company', 'companies') : '', funds ? plural(funds, 'fund') : ''].filter(Boolean).join(' and ')} that ${gone.length === 1 ? 'isn’t' : 'aren’t'} in this file.${cash}`;
}

function Group({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return <section className="cu-group"><h3>{title}</h3>{note ? <p className="nx-note">{note}</p> : null}<ul className="nx-list">{children}</ul></section>;
}

/** The file's own name for it, when ours is another. */
function Said({ l, c }: { l: Line; c: Choice }) {
  const same = l.why.startsWith('Matched by its full name') || [choiceName(c), c.name, c.kind === 'stock' ? c.symbol : ''].some(n => n.toLowerCase() === l.label.toLowerCase());
  return same ? null : <small>In your file: {l.label}</small>;
}

function Choose<T extends string>({ title, value, onChange, options, hideTitle }: { title: string; value: T | null; onChange: (v: T) => void; options: { id: T; label: ReactNode; hint?: string }[]; hideTitle?: boolean }) {
  const id = useId();
  return (
    <fieldset className="cu-choose">
      <legend className={hideTitle ? 'nx-sr' : undefined}>{title}</legend>
      {options.map(o => (
        <label key={o.id}><input type="radio" name={id} checked={value === o.id} onChange={() => onChange(o.id)} /><span>{o.label}{o.hint ? <small>{o.hint}</small> : null}</span></label>
      ))}
    </fieldset>
  );
}

type LineProps = { l: Line; a: Answer | undefined; index: ReturnType<typeof indexOf>; answer: (id: number, a: Answer) => void };

function Undecided({ l, a, index, answer }: LineProps) {
  const c = chosen(l, a), [other, setOther] = useState(false);
  const pick = (v: string) => {
    setOther(v === 'other');
    answer(l.id, { choice: v === 'none' ? null : v === 'other' ? undefined : l.choices.find(x => choiceKey(x) === v) });
  };
  return (
    <li className="cu-line cu-open-line">
      <div><strong>{l.status === 'matched' ? choiceName(l.choices[0]) : l.label}</strong>{l.status === 'matched' ? <Said l={l} c={l.choices[0]} /> : null}<small>{figures(l, c ?? l.choices[0])}</small>{l.status === 'unsure' ? <p>{l.why}</p> : null}</div>
      {l.status === 'unsure' ? (
        <Choose hideTitle title={`Which one is ${l.label}?`} value={other ? 'other' : c === null ? 'none' : c ? choiceKey(c) : null} onChange={pick} options={[
          ...l.choices.map(x => ({ id: choiceKey(x), label: <ChoiceLabel c={x} /> })),
          { id: 'other', label: 'Something else' }, { id: 'none', label: 'Leave it out' },
        ]} />
      ) : null}
      {other ? <Search l={l} index={index} answer={answer} /> : null}
      <Rest l={l} a={a} answer={answer} />
    </li>
  );
}

function ChoiceLabel({ c }: { c: Choice }) {
  return c.kind === 'stock' ? <>{c.name} <Badge>{c.symbol}</Badge></> : <>{c.name} <Badge tone={c.plan === 'regular' ? 'brass' : undefined}>{c.plan === 'regular' ? 'Regular plan' : 'Direct plan'}</Badge></>;
}

function Missing({ l, a, index, answer }: LineProps) {
  const [looking, setLooking] = useState(false);
  return (
    <li className="cu-line cu-open-line">
      <div><strong>{l.label}</strong><small>{figures(l, a?.choice)}</small><p>{l.why}</p>{l.etf ? <p className="nx-alone"><Link href={etfHref(l.etf.symbol)} className="nx-text-link">Its price beside what it holds</Link></p> : null}</div>
      {l.etf || !canPlace(l) ? null : looking ? <><Search l={l} index={index} answer={answer} /><Rest l={l} a={a} answer={answer} /></> : <div><Button size="sm" onClick={() => setLooking(true)}>Find it myself</Button></div>}
    </li>
  );
}

/** Searches the list already in the browser: what is typed here isn't sent either. */
function Search({ l, index, answer }: Omit<LineProps, 'a'>) {
  const [picked, setPicked] = useState<Choice | null>(null);
  const load = useCallback(async (words: string) => find(index, words, planWords), [index]);
  const whole = picked?.kind !== 'stock' || l.counts || Number.isInteger(l.qty);
  return <Picker<Choice> label="Company or fund" placeholder="Name or NSE symbol" min={2} load={load} name={choiceName} picked={picked} error={whole ? undefined : `The file says ${l.qty}, and shares come in whole numbers.`}
    onPick={c => { setPicked(c); answer(l.id, { choice: c ?? undefined }); }} row={c => <ChoiceLabel c={c} />} />;
}

/** What a chosen line still needs: how many there are in all, or what was paid. */
function Rest({ l, a, answer }: Pick<LineProps, 'l' | 'a' | 'answer'>) {
  const c = chosen(l, a);
  if (!c) return null;
  const { want } = settle(l, a), bare = settle(l, { ...a, cost: null }).want;
  return (
    <>
      {l.counts ? <Choose title={`Your file has ${l.counts[0].toLocaleString('en-IN')} free to sell and ${(l.counts[1] - l.counts[0]).toLocaleString('en-IN')} pledged. How many do you own in all?`} value={a?.qty === undefined ? null : String(a.qty)} onChange={v => answer(l.id, { qty: Number(v) })}
        options={l.counts.map(n => ({ id: String(n), label: n.toLocaleString('en-IN') }))} /> : null}
      {want === 'cost' || bare === 'cost' ? <RupeeInput label={c.kind === 'stock' ? 'Average price you paid for one' : 'Put in altogether'} value={a?.cost ?? null} onChange={v => answer(l.id, { cost: v })} hint="Your file doesn’t say. It’s on your broker’s holdings page." /> : null}
    </>
  );
}
