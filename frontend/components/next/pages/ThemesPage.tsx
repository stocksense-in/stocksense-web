'use client';
// Themes: niche areas of the market explained, with the companies whose own filings show they work in them.
import { useSearchParams } from 'next/navigation';
import { themeId } from '@/lib/themes';
import { ThemeList } from './themes/ThemeList';
import { ThemeView } from './themes/ThemeView';
import './premium.css'; // the risk panel, shared with "Fits my profile"
import './themes.css';

export function ThemesPage() {
  const id = themeId(useSearchParams());
  return id ? <ThemeView key={id} id={id} /> : <ThemeList />;
}
