import type { RefObject } from 'react'
import { ReasonDialog } from './ReasonDialog'

export function VoidDialog({ open, onOpenChange, fallbackFocus, onSubmit }: { open: boolean; onOpenChange: (open: boolean) => void; fallbackFocus?: RefObject<HTMLElement | null>; onSubmit: (reason: string) => Promise<void> }) {
  return (
    <ReasonDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Void this expense"
      description="Everyone will see it as voided. Payments already made must be settled directly in WeChat."
      submitLabel="Void expense"
      destructive
      fallbackFocus={fallbackFocus}
      onSubmit={onSubmit}
    />
  )
}
