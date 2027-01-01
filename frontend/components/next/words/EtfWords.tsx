// An ETF in plain words. Drawn on the server, like CompanyWords: no price, and no value of a unit.
import { etfParts, type EtfName } from '@/lib/etf';
import { Card, SectionHeader } from '../ui/Card';
import '../pages/words.css';

export function EtfWords({ etf: e }: { etf: EtfName }) {
  return (
    <Card aria-labelledby="words" className="ww">
      <SectionHeader id="words" title={`${e.name} in plain words`} />
      <div className="ww-parts">
        {etfParts(e).map(p => <section key={p.id}><h3>{p.title}</h3>{p.text.map(t => <p key={t}>{t}</p>)}</section>)}
      </div>
      <p className="nx-note">What it follows is read from its name, and put into words by fixed rules. For learning, not a reason to buy or sell.</p>
    </Card>
  );
}
