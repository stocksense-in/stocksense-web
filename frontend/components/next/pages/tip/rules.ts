// Everything "Check a tip" needs once somebody has touched it, in one file to load (TipPage.tsx). None of it can send anything: lib/tipPrivacy.test.ts.
export { buildIndex, findShares } from '@/lib/findShare';
export { fromMessage, signs } from '@/lib/tipCheck';
export { plain, readMessage, targetFor } from '@/lib/tipMessage';
export { Message } from './Answers';
export { Checked } from './Checked';
export { WhichShare } from './WhichShare';
