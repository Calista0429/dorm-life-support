import { cx } from './cx'

/** Draws a Figma-exported stroke SVG in `currentColor`, so one asset serves muted and active states. */
export function MaskIcon({ src, size, className }: { src: string; size: number; className?: string }) {
  return (
    <span
      aria-hidden
      className={cx('inline-block shrink-0 bg-current', className)}
      style={{
        width: size,
        height: size,
        maskImage: `url("${src}")`,
        maskSize: '100% 100%',
        maskRepeat: 'no-repeat',
        WebkitMaskImage: `url("${src}")`,
        WebkitMaskSize: '100% 100%',
        WebkitMaskRepeat: 'no-repeat',
      }}
    />
  )
}
