import { Button } from '../../components/ui/Button'
import { Input } from '../../components/ui/Input'
import { normalizeAmountInput } from '../../lib/money'
import { emptyItem, itemRowError, MAX_ITEMS, type ItemRow } from './expenseSchema'

export interface ItemsEditorProps {
  items: ItemRow[]
  onChange: (items: ItemRow[]) => void
  disabled?: boolean
  /** Show per-row problems (after a failed submit). */
  showErrors?: boolean
  /** A whole-list problem from validation, e.g. the sum rule. */
  error?: string
}

/** Optional item lines under the expense details. While any exist, the total is their sum. */
export function ItemsEditor({ items, onChange, disabled = false, showErrors = false, error }: ItemsEditorProps) {
  const update = (i: number, patch: Partial<ItemRow>) => onChange(items.map((r, j) => (j === i ? { ...r, ...patch } : r)))
  return (
    <div className="flex flex-col gap-2.5">
      <h3 className="text-[13px] leading-5 font-medium text-ink">Items (optional)</h3>
      {items.length > 0 && (
        <div className="flex flex-col gap-3">
          {items.map((row, i) => {
            const n = i + 1
            const rowError = showErrors ? itemRowError(row) : undefined
            return (
              <div key={i} className="flex flex-col gap-1">
                <div className="grid grid-cols-[minmax(0,1fr)_104px_112px_auto] items-center gap-2">
                  <Input
                    id={`expense-item-name-${i}`}
                    aria-label={`Item ${n} name`}
                    placeholder="Item name"
                    value={row.name}
                    invalid={Boolean(rowError)}
                    onChange={(e) => update(i, { name: e.target.value })}
                  />
                  <Input
                    aria-label={`Item ${n} quantity`}
                    placeholder="Qty"
                    value={row.quantity}
                    onChange={(e) => update(i, { quantity: e.target.value })}
                  />
                  <Input
                    aria-label={`Item ${n} amount`}
                    placeholder="Paid"
                    inputMode="decimal"
                    autoComplete="off"
                    value={row.amount}
                    invalid={Boolean(rowError)}
                    onChange={(e) => update(i, { amount: e.target.value })}
                    onBlur={() => {
                      const a = normalizeAmountInput(row.amount)
                      if (a !== null) update(i, { amount: a })
                    }}
                  />
                  <Button variant="ghost" className="h-[46px]! px-2 text-[13px]" aria-label={`Remove item ${n}`} onClick={() => onChange(items.filter((_, j) => j !== i))}>
                    Remove
                  </Button>
                </div>
                {rowError && <p className="text-xs leading-[18px] text-red">{rowError}</p>}
              </div>
            )
          })}
        </div>
      )}
      {error && !(showErrors && items.some((r) => itemRowError(r))) && (
        <p role="alert" className="text-xs leading-[18px] text-red">
          {error}
        </p>
      )}
      <div>
        <Button variant="secondary" className="w-[143px] text-xs" disabled={disabled || items.length >= MAX_ITEMS} onClick={() => onChange([...items, emptyItem()])}>
          Add an item
        </Button>
      </div>
    </div>
  )
}
