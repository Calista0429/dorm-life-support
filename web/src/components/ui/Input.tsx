import type { InputHTMLAttributes } from 'react'
import { cx } from './cx'

export const controlClass =
  'h-[46px] w-full rounded-input border bg-paper px-3.5 text-[15px] text-ink placeholder:text-muted ' +
  'focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-green disabled:bg-gray disabled:text-muted'

export type InputProps = InputHTMLAttributes<HTMLInputElement> & { invalid?: boolean }

export function Input({ invalid, className, ...rest }: InputProps) {
  return (
    <input
      className={cx(controlClass, invalid ? 'border-red' : 'border-line', className)}
      aria-invalid={invalid || undefined}
      {...rest}
    />
  )
}
