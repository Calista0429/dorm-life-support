import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { Route, Routes, useLocation } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { expenseDetails, payeeView, room } from '../../test/fixtures'
import { ToastProvider } from '../../components/ui/Toast'
import { fail, ok } from '../../test/handlers'
import { renderApp } from '../../test/render'
import { server } from '../../test/server'
import { ExpenseDetailPage } from './ExpenseDetailPage'

function Probe() {
  const { pathname, search } = useLocation()
  return <p data-testid="url">{pathname + search}</p>
}
function Screen() {
  return (
    <ToastProvider>
      <Routes>
        <Route path="expenses/:id" element={<ExpenseDetailPage />} />
        <Route path="*" element={<Probe />} />
      </Routes>
    </ToastProvider>
  )
}
const renderDetail = (id: string | number) => renderApp(<Screen />, { route: `/rooms/1/expenses/${id}`, path: '/rooms/:roomId/*' })

type Seen = { body: unknown; key: string | null }
function spy(path: string, respond?: (n: number) => Response | Promise<Response>) {
  const seen: Seen[] = []
  server.use(
    http.post(`*/api/rooms/1/${path}`, async ({ request }) => {
      let body: unknown = null
      try {
        body = await request.clone().json()
      } catch {
        /* no body */
      }
      seen.push({ body, key: request.headers.get('Idempotency-Key') })
      if (respond) return respond(seen.length)
      return undefined as never // fall through to the default mock
    }),
  )
  return seen
}

afterEach(() => vi.restoreAllMocks())

describe('members who left', () => {
  const without = (...ids: number[]) => server.use(http.get('*/api/rooms/1', () => ok({ ...room, members: room.members.filter((m) => !ids.includes(m.userId)) })))

  it('shows (left) on the payer and a participant who are no longer in the room', async () => {
    without(2, 3)
    renderDetail(1)
    expect(await screen.findByText(/Zhou Yu \(left\) · Paid upfront/)).toBeInTheDocument()
    expect(screen.getByText('Chen Yi (left)')).toBeInTheDocument()
    expect(screen.getByText(/Paid by Zhou Yu \(left\)/)).toBeInTheDocument()
    expect(screen.getByText(/Repaid to Zhou Yu \(left\)/)).toBeInTheDocument()
    expect(screen.getByText('Lin Xiao (me)')).toBeInTheDocument()
    expect(screen.getByText('Xu Ning')).toBeInTheDocument()
  })

  it('shows no (left) for a member who rejoined', async () => {
    renderDetail(1)
    expect(await screen.findByText(/Zhou Yu · Paid upfront/)).toBeInTheDocument()
    expect(screen.getByText('Chen Yi')).toBeInTheDocument()
    expect(screen.queryByText(/\(left\)/)).not.toBeInTheDocument()
  })
})

