import type { RoomVO } from '../api/types'

const KEY = 'tongshe.lastRoom'

export type LastRoom = { apartment: string; roomNo: string; initials: string[]; memberCount: number }

/** Remembers a non-sensitive summary of the room so the login page can show it on this device. */
export function saveLastRoom(room: RoomVO): void {
  const value: LastRoom = {
    apartment: room.apartment,
    roomNo: room.roomNo,
    initials: room.members.slice(0, 4).map((m) => m.name.trim().charAt(0).toUpperCase()),
    memberCount: room.members.length,
  }
  try {
    localStorage.setItem(KEY, JSON.stringify(value))
  } catch {
    // Storage may be full or blocked; the hero card is optional.
  }
}

export function loadLastRoom(): LastRoom | null {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(KEY) ?? 'null')
    if (typeof v !== 'object' || v === null) return null
    const { apartment, roomNo, initials, memberCount } = v as Record<string, unknown>
    if (
      typeof apartment !== 'string' ||
      typeof roomNo !== 'string' ||
      !Array.isArray(initials) ||
      !initials.every((i) => typeof i === 'string') ||
      typeof memberCount !== 'number' ||
      !Number.isInteger(memberCount) ||
      memberCount < 1
    )
      return null
    return { apartment, roomNo, initials: initials.slice(0, 4) as string[], memberCount }
  } catch {
    return null
  }
}

const WORDS: Record<number, string> = { 2: 'two', 3: 'three', 4: 'four', 5: 'five', 6: 'six', 7: 'seven', 8: 'eight' }

export function sharedByCopy(n: number): string {
  if (n <= 1) return 'Everyday life, starting here'
  return `Everyday life, shared by ${WORDS[n] ?? n}`
}
