import { http, HttpResponse } from 'msw'
import type { ExpenseDetailVO, InviteVO, ExpenseListItemVO, ExpenseUpsertDTO, PaymentVO, RecordPaymentDTO, ShareVO } from '../api/types'
import { equalSplit } from '../lib/split'
import { detailScenarios, expenseDetails, expenseList, INVITE_CODE, invitePreview, me, members, overview, room, ROOM_ID, summary, voidedExpense } from './fixtures'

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
    items: (dto.items ?? []).map((i, n) => ({ id: id * 10 + n, name: i.name, quantity: i.quantity ?? null, amount: i.amount })), repair: null,
    permissions: { canConfirm: false, canDispute: false, canPay: false, canEdit: true, canEditAmounts: true, canVoid: true, verifiablePaymentIds: [] },
  }
  savedExpenses.set(id, detail)
  return detail
}

/** Expense details changed by the mock confirm/dispute/void/verify/reject endpoints; cleared between tests. */
const mutated = new Map<number, ExpenseDetailVO>()
/** Stateful invite mock: `current` is the room's live code; POST replaces it. */
export const inviteMock: { current: InviteVO | null; seq: number } = { current: null, seq: 0 }
const INVITE_CODES = ['QH7K2M', 'RT4N8P', 'WX3Y9Z']
const INVITE_TTL_MS = 7 * 24 * 3600_000
export const resetMockState = () => {
  inviteMock.current = null
  inviteMock.seq = 0
  mutated.clear()
  savedExpenses.clear()
  nextExpenseId = 100
  eventSeq = 1000
}
let eventSeq = 1000
const lookup = (id: number) =>
  mutated.get(id) ?? savedExpenses.get(id) ?? [...expenseDetails, ...detailScenarios].find((e) => e.id === id)
const PAYEE_PAYMENT = /payments\/(\d+)\/(verify|reject)/

function change(d: ExpenseDetailVO, type: ExpenseDetailVO['events'][number]['type'], payload: Record<string, unknown>, patch: Partial<ExpenseDetailVO>): ExpenseDetailVO {
  const next: ExpenseDetailVO = {
    ...d, ...patch,
    events: [{ id: eventSeq++, type, actorName: 'Lin Xiao', payload, createdAt: new Date().toISOString() }, ...d.events],
  }
  next.confirmedCount = next.shares.filter((s) => s.confirmStatus === 'CONFIRMED').length
  next.allConfirmed = next.confirmedCount === next.participantCount
  mutated.set(d.id, next)
  return next
}
const noActions = { canConfirm: false, canDispute: false, canPay: false, canEdit: false, canEditAmounts: false, canVoid: false, verifiablePaymentIds: [] }

