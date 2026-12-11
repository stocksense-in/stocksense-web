export type Page =
  | 'dashboard'
  | 'analysis'
  | 'ipo'
  | 'paper'
  | 'rhp'
  | 'geo'
  | 'screener'
  | 'premium'
  | 'profile'
  | 'mf'
  | 'learn'
  | 'course';

export type MetricKey = 'pe' | 'roe' | 'de' | 'margin' | 'promoter' | 'cagr';

export interface MetricMeta {
  name: string; unit: string; il: string; lo: string; hi: string;
  norm: (v: number, s?: string) => number;
  iz: (s?: string) => [number, number];
  plain: (v: number, s?: string) => string;
  verd: (v: number, s?: string) => string;
}
