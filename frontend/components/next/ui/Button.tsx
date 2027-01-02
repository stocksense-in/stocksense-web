import { Link } from './Link';
import type { ComponentProps, MouseEvent, ReactNode } from 'react';
import { Icon, type IconName } from './Icon';

type Variant = 'primary' | 'secondary' | 'quiet';
interface Look { variant?: Variant; size?: 'md' | 'sm'; block?: boolean; icon?: IconName; iconEnd?: IconName; children: ReactNode }

const cls = ({ variant = 'secondary', size, block }: Omit<Look, 'children'>, extra = '') =>
  `nx-btn nx-btn-${variant}${size === 'sm' ? ' nx-btn-sm' : ''}${block ? ' nx-btn-block' : ''} ${extra}`.trim();

/** Can't be pressed for now, and says so, but keeps the focus somebody has on it: a button that is `disabled` drops it. */
const held = (off: boolean | undefined, onClick?: (e: MouseEvent<HTMLButtonElement>) => void) =>
  (off ? { 'aria-disabled': true, onClick: (e: MouseEvent<HTMLButtonElement>) => e.preventDefault() } : { onClick });

/** An action on this page. `busy` keeps the button's width and name while the action runs. */
export function Button({ variant, size, block, icon, iconEnd, busy, children, className, disabled, onClick, type = 'button', ...rest }: Look & { busy?: boolean } & ComponentProps<'button'>) {
  return (
    <button type={type} className={cls({ variant, size, block }, className)} disabled={disabled && !busy} aria-busy={busy || undefined} {...rest} {...held(busy, onClick)}>
      {busy ? <Icon name="spinner" size={18} className="nx-spin" /> : icon ? <Icon name={icon} size={18} /> : null}
      {children}
      {iconEnd ? <Icon name={iconEnd} size={18} /> : null}
    </button>
  );
}

/** Goes to another page and looks like a button. */
export function ButtonLink({ variant, size, block, icon, iconEnd, children, className, ...rest }: Look & ComponentProps<typeof Link>) {
  return (
    <Link className={cls({ variant, size, block }, className)} {...rest}>
      {icon ? <Icon name={icon} size={18} /> : null}
      {children}
      {iconEnd ? <Icon name={iconEnd} size={18} /> : null}
    </Link>
  );
}

/** A button that is only an icon; `label` is its name for everyone who can't see it. `end`: it has gone as far as it can, as "One share fewer" does at 1. */
export function IconButton({ icon, label, filled, end, onClick, className = '', type = 'button', ...rest }: { icon: IconName; label: string; filled?: boolean; end?: boolean } & Omit<ComponentProps<'button'>, 'children'>) {
  return (
    <button type={type} aria-label={label} title={label} className={`nx-iconbtn ${className}`.trim()} {...rest} {...held(end, onClick)}>
      <Icon name={icon} filled={filled} />
    </button>
  );
}