describe('pending share (Electricity #1)', () => {
  it('shows the confirm and concern actions with my amount, and no Remind', async () => {
    renderDetail(1)
    expect(await screen.findByRole('button', { name: 'Confirm my ¥ 62.15 share' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Raise a concern' })).toBeInTheDocument()
    expect(screen.queryByText(/remind/i)).not.toBeInTheDocument()
    expect(screen.getByText('2/4 confirmed')).toBeInTheDocument()
    expect(screen.getByText('Lin Xiao (me)')).toBeInTheDocument()
    expect(screen.getByText(/Zhou Yu · Paid upfront/)).toBeInTheDocument()
  })

  it('confirms with {version} and shows the confirmed treatment (Figma 16:1048)', async () => {
    const seen = spy('expenses/1/confirm')
    renderDetail(1)
    await userEvent.click(await screen.findByRole('button', { name: 'Confirm my ¥ 62.15 share' }))
    expect(await screen.findByText('Share confirmed. Record your payment after transferring the money.')).toBeInTheDocument()
    expect(seen.map((s) => s.body)).toEqual([{ version: 1 }])
    expect(screen.queryByRole('button', { name: /Confirm my/ })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Record payment' })).toHaveAttribute('href', '/rooms/1/expenses/1/pay')
    expect(screen.getByText('3/4 confirmed')).toBeInTheDocument()
    expect(screen.getByText('Lin Xiao confirmed their share')).toBeInTheDocument()
    expect(screen.getByText('Just now')).toBeInTheDocument()
  })

  it('sends one request on a double click and disables the button while pending', async () => {
    let release: () => void = () => {}
    const gate = new Promise<void>((r) => (release = r))
    const seen = spy('expenses/1/confirm', async () => {
      await gate
      return fail(500, 'INTERNAL', 'boom')
    })
    renderDetail(1)
    const btn = await screen.findByRole('button', { name: 'Confirm my ¥ 62.15 share' })
    await userEvent.dblClick(btn)
    await waitFor(() => expect(seen).toHaveLength(1))
    expect(screen.getByRole('button', { name: /Submitting/ })).toBeDisabled()
    release()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Confirm my ¥ 62.15 share' })).toBeEnabled())
    expect(seen).toHaveLength(1)
  })

  it('shows the Expense updated card on a stale 409 and View latest refetches and hides it', async () => {
    spy('expenses/1/confirm', () => fail(409, 'VERSION_CONFLICT', 'stale'))
    renderDetail(1)
    await userEvent.click(await screen.findByRole('button', { name: 'Confirm my ¥ 62.15 share' }))
    expect(await screen.findByRole('heading', { name: 'Expense updated' })).toBeInTheDocument()
    let gets = 0
    server.use(http.get('*/api/rooms/1/expenses/1', () => (gets++, undefined as never)))
    await userEvent.click(screen.getByRole('button', { name: 'View latest expense' }))
    await waitFor(() => expect(screen.queryByRole('heading', { name: 'Expense updated' })).not.toBeInTheDocument())
    expect(gets).toBeGreaterThan(0)
  })
})

describe('raise a concern', () => {
  it('needs a trimmed 1-200 char reason, counts live, sends {version, reason}, and logs the event', async () => {
    const seen = spy('expenses/1/dispute')
    renderDetail(1)
    const trigger = await screen.findByRole('button', { name: 'Raise a concern' })
    await userEvent.click(trigger)
    const dialog = await screen.findByRole('dialog')
    const submit = within(dialog).getByRole('button', { name: 'Send concern' })
    expect(submit).toBeDisabled()
    const box = within(dialog).getByLabelText('Reason')
    await userEvent.type(box, '   ')
    expect(submit).toBeDisabled()
    await userEvent.clear(box)
    await userEvent.type(box, ' Amount looks too high ')
    expect(within(dialog).getByText('21/200')).toBeInTheDocument()
    await userEvent.click(submit)
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(seen.map((s) => s.body)).toEqual([{ version: 1, reason: 'Amount looks too high' }])
    expect(await screen.findByText('Lin Xiao raised a concern')).toBeInTheDocument()
    expect(screen.getByText('Reason: Amount looks too high')).toBeInTheDocument()
    expect(screen.getByText('Concern raised')).toBeInTheDocument()
  })

  it('moves focus to the page heading when the opener disappears after a successful submit', async () => {
    spy('expenses/1/dispute')
    renderDetail(1)
    await userEvent.click(await screen.findByRole('button', { name: 'Raise a concern' }))
    await userEvent.type(await screen.findByLabelText('Reason'), 'Too high')
    await userEvent.click(screen.getByRole('button', { name: 'Send concern' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    await waitFor(() => expect(screen.getByRole('heading', { level: 1 })).toHaveFocus())
  })

  it('caps at 200 characters', async () => {
    renderDetail(1)
    await userEvent.click(await screen.findByRole('button', { name: 'Raise a concern' }))
    const box = await screen.findByLabelText('Reason')
    await userEvent.click(box)
    await userEvent.paste('x'.repeat(201))
    expect(within(screen.getByRole('dialog')).getByRole('button', { name: 'Send concern' })).toBeDisabled()
    expect(screen.getByText('201/200')).toBeInTheDocument()
  })

  it('Cancel and Esc close without sending; focus returns to the trigger', async () => {
    const seen = spy('expenses/1/dispute')
    renderDetail(1)
    const trigger = await screen.findByRole('button', { name: 'Raise a concern' })
    await userEvent.click(trigger)
    await userEvent.click(await screen.findByRole('button', { name: 'Cancel' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    await userEvent.click(trigger)
    await screen.findByRole('dialog')
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(trigger).toHaveFocus()
    expect(seen).toHaveLength(0)
  })

  it('keeps the dialog open and shows a server VALIDATION error inline', async () => {
    spy('expenses/1/dispute', () => fail(400, 'VALIDATION', 'Reason must be 1-200 characters'))
    renderDetail(1)
    await userEvent.click(await screen.findByRole('button', { name: 'Raise a concern' }))
    await userEvent.type(await screen.findByLabelText('Reason'), 'nope')
    await userEvent.click(screen.getByRole('button', { name: 'Send concern' }))
    expect(await within(screen.getByRole('dialog')).findByRole('alert')).toHaveTextContent('Reason must be 1-200 characters')
  })
})

describe('repaid label', () => {
  it('says how much of what the others owe the payer has been repaid', async () => {
    renderDetail(1)
    expect(await screen.findByText('Repaid to Zhou Yu: ¥ 0.00 of ¥ 186.45')).toBeInTheDocument()
  })
  it('is hidden when nobody owes the payer', async () => {
    const solo = { ...payeeView, shares: payeeView.shares.filter((x) => x.isPayer) }
    server.use(http.get('*/api/rooms/1/expenses/6', () => ok(solo)))
    renderDetail(6)
    await screen.findByText('Cleaning supplies')
    expect(screen.queryByText(/Repaid to/)).not.toBeInTheDocument()
  })
})

describe('confirmed and unpaid (Figma 16:1048 fixture #7)', () => {
  it('shows Record payment linking to /pay, with no confirm button', async () => {
    renderDetail(7)
    expect(await screen.findByRole('link', { name: 'Record payment' })).toHaveAttribute('href', '/rooms/1/expenses/7/pay')
    expect(screen.queryByRole('button', { name: /Confirm my/ })).not.toBeInTheDocument()
    expect(screen.getByText('3/4 confirmed')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Back to expenses' })).toHaveAttribute('href', '/rooms/1/expenses')
  })
})

describe('payee view (#6)', () => {
  it('shows payment method and status on the row, plus Verify received and Reject only on that row', async () => {
    renderDetail(6)
    await screen.findByText('Cleaning supplies')
    expect(screen.getByText(/WeChat transfer \(external\)/)).toBeInTheDocument()
    expect(screen.getByText('Awaiting verification')).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: /Verify received/ })).toHaveLength(1)
    expect(screen.getAllByRole('button', { name: /Reject/ })).toHaveLength(1)
  })

  it('links the payer\'s receipt beside the payment line, and only where one was attached', async () => {
    renderDetail(6)
    await screen.findByText('Cleaning supplies')
    const links = screen.getAllByRole('link', { name: /payment receipt/ })
    expect(links).toHaveLength(1)
    expect(links[0]).toHaveAttribute('href', '/rooms/1/attachments/77')
  })

  it('receipt link names the member', async () => {
    renderDetail(6)
    await screen.findByText('Cleaning supplies')
    const link = screen.getByRole('link', { name: "View Chen Yi's payment receipt" })
    expect(link).toHaveTextContent('View receipt')
  })

  it('verifies with an Idempotency-Key and shows the settled share', async () => {
    const seen = spy('payments/61/verify')
    renderDetail(6)
    await userEvent.click(await screen.findByRole('button', { name: /Verify received/ }))
    expect(await screen.findByText('Settled')).toBeInTheDocument()
    expect(seen).toHaveLength(1)
    expect(seen[0].key).toMatch(/^[0-9a-f-]{36}$/)
    expect(screen.queryByRole('button', { name: /Verify received/ })).not.toBeInTheDocument()
  })

  it('reuses the key on a retry after a network failure, and rotates it after a definitive 4xx', async () => {
    const seen = spy('payments/61/verify', (n) =>
      n === 1 ? HttpResponse.error() : n === 2 ? fail(403, 'FORBIDDEN_ACTION', 'nope') : fail(500, 'INTERNAL', 'x'),
    )
    renderDetail(6)
    const click = async () => userEvent.click(await screen.findByRole('button', { name: /Verify received/ }))
    await click()
    await waitFor(() => expect(seen).toHaveLength(1))
    await waitFor(() => expect(screen.getByRole('button', { name: /Verify received/ })).toBeEnabled())
    await click()
    await waitFor(() => expect(seen).toHaveLength(2))
    expect(seen[1].key).toBe(seen[0].key)
    await waitFor(() => expect(screen.getByRole('button', { name: /Verify received/ })).toBeEnabled())
    await click()
    await waitFor(() => expect(seen).toHaveLength(3))
    expect(seen[2].key).not.toBe(seen[1].key)
  })

  it('toasts "Already handled" and refetches on INVALID_STATE', async () => {
    spy('payments/61/verify', () => fail(409, 'INVALID_STATE', 'done'))
    renderDetail(6)
    const verify = await screen.findByRole('button', { name: /Verify received/ })
    let gets = 0
    server.use(http.get('*/api/rooms/1/expenses/6', () => (gets++, undefined as never)))
    await userEvent.click(verify)
    expect(await screen.findByText('Already handled. Showing the latest.')).toBeInTheDocument()
    await waitFor(() => expect(gets).toBeGreaterThan(0))
  })

  it('surfaces a failed verify even when the payee has no footer actions (not the creator)', async () => {
    const notCreator = { ...payeeView, permissions: { ...payeeView.permissions, canEdit: false, canVoid: false } }
    server.use(http.get('*/api/rooms/1/expenses/6', () => ok(notCreator)))
    spy('payments/61/verify', () => fail(403, 'FORBIDDEN_ACTION', 'Only the payee can verify this payment'))
    renderDetail(6)
    await userEvent.click(await screen.findByRole('button', { name: /Verify received/ }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Only the payee can verify this payment')
  })

  it('Reject needs a reason and sends {reason}', async () => {
    const seen = spy('payments/61/reject')
    renderDetail(6)
    await userEvent.click(await screen.findByRole('button', { name: /Reject/ }))
    const dialog = await screen.findByRole('dialog')
    const submit = within(dialog).getByRole('button', { name: 'Reject payment' })
    expect(submit).toBeDisabled()
    await userEvent.type(within(dialog).getByLabelText('Reason'), 'Not received')
    await userEvent.click(submit)
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(seen.map((s) => s.body)).toEqual([{ reason: 'Not received' }])
    expect(await screen.findByText('Reason: Not received')).toBeInTheDocument()
  })
})

describe('creator view and void', () => {
  it('links Edit to /edit and voids with {reason} only, then shows the banner and Copy as new expense', async () => {
    const seen = spy('expenses/6/void')
    renderDetail(6)
    expect(await screen.findByRole('link', { name: 'Edit' })).toHaveAttribute('href', '/rooms/1/expenses/6/edit')
    await userEvent.click(screen.getByRole('button', { name: 'Void' }))
    const dialog = await screen.findByRole('dialog')
    const submit = within(dialog).getByRole('button', { name: 'Void expense' })
    expect(submit).toBeDisabled()
    await userEvent.type(within(dialog).getByLabelText('Reason'), 'Entered twice')
    await userEvent.click(submit)
    expect(await screen.findByText('This expense was voided: Entered twice. Settle any payments already made directly in WeChat.')).toBeInTheDocument()
    expect(seen.map((s) => s.body)).toEqual([{ reason: 'Entered twice' }])
    expect(screen.getByText('Voided')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Edit' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Void' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Verify received|Reject/ })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Copy as new expense' })).toHaveAttribute('href', '/rooms/1/expenses/new?copyFrom=6')
  })

  it('a loaded voided expense hides every action but Copy as new expense', async () => {
    renderDetail(5)
    expect(await screen.findByText(/This expense was voided: Entered twice\./)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Copy as new expense' })).toHaveAttribute('href', '/rooms/1/expenses/new?copyFrom=5')
    expect(screen.queryByRole('button', { name: /Confirm|concern|Void|Verify|Reject/ })).not.toBeInTheDocument()
  })
})

describe('receipt card', () => {
  it('shows file name, size and a thumbnail from the presigned url', async () => {
    renderDetail(6)
    expect(await screen.findByText('electricity-bill.jpg')).toBeInTheDocument()
    expect(screen.getByText('1.2 MB')).toBeInTheDocument()
    await waitFor(() => expect(screen.getByRole('img', { name: 'Receipt electricity-bill.jpg' })).toHaveAttribute('src', 'https://files.example.test/receipt.jpg?sig=fresh'))
  })

  it('View original receipt links to the in-app viewer', async () => {
    renderDetail(6)
    expect(await screen.findByRole('link', { name: 'View original receipt' })).toHaveAttribute('href', '/rooms/1/attachments/55')
  })

  it('says so when there is no receipt', async () => {
    renderDetail(1)
    expect(await screen.findByText('No receipt attached.')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'View original receipt' })).not.toBeInTheDocument()
  })
})

describe('timeline', () => {
  it('lists events with eventText in the room timezone', async () => {
    renderDetail(6)
    expect(await screen.findByText('Chen Yi recorded a payment')).toBeInTheDocument()
    expect(screen.getByText('Lin Xiao added this expense')).toBeInTheDocument()
    expect(screen.getByText('12/10 09:00')).toBeInTheDocument() // 2026-12-10T01:00Z in Asia/Shanghai
  })
})

describe('states', () => {
  it('shows a calm not-found for 404 with a link back to Expenses', async () => {
    renderDetail(999)
    expect(await screen.findByText("This expense doesn't exist or isn't in this room.")).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Back to expenses' })).toHaveAttribute('href', '/rooms/1/expenses')
  })

  it('treats a malformed id the same way without requesting anything', async () => {
    let requested = false
    server.use(http.get('*/api/rooms/1/expenses/:id', () => ((requested = true), ok(null))))
    renderDetail('12abc')
    expect(await screen.findByText("This expense doesn't exist or isn't in this room.")).toBeInTheDocument()
    expect(requested).toBe(false)
  })

  it('shows loadFailed on a read error with no data', async () => {
    server.use(http.get('*/api/rooms/1/expenses/1', () => fail(500, 'INTERNAL', 'x')))
    renderDetail(1)
    expect(await screen.findByRole('heading', { name: "Couldn't load this page" }, { timeout: 4000 })).toBeInTheDocument()
  })
})

describe('purchase breakdown', () => {
  it('renders Purchase breakdown with Item / Qty / Paid and Total paid when items exist', async () => {
    const withItems = { ...expenseDetails.find((e) => e.id === 1)!, totalAmount: '56.00', items: [
      { id: 1, name: 'Dish soap', quantity: '2 bottles', amount: '36.00' },
      { id: 2, name: 'Trash bags', quantity: null, amount: '20.00' },
    ] }
    server.use(http.get('*/api/rooms/1/expenses/1', () => ok(withItems)))
    renderDetail(1)
    expect(await screen.findByRole('heading', { name: 'Purchase breakdown' })).toBeInTheDocument()
    const table = screen.getByRole('table', { name: 'Purchase breakdown' })
    for (const h of ['Item', 'Qty', 'Paid']) expect(within(table).getByRole('columnheader', { name: h })).toBeInTheDocument()
    expect(within(table).queryByRole('columnheader', { name: 'Unit price' })).not.toBeInTheDocument()
    expect(within(table).getByText('Dish soap')).toBeInTheDocument()
    expect(within(table).getByText('2 bottles')).toBeInTheDocument()
    expect(within(table).getByText('¥ 36.00')).toBeInTheDocument()
    const panel = within(screen.getByRole('region', { name: 'Purchase breakdown' }))
    expect(panel.getByText('Total paid')).toBeInTheDocument()
    expect(panel.getByText('¥ 56.00')).toBeInTheDocument()
  })

  it('no breakdown without items', async () => {
    renderDetail(1)
    await screen.findByText('Member shares')
    expect(screen.queryByText('Purchase breakdown')).not.toBeInTheDocument()
  })
})

describe('linked repair', () => {
  it('shows Linked repair R-… · title linking to the ticket', async () => {
    const base = expenseDetails.find((e) => e.id === 1)!
    server.use(
      http.get('*/api/rooms/1/expenses/1', () =>
        ok({ ...base, repair: { id: 7, code: 'R-202612-003', title: 'Leaking balcony tap', status: 'DONE' } }),
      ),
    )
    renderDetail(1)
    const link = await screen.findByRole('link', { name: 'R-202612-003 · Leaking balcony tap' })
    expect(link).toHaveAttribute('href', '/rooms/1/repairs/7')
    expect(screen.getByText(/Linked repair/)).toBeInTheDocument()
  })

  it('shows no row without a repair', async () => {
    renderDetail(1)
    await screen.findByText('Member shares')
    expect(screen.queryByText(/Linked repair/)).not.toBeInTheDocument()
  })
})
