import { useId, type ReactNode } from 'react'

export type FieldControlProps = { id: string; 'aria-describedby'?: string; invalid: boolean }

/** Label + control + hint/error, wired with ids. `children` receives the props to spread onto the control. */
export function Field({
  label,
  hint,
  error,
  id: idProp,
  children,
}: {
  label: string
  hint?: string
  error?: string
  /** Fixed control id (e.g. so a failed submit can focus it); defaults to a generated one. */
  id?: string
  children: (props: FieldControlProps) => ReactNode
}) {
  const autoId = useId()
  const id = idProp ?? autoId
  const hintId = `${id}-hint`
  const errorId = `${id}-error`
  const describedBy = [hint && hintId, error && errorId].filter(Boolean).join(' ') || undefined
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="text-[13px] leading-5 font-medium text-ink">
        {label}
      </label>
      {children({ id, 'aria-describedby': describedBy, invalid: Boolean(error) })}
      {hint && !error && (
        <p id={hintId} className="text-xs text-muted">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} role="alert" className="text-xs text-red">
          {error}
        </p>
      )}
    </div>
  )
}
