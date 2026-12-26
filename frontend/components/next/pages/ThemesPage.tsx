'use client';
// Themes: niche areas of the market explained, with the companies whose own filings show they work in them.
import dynamic from 'next/dynamic';
import { usePathname } from 'next/navigation';
import { themeId } from '@/lib/links';
import { useLater } from '../ui/later';
import { ThemeList } from './themes/ThemeList';
import './premium.css'; // the risk panel, shared with "Fits my profile"
import './themes.css';

const load = () => import('./themes/ThemeView').then(m => m.ThemeView);
const ThemeView = dynamic(load);

export function ThemesPage() {
  const id = themeId(usePathname());
  useLater(load); // a theme opened from the list shouldn't wait for it
  return id ? <ThemeView key={id} id={id} /> : <ThemeList />;
}
