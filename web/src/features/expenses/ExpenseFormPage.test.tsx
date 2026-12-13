import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { Route, Routes, useLocation } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ExpenseDetailVO, ExpenseUpsertDTO, RepairDetailVO, RepairStatus } from '../../api/types'
import { expenseDetails, room } from '../../test/fixtures'
import { fail, ok } from '../../test/handlers'
import { renderApp } from '../../test/render'
import { server } from '../../test/server'
import { ExpenseCreatedPage } from './ExpenseCreatedPage'
import { ExpenseFormPage } from './ExpenseFormPage'

function Probe() {
  const { pathname, search } = useLocation()
  return <p data-testid="url">{pathname + search}</p>
}

function Screen() {
  return (
    <Routes>
      <Route path="expenses/new" element={<ExpenseFormPage mode="create" />} />
      <Route path="expenses/:id/edit" element={<ExpenseFormPage mode="edit" />} />
      <Route path="expenses/:id/created" element={<ExpenseCreatedPage />} />
      <Route path="*" element={<Probe />} />
    </Routes>
  )
}
const renderForm = (route = '/rooms/1/expenses/new') => renderApp(<Screen />, { route, path: '/rooms/:roomId/*' })

const electricity = expenseDetails.find((e) => e.id === 1)!
const created: ExpenseDetailVO = { ...electricity, id: 77, code: 'E-202612-005' }

type Posted = { body: ExpenseUpsertDTO; key: string | null }
function spyPost(respond: (n: number) => Response = () => ok(created)) {
  const seen: Posted[] = []
  server.use(
    http.post('*/api/rooms/1/expenses', async ({ request }) => {
      seen.push({ body: (await request.json()) as ExpenseUpsertDTO, key: request.headers.get('Idempotency-Key') })
      return respond(seen.length)
    }),
  )
  return seen
}

async function pick(user: ReturnType<typeof userEvent.setup>, label: RegExp, option: string) {
  screen.getByRole('combobox', { name: label }).focus()
  await user.keyboard('{Enter}')
  await user.click(await screen.findByRole('option', { name: option }))
}

async function fillValid(user: ReturnType<typeof userEvent.setup>, o: { title?: string; amount?: string; date?: string } = {}) {
  await user.type(await screen.findByLabelText(/expense name/i), o.title ?? 'Shared kitchen supplies')
  await user.type(screen.getByLabelText(/total amount/i), o.amount ?? '100.00')
  await pick(user, /category/i, 'Supplies')
  if (o.date) fireEvent.change(screen.getByLabelText(/expense date/i), { target: { value: o.date } })
}
const submit = (user: ReturnType<typeof userEvent.setup>) => user.click(screen.getByRole('button', { name: /request confirmation|submitting/i }))

beforeEach(() => server.use(http.get('*/api/rooms/1/expenses/77', () => ok(created))))
afterEach(() => vi.useRealTimers())

