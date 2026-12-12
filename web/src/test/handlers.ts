import { http, HttpResponse } from 'msw'
import type { ExpenseDetailVO, ExpenseListItemVO, ExpenseUpsertDTO, ShareVO } from '../api/types'
import { equalSplit } from '../lib/split'
import { expenseDetails, expenseList, INVITE_CODE, invitePreview, me, members, overview, room, ROOM_ID, summary, voidedExpense } from './fixtures'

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

/** Expenses created or edited through the dev mock; served back by GET .../expenses/:id. */
const savedExpenses = new Map<number, ExpenseDetailVO>()
let nextExpenseId = 100

function saveFromDto(id: number, dto: ExpenseUpsertDTO, version: number): ExpenseDetailVO {
  const payer = members.find((m) => m.userId === dto.payerId)!
  const equal = dto.splitMethod === 'EQUAL' ? equalSplit(dto.amount, dto.participants.map((p) => p.userId)) : {}
  const shares: ShareVO[] = dto.participants.map((p, i) => {
    const m = members.find((x) => x.userId === p.userId)!
    const isPayer = m.userId === dto.payerId
    return {
      shareId: id * 10 + i, userId: m.userId, name: m.name, amount: p.amount ?? equal[p.userId],
      confirmStatus: m.userId === 1 ? 'CONFIRMED' : 'PENDING', paymentStatus: isPayer ? 'ADVANCED' : 'UNPAID', isPayer, activePayment: null,
    }
  })
  const detail: ExpenseDetailVO = {
    id, code: `E-${dto.occurredOn.slice(0, 7).replace('-', '')}-${String(id).padStart(3, '0')}`, title: dto.title,
    category: dto.category, totalAmount: dto.amount, payer: { id: payer.userId, name: payer.name }, occurredOn: dto.occurredOn,
    note: dto.note ?? null, attachment: null, splitMethod: dto.splitMethod, version, status: 'ACTIVE', voidReason: null,
    createdBy: { id: 1, name: 'Lin Xiao' }, createdAt: new Date().toISOString(), confirmedCount: 1,
    participantCount: shares.length, allConfirmed: shares.length === 1, paymentState: 'UNPAID', shares, events: [],
    permissions: { canConfirm: false, canDispute: false, canPay: false, canEdit: true, canEditAmounts: true, canVoid: true, verifiablePaymentIds: [] },
  }
  savedExpenses.set(id, detail)
  return detail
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
  http.post(`${base}/attachments`, () => ok({ id: 900, fileName: 'shopping-receipt.jpg', contentType: 'image/jpeg', size: 1_258_291 })),
  http.post(`${base}/expenses`, async ({ request }) => ok(saveFromDto(nextExpenseId++, (await request.json()) as ExpenseUpsertDTO, 1))),
  http.put(`${base}/expenses/:id`, async ({ request, params }) => {
    const body = (await request.json()) as ExpenseUpsertDTO & { version: number }
    return ok(saveFromDto(Number(params.id), body, body.version + 1))
  }),
  http.get(`${base}/expenses/:id`, ({ params }) => {
    const found = savedExpenses.get(Number(params.id)) ?? expenseDetails.find((e) => e.id === Number(params.id))
    return found ? ok(found) : fail(404, 'NOT_FOUND', 'Not found')
  }),
]
