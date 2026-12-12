import { http, HttpResponse } from 'msw'
import type { ExpenseListItemVO } from '../api/types'
import { expenseDetails, expenseList, INVITE_CODE, invitePreview, me, overview, room, ROOM_ID, summary, voidedExpense } from './fixtures'

export const ok = <T,>(data: T) => HttpResponse.json({ code: 1, msg: null, errorCode: null, data })
export const fail = (status: number, errorCode: string, msg: string) =>
  HttpResponse.json({ code: 0, msg, errorCode, data: null }, { status })

const base = `*/api/rooms/${ROOM_ID}`

/** Server-side semantics of GET .../expenses over `all`: tab, month (tab=all only), q, includeVoid, page, pageSize. */
export function queryExpenses(all: ExpenseListItemVO[], url: URL): { total: number; records: ExpenseListItemVO[] } {
  const p = url.searchParams
  const tab = p.get('tab') ?? 'all'
  const q = (p.get('q') ?? '').trim().toLowerCase()
  const pageSize = Number(p.get('pageSize') ?? 10)
  const page = Number(p.get('page') ?? 1)
  const rows = all.filter((e) => {
    if (tab === 'toConfirm') return e.status === 'ACTIVE' && (e.myConfirmStatus === 'PENDING' || e.myConfirmStatus === 'DISPUTED')
    if (tab === 'unsettled') return e.status === 'ACTIVE' && e.paymentState !== 'SETTLED'
    if (e.status === 'VOID' && p.get('includeVoid') !== 'true') return false
    const month = p.get('month')
    return !month || e.occurredOn.startsWith(month)
  }).filter((e) => !q || e.title.toLowerCase().includes(q) || e.code.toLowerCase().includes(q))
  return { total: rows.length, records: rows.slice((page - 1) * pageSize, page * pageSize) }
}

export const handlers = [
  http.post('*/api/auth/login', () => ok({ token: 'test-token', user: { id: me.id, name: me.name, account: me.account } })),
  http.get('*/api/me', () => ok(me)),
  http.get('*/api/invites/:code', ({ params }) =>
    params.code === INVITE_CODE ? ok(invitePreview) : fail(400, 'INVITE_INVALID', 'Invite code is invalid or expired'),
  ),
  http.post('*/api/invites/:code/join', ({ params }) =>
    params.code === INVITE_CODE
      ? ok({ token: 'join-token', user: { id: me.id, name: me.name, account: me.account }, roomId: ROOM_ID })
      : fail(400, 'INVITE_INVALID', 'Invite code is invalid or expired'),
  ),
  http.get(base, () => ok(room)),
  http.get(`${base}/overview`, () => ok(overview)),
  http.get(`${base}/expenses/summary`, ({ request }) => {
    const month = new URL(request.url).searchParams.get('month') ?? summary.month
    return ok(month === summary.month ? summary : { ...summary, month, totalAmount: '0.00', expenseCount: 0, perPerson: '0.00', myShare: '0.00', mySettled: '0.00', myToPay: '0.00' })
  }),
  http.get(`${base}/expenses`, ({ request }) => ok(queryExpenses([...expenseList, voidedExpense], new URL(request.url)))),
  http.get(`${base}/expenses/:id`, ({ params }) => {
    const found = expenseDetails.find((e) => e.id === Number(params.id))
    return found ? ok(found) : fail(404, 'NOT_FOUND', 'Not found')
  }),
]