describe('create form', () => {
  it('defaults the payer to me, lists active members only, and checks every active member', async () => {
    const user = userEvent.setup()
    renderForm()
    const payer = await screen.findByRole('combobox', { name: /paid by/i })
    expect(payer).toHaveTextContent('Lin Xiao (me)')
    payer.focus()
    await user.keyboard('{Enter}')
    const options = await screen.findAllByRole('option')
    expect(options.map((o) => o.textContent)).toEqual(['Lin Xiao (me)', 'Zhou Yu', 'Chen Yi', 'Xu Ning'])
    await user.keyboard('{Escape}')
    for (const m of room.members) {
      expect(screen.getByRole('checkbox', { name: m.userId === 1 ? 'Lin Xiao (me)' : m.name })).toBeChecked()
    }
  })

  it('previews the equal split live as the amount is typed', async () => {
    const user = userEvent.setup()
    renderForm()
    await user.type(await screen.findByLabelText(/total amount/i), '100')
    expect(await screen.findAllByText('¥ 25.00')).toHaveLength(4)
    await user.click(screen.getByRole('checkbox', { name: 'Xu Ning' }))
    expect(screen.getByText('¥ 33.34')).toBeInTheDocument()
    expect(screen.getByText('Not included')).toBeInTheDocument()
  })

  it('normalizes the amount on blur', async () => {
    const user = userEvent.setup()
    renderForm()
    const amount = await screen.findByLabelText(/total amount/i)
    await user.type(amount, ' 12.5 ')
    await user.tab()
    expect(amount).toHaveValue('12.50')
  })

  it('rejects a date after today in the room timezone (near midnight) and accepts today', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-09T16:30:00Z')) // Dec 10 00:30 in Shanghai
    const seen = spyPost()
    const user = userEvent.setup()
    renderForm()
    await fillValid(user, { date: '2026-12-11' })
    await submit(user)
    expect(await screen.findByText(/can.t be in the future/i)).toBeInTheDocument()
    expect(seen).toHaveLength(0)
    fireEvent.change(screen.getByLabelText(/expense date/i), { target: { value: '2026-12-10' } })
    await submit(user)
    await waitFor(() => expect(seen).toHaveLength(1))
    expect(seen[0].body.occurredOn).toBe('2026-12-10')
  })

  it('posts the DTO with one Idempotency-Key and navigates to the created page', async () => {
    const seen = spyPost()
    const user = userEvent.setup()
    renderForm()
    await fillValid(user, { date: '2026-12-09' })
    await user.type(screen.getByLabelText(/note/i), 'Dish soap')
    await submit(user)
    expect(await screen.findByRole('heading', { level: 1, name: 'Confirmation requested' })).toBeInTheDocument()
    expect(seen).toHaveLength(1)
    expect(seen[0].key).toMatch(/^[0-9a-f-]{36}$/)
    expect(seen[0].body).toEqual({
      title: 'Shared kitchen supplies',
      amount: '100.00',
      category: 'SUPPLIES',
      payerId: 1,
      occurredOn: '2026-12-09',
      note: 'Dish soap',
      splitMethod: 'EQUAL',
      participants: [{ userId: 1 }, { userId: 2 }, { userId: 3 }, { userId: 4 }],
    })
  })

  it('sends custom amounts for a custom split and keeps submit disabled until they add up', async () => {
    const seen = spyPost()
    const user = userEvent.setup()
    renderForm()
    await fillValid(user, { amount: '100' })
    await user.click(screen.getByRole('button', { name: 'Custom amounts' }))
    await user.click(screen.getByRole('checkbox', { name: 'Xu Ning' }))
    const shares = { 1: '50.00', 2: '30.00', 3: '19.99' } as const
    for (const [id, v] of Object.entries(shares)) {
      const m = room.members.find((x) => x.userId === Number(id))!
      const input = screen.getByLabelText(`Share for ${m.name}`)
      await user.clear(input)
      await user.type(input, v)
    }
    expect(screen.getByRole('alert')).toHaveTextContent('Shares add up to ¥ 99.99, total is ¥ 100.00 (¥ 0.01 short).')
    expect(screen.getByRole('button', { name: 'Request confirmation' })).toBeDisabled()
    const last = screen.getByLabelText('Share for Chen Yi')
    await user.clear(last)
    await user.type(last, '20')
    await user.tab()
    expect(last).toHaveValue('20.00')
    await submit(user)
    await waitFor(() => expect(seen).toHaveLength(1))
    expect(seen[0].body.splitMethod).toBe('CUSTOM')
    expect(seen[0].body.participants).toEqual([
      { userId: 1, amount: '50.00' },
      { userId: 2, amount: '30.00' },
      { userId: 3, amount: '20.00' },
    ])
  })

  it('shows Submitting... while pending and sends one request on a double click', async () => {
    let release: () => void = () => {}
    const gate = new Promise<void>((r) => (release = r))
    const seen: string[] = []
    server.use(
      http.post('*/api/rooms/1/expenses', async ({ request }) => {
        seen.push(request.headers.get('Idempotency-Key')!)
        await gate
        return ok(created)
      }),
    )
    const user = userEvent.setup()
    renderForm()
    await fillValid(user)
    await user.dblClick(screen.getByRole('button', { name: 'Request confirmation' }))
    const button = await screen.findByRole('button', { name: 'Submitting…' })
    expect(button).toBeDisabled()
    release()
    await screen.findByRole('heading', { level: 1, name: 'Confirmation requested' })
    expect(seen).toHaveLength(1)
  })

  it('keeps the same Idempotency-Key after a network error, with the submitFailed card and a safe retry', async () => {
    const seen = spyPost((n) => (n === 1 ? HttpResponse.error() : ok(created)))
    const user = userEvent.setup()
    renderForm()
    await fillValid(user)
    await submit(user)
    expect(await screen.findByRole('heading', { name: 'Submission incomplete' })).toBeInTheDocument()
    expect(screen.getByText("We couldn't confirm it was saved.")).toBeInTheDocument()
    expect(screen.getByText("Trying again is safe and won't create a duplicate.")).toBeInTheDocument()
    expect(screen.getByLabelText(/expense name/i)).toHaveValue('Shared kitchen supplies')
    await user.click(screen.getByRole('button', { name: 'Retry submission' }))
    await screen.findByRole('heading', { level: 1, name: 'Confirmation requested' })
    expect(seen).toHaveLength(2)
    expect(seen[1].key).toBe(seen[0].key)
  })

  it('keeps the key after a 5xx too', async () => {
    const seen = spyPost((n) => (n === 1 ? fail(500, 'INTERNAL', 'boom') : ok(created)))
    const user = userEvent.setup()
    renderForm()
    await fillValid(user)
    await submit(user)
    await screen.findByRole('heading', { name: 'Submission incomplete' })
    await submit(user)
    await waitFor(() => expect(seen).toHaveLength(2))
    expect(seen[1].key).toBe(seen[0].key)
  })

  it('rotates the key after a definitive 4xx, and shows the server message', async () => {
    const seen = spyPost((n) => (n === 1 ? fail(400, 'VALIDATION', 'Title is invalid') : ok(created)))
    const user = userEvent.setup()
    renderForm()
    await fillValid(user)
    await submit(user)
    expect(await screen.findByText('Title is invalid')).toBeInTheDocument()
    await submit(user)
    await waitFor(() => expect(seen).toHaveLength(2))
    expect(seen[1].key).not.toBe(seen[0].key)
  })

  it('explains IDEMPOTENCY_KEY_REUSED with a link to the expenses list', async () => {
    spyPost(() => fail(422, 'IDEMPOTENCY_KEY_REUSED', 'reused'))
    const user = userEvent.setup()
    renderForm()
    await fillValid(user)
    await submit(user)
    expect(await screen.findByText('This expense may already be saved. Check Expenses before trying again.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Go to Expenses' })).toHaveAttribute('href', '/rooms/1/expenses')
  })

  it('moves focus to the first invalid field on a failed submit and ties errors to inputs', async () => {
    const user = userEvent.setup()
    renderForm()
    await screen.findByLabelText(/expense name/i)
    await user.type(screen.getByLabelText(/total amount/i), '0')
    await user.click(screen.getByRole('button', { name: 'Request confirmation' }))
    const title = screen.getByLabelText(/expense name/i)
    await waitFor(() => expect(title).toHaveFocus())
    const describedBy = title.getAttribute('aria-describedby')!
    expect(document.getElementById(describedBy)).toHaveTextContent(/1.40 characters/)
    expect(title).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByLabelText(/total amount/i)).toHaveAttribute('aria-describedby')
  })
})

