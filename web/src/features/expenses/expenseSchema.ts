import { z } from 'zod'
import type { AttachmentVO, Category, ExpenseDetailVO, ItemDTO, ExpenseUpsertDTO, RoomVO, SplitMethod } from '../../api/types'
import { todayIn } from '../../lib/dates'
import { formatMoney, fromCents, normalizeAmountInput, toCents } from '../../lib/money'
import { sumItems } from '../../lib/items'
import { equalSplit, remainderRecipients } from '../../lib/split'

export const CATEGORIES: { value: Category; label: string }[] = [
  { value: 'UTILITIES', label: 'Utilities' },
  { value: 'INTERNET', label: 'Internet' },
  { value: 'SUPPLIES', label: 'Supplies' },
  { value: 'REPAIRS', label: 'Repairs' },
  { value: 'OTHER', label: 'Other' },
]

/** Everything the form edits. Amounts stay strings; `shares` holds the raw custom amounts by userId. */
export interface ExpenseFormValues {
  title: string
  amount: string
  category: Category | ''
  payerId: number | null
  occurredOn: string
  note: string
  attachment: AttachmentVO | null
  splitMethod: SplitMethod
  participantIds: number[]
  shares: Record<number, string>
  items: ItemRow[]
}

/** One item line as typed: all strings. */
export interface ItemRow {
  name: string
  quantity: string
  amount: string
}
export const MAX_ITEMS = 20
export const emptyItem = (): ItemRow => ({ name: '', quantity: '', amount: '' })

/** The first problem with an item row, or undefined. Mirrors P1. */
export function itemRowError(r: ItemRow): string | undefined {
  const name = r.name.trim()
  if (name.length < 1 || name.length > 40) return 'Enter an item name (1–40 characters).'
  if (r.quantity.trim().length > 20) return 'Keep the quantity under 20 characters.'
  if (normalizeAmountInput(r.amount) === null) return 'Enter an amount from 0.01 to 999999.99.'
  return undefined
}

export interface ValidationContext {
  /** Today in the room timezone, "YYYY-MM-DD". */
  today: string
  activeIds: number[]
  /** Members who left but were loaded with the expense (its payer or participants), by userId. */
  leftNames: Record<number, string>
  /** The values as loaded from the server (edit mode); null when creating. */
  loaded: ExpenseFormValues | null
  /** Re-confirm fields (amount, payer, split, participants) cannot change: skip validating them. */
  lockAmounts: boolean
}

export type ErrorField = 'title' | 'amount' | 'category' | 'payerId' | 'occurredOn' | 'note' | 'participants' | 'shares' | 'items'
export type ExpenseErrors = Partial<Record<ErrorField, string>>

/** DOM id of the control to focus for each field; also the prefix for its error element. */
export const FIELD_IDS: Record<ErrorField, string> = {
  title: 'expense-title',
  amount: 'expense-amount',
  category: 'expense-category',
  payerId: 'expense-payer',
  occurredOn: 'expense-date',
  note: 'expense-note',
  participants: 'expense-participants',
  shares: 'expense-shares',
  items: 'expense-item-name-0',
}
export const FIELD_ORDER: ErrorField[] = ['title', 'amount', 'category', 'payerId', 'occurredOn', 'note', 'participants', 'shares', 'items']

const MIN_SHARE = 1n

function isRealDate(s: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s)
  if (!m) return false
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])]
  const date = new Date(Date.UTC(y, mo - 1, d))
  return date.getUTCFullYear() === y && date.getUTCMonth() === mo - 1 && date.getUTCDate() === d
}

const titleSchema = z.string().trim().min(1, 'Enter a name (1–40 characters).').max(40, 'Enter a name (1–40 characters).')
const noteSchema = z.string().max(200, 'Keep the note under 200 characters.')

function dateSchema(today: string) {
  return z
    .string()
    .refine(isRealDate, 'Choose a valid date.')
    .refine((d) => !isRealDate(d) || d <= today, "The expense date can't be in the future.")
}

export type SplitResult = {
  /** Per-member share for the selected members when computable (equal split, or valid custom shares). */
  shares: Record<number, string>
  /** Sum of the shares, when every share is a valid amount. */
  allocated: string | null
  status: 'ok' | 'noMembers' | 'noAmount' | 'tooSmall' | 'mismatch'
  /** The user that receives the single extra cent (equal split only). */
  remainderUserIds: number[]
  /** R2 sentence, when status is `mismatch`. */
  mismatch: string | null
}

