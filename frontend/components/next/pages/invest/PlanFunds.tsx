'use client';
// The plan made concrete: for each part, one fund that passes the checks today and fits the amount. Why it
// passes, what would remove it and the others that pass are in the sheet each row opens.
import { choose, type Asset, type Mode, type Slice } from '@/lib/invest';
import { Card, SectionHeader } from '../../ui/Card';
import { Icon } from '../../ui/Icon';
import { ErrorState, Skeleton } from '../../ui/State';
import { minimumNote, usePicks } from '../plan/FundSheet';
import { kindName, rupees } from '../plan/parts';

export function PlanFunds({ slices, mode, onOpen }: { slices: Slice[]; mode: Mode; onOpen: (asset: Asset) => void }) {
  const inFunds = slices.filter(s => s.asset !== 'stocks');
  const { picks, failed, retry } = usePicks(inFunds);
  return (
    <Card>
      <SectionHeader title="What it could go into" sub="For each part, one fund that passes our checks today and, where there is one, takes an amount this small. Open it for why, what would remove it, and others that pass." />
      {failed ? <ErrorState title="We couldn’t load the funds" onRetry={retry}>Your plan doesn’t depend on them.</ErrorState> : (
        <ul className="nx-list">
          {slices.map(s => {
            const list = picks?.[s.kind];
            const fund = choose(list ?? [], s.amount)?.pick.fund;
            const name = s.asset === 'stocks' ? 'Shares you pick yourself' : list === undefined ? null : fund?.name ?? 'None passes today: this part can wait';
            const note = fund ? minimumNote(fund, s.amount, mode) : null;
            return (
              <li key={s.asset + s.kind}>
                <button type="button" className="iv-fund" aria-haspopup="dialog" onClick={() => onOpen(s.asset)}>
                  <span className="pl-part-name">{name ?? <Skeleton w={220} h={18} />}<small>{s.asset === 'stocks' ? 'Optional, from companies that fit your profile' : kindName(s.kind)}</small>{note ? <small className="iv-fund-min">{note}</small> : null}</span>
                  <strong className="nx-num">{rupees(s.amount)}{mode === 'monthly' ? <small> a month</small> : null}</strong>
                  <Icon name="chevron-right" size={18} />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
