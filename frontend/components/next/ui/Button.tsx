import { Link } from './Link';
import type { ComponentProps, ReactNode } from 'react';
import { Icon, type IconName } from './Icon';

type Variant = 'primary' | 'secondary' | 'quiet';
interface Look { variant?: Variant; size?: 'md' | 'sm'; block?: boolean; icon?: IconName; iconEnd?: IconName; children: ReactNode }

const cls = ({ variant = 'secondary', size, block }: Omit<Look, 'children'>, extra = '') =>
  `nx-btn nx-btn-${variant}${size === 'sm' ? ' nx-btn-sm' : ''}${block ? ' nx-btn-block' : ''} ${extra}`.trim();

/** An action on this page. `busy` keeps the button's width and name while the action runs. */
export function Button({ variant, size, block, icon, iconEnd, busy, children, className, disabled, type = 'button', ...rest }: Look & { busy?: boolean } & ComponentProps<'button'>) {
  return (
    <button type={type} className={cls({ variant, size, block }, className)} disabled={disabled || busy} aria-busy={busy || undefined} {...rest}>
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

/** A button that is only an icon; `label` is its name for everyone who can't see it. */
export function IconButton({ icon, label, filled, className = '', type = 'button', ...rest }: { icon: IconName; label: string; filled?: boolean } & Omit<ComponentProps<'button'>, 'children'>) {
  return (
    <button type={type} aria-label={label} title={label} className={`nx-iconbtn ${className}`.trim()} {...rest}>
      <Icon name={icon} filled={filled} />
    </button>
  );
}
