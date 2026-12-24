'use client';
// Around the legal pages in either look. In the classic one they are plain text: nobody should have to change the look to read them.
import Link from 'next/link';
import type { ReactNode } from 'react';
import { ClassicFonts } from '@/components/classic/ClassicFonts';
import { useUiVersion } from '@/lib/uiStore';
import { Shell } from '../shell/Shell';

export function LegalFrame({ children }: { children: ReactNode }) {
  const [ui] = useUiVersion();
  if (ui !== 'classic') return <Shell>{children}</Shell>;
  return (
    <div data-shell="classic">
      <ClassicFonts />
      <style>{'.legal-classic p, .legal-classic li { margin-bottom: 12px } .legal-classic h2 { margin: 28px 0 8px } .legal-classic ul { list-style: disc; padding-left: 20px } .legal-classic mark { background: #3a2a12; color: #f0c27b; padding: 1px 6px }'}</style>
      <main className="legal-classic" style={{ maxWidth: 720, margin: '0 auto', padding: '32px 20px 64px', fontSize: 15, lineHeight: 1.7 }}>
        <p style={{ marginBottom: 24 }}><Link href="/dashboard" style={{ color: 'var(--gold)' }}>← StockSense</Link></p>
        {children}
      </main>
    </div>
  );
}
