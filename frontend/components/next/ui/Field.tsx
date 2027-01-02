'use client';
import { useId, useState, type ComponentProps, type ReactNode } from 'react';
import { groupIndian, inWords, parseAmount } from '@/lib/inr';
import { Icon, type IconName } from './Icon';

interface Labelled { label: string; /** More of the name, for those who can't see the sign beside the field. */ unit?: string; hint?: ReactNode; error?: string | null; tip?: ReactNode; hideLabel?: boolean }

function Field({ id, label, unit, hint, error, tip, hideLabel, children }: Labelled & { id: string; children: ReactNode }) {
  return (
    <div className="nx-field">
      <span className={hideLabel ? 'nx-sr' : 'nx-label'}><label htmlFor={id}>{label}{unit ? <span className="nx-sr">, {unit}</span> : null}</label>{tip}</span>
      {children}
      {error ? <p className="nx-error" id={`${id}-note`} role="alert"><Icon name="alert" size={16} />{error}</p>
        : hint ? <p className="nx-hint" id={`${id}-note`}>{hint}</p> : null}
    </div>
  );
}

const described = (id: string, p: Labelled) => ({ 'aria-describedby': p.hint || p.error ? `${id}-note` : undefined, 'aria-invalid': p.error ? true : undefined });

export function Input({ label, hint, error, tip, hideLabel, icon, end, ...rest }: Labelled & { icon?: IconName; end?: ReactNode } & ComponentProps<'input'>) {
  const id = useId();
  const f = { label, hint, error, tip, hideLabel };
  return (
    <Field id={id} {...f}>
      <div className="nx-input" data-invalid={!!error}>
        {icon ? <Icon name={icon} size={18} /> : null}
        <input id={id} autoComplete="off" {...described(id, f)} {...rest} />
        {end}
      </div>
    </Field>
  );
}

/** A few lines of someone's own words. */
export function TextArea({ label, hint, error, tip, hideLabel, ...rest }: Labelled & ComponentProps<'textarea'>) {
  const id = useId();
  const f = { label, hint, error, tip, hideLabel };
  return (
    <Field id={id} {...f}>
      <div className="nx-input" data-invalid={!!error}><textarea id={id} rows={2} {...described(id, f)} {...rest} /></div>
    </Field>
  );
}

/** A rupee amount: groups digits the Indian way, understands "1.5 lakh", and says the amount in words. */
export function RupeeInput({ value, onChange, min = 0, max, label, hint, error, tip, hideLabel, ...rest }: Labelled & {
  value: number | null; onChange: (v: number | null) => void; min?: number; max?: number;
} & Omit<ComponentProps<'input'>, 'value' | 'onChange' | 'min' | 'max' | 'type'>) {
  const id = useId();
  const [draft, setDraft] = useState<string | null>(null);
  const bad = draft !== null && draft.trim() !== '' && parseAmount(draft) === null;
  const words = value === null ? '' : inWords(value);
  const f = { label, unit: 'in rupees', tip, hideLabel, error: error ?? (bad ? 'Type an amount such as 50,000 or 1.5 lakh.' : null), hint: hint ?? (words ? `₹${words}` : undefined) };
  return (
    <Field id={id} {...f}>
      <div className="nx-input" data-invalid={!!f.error}>
        <span className="nx-input-prefix" aria-hidden="true">₹</span>
        <input id={id} type="text" inputMode="decimal" autoComplete="off" {...described(id, f)} {...rest}
          value={draft ?? (value === null ? '' : groupIndian(value))}
          onChange={e => { setDraft(e.target.value); onChange(parseAmount(e.target.value)); }}
          onBlur={() => {
            const v = draft === null ? value : parseAmount(draft);
            if (v !== null) onChange(Math.min(max ?? Infinity, Math.max(min, v)));
            if (!bad) setDraft(null);
          }} />
      </div>
    </Field>
  );
}

export function Select<T extends string>({ label, hint, error, tip, hideLabel, options, value, onChange, ...rest }: Labelled & {
  options: { id: T; label: string }[]; value: T; onChange: (v: T) => void;
} & Omit<ComponentProps<'select'>, 'value' | 'onChange'>) {
  const id = useId();
  const f = { label, hint, error, tip, hideLabel };
  return (
    <Field id={id} {...f}>
      <div className="nx-input" data-invalid={!!error}>
        <select id={id} value={value} onChange={e => onChange(e.target.value as T)} {...described(id, f)} {...rest}>
          {options.map(o => <option key={o.id} value={o.id}>{o.label}</option>)}
        </select>
        <Icon name="chevron-down" size={18} />
      </div>
    </Field>
  );
}

/** For choices where the feel matters more than the exact figure. `format` is shown and read out. */
export function Slider({ label, hint, tip, value, onChange, min, max, step = 1, format = String }: Pick<Labelled, 'label' | 'hint' | 'tip'> & {
  value: number; onChange: (v: number) => void; min: number; max: number; step?: number; format?: (v: number) => string;
}) {
  const id = useId();
  return (
    <div className="nx-field">
      <div className="nx-row nx-row-between"><span className="nx-label"><label htmlFor={id}>{label}</label>{tip}</span><output htmlFor={id} aria-live="off" className="nx-num"><strong>{format(value)}</strong></output></div>
      <input id={id} className="nx-slider" type="range" min={min} max={max} step={step} value={value} aria-valuetext={format(value)}
        aria-describedby={hint ? `${id}-note` : undefined} onChange={e => onChange(Number(e.target.value))}
        style={{ '--nx-at': `${((value - min) / (max - min || 1)) * 100}%` } as React.CSSProperties} />
      {hint ? <p className="nx-hint" id={`${id}-note`}>{hint}</p> : null}
    </div>
  );
}

/** On or off, applied at once. */
export function Switch({ label, checked, onChange }: { label: ReactNode; checked: boolean; onChange: (v: boolean) => void }) {
  return <button type="button" role="switch" aria-checked={checked} className="nx-switch" onClick={() => onChange(!checked)}><span>{label}</span><span aria-hidden="true" /></button>;
}
