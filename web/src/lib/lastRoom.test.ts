import { describe, expect, it } from 'vitest'
import { room } from '../test/fixtures'
import { loadLastRoom, saveLastRoom, sharedByCopy } from './lastRoom'

describe('lastRoom', () => {
  it('returns null when nothing is stored', () => {
    expect(loadLastRoom()).toBeNull()
  })

  it('round-trips apartment, room number, initials (max 4) and member count', () => {
    saveLastRoom({
      ...room,
      members: [...room.members, { userId: 5, name: 'wang wei', role: 'MEMBER', joinedAt: '2026-09-02T00:00:00Z' }],
    })
    expect(loadLastRoom()).toEqual({ apartment: 'Qinghe Residence', roomNo: '602', initials: ['L', 'Z', 'C', 'X'], memberCount: 5 })
  })

  it('ignores corrupted or malformed values', () => {
    localStorage.setItem('tongshe.lastRoom', '{not json')
    expect(loadLastRoom()).toBeNull()
    localStorage.setItem('tongshe.lastRoom', JSON.stringify({ apartment: 1, roomNo: '602' }))
    expect(loadLastRoom()).toBeNull()
  })

  it('words the member count', () => {
    expect(sharedByCopy(1)).toBe('Everyday life, starting here')
    expect(sharedByCopy(4)).toBe('Everyday life, shared by four')
    expect(sharedByCopy(8)).toBe('Everyday life, shared by eight')
    expect(sharedByCopy(9)).toBe('Everyday life, shared by 9')
  })
})
