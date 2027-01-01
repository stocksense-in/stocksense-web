// node --test lib/sheetFile.test.ts
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { decode, LIMITS, openFile, openText, type Opened } from './sheetFile.ts';
import { workbook, zip } from './samples/xlsx.ts';

const bytes = (t: string) => new TextEncoder().encode(t);
const rows = (o: Opened) => { assert.ok(o.ok, o.ok ? '' : o.why); return o.tables[0]; };
const why = (o: Opened) => { assert.ok(!o.ok); return o.why; };

test('CSV with quotes, commas inside numbers, and quotes inside quotes', () => {
  assert.deepEqual(rows(openText('Name,Qty,Value\r\n"Larsen & Toubro ""L&T""",10,"1,23,456.70"\r\n')), [['Name', 'Qty', 'Value'], ['Larsen & Toubro "L&T"', '10', '1,23,456.70']]);
  assert.deepEqual(rows(openText('a,b\n"one\ntwo",3')), [['a', 'b'], ['one two', '3']]);
  assert.deepEqual(rows(openText('Name,Qty\nTata 12" Pipes,4\n"never closed,5')).at(-1), ['"never closed', '5']); // the rest of the file isn't swallowed
});

test('what parts the cells is found out: tabs, semicolons, bars, or what the file says', () => {
  for (const by of ['\t', ';', '|', ',']) assert.deepEqual(rows(openText(`Name${by}Qty${by}Avg\nInfosys${by}10${by}1450.5`))[1], ['Infosys', '10', '1450.5']);
  assert.deepEqual(rows(openText('sep=;\nName;Qty\nA, B and C;3')), [['Name', 'Qty'], ['A, B and C', '3']]);
  // Pasted from a web page: tabs win over the commas in the amounts.
  assert.deepEqual(rows(openText('Infosys\t10\t1,450.50\nTCS\t2\t3,100.00'))[0], ['Infosys', '10', '1,450.50']);
  // Typed by hand: a name, then numbers.
  assert.deepEqual(rows(openText('Tata Motors Ltd 40 1,612.30\nITC 5 ₹400')), [['Tata Motors Ltd', '40', '1,612.30'], ['ITC', '5', '₹400']]);
});

test('odd encodings are read, and what isn’t text is refused', () => {
  const text = 'Name,Qty\nÉlan,₹5';
  const wide = (little: boolean, mark: boolean) => { const t = (mark ? '\ufeff' : '') + text, out = new Uint8Array(t.length * 2); [...t].forEach((c, i) => { out[i * 2 + (little ? 0 : 1)] = c.charCodeAt(0) & 255; out[i * 2 + (little ? 1 : 0)] = c.charCodeAt(0) >> 8; }); return out; };
  for (const b of [bytes(text), bytes(`\ufeff${text}`), wide(true, true), wide(false, true)]) assert.equal(decode(b)!.replace(/^\ufeff/, ''), text);
  assert.match(decode(wide(true, false))!, /^Name,Qty/);
  assert.equal(decode(new Uint8Array([0x4e, 0xe9, 0x65])), 'Née'); // Windows
  assert.equal(decode(new Uint8Array([1, 0, 0, 0, 7, 0, 0, 9])), null);
});

test('hidden characters and very long cells are cut down', () => {
  const [row] = rows(openText(`\u202eInfosys\u200b\u00a0Ltd\u0000,${'9'.repeat(5_000)}`));
  assert.equal(row[0], 'Infosys Ltd');
  assert.equal(row[1].length, LIMITS.cell);
});