describe('receipt upload', () => {
  const file = (name: string, type: string, size: number) => {
    const f = new File(['x'], name, { type })
    Object.defineProperty(f, 'size', { value: size })
    return f
  }

  it('rejects a 10.5 MB file on the client with the uploadFailed card and keeps other fields', async () => {
    let uploads = 0
    server.use(http.post('*/api/rooms/1/attachments', () => (uploads++, ok({ id: 1, fileName: 'x', contentType: 'image/jpeg', size: 1 }))))
    const user = userEvent.setup()
    renderForm()
    await fillValid(user)
    await user.upload(screen.getByLabelText('Receipt file'), file('big.jpg', 'image/jpeg', 11_010_048))
    expect(await screen.findByRole('heading', { name: 'Receipt upload failed' })).toBeInTheDocument()
    expect(screen.getByText('File exceeds 10 MB.')).toBeInTheDocument()
    expect(uploads).toBe(0)
    expect(screen.getByLabelText(/expense name/i)).toHaveValue('Shared kitchen supplies')
    expect(screen.getByLabelText(/total amount/i)).toHaveValue('100.00')
  })

  it('rejects other file types on the client', async () => {
    const user = userEvent.setup({ applyAccept: false })
    renderForm()
    await user.upload(await screen.findByLabelText('Receipt file'), file('notes.exe', 'application/x-msdownload', 100))
    expect(await screen.findByText('Only JPG, PNG or PDF files are accepted.')).toBeInTheDocument()
  })

  it('shows a server FILE_TOO_LARGE rejection with the card', async () => {
    server.use(http.post('*/api/rooms/1/attachments', () => fail(400, 'FILE_TOO_LARGE', 'too large')))
    const user = userEvent.setup()
    renderForm()
    await user.upload(await screen.findByLabelText('Receipt file'), file('r.png', 'image/png', 500))
    expect(await screen.findByRole('heading', { name: 'Receipt upload failed' })).toBeInTheDocument()
  })

  it('uploads on select with multipart field "file", disables submit meanwhile, and sends attachmentId', async () => {
    // jsdom's FormData is not undici's, so MSW cannot parse the multipart body; assert the request at the fetch boundary instead.
    const realFetch = globalThis.fetch
    let release: () => void = () => {}
    const gate = new Promise<void>((r) => (release = r))
    let sent: FormDataEntryValue | null = null
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      if (String(input).endsWith('/api/rooms/1/attachments') && init?.method === 'POST') {
        sent = (init.body as FormData).get('file')
        await gate
        return Response.json({ code: 1, msg: null, errorCode: null, data: { id: 55, fileName: 'receipt.jpg', contentType: 'image/jpeg', size: 1_258_291 } })
      }
      return realFetch(input, init)
    })
    const seen = spyPost()
    const user = userEvent.setup()
    renderForm()
    await fillValid(user)
    await user.upload(screen.getByLabelText('Receipt file'), file('receipt.jpg', 'image/jpeg', 1_258_291))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Request confirmation' })).toBeDisabled())
    release()
    expect(await screen.findByText('receipt.jpg')).toBeInTheDocument()
    expect(screen.getByText(/Uploaded · 1\.2 MB/)).toBeInTheDocument()
    expect((sent as unknown as File).name).toBe('receipt.jpg')
    await submit(user)
    await waitFor(() => expect(seen).toHaveLength(1))
    expect(seen[0].body.attachmentId).toBe(55)
    vi.restoreAllMocks()
  })
})

const editable: ExpenseDetailVO = {
  ...electricity,
  id: 1,
  version: 3,
  note: 'Old note',
  attachment: { id: 8, fileName: 'bill.pdf', contentType: 'application/pdf', size: 2048 },
  permissions: { ...electricity.permissions, canEdit: true, canEditAmounts: true },
}
const serveExpense = (e: ExpenseDetailVO) => server.use(http.get('*/api/rooms/1/expenses/1', () => ok(e)))
function spyPut(respond: (n: number) => Response = () => ok(editable)) {
  const seen: (ExpenseUpsertDTO & { version: number })[] = []
  server.use(
    http.put('*/api/rooms/1/expenses/1', async ({ request }) => {
      seen.push((await request.json()) as ExpenseUpsertDTO & { version: number })
      return respond(seen.length)
    }),
  )
  return seen
}

