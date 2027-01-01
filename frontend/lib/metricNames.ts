// The six numbers by name, for a page that only links to them. What each one means is in lib/metricContent.ts.
import type { MetricKey } from './types';

/** The order they are taught in. */
export const METRIC_KEYS: MetricKey[] = ['pe', 'roe', 'de', 'margin', 'promoter', 'cagr'];
export const METRIC_NAMES: Record<MetricKey, string> = {
  pe: 'P/E', roe: 'Return on equity (ROE)', de: 'Debt to equity', margin: 'Net profit margin', promoter: 'Promoter holding', cagr: 'Revenue growth',
};
