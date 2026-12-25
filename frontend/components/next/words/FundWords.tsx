// A mutual fund in plain words, from AMFI's figures. Drawn on the server, like CompanyWords.
import { fundParts, type FundFacts } from '@/lib/fundWords';
import { categoryNote, fmtDate, lockIn } from '@/lib/mf';
import { Card, SectionHeader } from '../ui/Card';
import { LessonLink } from '../pages/course/LessonLink';
import '../pages/words.css';

export function FundWords({ facts: f }: { facts: FundFacts }) {
  return (
    <Card aria-labelledby="words" className="ww">
      <SectionHeader id="words" title={`${f.name} in plain words`} />
      <div className="ww-parts">
        {fundParts(f, categoryNote(f.category), lockIn(f.category)).map(p => <section key={p.id}><h3>{p.title}</h3>{p.text.map(t => <p key={t}>{t}</p>)}</section>)}
      </div>
      <LessonLink id="choosing-fund" ask="Before you choose any fund:" />
      <p className="nx-note">Worked out from the daily values AMFI publishes, to {fmtDate(f.nav_date)}, and put into words by fixed rules. Past returns say what happened, not what will. For learning, not a reason to buy or sell.</p>
    </Card>
  );
}