describe('edit form', () => {
  it('prefills from the expense, shows the re-confirm note, and PUTs with version', async () => {
    serveExpense(editable)
    const seen = spyPut()
    const user = userEvent.setup()
    renderForm('/rooms/1/expenses/1/edit')
    expect(await screen.findByLabelText(/expense name/i)).toHaveValue('Electricity')
    expect(screen.getByLabelText(/total amount/i)).toHaveValue('248.60')
    expect(screen.getByRole('combobox', { name: /paid by/i })).toHaveTextContent('Zhou Yu')
    expect(screen.getByLabelText(/note/i)).toHaveValue('Old note')
    expect(screen.getByText('bill.pdf')).toBeInTheDocument()
    expect(screen.getByText('Changing the amount, payer or participants asks everyone to confirm again.')).toBeInTheDocument()
    await user.clear(screen.getByLabelText(/expense name/i))
    await user.type(screen.getByLabelText(/expense name/i), 'Electricity Dec')
    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    await waitFor(() => expect(seen).toHaveLength(1))
    expect(seen[0]).toMatchObject({ title: 'Electricity Dec', amount: '248.60', payerId: 2, version: 3, attachmentId: 8, splitMethod: 'EQUAL' })
    expect(await screen.findByTestId('url')).toHaveTextContent('/rooms/1/expenses/1')
  })

  it('removing the attachment sends attachmentId null', async () => {
    serveExpense(editable)
    const seen = spyPut()
    const user = userEvent.setup()
    renderForm('/rooms/1/expenses/1/edit')
    await screen.findByText('bill.pdf')
    await user.click(screen.getByRole('button', { name: 'Remove' }))
    expect(screen.queryByText('bill.pdf')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    await waitFor(() => expect(seen).toHaveLength(1))
    expect(seen[0].attachmentId).toBeNull()
  })

  it('keeps a left participant checked with a (left) suffix, never offers them as payer, and cannot re-add once unchecked', async () => {
    const withLeaver: ExpenseDetailVO = {
      ...editable,
      shares: [...editable.shares, { ...editable.shares[0], shareId: 99, userId: 9, name: 'Wu Qi' }],
    }
    serveExpense(withLeaver)
    const user = userEvent.setup()
    renderForm('/rooms/1/expenses/1/edit')
    const leaver = await screen.findByRole('checkbox', { name: 'Wu Qi (left)' })
    expect(leaver).toBeChecked()
    screen.getByRole('combobox', { name: /paid by/i }).focus()
    await user.keyboard('{Enter}')
    expect((await screen.findAllByRole('option')).map((o) => o.textContent)).not.toContain('Wu Qi (left)')
    await user.keyboard('{Escape}')
    await user.click(leaver)
    expect(leaver).not.toBeChecked()
    expect(leaver).toBeDisabled()
  })

  it('shows the expenseUpdated card on VERSION_CONFLICT and View latest refetches and resets the form', async () => {
    let current = editable
    server.use(http.get('*/api/rooms/1/expenses/1', () => ok(current)))
    spyPut(() => fail(409, 'VERSION_CONFLICT', 'conflict'))
    const user = userEvent.setup()
    renderForm('/rooms/1/expenses/1/edit')
    await user.type(await screen.findByLabelText(/note/i), ' extra')
    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    expect(await screen.findByRole('heading', { name: 'Expense updated' })).toBeInTheDocument()
    current = { ...editable, version: 4, title: 'Electricity (revised)', note: 'Roommate edit' }
    await user.click(screen.getByRole('button', { name: /view latest/i }))
    await waitFor(() => expect(screen.getByLabelText(/expense name/i)).toHaveValue('Electricity (revised)'))
    expect(screen.getByLabelText(/note/i)).toHaveValue('Roommate edit')
    expect(screen.queryByRole('heading', { name: 'Expense updated' })).not.toBeInTheDocument()
  })

  it('pins the loaded version: a background refetch does not change what is sent', async () => {
    serveExpense(editable)
    const seen = spyPut()
    const user = userEvent.setup()
    const { queryClient } = renderForm('/rooms/1/expenses/1/edit')
    await screen.findByLabelText(/expense name/i)
    serveExpense({ ...editable, version: 9 })
    await queryClient.invalidateQueries({ queryKey: ['room', 1, 'expense', 1] })
    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    await waitFor(() => expect(seen).toHaveLength(1))
    expect(seen[0].version).toBe(3)
  })

  it('shows the locked message on EXPENSE_LOCKED', async () => {
    serveExpense(editable)
    spyPut(() => fail(409, 'EXPENSE_LOCKED', 'locked'))
    const user = userEvent.setup()
    renderForm('/rooms/1/expenses/1/edit')
    await screen.findByLabelText(/expense name/i)
    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    expect(await screen.findByText('This expense has payments. Void it and add a corrected one.')).toBeInTheDocument()
  })

  it('disables amount, payer, split and participants when amounts are locked, but still allows title edits', async () => {
    serveExpense({ ...editable, permissions: { ...editable.permissions, canEditAmounts: false } })
    const seen = spyPut()
    const user = userEvent.setup()
    renderForm('/rooms/1/expenses/1/edit')
    const title = await screen.findByLabelText(/expense name/i)
    expect(screen.getByLabelText(/total amount/i)).toBeDisabled()
    expect(screen.getByRole('combobox', { name: /paid by/i })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Split equally' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Custom amounts' })).toBeDisabled()
    expect(screen.getByRole('checkbox', { name: 'Chen Yi' })).toBeDisabled()
    expect(screen.getByText('This expense has payments. Void it and add a corrected one.')).toBeInTheDocument()
    expect(title).toBeEnabled()
    await user.type(title, ' x')
    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    await waitFor(() => expect(seen).toHaveLength(1))
    expect(seen[0]).toMatchObject({ amount: '248.60', payerId: 2, version: 3 })
    expect(seen[0].participants).toHaveLength(4)
  })

  it('shows a read-only notice with a link to the detail page when the user cannot edit', async () => {
    renderForm('/rooms/1/expenses/1/edit') // fixture expense 1: canEdit false
    expect(await screen.findByText(/can.t be edited/i)).toBeInTheDocument()
    expect(screen.queryByLabelText(/expense name/i)).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: /view expense/i })).toHaveAttribute('href', '/rooms/1/expenses/1')
  })

  it('shows the read-only notice for a void expense', async () => {
    serveExpense({ ...editable, status: 'VOID' })
    renderForm('/rooms/1/expenses/1/edit')
    expect(await screen.findByText(/can.t be edited/i)).toBeInTheDocument()
    expect(screen.queryByLabelText(/expense name/i)).not.toBeInTheDocument()
  })

  it('uses the loadFailed card when the expense cannot be read', async () => {
    server.use(http.get('*/api/rooms/1/expenses/1', () => HttpResponse.error()))
    renderForm('/rooms/1/expenses/1/edit')
    expect(await screen.findByRole('heading', { name: "Couldn't load this page" }, { timeout: 4000 })).toBeInTheDocument()
  })
})

describe('copyFrom', () => {
  it('prefills every field from another expense and still creates with a new key', async () => {
    const source: ExpenseDetailVO = {
      ...editable,
      id: 1,
      splitMethod: 'CUSTOM',
      shares: editable.shares.map((s, i) => ({ ...s, amount: ['100.00', '80.00', '40.00', '28.60'][i] })),
    }
    serveExpense(source)
    const seen = spyPost()
    const user = userEvent.setup()
    renderForm('/rooms/1/expenses/new?copyFrom=1')
    expect(await screen.findByLabelText(/expense name/i)).toHaveValue('Electricity')
    expect(screen.getByLabelText(/total amount/i)).toHaveValue('248.60')
    expect(screen.getByRole('combobox', { name: /category/i })).toHaveTextContent('Utilities')
    expect(screen.getByLabelText('Share for Zhou Yu')).toHaveValue('80.00')
    expect(screen.getByText('bill.pdf')).toBeInTheDocument()
    await submit(user)
    await waitFor(() => expect(seen).toHaveLength(1))
    expect(seen[0].body).toMatchObject({ splitMethod: 'CUSTOM', attachmentId: 8, amount: '248.60', payerId: 2 })
    expect(seen[0].key).toBeTruthy()
  })
})

