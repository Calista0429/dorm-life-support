import { ReasonDialog } from './ReasonDialog'

export function DisputeDialog({ open, onOpenChange, onSubmit }: { open: boolean; onOpenChange: (open: boolean) => void; onSubmit: (reason: string) => Promise<void> }) {
  return (
    <ReasonDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Raise a concern"
      description="Tell the recorder what looks wrong with your share. They will see it in the activity log."
      submitLabel="Send concern"
      onSubmit={onSubmit}
    />
  )
}
