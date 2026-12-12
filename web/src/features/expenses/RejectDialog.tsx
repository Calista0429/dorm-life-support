import type { RefObject } from 'react'
import { ReasonDialog } from './ReasonDialog'

export function RejectDialog({ name, open, onOpenChange, fallbackFocus, onSubmit }: { name: string; open: boolean; onOpenChange: (open: boolean) => void; fallbackFocus?: RefObject<HTMLElement | null>; onSubmit: (reason: string) => Promise<void> }) {
  return (
    <ReasonDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Reject this payment"
      description={`${name} will see your reason and can record the payment again.`}
      submitLabel="Reject payment"
      destructive
      fallbackFocus={fallbackFocus}
      onSubmit={onSubmit}
    />
  )
}
