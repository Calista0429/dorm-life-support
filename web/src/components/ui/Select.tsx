import * as RadixSelect from '@radix-ui/react-select'
import { Check, ChevronDown } from 'lucide-react'
import type { ReactNode } from 'react'
import { controlClass } from './Input'
import { cx } from './cx'

export type SelectOption = { value: string; label: string }

export function Select({
  value,
  onValueChange,
  options,
  placeholder,
  id,
  invalid,
  'aria-describedby': describedBy,
  'aria-label': ariaLabel,
  disabled,
  icon,
}: {
  value: string
  onValueChange: (value: string) => void
  options: SelectOption[]
  placeholder?: string
  id?: string
  invalid?: boolean
  'aria-describedby'?: string
  'aria-label'?: string
  disabled?: boolean
  /** Replaces the trailing chevron (e.g. a calendar glyph). */
  icon?: ReactNode
}) {
  return (
    <RadixSelect.Root value={value} onValueChange={onValueChange} disabled={disabled}>
      <RadixSelect.Trigger
        id={id}
        aria-label={ariaLabel}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        className={cx(controlClass, 'flex items-center justify-between text-left', invalid ? 'border-red' : 'border-line')}
      >
        <RadixSelect.Value placeholder={placeholder} />
        <RadixSelect.Icon>
          {icon ?? <ChevronDown size={18} className="text-muted" aria-hidden />}
        </RadixSelect.Icon>
      </RadixSelect.Trigger>
      <RadixSelect.Portal>
        <RadixSelect.Content
          position="popper"
          sideOffset={4}
          className="z-50 min-w-(--radix-select-trigger-width) overflow-hidden rounded-input border border-line bg-paper shadow-lg"
        >
          <RadixSelect.Viewport className="p-1">
            {options.map((o) => (
              <RadixSelect.Item
                key={o.value}
                value={o.value}
                className="flex h-9 cursor-pointer items-center justify-between rounded-[6px] px-3 text-sm text-ink outline-none data-highlighted:bg-mint"
              >
                <RadixSelect.ItemText>{o.label}</RadixSelect.ItemText>
                <RadixSelect.ItemIndicator>
                  <Check size={16} className="text-green" aria-hidden />
                </RadixSelect.ItemIndicator>
              </RadixSelect.Item>
            ))}
          </RadixSelect.Viewport>
        </RadixSelect.Content>
      </RadixSelect.Portal>
    </RadixSelect.Root>
  )
}
