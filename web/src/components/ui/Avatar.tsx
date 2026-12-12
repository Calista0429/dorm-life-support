import { cx } from './cx'

const tones = { mint: 'bg-mint', avatar: 'bg-avatar', ledger: 'bg-ledger-avatar', ledgerWarm: 'bg-ledger-avatar-warm', memberWarm: 'bg-member-avatar-warm' } as const

/** Initial-in-a-circle; the name is exposed to assistive tech. */
export function Avatar({ name, tone = 'mint', className }: { name: string; tone?: keyof typeof tones; className?: string }) {
  return (
    <span
      role="img"
      aria-label={name}
      className={cx(
        'inline-flex size-9 shrink-0 select-none items-center justify-center rounded-full text-sm font-bold text-green',
        tones[tone],
        className,
      )}
    >
      {name.trim().charAt(0).toUpperCase()}
    </span>
  )
}
