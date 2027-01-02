'use client';
// An answer to send back to the group. It is written from the page's answers (lib/tipReply.ts), shown, and changed as the person likes. It leaves
// the page only when they press Share or Copy, and we never get it.
import { useState, useSyncExternalStore } from 'react';
import { wants } from '@/lib/tipCheck';
import { replyFor } from '@/lib/tipReply';
import { Button } from '../../ui/Button';
import { Card, SectionHeader } from '../../ui/Card';
import { TextArea } from '../../ui/Field';
import { toast } from '../../ui/Toast';

const never = () => () => {};
const useCanShare = () => useSyncExternalStore(never, () => !!navigator.share, () => false);

export function Reply({ tip, about }: { tip: Parameters<typeof replyFor>[0]; about: Parameters<typeof replyFor>[1] }) {
  const made = replyFor(tip, about);
  const [open, setOpen] = useState(false);
  /** Their own version, and what it was made from. */
  const [own, setOwn] = useState<{ words: string; from: string } | null>(null);
  const canShare = useCanShare(), words = own?.words ?? made;
  const copy = () => {
    const manual = () => toast('Your browser didn’t allow copying. Select the words and copy them yourself');
    if (!navigator.clipboard) return manual();
    navigator.clipboard.writeText(words).then(() => toast('Copied. Paste it in the chat'), manual);
  };
  const share = () => navigator.share({ text: words }).catch(e => { if (e?.name !== 'AbortError') copy(); });
  return (
    <Card aria-labelledby="tip-reply">
      <SectionHeader id="tip-reply" title={wants(tip) ? 'Warn others who got it' : 'Answer whoever sent it'} sub={wants(tip) ? 'A few facts for a group or a friend. Don’t write back to a stranger who wants money or a code: block them.' : 'A few facts and questions, without saying to buy or sell. In a group, others may be wondering too.'} />
      {open ? (
        <div className="tp-reply">
          <TextArea label="Your answer" rows={11} value={words} onChange={e => setOwn({ words: e.target.value, from: made })} hint="Change anything you like. We don’t send or save it: it goes where you share or paste it." />
          {own && own.from !== made ? <p className="nx-note">What this page found has changed since you edited this. <button type="button" className="nx-text-link" onClick={() => setOwn(null)}>Write it again</button></p> : null}
          <div className="nx-row">
            {canShare ? <Button variant="primary" icon="share" disabled={!words.trim()} onClick={() => void share()}>Share the answer</Button> : null}
            <Button variant={canShare ? 'secondary' : 'primary'} disabled={!words.trim()} onClick={copy}>Copy the answer</Button>
          </div>
        </div>
      ) : <div className="tp-reply"><div><Button onClick={() => setOpen(true)}>Write an answer</Button></div></div>}
    </Card>
  );
}
