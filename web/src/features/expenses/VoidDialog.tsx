import { ReasonDialog } from './ReasonDialog'

export function VoidDialog({ open, onOpenChange, onSubmit }: { open: boolean; onOpenChange: (open: boolean) => void; onSubmit: (reason: string) => Promise<void> }) {
  return (
    <ReasonDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Void this expense"
      description="Everyone will see it as voided. Payments already made must be settled directly in WeChat."
      submitLabel="Void expense"
      destructive
      onSubmit={onSubmit}
    />
  )
}
