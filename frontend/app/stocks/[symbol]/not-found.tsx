import StockSensePage from '@/app/page';

/** Answers 404. The page checks again from the browser, says there is no such company, and offers the search. */
export default function NoSuch() {
  return <StockSensePage initialPage="analysis" />;
}
