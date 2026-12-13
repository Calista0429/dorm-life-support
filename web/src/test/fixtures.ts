// The December 2026 sample for Room 602 (Task 12). Current user is Lin Xiao (id 1).
import type {
  ConfirmStatus,
  InvitePreviewVO,
  ExpenseDetailVO,
  ExpenseListItemVO,
  MeVO,
  MemberVO,
  OverviewVO,
  PaymentState,
  PaymentVO,
  RoomVO,
  ShareVO,
  SharePaymentStatus,
  SummaryVO,
} from '../api/types'

export const ROOM_ID = 1

export const members: MemberVO[] = [
  { userId: 1, name: 'Lin Xiao', role: 'ADMIN', joinedAt: '2026-09-01T02:00:00Z' },
  { userId: 2, name: 'Zhou Yu', role: 'MEMBER', joinedAt: '2026-09-01T02:10:00Z' },
  { userId: 3, name: 'Chen Yi', role: 'MEMBER', joinedAt: '2026-09-01T02:20:00Z' },
  { userId: 4, name: 'Xu Ning', role: 'MEMBER', joinedAt: '2026-09-01T02:30:00Z' },
]

export const me: MeVO = {
  id: 1,
  name: 'Lin Xiao',
  account: 'linxiao',
  mustChangePassword: false,
  rooms: [{ roomId: ROOM_ID, apartment: 'Qinghe Residence', building: 'Building 3', roomNo: '602', role: 'ADMIN' }],
}

export const INVITE_CODE = 'QH6028'

export const invitePreview: InvitePreviewVO = {
  roomId: ROOM_ID,
  apartment: 'Qinghe Residence',
  building: 'Building 3',
  roomNo: '602',
  adminName: 'Lin Xiao',
  memberCount: 4,
}

export const room: RoomVO = {
  id: ROOM_ID,
  apartment: 'Qinghe Residence',
  building: 'Building 3',
  roomNo: '602',
  timezone: 'Asia/Shanghai',
  myRole: 'ADMIN',
  members,
}

/** Figma 16:2954 viewed by a plain member (Zhou Yu): no invite controls. */
export const roomAsMember: RoomVO = { ...room, myRole: 'MEMBER' }

type Spec = {
  id: number
  code: string
  title: string
  category: ExpenseDetailVO['category']
  total: string
  each: string
  payerId: number
  occurredOn: string
  createdAt: string
  confirmed: number[] // userIds whose share is CONFIRMED (the payer/creator always is)
  settled: number[] // non-payer userIds whose share is SETTLED (payment VERIFIED)
}

// Mirrors server DesignSample: every expense is EQUAL across all four members, created by its payer.
const specs: Spec[] = [
  { id: 1, code: 'E-202612-001', title: 'Electricity', category: 'UTILITIES', total: '248.60', each: '62.15', payerId: 2, occurredOn: '2026-12-03', createdAt: '2026-12-03T02:00:00Z', confirmed: [2, 3], settled: [] },
  { id: 2, code: 'E-202612-002', title: 'Repairs', category: 'REPAIRS', total: '800.00', each: '200.00', payerId: 2, occurredOn: '2026-12-05', createdAt: '2026-12-05T02:00:00Z', confirmed: [2, 3, 4], settled: [] },
  { id: 3, code: 'E-202612-003', title: 'Supplies', category: 'SUPPLIES', total: '104.00', each: '26.00', payerId: 3, occurredOn: '2026-12-07', createdAt: '2026-12-07T02:00:00Z', confirmed: [1, 2, 3, 4], settled: [1, 2, 4] },
  { id: 4, code: 'E-202612-004', title: 'Water', category: 'UTILITIES', total: '96.00', each: '24.00', payerId: 4, occurredOn: '2026-12-09', createdAt: '2026-12-09T02:00:00Z', confirmed: [1, 2, 3, 4], settled: [1, 2, 3] },
]

