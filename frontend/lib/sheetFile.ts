// Opens a CSV or Excel file, or pasted text, into rows of cells, in the browser and without a package. It knows nothing
// about holdings: that is lib/bringIn.ts. The file is someone else's and may be broken or made to do harm, so sizes are
// limited (also of what a small file unpacks to), nothing in it is run, and formulas are only ever text or the value
// Excel saved beside them. Pure, no imports, tested in lib/sheetFile.test.ts.

export const LIMITS = {
  bytes: 3 * 1024 * 1024,
  /** What one part of an Excel file, and all of them, may unpack to. */
  part: 20 * 1024 * 1024, whole: 40 * 1024 * 1024,
  rows: 5_000, columns: 60, cell: 300, parts: 500, sheets: 20,
};

/** One sheet, or one text file: rows of trimmed cells. */
export type Table = string[][];
export type Opened = { ok: true; tables: Table[] } | { ok: false; why: string };

const no = (why: string): Opened => ({ ok: false, why });
const WHY = {
  empty: 'There is nothing in this file.',
  big: 'This file is larger than 3 MB. A holdings file is far smaller, so this may be another report.',
  long: 'This has more than 5,000 lines. A holdings file has one line for each share or fund, so this may be a list of trades.',
  locked: 'This Excel file is locked with a password, or is in the old .xls format. We don’t open other programs’ locked files, so please don’t type its password anywhere here. Open it yourself, then save it as CSV, or copy the table and paste it here.',
  pdf: 'This is a PDF, which we can’t read. Statements such as the CAS come as PDFs with a password; please don’t type that password anywhere here. Use your broker’s Excel or CSV file, or paste the table.',
  html: 'This is a web page saved with a spreadsheet’s name. Open it, copy the table, and paste it here.',
  other: 'We can’t read this kind of file. Use a CSV or Excel (.xlsx) file, or paste the table.',
  broken: 'This Excel file is damaged or isn’t a normal one. Open it, save it as CSV, and try that.',
  old: 'This browser can’t open Excel files. Save the file as CSV, or copy the table and paste it here.',
};

export async function openFile(bytes: Uint8Array): Promise<Opened> {
  if (!bytes.length) return no(WHY.empty);
  if (bytes.length > LIMITS.bytes) return no(WHY.big);
  const starts = (...b: number[]) => b.every((x, i) => bytes[i] === x);
  if (starts(0x25, 0x50, 0x44, 0x46)) return no(WHY.pdf);
  if (starts(0xd0, 0xcf, 0x11, 0xe0)) return no(WHY.locked);
  if (starts(0x50, 0x4b)) return openExcel(bytes);
  const text = decode(bytes);
  return text === null ? no(WHY.other) : openText(text);
}

// ── text ────────────────────────────────────────────────────────────────────

/** Text in the encodings spreadsheets save: UTF-8, UTF-16 with or without its mark, or Windows'. Null when it isn't text. */
export function decode(b: Uint8Array): string | null {
  const as = (label: string, fatal = false) => new TextDecoder(label, { fatal }).decode(b);
  if (b[0] === 0xff && b[1] === 0xfe) return as('utf-16le');
  if (b[0] === 0xfe && b[1] === 0xff) return as('utf-16be');
  const head = b.subarray(0, 400);
  const zeros = [0, 0];
  head.forEach((x, i) => { if (!x) zeros[i % 2]++; });
  if (zeros[1] > head.length / 5 && zeros[0] < head.length / 20) return as('utf-16le');
  if (zeros[0] > head.length / 5 && zeros[1] < head.length / 20) return as('utf-16be');
  if (zeros[0] + zeros[1]) return null;
  try { return as('utf-8', true); } catch { return as('windows-1252'); }
}

/** A CSV file's text, or a table copied from a spreadsheet, a web page or an app. */
export function openText(raw: string): Opened {
  if (raw.length > LIMITS.bytes) return no(WHY.big);
  const text = raw.replace(/^\ufeff/, '').replace(/\r\n?/g, '\n').replace(/\u0000/g, '');
  if (!text.trim()) return no(WHY.empty);
  if (/^\s*(<!doctype|<html|<table|<\?xml)/i.test(text.slice(0, 500))) return no(WHY.html);
  const said = /^"?sep=(.)"?\n/i.exec(text);
  const body = said ? text.slice(said[0].length) : text;
  const by = said ? said[1] : delimiter(body);
  const rows = by ? split(body, by) : body.split('\n').map(byNumbers);
  const table = tidy(rows);
  return table.length > LIMITS.rows ? no(WHY.long) : table.length ? { ok: true, tables: [table] } : no(WHY.empty);
}

