'use client';
// The message someone was sent, and which company it means. The text lives in this page's memory and nowhere else: it isn't in a form,
// the address, storage or any request. Spell checking and translation are off here because some browsers do them on their own servers.
import { useEffect, useRef, useState } from 'react';
import type { Listed, Shares } from '@/lib/findShare';
import { MOST } from '@/lib/tipMessage';
import { Button } from '../../ui/Button';
import { Card, SectionHeader } from '../../ui/Card';
import { TextArea } from '../../ui/Field';
import { Skeleton } from '../../ui/State';
import type { Names } from './useShareNames';

export const EXAMPLE = '🚀 SURE SHOT CALL 🚀\nBuy Suzlon now, target double in 1 month, 100% guaranteed!\nOperator entry confirmed. Only 5 seats left in our VIP group.\nPay Rs 1,999 on UPI to join.';

/** A shared message that didn't arrive, and where it went. */
const WRONG = {
  lost: 'The message you shared didn’t reach this page. It went nowhere else. Copy it, and paste it here.',
  unread: 'The message you shared didn’t reach this page, because StockSense wasn’t ready on this phone yet. It came to our server instead, which dropped it without opening or keeping it. Copy the message, and paste it here. Sharing should work the next time.',
};

export function Paste({ message, status, wrong, onMessage, onNeed }: { message: string; wrong: keyof typeof WRONG | null; /** What was found, for a screen reader. */ status: string; onMessage: (text: string) => void; onNeed: () => void }) {
  // On a slow phone somebody can paste before the page has started, and that text is in the box without anybody having been told.
  const box = useRef<HTMLDivElement>(null), start = useRef({ onMessage, onNeed });
  useEffect(() => {
    const early = box.current?.querySelector('textarea')?.value;
    if (early) { start.current.onNeed(); start.current.onMessage(early); }
  }, []);
  // One tap instead of press, hold and Paste. The browser asks the person first, or shows its own Paste button.
  const [refused, setRefused] = useState(false);
  const take = async () => {
    onNeed();
    try { const copied = await navigator.clipboard.readText(); if (copied.trim()) { setRefused(false); onMessage(copied); } else setRefused(true); } catch { setRefused(true); }
  };
  return (
    <Card aria-labelledby="tip-paste">
      <SectionHeader id="tip-paste" title="Paste the message you were sent" sub="We take it apart with you: which share it means, what it claims, and what it leaves out." />
      <div className="tp-paste" ref={box}>
        {wrong && !message ? <p role="alert">{WRONG[wrong]}</p> : null}
        <TextArea label="The message" hideLabel rows={message ? 6 : 4} value={message} onFocus={onNeed} onChange={e => { onNeed(); onMessage(e.target.value); }} className="tp-message"
          placeholder="Press and hold here, then Paste" spellCheck={false} autoComplete="off" autoCorrect="off" autoCapitalize="off" translate="no" data-gramm="false"
          hint="What is in this box is read here in your browser. We never send, save or log it, and it isn’t in this page’s address. If you choose a share below, only its symbol is sent, to load its figures." />
        <div className="nx-row">
          {message ? <Button size="sm" onClick={() => onMessage('')}>Clear the message</Button> : <><Button size="sm" onClick={() => void take()}>Paste</Button><Button size="sm" variant="quiet" onClick={() => { onNeed(); onMessage(EXAMPLE); }}>Try it with a made-up message</Button></>}
        </div>
        {refused && !message ? <p role="alert" className="nx-note">We found no text to paste, or your browser didn’t allow it. Press and hold in the box, then tap Paste. With a keyboard, go to the box and press Ctrl and V.</p> : null}
        <p role="status" className="nx-sr">{status}</p>
        {message.length > MOST ? <p className="nx-note">It is very long. We read the first {MOST.toLocaleString('en-IN')} characters.</p> : null}
      </div>
    </Card>
  );
}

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
