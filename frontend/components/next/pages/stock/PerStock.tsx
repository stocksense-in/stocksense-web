'use client';
// How much of their money a plan puts in one company, for the number of shares "Practise buying" starts with. Shows nothing. The sums that divide
// somebody's money are a good part of a page, so they come after it; until then the button leads to an order without a number.
import { useEffect } from 'react';
import { useShareMoney } from '@/lib/shareMoneyStore';

export function PerStock({ onEach }: { onEach: (rupees: number | null) => void }) {
  const each = useShareMoney()?.perStock || null;
  useEffect(() => onEach(each), [each, onEach]);
  return null;
}
