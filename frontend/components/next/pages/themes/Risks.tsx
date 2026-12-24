import type { QuietAndBusy, ThemeCompany } from '@/lib/api';
import { SMALL_RISKS } from '@/lib/matches';
import { fallWords, oddsWords } from '@/lib/themes';

/** What usually goes wrong with small companies: in words, for the ones in this theme, and for every share since 2011. */
export function SmallRisks({ small, odds }: { small: ThemeCompany[]; odds: QuietAndBusy | null | undefined }) {
  const here = fallWords(small), ever = oddsWords(odds);
  return (
    <div className="pf-risks">
      <h3>What usually goes wrong with small companies</h3>
      {here ? <p className="th-fell"><strong>{here}</strong> Companies that failed and left the exchange aren’t counted, so the full record is worse.</p> : null}
      <dl>{SMALL_RISKS.map(x => <div key={x.title}><dt>{x.title}</dt><dd>{x.text}</dd></div>)}</dl>
      <p>Being in a theme lowers none of these risks. Several companies from one theme can all fall together, so keep the whole theme to a small part of your money.</p>
      {ever ? <p>{ever} We go by how much a share was traded because past sizes aren’t in our records.</p> : null}
    </div>
  );
}
