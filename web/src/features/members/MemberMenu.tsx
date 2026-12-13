import * as Popover from '@radix-ui/react-popover'
import { MoreHorizontal } from 'lucide-react'
import { useState } from 'react'

export type MenuAction = 'reset' | 'makeAdmin' | 'remove'

const items: { action: MenuAction; label: string; danger?: boolean }[] = [
  { action: 'reset', label: 'Reset password' },
  { action: 'makeAdmin', label: 'Make admin' },
  { action: 'remove', label: 'Remove from room', danger: true },
]

/** The admin's "⋯" menu on another member's row. */
export function MemberMenu({ name, onSelect }: { name: string; onSelect: (action: MenuAction) => void }) {
  const [open, setOpen] = useState(false)
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger
        aria-label={`Actions for ${name}`}
        className="mt-0.5 flex size-8 cursor-pointer items-center justify-center rounded-input text-muted hover:bg-mint focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green"
      >
        <MoreHorizontal size={18} aria-hidden />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content align="end" sideOffset={6} className="z-50 w-[180px] rounded-input border border-line bg-paper p-1 shadow-lg">
          {items.map((item) => (
            <button
              key={item.action}
              type="button"
              className={`block w-full cursor-pointer rounded-[6px] px-3 py-2 text-left text-sm hover:bg-mint focus-visible:outline-2 focus-visible:outline-green ${item.danger ? 'text-red' : 'text-ink'}`}
              onClick={() => {
                setOpen(false)
                onSelect(item.action)
              }}
            >
              {item.label}
            </button>
          ))}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  )
}
