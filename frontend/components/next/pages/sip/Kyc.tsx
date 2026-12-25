'use client';
import type { Kyc as Status } from '@/lib/firstSip';
import { Disclosure } from '../../ui/Disclosure';
import { Ask, Step, type StepProps } from './parts';

const OPTIONS: { id: Status; label: string }[] = [
  { id: 'new', label: 'I’ve never done it' }, { id: 'validated', label: 'It says Validated' }, { id: 'registered', label: 'It says Registered' },
  { id: 'hold', label: 'It says On hold or Rejected' }, { id: 'unsure', label: 'I don’t know' },
];

const FOLLOWS: Record<Status, { title: string; text: string[] }> = {
  new: { title: 'You do it once, before your first purchase', text: [
    'A fund house can do it for you, and so can most apps and distributors. You need your PAN, your Aadhaar, a mobile number and an email that are yours, and a bank account in your own name.',
    'It then covers every fund house. Do it a few days before you want to begin, because no purchase goes through until it’s accepted.',
  ] },
  validated: { title: 'You can invest in any fund house', text: ['Your details were checked against the source, so nobody needs to ask for them again. Only a change, such as a new address, needs an update.'] },
  registered: { title: 'Fine where you already invest, not at a new fund house', text: [
    'You can carry on with fund houses you already use. For one that’s new to you, you’ll be asked to do KYC again with Aadhaar. That usually moves you to Validated.',
    'Better to do that now than to find out at the payment screen.',
  ] },
  hold: { title: 'Every purchase would be refused until it’s fixed', text: [
    'A running SIP is held up as well. The usual reasons: the mobile number or email was never confirmed, PAN isn’t linked to Aadhaar, or a document couldn’t be checked.',
    'The KRA’s site gives the reason. Put that right first, then come back to choosing.',
  ] },
  unsure: { title: 'Look it up with your PAN. It’s free', text: [
    'KYC records are kept by a few KYC registration agencies (KRAs). Any one of their sites shows your status. If you’ve ever had a demat account or a fund, you probably have a record.',
    'Go there by typing the address, not from a link someone sends you: a page that asks for your PAN is worth copying.',
  ] },
};

export function KycStep({ run, set, onNext, onBack }: StepProps) {
  const f = run.kyc && FOLLOWS[run.kyc];
  return (
    <Step title="Proving who you are" sub="Know your customer, or KYC, comes before any fund. Without it, no purchase goes through." missing={run.kyc ? null : 'Choose what your KYC says.'} next="Next: where to buy" onNext={onNext} onBack={onBack}>
      <Ask title="What does your KYC say?" options={OPTIONS} value={run.kyc} onChange={kyc => set({ kyc })}>
        {f ? <><h4>{f.title}</h4>{f.text.map(t => <p key={t}>{t}</p>)}</> : null}
      </Ask>
      <Disclosure summary="You’ll also be asked for a nominee">
        <p>The person who can claim the money if you die. You either name someone or sign that you don’t want to. A nominee can be changed later.</p>
      </Disclosure>
    </Step>
  );
}