/** What the cells are parted by: whatever gives the most lines of one same width. Null when nothing does. */
function delimiter(text: string): string | null {
  const lines = text.split('\n').filter(l => l.trim()).slice(0, 80);
  let best: string | null = null, most = 0;
  for (const by of ['\t', ',', ';', '|']) {
    // "Infosys 10 1,450" has a comma, but only inside a number.
    if (by === ',' && lines.filter(l => l.replace(/(^|[\s₹(])\d{1,3}(,\d{2,3})*,\d{3}(?=[.\s)]|$)/g, '$1').includes(',')).length < lines.length / 2) continue;
    const widths = new Map<number, number>();
    for (const r of split(lines.join('\n'), by)) if (r.length > 1) widths.set(r.length, (widths.get(r.length) ?? 0) + 1);
    const n = Math.max(0, ...widths.values());
    if (n > most) { best = by; most = n; }
  }
  return best;
}

/** Cells with quotes the way CSV has them. A quote that is never closed is just a character. Only a short cell is looked at
 *  again for what stands before a quote, or a file full of quotes would take minutes. */
function split(text: string, by: string): string[][] {
  const read = (quotes: boolean): string[][] | null => {
    const rows: string[][] = [];
    let row: string[] = [], cell = '', open = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (open) {
        if (c !== '"') cell += c;
        else if (text[i + 1] === '"') { cell += c; i++; }
        else open = false;
      } else if (quotes && c === '"' && cell.length < 40 && /^\s*=?$/.test(cell)) { open = true; cell = ''; }
      else if (c === by) { row.push(cell); cell = ''; }
      else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
      else cell += c;
    }
    if (open) return null;
    row.push(cell);
    rows.push(row);
    return rows;
  };
  return read(true) ?? read(false)!;
}

/** "Tata Motors Ltd 40 612.30": a name, then the numbers at the end of the line. */
function byNumbers(line: string): string[] {
  const words = line.trim().split(/\s+/), numbers: string[] = [];
  while (words.length > 1 && numbers.length < LIMITS.columns && /^[-(]?₹?\d[\d,]*(\.\d+)?\)?%?$/.test(words[words.length - 1])) numbers.unshift(words.pop()!);
  return [words.join(' '), ...numbers];
}

const clean = (c: string) => c.slice(0, LIMITS.cell).replace(/[\u0000-\u001f\u007f\u00a0\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]+/g, ' ').replace(/\s+/g, ' ').trim();

function tidy(rows: string[][]): Table {
  return rows.map(r => {
    const cells = r.slice(0, LIMITS.columns).map(clean);
    while (cells.length && !cells[cells.length - 1]) cells.pop();
    return cells;
  }).filter(r => r.length);
}

// ── Excel ───────────────────────────────────────────────────────────────────
// An .xlsx file is a zip of XML files: the sheets, and a list of the texts they share.

class Refused extends Error {}

interface Part { method: number; size: number; at: number }

async function openExcel(b: Uint8Array): Promise<Opened> {
  if (typeof DecompressionStream === 'undefined') return no(WHY.old);
  try {
    const parts = contents(b), left = { bytes: LIMITS.whole };
    const read = async (name: string) => { const p = parts.get(name.toLowerCase()); return p ? unpack(b, p, left) : null; };
    const book = await read('xl/workbook.xml');
    if (book === null) return no(WHY.other);
    const targets = new Map(tags(await read('xl/_rels/workbook.xml.rels') ?? '').filter(t => t.name === 'relationship').map(t => [attr(t.attrs, 'id'), attr(t.attrs, 'target')]));
    const sheets = tags(book).filter(t => t.name === 'sheet' && !/hidden/i.test(attr(t.attrs, 'state') ?? '')).slice(0, LIMITS.sheets);
    const shared = sharedTexts(await read('xl/sharedStrings.xml') ?? '');
    const tables: Table[] = [];
    let rows = 0;
    for (const s of sheets) {
      const target = targets.get(attr(s.attrs, 'r:id'));
      const xml = target ? await read(target.startsWith('/') ? target.slice(1) : `xl/${target}`) : null;
      if (!xml) continue;
      const table = tidy(cells(xml, shared));
      rows += table.length;
      if (rows > LIMITS.rows) return no(WHY.long);
      if (table.length) tables.push(table);
    }
    return tables.length ? { ok: true, tables } : no(WHY.empty);
  } catch (e) {
    return no(e instanceof Refused ? e.message : WHY.broken);
  }
}

