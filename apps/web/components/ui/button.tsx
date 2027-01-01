import Link from 'next/link';
import type { ComponentProps } from 'react';

const VARIANT = { primary: 'go', delivered: 'dn', outline: 'alt', text: 'gh' } as const;

interface ButtonProps extends ComponentProps<'button'> {
  /** Use `primary` at most once per screen. */
  variant?: keyof typeof VARIANT;
}

export function Button({ variant = 'primary', className = '', type = 'button', ...props }: ButtonProps) {
  return <button type={type} className={`b ${VARIANT[variant]} ${className}`} {...props} />;
}

interface ButtonLinkProps extends ComponentProps<typeof Link> {
  variant?: keyof typeof VARIANT;
}

/** Looks like `Button` but goes to another screen. */
export function ButtonLink({ variant = 'primary', className = '', ...props }: ButtonLinkProps) {
  return <Link className={`b ${VARIANT[variant]} ${className}`} {...props} />;
}
