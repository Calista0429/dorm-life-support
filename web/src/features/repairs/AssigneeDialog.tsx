import { useState } from 'react'
import { ApiError } from '../../api/client'
import { Button } from '../../components/ui/Button'
import { Dialog } from '../../components/ui/Dialog'
import { Field } from '../../components/ui/Field'
import { Input } from '../../components/ui/Input'

const MAX = 20

/** Who is doing the repair. The technician has no account, so any roommate can write this down. */
export function AssigneeDialog(props: Props) {
  // Mounted only while open, so every opening starts from the ticket's current values.
  return props.open ? <AssigneeForm {...props} /> : null
}

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  name: string | null
  phone: string | null
  onSave: (v: { name: string; phone: string }) => Promise<void>
}

function AssigneeForm({
  open,
  onOpenChange,
  name: initialName,
  phone: initialPhone,
  onSave,
}: Props) {
  const [name, setName] = useState(initialName ?? '')
  const [phone, setPhone] = useState(initialPhone ?? '')
  const [error, setError] = useState<string>()
  const [pending, setPending] = useState(false)

  const tooLong = name.trim().length > MAX || phone.trim().length > MAX
  const change = (next: boolean) => onOpenChange(next)
  const save = async () => {
    if (tooLong || pending) return
    setPending(true)
    setError(undefined)
    try {
      await onSave({ name: name.trim(), phone: phone.trim() })
      onOpenChange(false)
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Something went wrong. Please try again')
    } finally {
      setPending(false)
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => !pending && change(next)}
      title="Assigned technician"
      description="Write down who is coming. Leave both empty to clear it."
      footer={
        <>
          <Button variant="secondary" onClick={() => change(false)} disabled={pending}>
            Cancel
          </Button>
          <Button disabled={tooLong} loading={pending} onClick={() => void save()}>
            Save
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <Field label="Name" error={name.trim().length > MAX ? 'Use 20 characters or fewer' : undefined}>
          {({ invalid, ...rest }) => <Input {...rest} invalid={invalid} value={name} onChange={(e) => setName(e.target.value)} />}
        </Field>
        <Field label="Phone" error={phone.trim().length > MAX ? 'Use 20 characters or fewer' : error}>
          {({ invalid, ...rest }) => <Input {...rest} invalid={invalid} inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />}
        </Field>
      </div>
    </Dialog>
  )
}
