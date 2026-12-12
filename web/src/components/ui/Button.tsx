import type { ButtonHTMLAttributes } from 'react'
import { cx } from './cx'

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'soft'

const base =
  'inline-flex h-[42px] cursor-pointer items-center justify-center whitespace-nowrap rounded-input px-3 text-sm font-bold ' +
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green ' +
  'disabled:cursor-not-allowed disabled:border-transparent disabled:bg-gray disabled:text-muted'

const variants: Record<ButtonVariant, string> = {
  primary: 'bg-green text-white',
  secondary: 'border border-line bg-paper text-ink',
  ghost: 'bg-transparent text-green',
  soft: 'bg-mint text-green',
}

/** Class string for elements that must look like a button but are links. */
export function buttonClass(variant: ButtonVariant = 'primary', className?: string): string {
  return cx(base, variants[variant], className)
}

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant
  loading?: boolean
}

export function Button({ variant = 'primary', loading = false, className, children, disabled, type = 'button', ...rest }: ButtonProps) {
  return (
    <button
      type={type}
      className={buttonClass(variant, className)}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...rest}
    >
      {loading ? 'Submitting…' : children}
    </button>
  )
}
