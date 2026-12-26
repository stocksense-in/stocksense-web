// "Why not a fixed deposit?", closed under the split of a plan that is mostly bonds or cash. The words are in lib/deposits.ts.
import { answer, ASK, asksDeposit, COMPARED } from '@/lib/deposits';
import { RATES, type Mix } from '@/lib/goals';
import { Disclosure } from '../../ui/Disclosure';
import { Table } from '../../ui/Table';

export function DepositOrFund({ held }: { held: Mix }) {
  if (!asksDeposit(held)) return null;
  const say = answer(held, RATES.debt);
  return (
    <div className="pl-deposit">
      <Disclosure summary={ASK}>
        <p>{say.first}</p>
        <Table caption="A fixed deposit beside a bond fund" rows={COMPARED} rowKey={c => c.q} columns={[
          { key: 'q', label: 'Question', cell: c => <strong>{c.q}</strong> },
          { key: 'deposit', label: 'Fixed deposit', cell: c => c.deposit },
          { key: 'fund', label: 'Bond or liquid fund', cell: c => c.fund },
        ]} />
        <p><strong>Choosing.</strong> {say.choose}</p>
        <p>{say.rate}</p>
      </Disclosure>
    </div>
  );
}