function shares(s: Spec): ShareVO[] {
  return members.map((m, i) => {
    const isPayer = m.userId === s.payerId
    const confirmStatus: ConfirmStatus = s.confirmed.includes(m.userId) ? 'CONFIRMED' : 'PENDING'
    const paymentStatus: SharePaymentStatus = isPayer ? 'ADVANCED' : s.settled.includes(m.userId) ? 'SETTLED' : 'UNPAID'
    const shareId = s.id * 10 + i + 1
    const activePayment =
      paymentStatus === 'SETTLED'
        ? { id: shareId, amount: s.each, payeeName: members.find((x) => x.userId === s.payerId)!.name, paidAt: s.createdAt, method: 'WECHAT' as const, status: 'VERIFIED' as const, attachmentId: null }
        : null
    return { shareId, userId: m.userId, name: m.name, amount: s.each, confirmStatus, paymentStatus, isPayer, activePayment }
  })
}

// SETTLED when every share is SETTLED/ADVANCED; PARTIAL when some non-payer share is SETTLED; else UNPAID.
function paymentState(sh: ShareVO[]): PaymentState {
  if (sh.every((x) => x.paymentStatus === 'SETTLED' || x.paymentStatus === 'ADVANCED')) return 'SETTLED'
  return sh.some((x) => !x.isPayer && x.paymentStatus === 'SETTLED') ? 'PARTIAL' : 'UNPAID'
}

function listItem(s: Spec): ExpenseListItemVO {
  const sh = shares(s)
  const mine = sh.find((x) => x.userId === 1)!
  const confirmedCount = s.confirmed.length
  return {
    id: s.id, code: s.code, title: s.title, category: s.category, totalAmount: s.total,
    payerId: s.payerId, payerName: members.find((m) => m.userId === s.payerId)!.name,
    occurredOn: s.occurredOn, status: 'ACTIVE',
    myShare: mine.amount, myConfirmStatus: mine.confirmStatus, myPaymentStatus: mine.paymentStatus,
    confirmedCount, participantCount: 4, allConfirmed: confirmedCount === 4, paymentState: paymentState(sh),
  }
}

function detail(s: Spec): ExpenseDetailVO {
  const sh = shares(s)
  const item = listItem(s)
  const payer = members.find((m) => m.userId === s.payerId)!
  const mineIsPending = item.myConfirmStatus === 'PENDING'
  return {
    id: s.id, code: s.code, title: s.title, category: s.category, totalAmount: s.total,
    payer: { id: payer.userId, name: payer.name }, occurredOn: s.occurredOn, note: null, attachment: null,
    splitMethod: 'EQUAL', version: 1, status: 'ACTIVE', voidReason: null,
    createdBy: { id: payer.userId, name: payer.name }, createdAt: s.createdAt,
    confirmedCount: item.confirmedCount, participantCount: 4, allConfirmed: item.allConfirmed,
    paymentState: item.paymentState, shares: sh,
    events: [{ id: s.id, type: 'CREATED', actorName: payer.name, payload: {}, createdAt: s.createdAt }],
    permissions: {
      canConfirm: mineIsPending, canDispute: mineIsPending,
      canPay: sh.some((x) => x.userId === 1 && !x.isPayer && x.confirmStatus === 'CONFIRMED' && x.paymentStatus === 'UNPAID'), canEdit: false,
      canEditAmounts: false, canVoid: false, verifiablePaymentIds: [],
    },
    items: [], repair: null,
  }
}

const newestFirst = [...specs].sort((a, b) => b.occurredOn.localeCompare(a.occurredOn) || b.id - a.id)
export const expenseDetails: ExpenseDetailVO[] = newestFirst.map(detail)
export const expenseList: ExpenseListItemVO[] = newestFirst.map(listItem)

/** A voided December expense; only listed with includeVoid=true. Frontend-only fixture: not in the backend DesignSample. */
export const voidedExpense: ExpenseListItemVO = {
  id: 5, code: 'E-202612-005', title: 'Broken kettle', category: 'OTHER', totalAmount: '40.00',
  payerId: 3, payerName: 'Chen Yi', occurredOn: '2026-12-02', status: 'VOID',
  myShare: '10.00', myConfirmStatus: 'PENDING', myPaymentStatus: 'UNPAID',
  confirmedCount: 1, participantCount: 4, allConfirmed: false, paymentState: 'UNPAID',
}

export const summary: SummaryVO = {
  month: '2026-12',
  totalAmount: '1248.60',
  expenseCount: 4,
  activeMemberCount: 4,
  perPerson: '312.15',
  myShare: '312.15',
  mySettled: '50.00',
  myToPay: '262.15',
  myPendingVerify: '0.00',
  outstandingToConfirmCount: 2,
  outstandingToPay: '262.15',
  outstandingPendingVerify: '0.00',
}

