// Mirrors server/tongshe-pojo VOs and enums. Amounts are 2-decimal strings, instants are ISO-8601 UTC
// ("...Z") and calendar dates are "YYYY-MM-DD".

export type Role = 'ADMIN' | 'MEMBER'
export type MemberStatus = 'ACTIVE' | 'LEFT'
export type ExpenseStatus = 'ACTIVE' | 'VOID'
export type SplitMethod = 'EQUAL' | 'CUSTOM'
export type Category = 'UTILITIES' | 'INTERNET' | 'SUPPLIES' | 'REPAIRS' | 'OTHER'
export type ConfirmStatus = 'PENDING' | 'CONFIRMED' | 'DISPUTED'
export type SharePaymentStatus = 'UNPAID' | 'PENDING_VERIFY' | 'SETTLED' | 'ADVANCED'
export type PaymentStatus = 'PENDING_VERIFY' | 'VERIFIED' | 'REJECTED' | 'CANCELLED'
export type PaymentMethod = 'WECHAT' | 'ALIPAY' | 'CASH' | 'OTHER'
export type EventType =
  | 'CREATED'
  | 'UPDATED'
  | 'CONFIRMED'
  | 'DISPUTED'
  | 'PAYMENT_SUBMITTED'
  | 'PAYMENT_VERIFIED'
  | 'PAYMENT_REJECTED'
  | 'VOIDED'
export type PaymentState = 'SETTLED' | 'PARTIAL' | 'UNPAID'

export type ErrorCode =
  | 'VALIDATION'
  | 'INVALID_AMOUNT'
  | 'SHARE_SUM_MISMATCH'
  | 'SHARE_TOO_SMALL'
  | 'FILE_TOO_LARGE'
  | 'FILE_TYPE_NOT_ALLOWED'
  | 'INVITE_INVALID'
  | 'IDEMPOTENCY_KEY_REQUIRED'
  | 'LOGIN_FAILED'
  | 'UNAUTHORIZED'
  | 'FORBIDDEN_ROOM'
  | 'FORBIDDEN_ACTION'
  | 'NOT_FOUND'
  | 'ACCOUNT_TAKEN'
  | 'ALREADY_MEMBER'
  | 'VERSION_CONFLICT'
  | 'EXPENSE_LOCKED'
  | 'INVALID_STATE'
  | 'IDEMPOTENCY_KEY_REUSED'
  | 'INTERNAL'
  | 'NETWORK' // client-side only: network failure or non-JSON response, status 0

export type Money = string
export type Instant = string
export type LocalDate = string

export interface PageResult<T> {
  total: number
  records: T[]
}

export interface UserVO {
  id: number
  name: string
  account: string
  mustChangePassword: boolean
}
export interface AuthResult {
  token: string
  user: UserVO
}
export interface JoinResultVO extends AuthResult {
  roomId: number
}
export interface RoomBriefVO {
  roomId: number
  apartment: string
  building: string
  roomNo: string
  role: Role
}
export interface MeVO {
  id: number
  name: string
  account: string
  mustChangePassword: boolean
  rooms: RoomBriefVO[]
}
export interface InvitePreviewVO {
  roomId: number
  apartment: string
  building: string
  roomNo: string
  adminName: string
  memberCount: number
}
export interface InviteVO {
  code: string
  expiresAt: Instant
}
export interface MemberVO {
  userId: number
  name: string
  role: Role
  joinedAt: Instant
}
export type BlockerReason = 'UNPAID' | 'PAYMENT_PENDING' | 'OWED' | 'TO_VERIFY' | 'RECORDED'
/** One open expense that keeps a member from leaving. */
export interface BlockerVO {
  expenseId: number
  code: string
  title: string
  occurredOn: string
  reason: BlockerReason
  amount: string
}
export interface TemporaryPasswordVO {
  temporaryPassword: string
}
export interface RoomVO {
  id: number
  apartment: string
  building: string
  roomNo: string
  timezone: string
  myRole: Role
  members: MemberVO[]
}