/** The zip's list of files, from its end. */
function contents(b: Uint8Array): Map<string, Part> {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  let end = b.length - 22;
  while (end >= 0 && end > b.length - 66_000 && v.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0 || v.getUint32(end, true) !== 0x06054b50) throw new Error('no list of files');
  const count = v.getUint16(end + 10, true), out = new Map<string, Part>();
  if (count > LIMITS.parts) throw new Refused(WHY.other);
  let at = v.getUint32(end + 16, true);
  for (let i = 0; i < count; i++) {
    if (v.getUint32(at, true) !== 0x02014b50) throw new Error('bad entry');
    if (v.getUint16(at + 8, true) & 1) throw new Refused(WHY.locked);
    const name = v.getUint16(at + 28, true);
    out.set(new TextDecoder().decode(b.subarray(at + 46, at + 46 + name)).toLowerCase(), { method: v.getUint16(at + 10, true), size: v.getUint32(at + 20, true), at: v.getUint32(at + 42, true) });
    at += 46 + name + v.getUint16(at + 30, true) + v.getUint16(at + 32, true);
  }
  return out;
}

/** One file out of the zip. It counts what really comes out, since the size a zip states can be a lie. */
async function unpack(b: Uint8Array, p: Part, left: { bytes: number }): Promise<string> {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  if (v.getUint32(p.at, true) !== 0x04034b50) throw new Error('bad file');
  const from = p.at + 30 + v.getUint16(p.at + 26, true) + v.getUint16(p.at + 28, true);
  if (from + p.size > b.length) throw new Error('cut off');
  const data = b.slice(from, from + p.size);
  if (p.method === 0) return new TextDecoder().decode(data);
  if (p.method !== 8) throw new Error('unknown packing');
  const reader = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
  const decoder = new TextDecoder();
  let text = '', size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    left.bytes -= value.length;
    if (size > LIMITS.part || left.bytes < 0) { await reader.cancel().catch(() => {}); throw new Refused(WHY.big); }
    text += decoder.decode(value, { stream: true });
  }
  return text + decoder.decode();
}

interface Tag { name: string; attrs: string; close: boolean; text: string }

/** Every tag with the text after it. Prefixes are dropped; a document type, which could define texts of its own, is ignored.
 *  Names have a longest length: without one, a long tag that never ends would keep the browser busy for hours. */
function* walk(xml: string): Generator<Tag> {
  for (const m of xml.matchAll(/<(\/?)(?:[\w.-]{1,60}:)?([\w.-]{1,60})([^<>]*)>([^<]*)/g)) yield { name: m[2].toLowerCase(), attrs: m[3], close: !!m[1], text: m[4] };
}
const tags = (xml: string) => [...walk(xml)].filter(t => !t.close);
const attr = (attrs: string, name: string): string | undefined => {
  const m = new RegExp(`(?:^|\\s)${name}\\s*=\\s*("[^"]*"|'[^']*')`, 'i').exec(attrs);
  return m ? plain(m[1].slice(1, -1)) : undefined;
};
const NAMED: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const plain = (t: string) => t.replace(/&(#x[\da-f]{1,6}|#\d{1,7}|\w{2,4});/gi, (all, k: string) => {
  if (k[0] !== '#') return NAMED[k.toLowerCase()] ?? all;
  const n = /^#x/i.test(k) ? parseInt(k.slice(2), 16) : Number(k.slice(1));
  return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : '';
});

function sharedTexts(xml: string): string[] {
  const out: string[] = [];
  let text = '', reading = 0; // how a text is said aloud, for Japanese, sits beside it
  for (const t of walk(xml)) {
    if (t.name === 'si') { if (t.close || t.attrs.endsWith('/')) out.push(text); text = ''; }
    else if (t.name === 'rph') reading += t.close ? -1 : 1;
    else if (t.name === 't' && !t.close && !reading && text.length < LIMITS.cell) text += plain(t.text);
  }
  return out;
}

function cells(xml: string, shared: string[]): string[][] {
  const out: string[][] = [];
  let row: string[] = [], column = -1, type = '', value = '';
  const put = () => { if (column >= 0 && column < LIMITS.columns) row[column] = type === 's' ? shared[Number(value)] ?? '' : type === 'e' ? '' : plain(value); };
  for (const t of walk(xml)) {
    if (t.name === 'row') {
      if (!t.close) { row = []; column = -1; if (t.attrs.endsWith('/')) continue; }
      else if (row.length) out.push(Array.from(row, c => c ?? ''));
    } else if (t.name === 'c') {
      if (t.close) { put(); continue; }
      const ref = /^[A-Z]{1,3}/.exec(attr(t.attrs, 'r') ?? '');
      column = ref ? [...ref[0]].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1 : column + 1;
      type = attr(t.attrs, 't') ?? '';
      value = '';
    } else if (!t.close && (t.name === 'v' || t.name === 't')) value += t.text;
  }
  return out;
}
