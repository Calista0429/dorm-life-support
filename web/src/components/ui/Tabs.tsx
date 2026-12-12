import * as RadixTabs from '@radix-ui/react-tabs'
import type { ReactNode } from 'react'

export type TabItem = { value: string; label: ReactNode }

/** Pill-style filter tabs (Figma "Filter/…"): active = mint + green bold, inactive = white with a line border. */
export function Tabs({
  value,
  onValueChange,
  items,
  label,
}: {
  value: string
  onValueChange: (value: string) => void
  items: TabItem[]
  label: string
}) {
  return (
    <RadixTabs.Root value={value} onValueChange={onValueChange}>
      <RadixTabs.List aria-label={label} className="flex gap-3">
        {items.map((item) => (
          <RadixTabs.Trigger
            key={item.value}
            value={item.value}
            className="h-9 cursor-pointer rounded-input border border-line bg-paper px-4 text-[13px] text-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green data-[state=active]:border-mint data-[state=active]:bg-mint data-[state=active]:font-bold data-[state=active]:text-green"
          >
            {item.label}
          </RadixTabs.Trigger>
        ))}
      </RadixTabs.List>
    </RadixTabs.Root>
  )
}