describe('draft', () => {
  const KEY = 'tongshe.draft.expense.1.1.new'

  it('saves a draft before submitting, survives a 401, restores on remount, and clears on success', async () => {
    const seen = spyPost((n) => (n === 1 ? fail(401, 'UNAUTHORIZED', 'Session expired') : ok(created)))
    const user = userEvent.setup()
    const first = renderForm()
    await fillValid(user, { title: 'Dish soap', amount: '45' })
    await submit(user)
    await waitFor(() => expect(seen).toHaveLength(1))
    const saved = JSON.parse(sessionStorage.getItem(KEY)!)
    expect(saved).toMatchObject({ title: 'Dish soap', amount: '45.00' })
    expect(JSON.stringify(saved)).not.toContain(seen[0].key!)

    first.unmount()
    renderForm()
    expect(await screen.findByText('Restored your unsaved expense.')).toBeInTheDocument()
    expect(screen.getByLabelText(/expense name/i)).toHaveValue('Dish soap')
    expect(screen.getByLabelText(/total amount/i)).toHaveValue('45.00')
    await submit(user)
    await screen.findByRole('heading', { level: 1, name: 'Confirmation requested' })
    expect(sessionStorage.getItem(KEY)).toBeNull()
    expect(seen[1].key).not.toBe(seen[0].key)
  })

  it('Discard clears the stale "trying again is safe" message', async () => {
    spyPost(() => HttpResponse.error())
    const user = userEvent.setup()
    const first = renderForm()
    await fillValid(user)
    await submit(user) // the draft is saved on submit, then the request fails
    await screen.findByRole('heading', { name: 'Submission incomplete' })
    first.unmount() // a reload: the draft is restored, with its Discard button
    renderForm()
    await screen.findByText('Restored your unsaved expense.')
    await submit(user)
    expect(await screen.findByText("Trying again is safe and won't create a duplicate.")).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Discard' }))
    expect(screen.queryByText("Trying again is safe and won't create a duplicate.")).not.toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Submission incomplete' })).not.toBeInTheDocument()
  })

  it('Discard clears the draft and resets the form', async () => {
    sessionStorage.setItem(KEY, JSON.stringify({ title: 'Old draft', amount: '9', category: 'OTHER', payerId: 1, occurredOn: '2026-12-01', note: '', attachment: null, splitMethod: 'EQUAL', participantIds: [1], shares: {} }))
    const user = userEvent.setup()
    renderForm()
    expect(await screen.findByLabelText(/expense name/i)).toHaveValue('Old draft')
    await user.click(screen.getByRole('button', { name: 'Discard' }))
    expect(screen.getByLabelText(/expense name/i)).toHaveValue('')
    expect(sessionStorage.getItem(KEY)).toBeNull()
    expect(screen.queryByText('Restored your unsaved expense.')).not.toBeInTheDocument()
  })
})

describe('created page', () => {
  it('shows the code, title, total, each share and the Figma actions', async () => {
    server.use(http.get('*/api/rooms/1/expenses/77', () => ok(created)))
    renderForm('/rooms/1/expenses/77/created')
    expect(await screen.findByRole('heading', { level: 1, name: 'Confirmation requested' })).toBeInTheDocument()
    expect(screen.getByText('E-202612-005')).toBeInTheDocument()
    expect(screen.getByText('Electricity')).toBeInTheDocument()
    expect(screen.getByText('¥ 248.60')).toBeInTheDocument()
    const shares = screen.getByText('Lin Xiao ¥ 62.15')
    expect(within(shares.parentElement!).getByText('Zhou Yu ¥ 62.15')).toBeInTheDocument()
    expect(screen.getByText('Allocated total ¥ 248.60 matches the expense.')).toBeInTheDocument()
    expect(screen.getByText('Expense recorded. Roommates will see it in their To confirm list.')).toBeInTheDocument()
    expect(screen.getByText('Once everyone confirms, record and verify payments.')).toBeInTheDocument()
    expect(screen.queryByText(/notif/i)).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'View expenses' })).toHaveAttribute('href', '/rooms/1/expenses')
    expect(screen.getByRole('link', { name: 'Back to expenses' })).toHaveAttribute('href', '/rooms/1/expenses')
    expect(screen.getByRole('link', { name: 'View this expense' })).toHaveAttribute('href', '/rooms/1/expenses/77')
    expect(screen.getByRole('link', { name: 'Add another expense' })).toHaveAttribute('href', '/rooms/1/expenses/new')
  })

  it('uses the loadFailed card on a read error', async () => {
    server.use(http.get('*/api/rooms/1/expenses/77', () => fail(404, 'NOT_FOUND', 'Not found')))
    renderForm('/rooms/1/expenses/77/created')
    expect(await screen.findByRole('heading', { name: "Couldn't load this page" })).toBeInTheDocument()
  })
})

describe('create idempotency key persistence (R-34)', () => {
  const IDEM = 'tongshe.idem.expense.1.1.new'

  it('keeps the key across a reload after a NETWORK failure and resubmits the restored draft with it; success clears it', async () => {
    const seen = spyPost((n) => (n === 1 ? HttpResponse.error() : ok(created)))
    const user = userEvent.setup()
    const first = renderForm()
    await fillValid(user, { title: 'Dish soap', amount: '45' })
    await submit(user)
    await screen.findByRole('heading', { name: 'Submission incomplete' })
    expect(sessionStorage.getItem(IDEM)).toBe(seen[0].key)
    first.unmount()
    renderForm()
    expect(await screen.findByText('Restored your unsaved expense.')).toBeInTheDocument()
    await submit(user)
    await screen.findByRole('heading', { level: 1, name: 'Confirmation requested' })
    expect(seen).toHaveLength(2)
    expect(seen[1].key).toBe(seen[0].key)
    expect(sessionStorage.getItem(IDEM)).toBeNull()
  })

  it('clears and rotates the key after a definitive 4xx', async () => {
    const seen = spyPost((n) => (n === 1 ? fail(400, 'VALIDATION', 'bad') : ok(created)))
    const user = userEvent.setup()
    renderForm()
    await fillValid(user)
    await submit(user)
    await screen.findByText('bad')
    expect(sessionStorage.getItem(IDEM)).toBeNull()
    await submit(user)
    await waitFor(() => expect(seen).toHaveLength(2))
    expect(seen[1].key).not.toBe(seen[0].key)
  })

  it('keeps the key when a non-JSON 4xx (read as NETWORK) comes back', async () => {
    const seen = spyPost((n) => (n === 1 ? new HttpResponse('<html>bad gateway</html>', { status: 400 }) : ok(created)))
    const user = userEvent.setup()
    renderForm()
    await fillValid(user)
    await submit(user)
    await screen.findByRole('heading', { name: 'Submission incomplete' })
    await submit(user)
    await waitFor(() => expect(seen).toHaveLength(2))
    expect(seen[1].key).toBe(seen[0].key)
  })

  it('Discard also drops the stored key', async () => {
    const seen = spyPost(() => HttpResponse.error())
    const user = userEvent.setup()
    const first = renderForm()
    await fillValid(user)
    await submit(user)
    await screen.findByRole('heading', { name: 'Submission incomplete' })
    first.unmount()
    renderForm()
    await user.click(await screen.findByRole('button', { name: 'Discard' }))
    expect(sessionStorage.getItem(IDEM)).toBeNull()
    expect(seen).toHaveLength(1)
  })
})

