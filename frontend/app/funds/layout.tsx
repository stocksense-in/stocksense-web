import type { ReactNode } from 'react';
import { KeepState } from '@/components/kept';

/** Around the list and every fund, so the list is as you left it when you come back from one. */
export default function FundsLayout({ children }: { children: ReactNode }) {
  return <KeepState>{children}</KeepState>;
}
