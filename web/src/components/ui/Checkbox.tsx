import * as RadixCheckbox from '@radix-ui/react-checkbox'
import { Check } from 'lucide-react'
import { useId, type ReactNode } from 'react'

export function Checkbox({
  checked,
  onCheckedChange,
  children,
  disabled,
  id: idProp,
}: {
  checked: boolean
  onCheckedChange: (checked: boolean) => void
  children: ReactNode
  disabled?: boolean
  /** Fixed id for the box (to focus it programmatically); defaults to a generated one. */
  id?: string
}) {
  const autoId = useId()
  const id = idProp ?? autoId
  return (
    <div className="flex items-start gap-2.5">
      <RadixCheckbox.Root
        id={id}
        checked={checked}
        disabled={disabled}
        onCheckedChange={(v) => onCheckedChange(v === true)}
        className="mt-0.5 flex size-5 shrink-0 cursor-pointer items-center justify-center rounded-[5px] border border-line bg-paper focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green data-[state=checked]:border-green data-[state=checked]:bg-green"
      >
        <RadixCheckbox.Indicator>
          <Check size={14} className="text-white" aria-hidden />
        </RadixCheckbox.Indicator>
      </RadixCheckbox.Root>
      <label htmlFor={id} className="cursor-pointer text-sm text-ink">
        {children}
      </label>
    </div>
  )
}