describe('draft scoping and sanitizing (R-34)', () => {
  const draft = { title: 'Old draft', amount: '9', category: 'OTHER', payerId: 1, occurredOn: '2026-12-01', note: '', attachment: null, splitMethod: 'EQUAL', participantIds: [1], shares: {} }

  it('plain create and copyFrom do not share a draft', async () => {
    sessionStorage.setItem('tongshe.draft.expense.1.1.new', JSON.stringify(draft))
    serveExpense(editable)
    renderForm('/rooms/1/expenses/new?copyFrom=1')
    expect(await screen.findByLabelText(/expense name/i)).toHaveValue('Electricity')
    expect(screen.queryByText('Restored your unsaved expense.')).not.toBeInTheDocument()
  })

  it('drafts are scoped per user', async () => {
    sessionStorage.setItem('tongshe.draft.expense.2.1.new', JSON.stringify(draft))
    renderForm()
    expect(await screen.findByLabelText(/expense name/i)).toHaveValue('')
  })

  it('drops participants and a payer who are no longer active; the payer falls back to me', async () => {
    sessionStorage.setItem('tongshe.draft.expense.1.1.new', JSON.stringify({ ...draft, payerId: 42, participantIds: [1, 2, 42] }))
    renderForm()
    expect(await screen.findByLabelText(/expense name/i)).toHaveValue('Old draft')
    expect(screen.getByRole('combobox', { name: /paid by/i })).toHaveTextContent('Lin Xiao (me)')
    expect(screen.getByRole('checkbox', { name: 'Zhou Yu' })).toBeChecked()
    expect(screen.getByRole('checkbox', { name: 'Chen Yi' })).not.toBeChecked()
  })
})

describe('edit drafts are version-safe (R-34)', () => {
  const EDIT_KEY = 'tongshe.draft.expense.1.1.1'
  const draftOf = (baseVersion: number) => ({
    title: 'My edit', amount: '248.60', category: 'UTILITIES', payerId: 2, occurredOn: '2026-12-03', note: 'Old note',
    attachment: editable.attachment, splitMethod: 'EQUAL', participantIds: [1, 2, 3, 4], shares: {}, baseVersion,
  })

  it('a draft restored on the same version saves normally', async () => {
    serveExpense(editable)
    sessionStorage.setItem(EDIT_KEY, JSON.stringify(draftOf(3)))
    const seen = spyPut()
    const user = userEvent.setup()
    renderForm('/rooms/1/expenses/1/edit')
    expect(await screen.findByLabelText(/expense name/i)).toHaveValue('My edit')
    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    await waitFor(() => expect(seen).toHaveLength(1))
    expect(seen[0].version).toBe(3)
    expect(sessionStorage.getItem(EDIT_KEY)).toBeNull()
  })

  it('a draft restored after the server moved on sends the old version and gets the conflict card', async () => {
    serveExpense({ ...editable, version: 4 })
    sessionStorage.setItem(EDIT_KEY, JSON.stringify(draftOf(3)))
    const seen = spyPut(() => fail(409, 'VERSION_CONFLICT', 'conflict'))
    const user = userEvent.setup()
    renderForm('/rooms/1/expenses/1/edit')
    await screen.findByText('Restored your unsaved expense.')
    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    expect(await screen.findByRole('heading', { name: 'Expense updated' })).toBeInTheDocument()
    expect(seen[0].version).toBe(3)
  })

  it('Discard returns to the server values and version', async () => {
    serveExpense({ ...editable, version: 4 })
    sessionStorage.setItem(EDIT_KEY, JSON.stringify(draftOf(3)))
    const seen = spyPut()
    const user = userEvent.setup()
    renderForm('/rooms/1/expenses/1/edit')
    await user.click(await screen.findByRole('button', { name: 'Discard' }))
    expect(screen.getByLabelText(/expense name/i)).toHaveValue('Electricity')
    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    await waitFor(() => expect(seen).toHaveLength(1))
    expect(seen[0].version).toBe(4)
  })

  it('stores baseVersion in the draft when saving', async () => {
    serveExpense(editable)
    spyPut(() => fail(500, 'INTERNAL', 'boom'))
    const user = userEvent.setup()
    renderForm('/rooms/1/expenses/1/edit')
    await screen.findByLabelText(/expense name/i)
    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    await screen.findByRole('heading', { name: 'Submission incomplete' })
    expect(JSON.parse(sessionStorage.getItem(EDIT_KEY)!).baseVersion).toBe(3)
  })
})

describe('members who left (R-15)', () => {
  const withLeftPayer: ExpenseDetailVO = {
    ...editable,
    payer: { id: 9, name: 'Wu Qi' },
    shares: [...editable.shares, { ...editable.shares[0], shareId: 99, userId: 9, name: 'Wu Qi' }],
  }

  it('lets a title-only edit keep a payer who has left', async () => {
    serveExpense(withLeftPayer)
    const seen = spyPut()
    const user = userEvent.setup()
    renderForm('/rooms/1/expenses/1/edit')
    expect(await screen.findByRole('combobox', { name: /paid by/i })).toHaveTextContent('Wu Qi (left)')
    await user.type(screen.getByLabelText(/expense name/i), ' x')
    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    await waitFor(() => expect(seen).toHaveLength(1))
    expect(seen[0]).toMatchObject({ payerId: 9, title: 'Electricity x', amount: '248.60' })
  })

  it('blocks the save with a clear error when the amount changes and the payer has left', async () => {
    serveExpense(withLeftPayer)
    const seen = spyPut()
    const user = userEvent.setup()
    renderForm('/rooms/1/expenses/1/edit')
    const amount = await screen.findByLabelText(/total amount/i)
    await user.clear(amount)
    await user.type(amount, '300')
    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    expect(await screen.findByText('Wu Qi has left the room. Choose an active payer or remove them before changing the amount or split.')).toBeInTheDocument()
    expect(seen).toHaveLength(0)
    expect(screen.getByRole('combobox', { name: /paid by/i })).toHaveFocus()
  })

  it('blocks the save when the amount changes and a left participant is still checked', async () => {
    serveExpense({ ...withLeftPayer, payer: editable.payer })
    const seen = spyPut()
    const user = userEvent.setup()
    renderForm('/rooms/1/expenses/1/edit')
    const amount = await screen.findByLabelText(/total amount/i)
    await user.clear(amount)
    await user.type(amount, '300')
    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    expect(await screen.findByText(/Wu Qi has left the room/)).toBeInTheDocument()
    expect(seen).toHaveLength(0)
    await user.click(screen.getByRole('checkbox', { name: 'Wu Qi (left)' }))
    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    await waitFor(() => expect(seen).toHaveLength(1))
  })
})

