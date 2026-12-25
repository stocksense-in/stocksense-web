'use client';
// Home's two cards about what somebody already has. A newcomer has nothing for them to say, so the rules behind them (the goal
// tracker's and "What changed"'s, 60 kB unpacked) are fetched only by a browser that does.
import dynamic from 'next/dynamic';
import { useGoals } from '@/lib/goalsStore';
import { useHoldings } from '@/lib/holdingsStore';
import { usePaperPortfolio } from '@/lib/paperStore';
import { useWatchlist } from '@/lib/watchlist';
import { Card, SectionHeader } from '../../ui/Card';
import { SkeletonRows } from '../../ui/State';

const Goals = dynamic(() => import('../goals/GoalsCard').then(m => m.GoalsCard), { loading: () => <Waiting title="Your goals" what="your goals" /> });
const Changes = dynamic(() => import('../changes/ChangesCard').then(m => m.ChangesCard), { loading: () => <Waiting title="What changed for you" what="what changed" /> });

const Waiting = ({ title, what }: { title: string; what: string }) => <Card><SectionHeader title={title} /><SkeletonRows rows={2} what={what} /></Card>;

/** Nothing until a goal is being followed. */
export function GoalsCard() {
  const { state } = useGoals();
  return state?.goals.some(g => g.track) ? <Goals /> : null;
}

/** Nothing until there is a share: held, practised with or watched. */
export function ChangesCard() {
  const { portfolio } = usePaperPortfolio();
  const { state: holdings } = useHoldings();
  const { list } = useWatchlist();
  return list.length || portfolio?.positions.length || holdings?.holdings.some(h => h.kind === 'stock') ? <Changes /> : null;
}