test('an Excel file: every sheet, packed or not, with formulas read as what they came to', async () => {
  const sheet = (n: string) => [['Symbol', '', 'Qty'], ['M&M <b>', '', n]];
  for (const packed of [true, false]) {
    const o = await openFile(workbook([{ name: 'Equity', rows: sheet('4') }, { name: 'Notes', rows: sheet('5'), hidden: true }, { name: 'Funds', rows: sheet('6.25') }], packed));
    assert.ok(o.ok);
    assert.deepEqual(o.tables, [[['Symbol', '', 'Qty'], ['M&M <b>', '', '4']], [['Symbol', '', 'Qty'], ['M&M <b>', '', '6.25']]]);
  }
  const by = (cells: string, shared = '') => zip({ 'xl/workbook.xml': '<x:workbook><x:sheets><x:sheet name="A" r:id="rId1"/></x:sheets></x:workbook>', 'xl/_rels/workbook.xml.rels': '<Relationships><Relationship Target="/xl/worksheets/s.xml" Id="rId1"/></Relationships>', 'xl/worksheets/s.xml': `<x:worksheet><x:sheetData>${cells}</x:sheetData></x:worksheet>`, 'xl/sharedStrings.xml': shared });
  const o = await openFile(by('<x:row><x:c r="B1" t="inlineStr"><x:is><x:r><x:t>Info</x:t></x:r><x:r><x:t>sys</x:t></x:r></x:is></x:c><x:c r="C1"><x:f>SUM(A1:A9)</x:f><x:v>12</x:v></x:c><x:c r="D1" t="e"><x:v>#REF!</x:v></x:c><x:c r="E1" t="s"><x:v>1</x:v></x:c></x:row>', '<sst><si/><si><t>two</t><rPh><t>no</t></rPh></si></sst>'));
  assert.deepEqual(rows(o), [['', 'Infosys', '12', '', 'two']]);
});

test('files made to do harm stop at a limit', async () => {
  // 25 MB of nothing packs into a few kilobytes.
  const bomb = zip({ 'xl/workbook.xml': ' '.repeat(LIMITS.part + 1) });
  assert.ok(bomb.length < 100_000);
  assert.match(why(await openFile(bomb)), /larger than 3 MB/);
  assert.match(why(await openFile(new Uint8Array(LIMITS.bytes + 1))), /larger than 3 MB/);
  assert.match(why(openText('a,b\n'.repeat(LIMITS.rows + 1))), /more than 5,000 lines/);
  assert.equal(rows(openText('a,b\n'.repeat(4_000) + ',\n'.repeat(4_000))).length, 4_000); // empty lines don't count
  // A document type could define texts that grow a billionfold. They are never put in.
  const laughs = zip({ 'xl/workbook.xml': '<!DOCTYPE x [<!ENTITY a "ha">]><workbook><sheets><sheet r:id="r1"/></sheets></workbook>', 'xl/_rels/workbook.xml.rels': '<Relationship Id="r1" Target="s.xml"/>', 'xl/s.xml': '<row><c t="str"><v>&a;&amp;&#8377;</v></c></row>' });
  assert.deepEqual(rows(await openFile(laughs)), [['&a;&₹']]);
  const started = Date.now();
  openText('"'.repeat(200_000));
  openText(`${'<'.repeat(100_000)}\n${' '.repeat(100_000)}`);
  assert.ok(Date.now() - started < 3_000);
});

test('what can’t be read says what to do instead, and never asks for a password', async () => {
  assert.match(why(await openFile(bytes('%PDF-1.7 …'))), /don’t type that password anywhere here/);
  assert.match(why(await openFile(new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0xa1]))), /don’t type its password anywhere here/);
  assert.match(why(await openFile(bytes('<html><table><tr><td>Infosys</td></tr></table>'))), /copy the table/);
  assert.match(why(await openFile(zip({ 'readme.txt': 'hello' }))), /CSV or Excel/);
  assert.match(why(await openFile(workbook([{ name: 'A', rows: [['a', 'b']] }]).slice(0, 300))), /damaged/);
  assert.match(why(await openFile(new Uint8Array())), /nothing in this file/);
  assert.match(why(openText(' \n ')), /nothing in this file/);
});

test('a file made to keep the browser busy is read or refused at once', async () => {
  const sheet = (xml: string) => zip({
    'xl/workbook.xml': '<workbook><sheets><sheet name="A" r:id="r1"/></sheets></workbook>',
    'xl/_rels/workbook.xml.rels': '<Relationships><Relationship Id="r1" Target="worksheets/sheet1.xml"/></Relationships>',
    'xl/worksheets/sheet1.xml': xml,
  });
  const began = performance.now();
  await openFile(sheet(`<${'a'.repeat(5_000_000)}`));
  await openFile(sheet(`<c ${'r="'.repeat(1_000_000)}>`));
  await openFile(sheet('<'.repeat(5_000_000)));
  for (const t of ['"a,'.repeat(600_000), `${'1,111'.repeat(4000)}\n`.repeat(80), `${','.repeat(3000)}\n`.repeat(900), `a${' '.repeat(2_000_000)}b`, '1 '.repeat(1_400_000)]) openText(t);
  assert.ok(performance.now() - began < 20_000, 'took too long'); // it was minutes to hours before the limits
});
