// The picture of a shared link to a company, fund, lesson or theme. WhatsApp shows it about a third as wide as it is drawn, so
// nothing here is small. Never a price (it would be old by the time it is seen) and never a return.
import { ImageResponse } from 'next/og';
import { SITE_NAME } from '@/lib/seo';

export const SIZE = { width: 1200, height: 630 };

/** The typeface that comes with the image maker has Latin letters and ₹. For any other it would ask Google's servers while a visitor waits. */
const plain = (s: string) => s.normalize('NFKC').replace(/[^\x20-\x7E\u00A0-\u017F\u2010-\u201D\u2026\u20B9]/g, '').trim();
const cut = (s: string, n: number) => (s.length <= n ? s : `${s.slice(0, n).replace(/[\s,.;:]+\S*$/, '')}…`);

export function picture({ over, title, line, facts = [], keep }: { over: string; title: string; line?: string; facts?: { label: string; value: string }[]; /** Seconds a browser or a CDN may keep it. */ keep: number }) {
  const name = cut(plain(title), 80);
  return new ImageResponse(
    <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', padding: '56px 72px 48px', background: '#ffffff', color: '#151B28', borderLeft: '24px solid #B48A2C' }}>
      <div style={{ display: 'flex', flexDirection: 'column' }}>
        <div style={{ fontSize: 36, color: '#434C5E' }}>{cut(plain(over), 58)}</div>
        <div style={{ fontSize: name.length > 48 ? 60 : name.length > 26 ? 76 : 96, lineHeight: 1.1, marginTop: 14 }}>{name}</div>
        {line ? <div style={{ fontSize: line.length > 110 ? 36 : 42, lineHeight: 1.3, marginTop: 26, color: '#434C5E' }}>{cut(plain(line), facts.length ? 90 : 190)}</div> : null}
      </div>
      {facts.length ? (
        <div style={{ display: 'flex', gap: 48 }}>
          {facts.map(f => (
            <div key={f.label} style={{ display: 'flex', flexDirection: 'column', flex: 1, borderTop: '3px solid #DFE3EA', paddingTop: 18 }}>
              <div style={{ fontSize: 30, lineHeight: 1.2, color: '#434C5E' }}>{plain(f.label)}</div>
              <div style={{ fontSize: plain(f.value).length > 13 ? 38 : plain(f.value).length > 9 ? 44 : 50, lineHeight: 1.15, marginTop: 8 }}>{cut(plain(f.value), 34)}</div>
            </div>
          ))}
        </div>
      ) : null}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', fontSize: 32 }}>
        <div style={{ fontSize: 40, color: '#7D5C12' }}>{SITE_NAME}</div>
        <div style={{ color: '#434C5E' }}>For learning, not investment advice</div>
      </div>
    </div>,
    { ...SIZE, headers: { 'Cache-Control': `public, max-age=${keep}` } },
  );
}
