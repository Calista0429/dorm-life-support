import { useId } from 'react'
import billIcon from '../../assets/icons/state-bill.svg'
import infoIcon from '../../assets/icons/state-info.svg'
import lockAmberIcon from '../../assets/icons/state-lock-amber.svg'
import lockRedIcon from '../../assets/icons/state-lock-red.svg'
import refreshAmberIcon from '../../assets/icons/state-refresh-amber.svg'
import refreshRedIcon from '../../assets/icons/state-refresh-red.svg'
import uploadIcon from '../../assets/icons/state-upload.svg'
import { Button, type ButtonVariant } from '../ui/Button'
import { Panel } from '../ui/Panel'

type Preset = {
  icon: string
  title: string
  lines: [string, string]
  action: string
  variant: ButtonVariant
}

// Copy, icons and button styles from Figma node 16:262.
export const statePresets = {
  noRoomAccess: {
    icon: lockRedIcon,
    title: 'Room access denied',
    lines: ['You are no longer in this room.', 'Records remain, but access has ended.'],
    action: 'Switch room',
    variant: 'secondary',
  },
  sessionExpired: {
    icon: lockAmberIcon,
    title: 'Session expired',
    lines: ['Sign in again to continue.', 'Unsaved input can stay in a local draft.'],
    action: 'Sign in again',
    variant: 'soft',
  },
  noExpenses: {
    icon: billIcon,
    title: 'No shared expenses yet',
    lines: ['Add your first expense and invite', 'roommates to confirm their shares.'],
    action: 'Add first expense',
    variant: 'soft',
  },
  shareMismatch: {
    icon: infoIcon,
    title: 'Shares do not add up',
    lines: ['Allocated ¥99.99 of ¥100.00.', 'Adjust the remaining ¥0.01 to continue.'],
    action: 'Adjust shares',
    variant: 'secondary',
  },
  uploadFailed: {
    icon: uploadIcon,
    title: 'Receipt upload failed',
    lines: ['File exceeds 10 MB.', 'Compress it or choose another image.'],
    action: 'Choose receipt',
    variant: 'secondary',
  },
  expenseUpdated: {
    icon: refreshAmberIcon,
    title: 'Expense updated',
    lines: ['The amount or members have changed.', 'Review the latest version and confirm.'],
    action: 'View latest expense',
    variant: 'soft',
  },
  repairUpdated: {
    icon: refreshAmberIcon,
    title: 'This ticket was just updated',
    lines: ['Someone else changed its status.', 'Review the latest version first.'],
    action: 'View latest',
    variant: 'soft',
  },
  submitFailed: {
    icon: refreshRedIcon,
    title: 'Submission incomplete',
    lines: ['Network error. Nothing was saved.', 'Your input is kept; you can retry safely.'],
    action: 'Retry submission',
    variant: 'secondary',
  },
  loadFailed: {
    icon: refreshRedIcon,
    title: "Couldn't load this page",
    lines: ['Your data is safe.', 'Check your connection and try again.'],
    action: 'Try again',
    variant: 'secondary',
  },
} as const satisfies Record<string, Preset>

export type StatePreset = keyof typeof statePresets

export function StateCard({
  preset,
  onAction,
  lines,
  loading,
}: {
  preset: StatePreset
  onAction?: () => void
  /** Overrides the two body lines, for presets that carry live numbers (e.g. shareMismatch). */
  lines?: [string, string]
  loading?: boolean
}) {
  const p: Preset = statePresets[preset]
  const titleId = useId()
  return (
    <Panel className="flex min-h-[246px] w-full max-w-[436px] flex-col px-[22px] pt-[19px] pb-[30px]">
      <section aria-labelledby={titleId} className="flex flex-1 flex-col">
        <div className="flex items-center gap-3.5">
          <img src={p.icon} alt="" width={24} height={24} className="shrink-0" />
          <h2 id={titleId} className="text-[19px] leading-[29px] font-bold text-ink">
            {p.title}
          </h2>
        </div>
        <div className="mt-7 text-sm leading-[21px] text-muted">
          {(lines ?? p.lines).map((line) => (
            <p key={line}>{line}</p>
          ))}
        </div>
        <Button variant={p.variant} loading={loading} onClick={onAction} className="mt-auto w-full">
          {p.action}
        </Button>
      </section>
    </Panel>
  )
}
