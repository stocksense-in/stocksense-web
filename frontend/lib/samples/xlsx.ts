// Makes a small Excel file for tests: shared texts, numbers as numbers, packed or not, as real exports are.
import { crc32, deflateRawSync } from 'node:zlib';

const safe = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const letters = (i: number): string => (i < 26 ? '' : letters(Math.floor(i / 26) - 1)) + String.fromCharCode(65 + (i % 26));

export function zip(files: Record<string, string | Uint8Array>, packed = true): Uint8Array {
  const parts: Buffer[] = [], list: Buffer[] = [];
  let at = 0;
  for (const [name, content] of Object.entries(files)) {
    const raw = Buffer.from(content), data = packed ? deflateRawSync(raw) : raw, file = Buffer.from(name);
    const head = Buffer.alloc(30), entry = Buffer.alloc(46), crc = crc32(raw);
    head.writeUInt32LE(0x04034b50, 0); head.writeUInt16LE(packed ? 8 : 0, 8); head.writeUInt32LE(crc, 14); head.writeUInt32LE(data.length, 18); head.writeUInt32LE(raw.length, 22); head.writeUInt16LE(file.length, 26);
    entry.writeUInt32LE(0x02014b50, 0); entry.writeUInt16LE(packed ? 8 : 0, 10); entry.writeUInt32LE(crc, 16); entry.writeUInt32LE(data.length, 20); entry.writeUInt32LE(raw.length, 24); entry.writeUInt16LE(file.length, 28); entry.writeUInt32LE(at, 42);
    parts.push(head, file, data);
    list.push(entry, file);
    at += 30 + file.length + data.length;
  }
  const names = Buffer.concat(list), end = Buffer.alloc(22), n = Object.keys(files).length;
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(n, 8); end.writeUInt16LE(n, 10); end.writeUInt32LE(names.length, 12); end.writeUInt32LE(at, 16);
  return new Uint8Array(Buffer.concat([...parts, names, end]));
}

export function workbook(sheets: { name: string; rows: string[][]; hidden?: true }[], packed = true): Uint8Array {
  const shared: string[] = [];
  const cell = (v: string, r: number, c: number) => {
    const ref = `${letters(c)}${r + 1}`;
    if (!v) return '';
    if (/^-?\d+(\.\d+)?$/.test(v) && !/^0\d/.test(v)) return `<c r="${ref}"><v>${v}</v></c>`;
    if (!shared.includes(v)) shared.push(v);
    return `<c r="${ref}" t="s"><v>${shared.indexOf(v)}</v></c>`;
  };
  const files: Record<string, string> = {};
  sheets.forEach((s, i) => { files[`xl/worksheets/sheet${i + 1}.xml`] = `<?xml version="1.0"?><worksheet><sheetData>${s.rows.map((r, n) => `<row r="${n + 1}">${r.map((v, c) => cell(v, n, c)).join('')}</row>`).join('')}</sheetData></worksheet>`; });
  return zip({
    'xl/workbook.xml': `<?xml version="1.0"?><workbook xmlns:r="x"><sheets>${sheets.map((s, i) => `<sheet name="${safe(s.name)}" sheetId="${i + 1}"${s.hidden ? ' state="hidden"' : ''} r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`,
    'xl/_rels/workbook.xml.rels': `<Relationships>${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}</Relationships>`,
    'xl/sharedStrings.xml': `<sst>${shared.map(t => `<si><t>${safe(t)}</t></si>`).join('')}</sst>`,
    ...files,
  }, packed);
}
