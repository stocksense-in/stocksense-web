'use client';
// The tabs of a company's page behind the first one: half of the page's code, and most visits stay on the score.
import { laterPanel } from '../../ui/later';

const checklist = () => import('./ChecklistPanel').then(m => m.ChecklistPanel);
const money = () => import('./MoneyPanels');
const holders = () => import('./HoldersPanel').then(m => m.HoldersPanel);
const events = () => import('./EventPanels');

/** Fetches them all, for when the page has settled. */
export const loadPanels = () => { checklist(); money(); holders(); events(); };

export const ChecklistPanel = laterPanel('checks', checklist);
export const FinancialsPanel = laterPanel('results', () => money().then(m => m.FinancialsPanel));
export const DividendsPanel = laterPanel('dividends', () => money().then(m => m.DividendsPanel));
export const HoldersPanel = laterPanel('shareholding', holders);
export const FilingsPanel = laterPanel('filings', () => events().then(m => m.FilingsPanel));
export const CallPanel = laterPanel('earnings call', () => events().then(m => m.CallPanel));
export const PeersPanel = laterPanel('peers', () => events().then(m => m.PeersPanel));
export const NewsPanel = laterPanel('headlines', () => events().then(m => m.NewsPanel));
