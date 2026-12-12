import { Select } from '../../components/ui/Select'
import calendarIcon from '../../assets/icons/calendar.svg'
import { monthLabel } from '../../lib/dates'

const MONTHS = 24

/** The `count` months ending at `current` ("2026-12"), newest first. */
function recentMonths(current: string, count = MONTHS): string[] {
  const [y, m] = current.split('-').map(Number)
  return Array.from({ length: count }, (_, i) => {
    const idx = y * 12 + (m - 1) - i
    return `${Math.floor(idx / 12)}-${String((idx % 12) + 1).padStart(2, '0')}`
  })
}

/** Month filter (Figma 16:624): a month list ending at the room's current month. A month outside it stays selectable as shown. */
export function MonthSelect({
  value,
  current,
  onChange,
  disabled,
}: {
  value: string
  current: string
  onChange: (month: string) => void
  disabled?: boolean
}) {
  const months = recentMonths(current)
  if (!months.includes(value)) months.unshift(value)
  return (
    <div className="w-[180px]">
      <Select
        aria-label="Month"
        value={value}
        onValueChange={onChange}
        disabled={disabled}
        options={months.map((m) => ({ value: m, label: monthLabel(m) }))}
        icon={<img src={calendarIcon} alt="" width={18} height={18} />}
      />
    </div>
  )
}