describe('date picker', () => {
  it('has a real button that drives a hidden date input capped at today in the room timezone', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-09T16:30:00Z'))
    const user = userEvent.setup()
    renderForm()
    const hidden = (await screen.findByTestId('date-picker')) as HTMLInputElement
    expect(hidden.type).toBe('date')
    expect(hidden.max).toBe('2026-12-10')
    expect(screen.getByRole('button', { name: 'Choose date' })).toBeEnabled()
    await user.click(screen.getByRole('button', { name: 'Choose date' })) // jsdom has no showPicker: falls back without throwing
    fireEvent.change(hidden, { target: { value: '2026-12-05' } })
    expect(screen.getByLabelText(/expense date/i)).toHaveValue('2026-12-05')
  })
})

describe('items', () => {
  const addItem = (user: ReturnType<typeof userEvent.setup>) => user.click(screen.getByRole('button', { name: 'Add an item' }))
  async function fillItem(user: ReturnType<typeof userEvent.setup>, n: number, name: string, amount: string, qty = '') {
    await user.type(screen.getByLabelText(`Item ${n} name`), name)
    if (qty) await user.type(screen.getByLabelText(`Item ${n} quantity`), qty)
    await user.type(screen.getByLabelText(`Item ${n} amount`), amount)
  }

  it('adding an item makes the total read-only and equal to the sum', async () => {
    const user = userEvent.setup()
    renderForm()
    await screen.findByLabelText(/expense name/i)
    expect(screen.getByRole('heading', { name: 'Items (optional)' })).toBeInTheDocument()
    await user.type(screen.getByLabelText(/total amount/i), '5')
    await addItem(user)
    await fillItem(user, 1, 'Soap', '33.33')
    await addItem(user)
    await fillItem(user, 2, 'Paper', '33.34')
    const total = screen.getByLabelText(/total amount/i)
    expect(total).toHaveValue('66.67')
    expect(total).toHaveAttribute('readonly')
  })

  it('removing the last item restores manual total', async () => {
    const user = userEvent.setup()
    renderForm()
    await screen.findByLabelText(/expense name/i)
    await addItem(user)
    await fillItem(user, 1, 'Soap', '9.00')
    expect(screen.getByLabelText(/total amount/i)).toHaveValue('9.00')
    await user.click(screen.getByRole('button', { name: 'Remove item 1' }))
    const total = screen.getByLabelText(/total amount/i)
    expect(total).not.toHaveAttribute('readonly')
    await user.clear(total)
    await user.type(total, '12')
    expect(total).toHaveValue('12')
  })

  it('submits items in the request body', async () => {
    const seen = spyPost()
    const user = userEvent.setup()
    renderForm()
    await user.type(await screen.findByLabelText(/expense name/i), 'Cleaning')
    await pick(user, /category/i, 'Supplies')
    await addItem(user)
    await fillItem(user, 1, 'Soap', '33.33', '2 bottles')
    await addItem(user)
    await fillItem(user, 2, 'Paper', '33.34')
    await submit(user)
    await waitFor(() => expect(seen).toHaveLength(1))
    expect(seen[0].body.amount).toBe('66.67')
    expect(seen[0].body.items).toEqual([{ name: 'Soap', quantity: '2 bottles', amount: '33.33' }, { name: 'Paper', amount: '33.34' }])
  })

  it('?purchase=1 opens the items section with Supplies selected', async () => {
    renderForm('/rooms/1/expenses/new?purchase=1')
    expect(await screen.findByLabelText('Item 1 name')).toBeInTheDocument()
    expect(screen.getByRole('combobox', { name: /category/i })).toHaveTextContent('Supplies')
  })

  it('copyFrom carries items', async () => {
    serveExpense({ ...editable, items: [{ id: 1, name: 'Meter fee', quantity: '1', amount: '248.60' }] })
    renderForm('/rooms/1/expenses/new?copyFrom=1')
    expect(await screen.findByLabelText('Item 1 name')).toHaveValue('Meter fee')
    expect(screen.getByLabelText('Item 1 quantity')).toHaveValue('1')
    expect(screen.getByLabelText('Item 1 amount')).toHaveValue('248.60')
    expect(screen.getByLabelText(/total amount/i)).toHaveValue('248.60')
  })

  it('shows ITEM_SUM_MISMATCH message from the server', async () => {
    const msg = 'Items add up to ¥ 99.99, total is ¥ 100.00 (¥ 0.01 short).'
    spyPost(() => fail(400, 'ITEM_SUM_MISMATCH', msg))
    const user = userEvent.setup()
    renderForm()
    await user.type(await screen.findByLabelText(/expense name/i), 'Cleaning')
    await pick(user, /category/i, 'Supplies')
    await addItem(user)
    await fillItem(user, 1, 'Soap', '10.00')
    await submit(user)
    expect(await screen.findByText(msg)).toBeInTheDocument()
  })

  it('edit of a purchase sends its existing items in the PUT body', async () => {
    serveExpense({ ...editable, items: [{ id: 1, name: 'Meter fee', quantity: '1', amount: '248.60' }] })
    const seen = spyPut()
    const user = userEvent.setup()
    renderForm('/rooms/1/expenses/1/edit')
    await screen.findByLabelText(/expense name/i)
    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    await waitFor(() => expect(seen).toHaveLength(1))
    expect(seen[0].items).toEqual([{ name: 'Meter fee', quantity: '1', amount: '248.60' }])
  })

  it('edit always sends items, [] when none', async () => {
    serveExpense(editable)
    const seen = spyPut()
    const user = userEvent.setup()
    renderForm('/rooms/1/expenses/1/edit')
    await screen.findByLabelText(/expense name/i)
    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    await waitFor(() => expect(seen).toHaveLength(1))
    expect(seen[0].items).toEqual([])
  })
})

