// Which companies share an owner, for lists that hold one of a group. Apart from lib/profile.ts, which nearly every page loads.
// Pure, tested in lib/profile.test.ts.

/** Companies the central government runs, or that a bank or company it runs controls, as of 1 January 2027 (docs/course-sources.md).
 *  They share one owner: one change of policy, dividend demand or sale of stakes touches them all. */
const STATE_RUN = ' SBIN CANBK BANKBARODA PNB BANKINDIA INDIANB UNIONBANK MAHABANK UCOBANK CENTRALBK IOB PSB SBICARD SBILIFE SBIFUNDS LICI LICHSGFIN GICRE NIACL PFC RECLTD IRFC IREDA HUDCO IFCI '
  + 'HAL BEL BDL BEML BHEL MAZDOCK COCHINSHIP GRSE MIDHANI NTPC NTPCGREEN NHPC SJVN POWERGRID NLCINDIA COALINDIA CMPDI ONGC OIL IOC BPCL HINDPETRO GAIL MRPL CHENNPETRO '
  + 'SAIL NMDC NSLNISP NATIONALUM HINDCOPPER MOIL KIOCL IRCTC IRCON RVNL RITES RAILTEL CONCOR NBCC ENGINERSIN MMTC MSTC ITDC SCI ITI HMT NFL RCF FACT BALMLAWRIE ANDREWYULE ';
/** First words that many unrelated companies share. */
const COMMON = ' the shri shree sri bank india indian hindustan bharat national central oil power gujarat sun blue supreme general united new first ';

/** What stands for a company's owner or group: "state" for the government's, else the first word of its name ("tata", "bajaj").
 *  A group whose companies have different names isn't seen. Its own symbol when the word says nothing. */
export function groupOf(s: { symbol: string; name: string | null }): string {
  if (STATE_RUN.includes(` ${s.symbol} `)) return 'state';
  const word = (s.name ?? '').toLowerCase().split(/[^a-z0-9&]+/)[0];
  return word.length < 3 || COMMON.includes(` ${word} `) ? s.symbol : word;
}
