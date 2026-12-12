import type { HTMLAttributes } from 'react'
import { cx } from './cx'

/** White surface with the 14 px panel radius used for every card and table container. */
export function Panel({ className, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cx('rounded-panel border border-line bg-paper', className)} {...rest} />
}
