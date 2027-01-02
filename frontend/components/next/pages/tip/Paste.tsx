'use client';
// The message someone was sent. The text lives in this page's memory and nowhere else: it isn't in a form,
// the address, storage or any request. Spell checking and translation are off here because some browsers do them on their own servers.
import { useEffect, useRef, useState } from 'react';
import { MOST } from '@/lib/tipStart';
import { Button } from '../../ui/Button';
import { Card, SectionHeader } from '../../ui/Card';
import { TextArea } from '../../ui/Field';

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
      <SectionHeader id="tip-paste" title="Paste the message you were sent" sub="We take it apart with you: which share it means, what it claims, and what it leaves out. Was it a call, a video or a picture? Type what it said, as you remember it." />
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
