// The December 2026 sample for Room 602 (Task 12). Current user is Lin Xiao (id 1).
import type {
  ConfirmStatus,
  ExpenseDetailVO,
  ExpenseListItemVO,
  MeVO,
  MemberVO,
  OverviewVO,
  PaymentState,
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
  rooms: [{ roomId: ROOM_ID, apartment: 'Qinghe Residence', building: 'Building 3', roomNo: '602', role: 'ADMIN' }],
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

type Spec = {
  id: number
  code: string
  title: string
  category: ExpenseDetailVO['category']
  total: string
  each: string
  payerId: number
  occurredOn: string
  confirmed: number[] // userIds whose share is CONFIRMED
  settled: number[] // non-payer userIds whose share is SETTLED
}

const specs: Spec[] = [
  { id: 4, code: 'E-202612-004', title: 'December electricity', category: 'UTILITIES', total: '248.60', each: '62.15', payerId: 2, occurredOn: '2026-12-10', confirmed: [2, 3], settled: [] },
  { id: 3, code: 'E-202612-003', title: 'Repairs', category: 'REPAIRS', total: '800.00', each: '200.00', payerId: 2, occurredOn: '2026-12-08', confirmed: [2, 3, 4], settled: [] },
  { id: 2, code: 'E-202612-002', title: 'Supplies', category: 'SUPPLIES', total: '104.00', each: '26.00', payerId: 3, occurredOn: '2026-12-05', confirmed: [1, 2, 3, 4], settled: [1, 2, 4] },
  { id: 1, code: 'E-202612-001', title: 'Water', category: 'UTILITIES', total: '96.00', each: '24.00', payerId: 4, occurredOn: '2026-12-02', confirmed: [1, 2, 3, 4], settled: [1, 2, 3] },
]

function shares(s: Spec): ShareVO[] {
  return members.map((m, i) => {
    const isPayer = m.userId === s.payerId
    const confirmStatus: ConfirmStatus = s.confirmed.includes(m.userId) ? 'CONFIRMED' : 'PENDING'
    const paymentStatus: SharePaymentStatus = isPayer ? 'ADVANCED' : s.settled.includes(m.userId) ? 'SETTLED' : 'UNPAID'
    return { shareId: s.id * 10 + i + 1, userId: m.userId, name: m.name, amount: s.each, confirmStatus, paymentStatus, isPayer, activePayment: null }
  })
}

function paymentState(sh: ShareVO[]): PaymentState {
  const nonPayer = sh.filter((x) => !x.isPayer)
  if (nonPayer.every((x) => x.paymentStatus === 'SETTLED')) return 'SETTLED'
  return nonPayer.some((x) => x.paymentStatus === 'SETTLED') ? 'PARTIAL' : 'UNPAID'
}

function listItem(s: Spec): ExpenseListItemVO {
  const mine = shares(s).find((x) => x.userId === 1)!
  const confirmedCount = s.confirmed.length
  return {
    id: s.id, code: s.code, title: s.title, category: s.category, totalAmount: s.total,
    payerId: s.payerId, payerName: members.find((m) => m.userId === s.payerId)!.name,
    occurredOn: s.occurredOn, status: 'ACTIVE',
    myShare: mine.amount, myConfirmStatus: mine.confirmStatus, myPaymentStatus: mine.paymentStatus,
    confirmedCount, participantCount: 4, allConfirmed: confirmedCount === 4,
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
    createdBy: { id: payer.userId, name: payer.name }, createdAt: `${s.occurredOn}T03:00:00Z`,
    confirmedCount: item.confirmedCount, participantCount: 4, allConfirmed: item.allConfirmed,
    paymentState: paymentState(sh), shares: sh,
    events: [{ id: s.id, type: 'CREATED', actorName: payer.name, payload: {}, createdAt: `${s.occurredOn}T03:00:00Z` }],
    permissions: {
      canConfirm: mineIsPending, canDispute: mineIsPending, canPay: false, canEdit: false,
      canEditAmounts: false, canVoid: false, verifiablePaymentIds: [],
    },
  }
}

export const expenseDetails: ExpenseDetailVO[] = specs.map(detail)
export const expenseList: ExpenseListItemVO[] = specs.map(listItem)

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

export const overview: OverviewVO = {
  summary,
  toConfirm: [
    { expenseId: 4, title: 'December electricity', myShare: '62.15' },
    { expenseId: 3, title: 'Repairs', myShare: '200.00' },
  ],
  toVerify: [],
  recentExpenses: expenseList,
  activity: expenseList.map((e) => ({
    type: 'CREATED', actorName: e.payerName, expenseId: e.id, expenseTitle: e.title, payload: {},
    createdAt: `${e.occurredOn}T03:00:00Z`,
  })),
}