export interface AttachmentVO {
  id: number
  fileName: string
  contentType: string
  size: number
}
/** `url` may be relative (`/local-files/...`) in local dev. */
export interface AttachmentLinkVO extends AttachmentVO {
  url: string
  expiresAt: Instant
}

export interface PersonVO {
  id: number
  name: string
}
export interface PaymentVO {
  id: number
  amount: Money
  payeeName: string
  paidAt: Instant
  method: PaymentMethod
  status: PaymentStatus
  /** The receipt the payer attached, if any; viewable at /rooms/:roomId/attachments/:id. */
  attachmentId: number | null
}
export interface ShareVO {
  shareId: number
  userId: number
  name: string
  amount: Money
  confirmStatus: ConfirmStatus
  paymentStatus: SharePaymentStatus
  isPayer: boolean
  activePayment: PaymentVO | null
}
export interface EventVO {
  id: number
  type: EventType
  actorName: string
  payload: Record<string, unknown>
  createdAt: Instant
}
export interface PermissionsVO {
  canConfirm: boolean
  canDispute: boolean
  canPay: boolean
  canEdit: boolean
  canEditAmounts: boolean
  canVoid: boolean
  verifiablePaymentIds: number[]
}

export interface PurchaseCardVO {
  expenseId: number
  code: string
  title: string
  payerName: string
  occurredOn: LocalDate
  totalAmount: Money
  itemCount: number
  items: { name: string; quantity: string | null; amount: Money }[]
  settledCount: number
  participantCount: number
  paymentState: PaymentState
}

export interface ExpenseListItemVO {
  id: number
  code: string
  title: string
  category: Category
  totalAmount: Money
  payerId: number
  payerName: string
  occurredOn: LocalDate
  status: ExpenseStatus
  myShare: Money | null
  myConfirmStatus: ConfirmStatus | null
  myPaymentStatus: SharePaymentStatus | null
  confirmedCount: number
  participantCount: number
  allConfirmed: boolean
  paymentState: PaymentState
}

export interface ExpenseDetailVO {
  id: number
  code: string
  title: string
  category: Category
  totalAmount: Money
  payer: PersonVO
  occurredOn: LocalDate
  note: string | null
  attachment: AttachmentVO | null
  splitMethod: SplitMethod
  version: number
  status: ExpenseStatus
  voidReason: string | null
  createdBy: PersonVO
  createdAt: Instant
  confirmedCount: number
  participantCount: number
  allConfirmed: boolean
  paymentState: PaymentState
  shares: ShareVO[]
  events: EventVO[]
  permissions: PermissionsVO
  items: ItemVO[]
  repair: RepairRefVO | null
}

export interface ItemVO {
  id: number
  name: string
  quantity: string | null
  amount: Money
}
export type RepairStatus = 'SUBMITTED' | 'ACCEPTED' | 'IN_PROGRESS' | 'REVIEW' | 'DONE' | 'CANCELLED'
export interface RepairRefVO {
  id: number
  code: string
  title: string
  status: RepairStatus
}
export interface RepairCardVO {
  id: number
  code: string
  title: string
  location: string
  status: RepairStatus
  reporterName: string
  assigneeName: string | null
  createdAt: Instant
  updatedAt: Instant
  closedAt: Instant | null
  hasLinkedCost: boolean
}
export interface RepairLatestNoteVO {
  repairId: number
  repairTitle: string
  actorName: string
  note: string
  createdAt: Instant
}
export interface RepairBoardVO {
  open: RepairCardVO[]
  done: RepairCardVO[]
  latestNote: RepairLatestNoteVO | null
}
export interface RepairUpdateVO {
  id: number
  actorName: string
  fromStatus: RepairStatus | null
  toStatus: RepairStatus | null
  note: string | null
  createdAt: Instant
}
export interface RepairCreateDTO {
  title: string
  location: string
  description: string
  photoAttachmentIds: number[]
}
export interface LinkedExpenseVO {
  id: number
  code: string
  title: string
  totalAmount: Money
  settledCount: number
  participantCount: number
  paymentState: PaymentState
}
export interface RepairPermissionsVO {
  canAdvance: boolean
  canReview: boolean
  canWithdraw: boolean
  hasLinkedCosts: boolean
  canAddNote: boolean
  canEditAssignee: boolean
  canAddPhoto: boolean
  canRecordCost: boolean
}
export interface RepairDetailVO {
  id: number
  code: string
  title: string
  location: string
  description: string
  status: RepairStatus
  reporter: PersonVO
  assigneeName: string | null
  assigneePhone: string | null
  createdAt: Instant
  updatedAt: Instant
  closedAt: Instant | null
  photos: AttachmentVO[]
  /** Newest first. */
  updates: RepairUpdateVO[]
  linkedExpenses: LinkedExpenseVO[]
  permissions: RepairPermissionsVO
}
export interface RepairStatusDTO {
  expectedStatus: RepairStatus
  toStatus: RepairStatus
  note?: string
}
export interface RepairAssigneeDTO {
  name?: string
  phone?: string
}
export interface ItemDTO {
  name: string
  quantity?: string
  amount: Money
}

