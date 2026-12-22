'use client';
// Each interface has its own sign-in page, chosen the same way as in app/page.tsx.
import dynamic from 'next/dynamic';
import { LoginPage } from '@/components/next/pages/LoginPage';
import { useUiVersion } from '@/lib/uiStore';

const ClassicLogin = dynamic(() => import('@/components/classic/ClassicLogin'));

export default function Login() {
  const [ui] = useUiVersion();
  return ui === 'classic' ? <div data-shell="classic" style={{ display: 'contents' }}><ClassicLogin /></div> : <LoginPage />;
}
