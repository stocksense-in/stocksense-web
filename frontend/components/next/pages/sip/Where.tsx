'use client';
import type { Place, Run } from '@/lib/firstSip';
import { outcomes } from '@/lib/regular';
import { Disclosure } from '../../ui/Disclosure';
import { Facts } from '../../ui/Stat';
import { yearsText } from '../plan/basics';
import { about, Ask, Step, type StepProps } from './parts';

export const PLACES: Record<Place, { label: string; about: string; plan: string; cost: (less: string) => string; text: string[] }> = {
  house: { label: 'The fund house itself', about: 'Its own site or app', plan: 'Direct, if you pick it', cost: () => 'Nothing',
    text: ['Its site has regular plans too, so you still have to read the name. Another fund house means another login.'] },
  central: { label: 'One site for all fund houses', about: 'Such as MF Central, run by the two record keepers most fund houses use', plan: 'Direct, if you pick it', cost: () => 'Nothing that we could find',
    text: ['It shows every fund you hold under your PAN, wherever you bought it. You can also lock your folios there, so that nothing can be sold until you unlock them.'] },
  broker: { label: 'A share broker', about: 'Through the stock exchange', plan: 'Either. Ask', cost: () => 'Perhaps a flat fee an order',
    text: ['One registered only to carry out orders must give you the direct plan. It may charge a flat fee, never a percentage.', 'On a small SIP a flat fee weighs more, so look at its list of charges.'] },
  app: { label: 'An investing app', about: 'One login, many fund houses', plan: 'Either. Look', cost: less => `Nothing you’d see. Up to ${less} if its plans are regular`,
    text: ['Two kinds look the same. An execution-only platform may sell only direct plans. A distributor’s app sells regular ones and is paid out of your fund.', 'The foot of the page says which it is. “AMFI-registered mutual fund distributor” means it can earn a commission.'] },
  seller: { label: 'A bank, an agent or a distributor', about: 'Someone who does it with you', plan: 'Regular', cost: less => `About ${less}, taken out of the fund`,
    text: ['Nobody sends you a bill, and that’s why it’s easy to miss. The commission comes out of the fund every year, for as long as you hold it.', 'Help can be worth paying for, if it keeps you from selling in a fall. Now you know what it costs, you can decide.'] },
};
const ORDER: Place[] = ['seller', 'app', 'house', 'central', 'broker'];

export const lessOf = (r: Run) => outcomes({ monthly: r.amount, years: r.years, rate: r.fund.rate, gap: r.fund.gap });

export function WhereStep({ run, set, onNext, onBack }: StepProps) {
  const less = about(lessOf(run).less), p = run.place && PLACES[run.place];
  return (
    <Step title="Where to buy" sub="The fund is the same everywhere. What differs is which plan you’re sold, and who is paid." missing={run.place ? null : 'Choose a place.'} next="Next: find the fund" onNext={onNext} onBack={onBack}>
      <Ask title="Where would you go?" options={ORDER.map(id => ({ id, label: PLACES[id].label, about: PLACES[id].about }))} value={run.place} onChange={place => set({ place })}>
        {p ? <>
          <Facts items={[{ label: 'Plan you’d get', value: p.plan }, { label: `Cost to you over ${yearsText(run.years)}`, value: p.cost(less) }]} />
          {p.text.map(t => <p key={t}>{t}</p>)}
        </> : null}
      </Ask>
      <Disclosure summary="All five side by side">
        <ul className="fs-places">{ORDER.map(id => <li key={id}><strong>{PLACES[id].label}</strong><span>Plan: {PLACES[id].plan.toLowerCase()}. Cost: {PLACES[id].cost(less).replace(/^./, c => c.toLowerCase())}.</span></li>)}</ul>
      </Disclosure>
      <Disclosure summary="What’s the same wherever you go">
        <p>No fund may charge you for coming in. Your money goes to the fund house, not to the app: platforms aren’t allowed to pool it. Your units are held in your name, so if an app closes, your money doesn’t go with it.</p>
      </Disclosure>
    </Step>
  );
}
