import type { RefObject } from 'react'
import { ReasonDialog } from './ReasonDialog'

export function DisputeDialog({ open, onOpenChange, fallbackFocus, onSubmit }: { open: boolean; onOpenChange: (open: boolean) => void; fallbackFocus?: RefObject<HTMLElement | null>; onSubmit: (reason: string) => Promise<void> }) {
  return (
    <ReasonDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Raise a concern"
      description="Tell the recorder what looks wrong with your share. They will see it in the activity log."
      submitLabel="Send concern"
      fallbackFocus={fallbackFocus}
      onSubmit={onSubmit}
    />
  )
}
