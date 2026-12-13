import type { ExpenseListQuery } from './types'

export const keys = {
  me: ['me'] as const,
  room: (roomId: number) => ['room', roomId] as const,
  overview: (roomId: number) => ['room', roomId, 'overview'] as const,
  summary: (roomId: number, month?: string) => ['room', roomId, 'summary', month ?? 'current'] as const,
  expenses: (roomId: number, query: ExpenseListQuery = {}) => ['room', roomId, 'expenses', query] as const,
  purchases: (roomId: number, page = 1) => ['room', roomId, 'purchases', page] as const,
  repairs: (roomId: number) => ['room', roomId, 'repairs'] as const,
  repair: (roomId: number, id: number) => ['room', roomId, 'repair', id] as const,
  repairsClosed: (roomId: number, page = 1) => ['room', roomId, 'repairs', 'closed', page] as const,
  expense: (roomId: number, id: number) => ['room', roomId, 'expense', id] as const,
  attachment: (roomId: number, id: number) => ['room', roomId, 'attachment', id] as const,
  blockers: (roomId: number, userId: number) => ['room', roomId, 'member', userId, 'blockers'] as const,
  invite: (roomId: number) => ['room', roomId, 'invite'] as const,
  invitePreview: (code: string) => ['invite', code] as const,
}