const mutations = [
  http.post(`${base}/expenses/:id/confirm`, async ({ request, params }) => {
    const d = lookup(Number(params.id))
    if (!d) return fail(404, 'NOT_FOUND', 'Not found')
    const { version } = (await request.json()) as { version: number }
    if (version !== d.version) return fail(409, 'VERSION_CONFLICT', 'This expense was updated. Review the latest version.')
    const shares = d.shares.map((s) => (s.userId === 1 ? { ...s, confirmStatus: 'CONFIRMED' as const } : s))
    const mine = shares.find((s) => s.userId === 1)!
    return ok(change(d, 'CONFIRMED', {}, { shares, permissions: { ...d.permissions, canConfirm: false, canDispute: false, canPay: !mine.isPayer && mine.paymentStatus === 'UNPAID' } }))
  }),
  http.post(`${base}/expenses/:id/dispute`, async ({ request, params }) => {
    const d = lookup(Number(params.id))
    if (!d) return fail(404, 'NOT_FOUND', 'Not found')
    const { version, reason } = (await request.json()) as { version: number; reason: string }
    if (version !== d.version) return fail(409, 'VERSION_CONFLICT', 'This expense was updated. Review the latest version.')
    const shares = d.shares.map((s) => (s.userId === 1 ? { ...s, confirmStatus: 'DISPUTED' as const } : s))
    return ok(change(d, 'DISPUTED', { reason }, { shares, permissions: { ...d.permissions, canDispute: false } }))
  }),
  http.post(`${base}/expenses/:id/void`, async ({ request, params }) => {
    const d = lookup(Number(params.id))
    if (!d) return fail(404, 'NOT_FOUND', 'Not found')
    const { reason } = (await request.json()) as { reason: string }
    return ok(change(d, 'VOIDED', { reason }, { status: 'VOID', voidReason: reason, permissions: noActions }))
  }),
  http.post(new RegExp(`/api/rooms/${ROOM_ID}/payments/\\d+/(verify|reject)$`), async ({ request }) => {
    const [, idStr, action] = PAYEE_PAYMENT.exec(new URL(request.url).pathname)!
    const paymentId = Number(idStr)
    const d = [...expenseDetails, ...detailScenarios, ...mutated.values()].map((e) => mutated.get(e.id) ?? e).find((e) => e.shares.some((s) => s.activePayment?.id === paymentId))
    const share = d?.shares.find((s) => s.activePayment?.id === paymentId)
    if (!d || !share || share.activePayment?.status !== 'PENDING_VERIFY') return fail(409, 'INVALID_STATE', 'This payment was already handled.')
    const verify = action === 'verify'
    const shares = d.shares.map((s) =>
      s.shareId !== share.shareId ? s
        : verify ? { ...s, paymentStatus: 'SETTLED' as const, activePayment: { ...s.activePayment!, status: 'VERIFIED' as const } }
        : { ...s, paymentStatus: 'UNPAID' as const, activePayment: null },
    )
    const reason = verify ? undefined : ((await request.json()) as { reason: string }).reason
    const settled = shares.every((s) => s.paymentStatus === 'SETTLED' || s.paymentStatus === 'ADVANCED')
    return ok(change(d, verify ? 'PAYMENT_VERIFIED' : 'PAYMENT_REJECTED', verify ? { amount: share.amount } : { reason }, {
      shares, paymentState: settled ? 'SETTLED' : d.paymentState, permissions: { ...d.permissions, verifiablePaymentIds: d.permissions.verifiablePaymentIds.filter((x) => x !== paymentId) },
    }))
  }),
  http.post(`${base}/expenses/:id/payments`, async ({ request, params }) => {
    const d = lookup(Number(params.id))
    if (!d) return fail(404, 'NOT_FOUND', 'Not found')
    if (!request.headers.get('Idempotency-Key')) return fail(400, 'IDEMPOTENCY_KEY_REQUIRED', 'Idempotency-Key is required')
    const body = (await request.json()) as RecordPaymentDTO
    if (body.version !== d.version) return fail(409, 'VERSION_CONFLICT', 'This expense was updated. Review the latest version.')
    const mine = d.shares.find((s) => s.userId === 1)
    if (!d.permissions.canPay || !mine || mine.paymentStatus !== 'UNPAID') return fail(409, 'INVALID_STATE', 'This share cannot be paid right now.')
    const payment: PaymentVO = { id: 700 + mine.shareId, amount: mine.amount, payeeName: d.payer.name, paidAt: body.paidAt, method: body.method, status: 'PENDING_VERIFY', attachmentId: body.attachmentId ?? null }
    const shares = d.shares.map((s) => (s.shareId === mine.shareId ? { ...s, paymentStatus: 'PENDING_VERIFY' as const, activePayment: payment } : s))
    change(d, 'PAYMENT_SUBMITTED', { amount: mine.amount }, { shares, permissions: { ...d.permissions, canPay: false } })
    return ok(payment)
  }),
  http.get(`${base}/attachments/:id`, ({ params }) =>
    ok({ id: Number(params.id), fileName: 'electricity-bill.jpg', contentType: 'image/jpeg', size: 1_258_291, url: 'https://files.example.test/receipt.jpg?sig=fresh', expiresAt: new Date(Date.now() + 600_000).toISOString() }),
  ),
]

export const handlers = [
  ...mutations,
  http.post('*/api/auth/login', () => ok({ token: 'test-token', user: { id: me.id, name: me.name, account: me.account, mustChangePassword: false } })),
  http.get('*/api/me', () => ok(me)),
  http.get('*/api/invites/:code', ({ params }) =>
    params.code === INVITE_CODE ? ok(invitePreview) : fail(400, 'INVITE_INVALID', 'Invite code is invalid or expired'),
  ),
  http.post('*/api/invites/:code/join', ({ params }) =>
    params.code === INVITE_CODE
      ? ok({ token: 'join-token', user: { id: me.id, name: me.name, account: me.account }, roomId: ROOM_ID })
      : fail(400, 'INVITE_INVALID', 'Invite code is invalid or expired'),
  ),
  http.get(`${base}/invites/current`, () => ok(inviteMock.current)),
  http.post(`${base}/invites`, () => {
    inviteMock.current = { code: INVITE_CODES[inviteMock.seq++ % INVITE_CODES.length], expiresAt: new Date(Date.now() + INVITE_TTL_MS).toISOString() }
    return ok(inviteMock.current)
  }),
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
    const found = lookup(Number(params.id))
    return found ? ok(found) : fail(404, 'NOT_FOUND', 'Not found')
  }),
]
