import { useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { ApiError } from '../../api/client'
import { Button } from '../../components/ui/Button'
import { cx } from '../../components/ui/cx'
import { Dialog } from '../../components/ui/Dialog'
import { Field } from '../../components/ui/Field'
import { controlClass } from '../../components/ui/Input'

const MAX = 200

/**
 * A modal that collects a 1-200 character reason (counted after trimming). `onSubmit` may throw; the message
 * is shown inline and the dialog stays open. A normal return closes it.
 */
export function ReasonDialog({
  open,
  onOpenChange,
  title,
  description,
  submitLabel,
  destructive = false,
  fallbackFocus,
  onSubmit,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description: string
  submitLabel: string
  destructive?: boolean
  /** Gets focus when the opener is gone after the action (e.g. the button disappeared). */
  fallbackFocus?: RefObject<HTMLElement | null>
  onSubmit: (reason: string) => Promise<void>
}) {
  const [text, setText] = useState('')
  const [error, setError] = useState<string>()
  const [pending, setPending] = useState(false)
  const opener = useRef<HTMLElement | null>(null)

  // Runs before Radix moves focus into the dialog, so this is still the button that opened it.
  useLayoutEffect(() => {
    if (open) opener.current = document.activeElement as HTMLElement | null
  }, [open])

  const change = (next: boolean) => {
    if (!next) {
      setText('')
      setError(undefined)
    }
    onOpenChange(next)
  }

  const reason = text.trim()
  const valid = reason.length >= 1 && reason.length <= MAX

  const submit = async () => {
    if (!valid || pending) return
    setPending(true)
    setError(undefined)
    try {
      await onSubmit(reason)
      change(false)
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
      title={title}
      description={description}
      onCloseAutoFocus={(e) => {
        e.preventDefault()
        const target = opener.current?.isConnected ? opener.current : fallbackFocus?.current
        target?.focus()
      }}
      footer={
        <>
          <Button variant="secondary" onClick={() => change(false)} disabled={pending}>
            Cancel
          </Button>
          <Button
            variant={destructive ? 'secondary' : 'primary'}
            className={destructive ? 'text-red' : undefined}
            disabled={!valid}
            loading={pending}
            onClick={() => void submit()}
          >
            {submitLabel}
          </Button>
        </>
      }
    >
      <Field label="Reason" error={error}>
        {({ invalid, ...rest }) => (
          <textarea
            {...rest}
            rows={4}
            value={text}
            onChange={(e) => setText(e.target.value)}
            aria-invalid={invalid || undefined}
            className={cx(controlClass, 'h-auto min-h-[96px] resize-y py-2.5', invalid ? 'border-red' : 'border-line')}
          />
        )}
      </Field>
      <p className={cx('mt-1 text-right text-xs', reason.length > MAX ? 'text-red' : 'text-muted')} aria-live="polite">
        {`${reason.length}/${MAX}`}
      </p>
    </Dialog>
  )
}