describe('repair costs', () => {
  const ticket = (status: RepairStatus = 'DONE'): RepairDetailVO => ({
    id: 7, code: 'R-202612-003', title: 'Leaking balcony tap', location: 'Balcony', description: 'Drips.', status,
    reporter: { id: 2, name: 'Zhou Yu' }, assigneeName: null, assigneePhone: null, createdAt: '2026-12-08T12:14:00Z',
    updatedAt: '2026-12-09T02:32:00Z', closedAt: null, photos: [], updates: [], linkedExpenses: [],
    permissions: {} as RepairDetailVO['permissions'],
  })
  const serveTicket = (status: RepairStatus = 'DONE') => server.use(http.get('*/api/rooms/1/repairs/7', () => ok(ticket(status))))
  const ref = (status: RepairStatus) => ({ id: 7, code: 'R-202612-003', title: 'Leaking balcony tap', status })
  const WITHDRAWN = "The linked repair was withdrawn, so this copy won't be linked."

  it('?repairId prefills title from the ticket, category Repairs, shows Linked repair R-… · title, sends repairId', async () => {
    serveTicket()
    const seen = spyPost()
    const user = userEvent.setup()
    renderForm('/rooms/1/expenses/new?repairId=7')
    expect(await screen.findByLabelText(/expense name/i)).toHaveValue('Leaking balcony tap')
    expect(screen.getByRole('combobox', { name: /category/i })).toHaveTextContent('Repairs')
    expect(screen.getByText(/Linked repair/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'R-202612-003 · Leaking balcony tap' })).toHaveAttribute('href', '/rooms/1/repairs/7')
    await user.type(screen.getByLabelText(/total amount/i), '80')
    await submit(user)
    await waitFor(() => expect(seen).toHaveLength(1))
    expect(seen[0].body).toMatchObject({ title: 'Leaking balcony tap', category: 'REPAIRS', repairId: 7 })
  })

  it('?repairId for a missing ticket shows the form without a link', async () => {
    server.use(http.get('*/api/rooms/1/repairs/7', () => fail(404, 'NOT_FOUND', 'Not found')))
    const seen = spyPost()
    const user = userEvent.setup()
    renderForm('/rooms/1/expenses/new?repairId=7')
    await user.type(await screen.findByLabelText(/expense name/i), 'Tap')
    expect(screen.queryByText(/Linked repair/)).not.toBeInTheDocument()
    await user.type(screen.getByLabelText(/total amount/i), '80')
    await pick(user, /category/i, 'Repairs')
    await submit(user)
    await waitFor(() => expect(seen).toHaveLength(1))
    expect(seen[0].body).not.toHaveProperty('repairId')
  })

  it('?repairId for a withdrawn ticket drops the link and shows the withdrawn line', async () => {
    serveTicket('CANCELLED')
    renderForm('/rooms/1/expenses/new?repairId=7')
    expect(await screen.findByText(WITHDRAWN)).toBeInTheDocument()
    expect(screen.queryByText(/Linked repair/)).not.toBeInTheDocument()
  })

  it('a 500 on the ticket shows the load-failed state and no form; Retry then shows the linked, prefilled form', async () => {
    let n = 0
    server.use(http.get('*/api/rooms/1/repairs/7', () => (++n <= 3 ? fail(500, 'INTERNAL', 'boom') : ok(ticket()))))
    const user = userEvent.setup()
    renderForm('/rooms/1/expenses/new?repairId=7')
    const retry = await screen.findByRole('button', { name: /retry|try again/i }, { timeout: 8000 })
    expect(screen.queryByLabelText(/expense name/i)).not.toBeInTheDocument()
    await user.click(retry)
    expect(await screen.findByLabelText(/expense name/i)).toHaveValue('Leaking balcony tap')
    expect(screen.getByRole('link', { name: 'R-202612-003 · Leaking balcony tap' })).toBeInTheDocument()
  }, 15000)

  it('does not render the form until the ticket resolves', async () => {
    let release!: () => void
    const gate = new Promise<void>((r) => (release = r))
    server.use(http.get('*/api/rooms/1/repairs/7', async () => { await gate; return ok(ticket()) }))
    renderForm('/rooms/1/expenses/new?repairId=7')
    expect(await screen.findByRole('status', { name: /loading expense form/i })).toBeInTheDocument()
    expect(screen.queryByLabelText(/expense name/i)).not.toBeInTheDocument()
    release()
    expect(await screen.findByLabelText(/expense name/i)).toHaveValue('Leaking balcony tap')
  })

  it('shows the server message when the link is rejected', async () => {
    serveTicket()
    spyPost(() => fail(400, 'VALIDATION', "This repair can't be linked"))
    const user = userEvent.setup()
    renderForm('/rooms/1/expenses/new?repairId=7')
    await screen.findByLabelText(/expense name/i)
    await user.type(screen.getByLabelText(/total amount/i), '80')
    await submit(user)
    expect(await screen.findByText("This repair can't be linked")).toBeInTheDocument()
  })

  it('copyFrom a repair cost keeps repairId', async () => {
    serveExpense({ ...editable, repair: ref('DONE') })
    const seen = spyPost()
    const user = userEvent.setup()
    renderForm('/rooms/1/expenses/new?copyFrom=1')
    expect(await screen.findByRole('link', { name: 'R-202612-003 · Leaking balcony tap' })).toBeInTheDocument()
    await submit(user)
    await waitFor(() => expect(seen).toHaveLength(1))
    expect(seen[0].body).toMatchObject({ repairId: 7 })
  })

  it('copyFrom a repair cost whose ticket is CANCELLED drops the link and shows The linked repair was withdrawn, so this copy won\'t be linked.', async () => {
    serveExpense({ ...editable, repair: ref('CANCELLED') })
    const seen = spyPost()
    const user = userEvent.setup()
    renderForm('/rooms/1/expenses/new?copyFrom=1')
    expect(await screen.findByText(WITHDRAWN)).toBeInTheDocument()
    expect(screen.queryByText(/Linked repair/)).not.toBeInTheDocument()
    await submit(user)
    await waitFor(() => expect(seen).toHaveLength(1))
    expect(seen[0].body).not.toHaveProperty('repairId')
  })

  it('edit form shows the linked repair read-only and never sends repairId', async () => {
    serveExpense({ ...editable, repair: ref('DONE') })
    const seen = spyPut()
    const user = userEvent.setup()
    renderForm('/rooms/1/expenses/1/edit')
    expect(await screen.findByRole('link', { name: 'R-202612-003 · Leaking balcony tap' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    await waitFor(() => expect(seen).toHaveLength(1))
    expect(seen[0]).not.toHaveProperty('repairId')
  })
})
