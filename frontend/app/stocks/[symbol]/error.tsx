'use client';
import StockSensePage from '@/app/page';

/** The server couldn't ask the API. It answers 500, which isn't kept and tells a search engine to come back; for a person the
 *  page asks again from the browser, and says so itself if that fails too. */
export default function Unasked() {
  return <><title>Company · StockSense</title><StockSensePage initialPage="analysis" /></>;
}
