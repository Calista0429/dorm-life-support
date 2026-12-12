// Display formatting. Instants are formatted in an explicit IANA timezone; calendar dates never shift.

const dateOnly = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d))
}

/** "2026-12-10" -> "Dec 10" */
export function shortDate(date: string): string {
  return new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric' }).format(dateOnly(date))
}

/** "2026-12" -> "December 2026" */
export function monthLabel(month: string): string {
  return new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', month: 'long', year: 'numeric' }).format(
    dateOnly(`${month}-01`),
  )
}

/** Instant -> "Thursday, Dec 10" in the given timezone */
export function longDate(instant: string, timeZone: string): string {
  return new Intl.DateTimeFormat('en-US', { timeZone, weekday: 'long', month: 'short', day: 'numeric' }).format(
    new Date(instant),
  )
}

/** Instant -> "10:32" (24-hour) in the given timezone */
export function time(instant: string, timeZone: string): string {
  return new Intl.DateTimeFormat('en-US', { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(
    new Date(instant),
  )
}

/** The current month ("2026-12") in the given IANA timezone. */
export function currentMonth(timeZone: string, now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone, year: 'numeric', month: '2-digit' }).formatToParts(now)
  const get = (type: string) => parts.find((p) => p.type === type)!.value
  return `${get('year')}-${get('month')}`
}

const dayKey = (d: Date, timeZone: string) => new Intl.DateTimeFormat('en-CA', { timeZone }).format(d) // "2026-12-10"

/** "Good morning" before 12:00, "Good afternoon" before 18:00, otherwise "Good evening" (hour in `timeZone`). */
export function greetingFor(timeZone: string, now: Date = new Date()): string {
  const hour = Number(new Intl.DateTimeFormat('en-US', { timeZone, hour: 'numeric', hourCycle: 'h23' }).format(now))
  return hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening'
}

/** Activity-feed stamp in `timeZone`: today -> "10:32", yesterday -> "Yesterday", older -> "Dec 7". */
export function activityStamp(instant: string, timeZone: string, now: Date = new Date()): string {
  const when = new Date(instant)
  const day = dayKey(when, timeZone)
  const today = dayKey(now, timeZone)
  if (day === today) return time(instant, timeZone)
  const [y, m, d] = today.split('-').map(Number)
  if (day === dayKey(new Date(Date.UTC(y, m - 1, d - 1, 12)), 'UTC')) return 'Yesterday'
  return shortDate(day)
}

/** Today's calendar date ("2026-12-10") in the given IANA timezone. */
export function todayIn(timeZone: string, now: Date = new Date()): string {
  return dayKey(now, timeZone)
}