/** Month-scoped to-pay differs from the all-time outstanding, and part of it awaits verification. */
export const summaryWithBacklog: SummaryVO = {
  ...summary,
  myToPay: '10.00',
  myPendingVerify: '0.00',
  outstandingToPay: '262.15',
  outstandingPendingVerify: '40.00',
}

export const overview: OverviewVO = {
  summary,
  toConfirm: [
    { expenseId: 2, title: 'Repairs', myShare: '200.00' },
    { expenseId: 1, title: 'Electricity', myShare: '62.15' },
  ],
  toVerify: [],
  repairTasks: [],
  recentExpenses: expenseList,
  activity: expenseList.map((e) => ({
    type: 'CREATED', actorName: e.payerName, expenseId: e.id, expenseTitle: e.title, repairId: null, repairTitle: null, payload: { amount: e.totalAmount, participantCount: 4 },
    createdAt: `${e.occurredOn}T02:00:00Z`,
  })),
}

// ---- Expense-detail scenarios (Task 19). Frontend-only: not in the backend DesignSample. ----

/** Figma 16:1048: I have confirmed, one roommate is still pending, and I can record a payment. */
export const confirmedByMe: ExpenseDetailVO = detail({ id: 7, code: 'E-202612-007', title: 'December electricity', category: 'UTILITIES', total: '248.60', each: '62.15', payerId: 2, occurredOn: '2026-12-09', createdAt: '2026-12-09T01:10:00Z', confirmed: [1, 2, 3], settled: [] })

const pendingPayment: PaymentVO = { id: 61, amount: '62.15', payeeName: 'Lin Xiao', paidAt: '2026-12-10T01:00:00Z', method: 'WECHAT', status: 'PENDING_VERIFY', attachmentId: 77 }

/** I am the payer and the creator; Chen Yi's payment is waiting for me to verify. Has an image receipt. */
export const payeeView: ExpenseDetailVO = (() => {
  const base = detail({ id: 6, code: 'E-202612-006', title: 'Cleaning supplies', category: 'SUPPLIES', total: '248.60', each: '62.15', payerId: 1, occurredOn: '2026-12-08', createdAt: '2026-12-08T01:10:00Z', confirmed: [1, 2, 3, 4], settled: [] })
  const sh = base.shares.map((x) =>
    x.userId === 3 ? { ...x, paymentStatus: 'PENDING_VERIFY' as const, activePayment: pendingPayment } : x,
  )
  return {
    ...base, shares: sh, paymentState: 'UNPAID', allConfirmed: true, confirmedCount: 4,
    attachment: { id: 55, fileName: 'electricity-bill.jpg', contentType: 'image/jpeg', size: 1_258_291 },
    events: [
      { id: 62, type: 'PAYMENT_SUBMITTED', actorName: 'Chen Yi', payload: { amount: '62.15' }, createdAt: '2026-12-10T01:00:00Z' },
      ...base.events,
    ],
    permissions: { canConfirm: false, canDispute: false, canPay: false, canEdit: true, canEditAmounts: false, canVoid: true, verifiablePaymentIds: [61] },
  }
})()

/** A voided expense (list row id 5). */
export const voidedDetail: ExpenseDetailVO = (() => {
  const base = detail({ id: 5, code: 'E-202612-005', title: 'Broken kettle', category: 'OTHER', total: '40.00', each: '10.00', payerId: 3, occurredOn: '2026-12-02', createdAt: '2026-12-02T02:00:00Z', confirmed: [3], settled: [] })
  return {
    ...base, status: 'VOID', voidReason: 'Entered twice',
    events: [{ id: 51, type: 'VOIDED', actorName: 'Chen Yi', payload: { reason: 'Entered twice' }, createdAt: '2026-12-03T02:00:00Z' }, ...base.events],
    permissions: { canConfirm: false, canDispute: false, canPay: false, canEdit: false, canEditAmounts: false, canVoid: false, verifiablePaymentIds: [] },
  }
})()

export const detailScenarios: ExpenseDetailVO[] = [confirmedByMe, payeeView, voidedDetail]
