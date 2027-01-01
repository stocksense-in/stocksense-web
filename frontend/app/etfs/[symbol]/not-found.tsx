import StockSensePage from '@/app/page';

/** Answers 404. The page checks again from the browser, says there is no such ETF, and offers the list. */
export default function NoSuch() {
  return <StockSensePage initialPage="etf" />;
}
