// Why a company that passes isn't on the list, and how the list is put together: the same words in a plan and on Fits my profile.
import type { StockOut } from '@/lib/api';

export const LIST_RULES = 'It takes turns across sectors, so one can’t fill it. It has one company of a group at most, and the government counts as one. At most half are small, and none is new to NSE (under two years), '
  + 'late with its results, without a profit we can vouch for, largely pledged or little traded. The score sets the order, and scores within the same five points count as equal: the larger company goes first. The score has not been shown to say which shares will do better.';

const names = (s: StockOut[]) => s.slice(0, 3).map(x => x.name ?? x.symbol).join(', ') + (s.length > 3 ? ` and ${s.length - 3} more` : '');

export function PassedOver({ owned, dear, perStock }: { owned: StockOut[]; dear: StockOut[]; perStock: number }) {
  if (!owned.length && !dear.length) return null;
  return (
    <p className="nx-note">
      {owned.length ? `You own ${names(owned)} already, so this money goes to others. ` : ''}
      {dear.length ? `One share of ${names(dear)} costs more than ₹${perStock.toLocaleString('en-IN')}, so ${dear.length === 1 ? 'it is' : 'they are'} left out.` : ''}
    </p>
  );
}
