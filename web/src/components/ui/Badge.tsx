import type { ReactNode } from 'react'
import type { ConfirmStatus, SharePaymentStatus } from '../../api/types'
import { cx } from './cx'

export type BadgeTone = 'green' | 'amber' | 'gray' | 'blue' | 'red'

const tones: Record<BadgeTone, string> = {
  green: 'bg-mint text-green',
  amber: 'bg-sand text-amber',
  gray: 'bg-gray text-muted',
  blue: 'bg-ice text-blue',
  red: 'bg-rose text-red',
}

export function Badge({ tone, children, className }: { tone: BadgeTone; children: ReactNode; className?: string }) {
  return (
    <span
      className={cx(
        'inline-flex h-[26px] items-center justify-center whitespace-nowrap rounded-badge px-2 text-xs font-medium',
        tones[tone],
        className,
      )}
    >
      {children}
    </span>
  )
}

const confirmLabels: Record<ConfirmStatus, [string, BadgeTone]> = {
  PENDING: ['Pending', 'amber'],
  CONFIRMED: ['Confirmed', 'green'],
  DISPUTED: ['Concern raised', 'red'],
}

const paymentLabels: Record<SharePaymentStatus, [string, BadgeTone]> = {
  UNPAID: ['Unpaid', 'gray'],
  PENDING_VERIFY: ['Awaiting verification', 'amber'],
  SETTLED: ['Settled', 'green'],
  ADVANCED: ['Paid upfront', 'blue'],
}

export type StatusBadgeProps =
  | { kind: 'confirm'; value: ConfirmStatus }
  | { kind: 'payment'; value: SharePaymentStatus }
  | { kind: 'expense'; confirmedCount: number; participantCount: number }

/** Status is always carried by text, never by color alone. */
export function StatusBadge(props: StatusBadgeProps) {
  if (props.kind === 'expense') {
    const all = props.confirmedCount >= props.participantCount
    return (
      <Badge tone={all ? 'green' : 'amber'}>
        {all ? 'All confirmed' : `${props.confirmedCount}/${props.participantCount} confirmed`}
      </Badge>
    )
  }
  const [label, tone] = props.kind === 'confirm' ? confirmLabels[props.value] : paymentLabels[props.value]
  return <Badge tone={tone}>{label}</Badge>
}