/** Live split for the preview and the submit rule: R1 for EQUAL, R2 for CUSTOM. */
export function computeSplit(amount: string | null, method: SplitMethod, selected: number[], custom: Record<number, string>): SplitResult {
  const empty = { shares: {}, allocated: null, remainderUserIds: [], mismatch: null }
  if (selected.length === 0) return { ...empty, status: 'noMembers' }

  if (method === 'EQUAL') {
    if (amount === null) return { ...empty, status: 'noAmount' }
    try {
      return {
        shares: equalSplit(amount, selected),
        allocated: amount,
        status: 'ok',
        remainderUserIds: remainderRecipients(amount, selected),
        mismatch: null,
      }
    } catch {
      return { ...empty, status: 'tooSmall' }
    }
  }

  const shares: Record<number, string> = {}
  let sum = 0n
  let valid = true
  let tooSmall = false
  for (const id of selected) {
    const n = normalizeAmountInput(custom[id] ?? '')
    if (n === null) {
      valid = false
      tooSmall = true
      continue
    }
    shares[id] = n
    sum += toCents(n)
    if (toCents(n) < MIN_SHARE) tooSmall = true
  }
  if (tooSmall || !valid) return { shares, allocated: null, status: 'tooSmall', remainderUserIds: [], mismatch: null }
  const allocated = fromCents(sum)
  if (amount === null) return { shares, allocated, status: 'noAmount', remainderUserIds: [], mismatch: null }
  const total = toCents(amount)
  if (sum !== total) {
    const diff = sum > total ? sum - total : total - sum
    const word = sum > total ? 'over' : 'short'
    return {
      shares,
      allocated,
      status: 'mismatch',
      remainderUserIds: [],
      mismatch: `Shares add up to ${formatMoney(allocated)}, total is ${formatMoney(amount)} (${formatMoney(fromCents(diff))} ${word}).`,
    }
  }
  return { shares, allocated, status: 'ok', remainderUserIds: [], mismatch: null }
}

const centsOf = (raw: string): bigint | null => {
  const n = normalizeAmountInput(raw)
  return n === null ? null : toCents(n)
}

/** The total that counts: the item sum when there are items (the `amount` field can be stale), else `amount`. */
const effectiveCents = (v: ExpenseFormValues): bigint | null => (v.items.length > 0 ? centsOf(sumItems(v.items) ?? '') : centsOf(v.amount))

/** True when amount (by cents), payer, split method, participant set and custom shares all equal the loaded ones. */
function sameReconfirmFields(a: ExpenseFormValues, b: ExpenseFormValues): boolean {
  const amount = effectiveCents(a)
  if (amount === null || amount !== effectiveCents(b) || a.payerId !== b.payerId || a.splitMethod !== b.splitMethod) return false
  if (a.participantIds.length !== b.participantIds.length || !a.participantIds.every((id) => b.participantIds.includes(id))) return false
  if (a.splitMethod === 'EQUAL') return true
  return a.participantIds.every((id) => {
    const x = centsOf(a.shares[id] ?? '')
    return x !== null && x === centsOf(b.shares[id] ?? '')
  })
}

export const SHARE_TOO_SMALL_MESSAGE = 'Every share must be at least ¥ 0.01.'

export interface ValidationResult {
  errors: ExpenseErrors
  /** Present only when there are no errors. */
  dto: ExpenseUpsertDTO | null
}

