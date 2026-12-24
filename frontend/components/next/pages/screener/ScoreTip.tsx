import { InfoTip } from '../../ui/Tooltip';

/** What the score is. In a file of its own, so that other pages can say it without bringing the stocks list along. */
export const ScoreTip = () => (
  <InfoTip term="StockSense score">Six numbers from the company’s filings, mostly compared with similar companies. It describes the business today, not where the price will go. 65 and up is Strong, under 45 is Weak.</InfoTip>
);
