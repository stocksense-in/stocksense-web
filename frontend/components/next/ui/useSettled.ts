import { useEffect, useRef, useState } from 'react';

/** Text for a live region: the latest wording once it has stopped changing, and nothing on arrival. */
export function useSettled(text: string, wait = 500): string {
  const first = useRef(text);
  const [said, setSaid] = useState('');
  useEffect(() => {
    if (text === first.current && !said) return;
    const t = setTimeout(() => setSaid(text), wait);
    return () => clearTimeout(t);
  }, [text, wait, said]);
  return said;
}