/** Mirrors the backend rules. The caller supplies `ctx.today` (room timezone) and the active member ids. */
export function validateExpense(v: ExpenseFormValues, ctx: ValidationContext): ValidationResult {
  const errors: ExpenseErrors = {}

  const title = titleSchema.safeParse(v.title)
  if (!title.success) errors.title = title.error.issues[0].message
  const note = noteSchema.safeParse(v.note)
  if (!note.success) errors.note = note.error.issues[0].message
  if (!CATEGORIES.some((c) => c.value === v.category)) errors.category = 'Choose a category.'
  const date = dateSchema(ctx.today).safeParse(v.occurredOn)
  if (!date.success) errors.occurredOn = date.error.issues[0].message

  const hasItems = v.items.length > 0
  // With items, the total is their sum (unless amounts are locked, where it must still match the loaded total).
  const typed = normalizeAmountInput(v.amount)
  const itemsTotal = hasItems ? sumItems(v.items) : null
  const amount = hasItems && !ctx.lockAmounts ? itemsTotal : typed
  if (hasItems) {
    if (v.items.length > MAX_ITEMS) errors.items = `At most ${MAX_ITEMS} items.`
    else {
      const bad = v.items.map(itemRowError).find(Boolean)
      if (bad) errors.items = bad
      else if (ctx.lockAmounts && itemsTotal !== null && typed !== null && toCents(itemsTotal) !== toCents(typed)) {
        const diff = toCents(itemsTotal) - toCents(typed)
        errors.items = `Items add up to ${formatMoney(itemsTotal)}, total is ${formatMoney(typed)} (${formatMoney(fromCents(diff < 0n ? -diff : diff))} ${diff < 0n ? 'short' : 'over'}).`
      }
    }
  }
  if (!ctx.lockAmounts) {
    if (amount === null && !hasItems) errors.amount = 'Enter an amount from 0.01 to 999999.99.'
    // R-15: a member who left may stay payer or participant only while nothing that asks for re-confirmation changes.
    const unchanged = ctx.loaded !== null && sameReconfirmFields(v, ctx.loaded)
    const leftMessage = (id: number) =>
      `${ctx.leftNames[id]} has left the room. Choose an active payer or remove them before changing the amount or split.`
    const allowed = (id: number) => ctx.activeIds.includes(id) || (unchanged && id in ctx.leftNames)
    if (v.payerId === null) errors.payerId = 'Choose who paid.'
    else if (!allowed(v.payerId)) errors.payerId = v.payerId in ctx.leftNames ? leftMessage(v.payerId) : 'Choose who paid.'
    const blocked = v.participantIds.find((id) => !allowed(id))
    if (v.participantIds.length === 0) errors.participants = 'Select at least one member.'
    else if (blocked !== undefined) {
      const message = blocked in ctx.leftNames ? leftMessage(blocked) : 'Only active room members can share an expense.'
      if (message !== errors.payerId) errors.participants = message // one message is enough when the payer error already says it
    }
    else if (v.splitMethod === 'EQUAL' && amount !== null && computeSplit(amount, 'EQUAL', v.participantIds, {}).status === 'tooSmall')
      errors.participants = SHARE_TOO_SMALL_MESSAGE
    if (v.splitMethod === 'CUSTOM' && !errors.participants) {
      const split = computeSplit(amount, 'CUSTOM', v.participantIds, v.shares)
      if (split.status === 'tooSmall') errors.shares = SHARE_TOO_SMALL_MESSAGE
      else if (split.status === 'mismatch') errors.shares = split.mismatch!
    }
  }

  if (Object.keys(errors).length > 0) return { errors, dto: null }

  const trimmedNote = v.note.trim()
  const dto: ExpenseUpsertDTO = {
    title: v.title.trim(),
    amount: amount ?? v.amount,
    category: v.category as Category,
    payerId: v.payerId as number,
    occurredOn: v.occurredOn,
    ...(trimmedNote ? { note: trimmedNote } : {}),
    splitMethod: v.splitMethod,
    participants: v.participantIds.map((userId) =>
      v.splitMethod === 'CUSTOM' ? { userId, amount: normalizeAmountInput(v.shares[userId] ?? '') ?? v.shares[userId] } : { userId },
    ),
    ...(hasItems ? { items: v.items.map(toItemDto) } : {}),
  }
  return { errors, dto }
}

function toItemDto(r: ItemRow): ItemDTO {
  const quantity = r.quantity.trim()
  return { name: r.name.trim(), ...(quantity ? { quantity } : {}), amount: normalizeAmountInput(r.amount) ?? r.amount }
}

export const LOCKED_MESSAGE = 'This expense has payments. Void it and add a corrected one.'

/** `scope` is `new`, `copy-<sourceId>` or the expense id. Drafts are per user so a shared browser never leaks one. */
export const draftKeyFor = (userId: number, roomId: number, scope: string | number) => `expense.${userId}.${roomId}.${scope}`

/** The values a form starts from for a given expense (edit, or copy when `forCopy`) or from scratch. */
export function initialValues(room: RoomVO, meId: number, expense: ExpenseDetailVO | undefined, forCopy: boolean): ExpenseFormValues {
  const activeIds = room.members.map((m) => m.userId)
  if (!expense) {
    return {
      title: '',
      amount: '',
      category: '',
      payerId: activeIds.includes(meId) ? meId : null,
      occurredOn: todayIn(room.timezone),
      note: '',
      attachment: null,
      splitMethod: 'EQUAL',
      participantIds: activeIds,
      shares: {},
      items: [],
    }
  }
  const sharers = expense.shares.map((s) => s.userId)
  return {
    title: expense.title,
    amount: expense.totalAmount,
    category: expense.category,
    payerId: forCopy && !activeIds.includes(expense.payer.id) ? null : expense.payer.id,
    occurredOn: expense.occurredOn,
    note: expense.note ?? '',
    attachment: expense.attachment,
    splitMethod: expense.splitMethod,
    participantIds: forCopy ? sharers.filter((id) => activeIds.includes(id)) : sharers,
    shares: Object.fromEntries(expense.shares.map((s) => [s.userId, s.amount])),
    items: (expense.items ?? []).map((i) => ({ name: i.name, quantity: i.quantity ?? '', amount: i.amount })),
  }
}

