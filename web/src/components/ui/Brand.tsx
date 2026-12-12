import { cx } from './cx'

const tones = {
  dark: { mark: 'bg-nav-mark', square: 'bg-mark-fg', name: 'text-white', tagline: 'text-nav-muted' },
  light: { mark: 'bg-mint', square: 'bg-green', name: 'text-nav', tagline: 'text-muted' },
} as const

/** The Tongshe logo lockup: 2x2 mark, wordmark and tagline. `dark` sits on the nav green, `light` on the page. */
export function Brand({ tone, className }: { tone: keyof typeof tones; className?: string }) {
  const t = tones[tone]
  return (
    <div className={cx('flex items-start gap-3', className)}>
      <span aria-hidden className={cx('relative mt-px block size-[38px] shrink-0 rounded-[10px]', t.mark)}>
        <i className={cx('absolute top-[9px] left-[9px] size-2 rounded-[2px]', t.square)} />
        <i className={cx('absolute top-[9px] left-[21px] size-2 rounded-[2px]', t.square)} />
        <i className={cx('absolute top-[21px] left-[9px] size-2 rounded-[2px]', t.square)} />
        <i className="absolute top-[21px] left-[21px] size-2 rounded-[2px] bg-orange" />
      </span>
      <div>
        <p className={cx('text-[25px] leading-[38px] font-bold', t.name)}>Tongshe</p>
        <p className={cx('-mt-1 text-[11px] leading-[17px] whitespace-nowrap', t.tagline)}>Better living, together</p>
      </div>
    </div>
  )
}
