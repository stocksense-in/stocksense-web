// What the site says about a company's own insolvency case. The one place for these words: the banner, the short tag on
// lists and the warning before a practice order all come from here. The statements about shareholders follow SEBI's
// consultation paper of November 2022 on listed companies in insolvency (docs/insolvency-2026-12.md).
export interface InsolvencyCase {
  status: 'in_insolvency' | 'in_liquidation' | 'open_case' | 'plan_approved' | 'petition' | 'ended' | 'unclear';
  /** stop: in insolvency or liquidation; caution: an open case or a fresh rescue plan; note: only worth a line on its page. */
  level: 'stop' | 'caution' | 'note';
  why: 'admitted' | 'stayed' | 'projects' | 'quiet' | null;
  since: string | null; date: string; quote: string; link: string | null;
}
export interface CaseWords { tag: string; head: string; text: string }

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export function caseDay(iso: string): string {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return `${d} ${MONTHS[m - 1]} ${y}`;
}

const LAST = 'Lenders and others it owes are paid before shareholders, who often get little or nothing. Under a rescue plan the old shares can be cancelled.';
const ASK = 'Someone it owes money to can ask a tribunal to start insolvency.';

/** The words for one case, or null when there is nothing to say. */
export function caseWords(c: InsolvencyCase | null | undefined): CaseWords | null {
  if (!c) return null;
  const first = c.since ? ` The first filing we found about it is from ${caseDay(c.since)}.` : '';
  const on = caseDay(c.date);
  switch (c.status) {
    case 'in_insolvency':
      return { tag: 'In insolvency', head: 'This company is in insolvency', text: `A manager appointed under the insolvency law runs it, not its board.${first} ${LAST}` };
    case 'in_liquidation':
      return { tag: 'In liquidation', head: 'This company is being closed down', text: `It is in liquidation: a liquidator sells what it owns to pay those it owes.${first} Shareholders are paid last and often get nothing.` };
    case 'plan_approved':
      return { tag: 'Rescue plan', head: 'A rescue plan for this company was approved', text: `It went through insolvency, and its filing of ${on} speaks of an approved plan. Such plans often cancel or cut the old shares, so read what this one does to them.` };
    case 'open_case':
      if (c.why === 'admitted') return { tag: 'Insolvency case', head: 'An insolvency case against this company was reported as admitted', text: `By a filing of ${on}. Later filings don’t say in words how it stands. Some such cases are settled or overturned; in the others shareholders often lose most of their money.` };
      if (c.why === 'stayed') return { tag: 'Insolvency case', head: 'An insolvency case against this company is on hold', text: `A higher tribunal paused it, by its filing of ${on}. We found no later filing that says in words how it ended. If it starts again, shareholders are last in line.` };
      if (c.why === 'projects') return { tag: 'Insolvency case', head: 'Part of this company is in insolvency', text: `A tribunal limited the case to some of its projects, by its filing of ${on}. Managers appointed under the insolvency law run those projects; its board runs the rest. What the projects owe can still cost shareholders.` };
      return { tag: 'Insolvency case', head: 'This company was in insolvency, and we can’t tell if it still is', text: `Its last filing that shows the case is from ${on}. Later ones don’t say in words that it ended or goes on. Check before anything else.` };
    case 'petition':
      return { tag: 'Petition filed', head: 'Someone has asked for insolvency', text: `${ASK} A filing of ${on} speaks of such a request. A request isn’t a decision, and many are settled or refused.` };
    case 'ended':
      return { tag: 'Case ended', head: 'An insolvency case against it ended', text: `Its filing of ${on} says the case or the request was withdrawn, dismissed or set aside.` };
    default:
      return { tag: 'Insolvency filing', head: 'It filed something about insolvency', text: `Its filing of ${on} is listed under insolvency, but its short text doesn’t say what happened. It can also be about a request that was refused, so open it to see.` };
  }
}

/** Whether lists and orders should carry the warning; the rest is only a line on the company's own page. */
export const warns = (c: InsolvencyCase | null | undefined): c is InsolvencyCase => c?.level === 'stop' || c?.level === 'caution';

/** Splits a list in two: companies as usual, and those in insolvency, which go last. */
export function apart<T>(items: T[], of: (x: T) => InsolvencyCase | null | undefined): { usual: T[]; closed: T[] } {
  return { usual: items.filter(x => !warns(of(x))), closed: items.filter(x => warns(of(x))) };
}
