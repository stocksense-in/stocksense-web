import StockSensePage from '@/app/page';

/** Answers 404, and shows the list of lessons in English. */
export default function NoSuch() {
  return <StockSensePage initialPage="course" />;
}