export interface SummaryVO {
  month: string
  totalAmount: Money
  expenseCount: number
  activeMemberCount: number
  perPerson: Money
  myShare: Money
  mySettled: Money
  myToPay: Money
  myPendingVerify: Money
  outstandingToConfirmCount: number
  outstandingToPay: Money
  outstandingPendingVerify: Money
}
export interface ToConfirmItem {
  expenseId: number
  title: string
  myShare: Money
}
export interface ToVerifyItem {
  paymentId: number
  expenseId: number
  title: string
  fromName: string
  amount: Money
}
export interface RepairTaskItem {
  repairId: number
  title: string
  status: RepairStatus
  kind: 'REVIEW' | 'FOLLOW'
}
export interface ActivityItem {
  type: string
  actorName: string
  /** Null on repair rows. */
  expenseId: number | null
  expenseTitle: string | null
  /** Set on `REPAIR_UPDATE` rows only. */
  repairId: number | null
  repairTitle: string | null
  payload: Record<string, unknown>
  createdAt: Instant
}
export interface OverviewVO {
  summary: SummaryVO
  toConfirm: ToConfirmItem[]
  toVerify: ToVerifyItem[]
  repairTasks: RepairTaskItem[]
  recentExpenses: ExpenseListItemVO[]
  activity: ActivityItem[]
}

// Request payloads
export interface LoginDTO {
  account: string
  password: string
}
export interface JoinDTO {
  name: string
  account: string
  password: string
}
export interface ExpenseUpsertDTO {
  title: string
  amount: Money
  category: Category
  payerId: number
  occurredOn: LocalDate
  note?: string
  /** `null` clears the receipt on update; omit on create when there is none. */
  attachmentId?: number | null
  splitMethod: SplitMethod
  participants: { userId: number; amount?: Money }[]
  /** Optional item lines. On update the backend treats a missing `items` as "none", so always send it there. */
  items?: ItemDTO[]
}
/** Create-only: the repair ticket this cost belongs to. The server ignores it on update, so the update body cannot carry it. */
export interface ExpenseCreateDTO extends ExpenseUpsertDTO {
  repairId?: number
}
export interface ExpenseUpdateDTO extends ExpenseUpsertDTO {
  version: number
}
export interface RecordPaymentDTO {
  version: number
  paidAt: Instant
  method: PaymentMethod
  attachmentId?: number
  acknowledged: true
}

export type ExpenseTab = 'all' | 'toConfirm' | 'unsettled'
export interface ExpenseListQuery {
  tab?: ExpenseTab
  month?: string
  q?: string
  includeVoid?: boolean
  page?: number
  pageSize?: number
}

export interface ConfirmDTO {
  version: number
}
export interface DisputeDTO {
  version: number
  reason: string
}
export interface VoidDTO {
  reason: string
}
export interface RejectDTO {
  reason: string
}
