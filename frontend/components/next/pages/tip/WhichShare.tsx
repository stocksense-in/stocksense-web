'use client';
// Which company a pasted message means.
import type { Listed, Shares } from '@/lib/findShare';
import { Button } from '../../ui/Button';
import { Card, SectionHeader } from '../../ui/Card';
import { Skeleton } from '../../ui/State';
import type { Names } from './useShareNames';

function Choices({ list, chosen, onPick }: { list: Listed[]; chosen: string | null; onPick: (symbol: string) => void }) {
  return (
    <ul className="tp-choices">
      {list.map(c => (
        <li key={c.symbol}><button type="button" className="tp-choice" aria-pressed={c.symbol === chosen} onClick={() => onPick(c.symbol)}><span>{c.name}</span><small>{c.symbol}{c.sme ? ', SME share' : c.etf ? ', an ETF' : ''}{c.symbol === chosen ? ', shown below' : ''}</small></button></li>
      ))}
    </ul>
  );
}

const Said = ({ children }: { children: string }) => <q translate="no" className="tp-said">{children}</q>;

/** Which share it means. Nothing is chosen until the person taps it, however sure we are. */
export function WhichShare({ shares, names, chosen, onPick, onRetry, onNone }: { shares: Shares | null; names: Names; chosen: string | null; onPick: (symbol: string) => void; onRetry: () => void; /** They have looked, and it isn't here. */ onNone?: () => void }) {
  if (!shares) {
    return (
      <Card aria-labelledby="tip-which">
        <SectionHeader id="tip-which" title="Which share does it mean?" />
        {names === 'failed' ? <div className="tp-gap" role="alert"><p>The list of companies didn’t load, so we can’t look for a name in it. What the message claims is still read below.</p><div className="nx-row tp-gap"><Button size="sm" onClick={onRetry}>Try again</Button></div></div>
          : <div aria-busy="true" className="tp-gap"><span className="nx-sr">Loading the list of companies</span><Skeleton w={220} h={18} /></div>}
      </Card>
    );
  }
  const { ask, sme, etfs, missing, bse } = shares, sure = [...shares.sure.map(s => s.share), ...sme.map(s => s.share), ...etfs.map(s => s.share)], many = sure.length + ask.length, unknown = missing.length > 0 || !!bse;
  const title = many > 1 ? `It names ${sure.length > 1 && !ask.length ? `${sure.length} ${etfs.length ? 'shares or ETFs' : 'companies'}` : 'more than one company'}` : sure.length ? `It names one ${etfs.length ? 'ETF' : 'company'}` : ask.length ? 'Which one does it mean?' : unknown ? 'We can’t check the share it names' : shares.etf ? 'It says ETF, but not which one' : 'We found no company’s name in it';
  return (
    <Card aria-labelledby="tip-which">
      <SectionHeader id="tip-which" title={title} sub={many > 1 ? 'Take them one at a time. A list of names is easy to send: a few of them rise in any week, and those are the ones you hear about again.' : many ? 'Tap it to see its figures.' : undefined} />
      <div className="tp-which">
        {sure.length ? <Choices list={sure} chosen={chosen} onPick={onPick} /> : null}
        {shares.sure.filter(s => s.was).map(s => <p key={s.share.symbol} className="nx-note"><Said>{s.words}</Said> {s.merged ? `merged into ${s.share.name}. Its own shares no longer trade.` : `is the share’s old symbol. It is now ${s.share.symbol}.`}</p>)}
        {ask.map(a => (
          <div key={a.from}>
            <p><Said>{a.words}</Said> {a.split ? 'split up. Which of today’s companies does the message mean?' : a.choices.length > 1 ? `could be ${a.more ? 'many companies. These are some of them' : 'any of these'}${a.choices.some(c => c.sme) && a.choices.some(c => !c.sme) ? '. Look for the full name in the message: one marked “SME share” is another company, on NSE’s board for small ones.' : ':'}` : 'is close to this name. Is this the one?'}</p>
            <Choices list={a.choices} chosen={chosen} onPick={onPick} />
          </div>
        ))}
        {shares.etf && !etfs.length ? <p>An ETF is a fund you buy on the exchange. Many can follow the same thing, and some trade far above what they hold. Ask which one it is. Our list, under Explore and then Funds, shows each one’s price beside what it holds.</p> : null}
        {missing.length ? missing.map(m => <p key={m}>We couldn’t find <Said>{m}</Said> on NSE’s main board or its SME board. If it is only on BSE, we have no data for it.</p>) : null}
        {bse ? <p><Said>{bse}</Said> looks like the number BSE gives a share. We have no data from BSE, so we can’t say which company it is. You can look it up on BSE’s website.</p> : null}
        {many ? <p className="nx-note">Not the right one? Search for it under “Change what we read”.</p> : <p className="nx-note">{unknown ? 'If we misread the name, search for the share under “Change what we read”.' : 'It may be in a picture, or written in a way we don’t know. If you know the share, search for it under “Change what we read”. We only know companies on NSE.'}</p>}
        {many || unknown || chosen || !onNone ? null : <div><Button size="sm" onClick={onNone}>I can’t find it here</Button></div>}
      </div>
    </Card>
  );
}
