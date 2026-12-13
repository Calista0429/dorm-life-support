import { fireEvent, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { Route, Routes } from 'react-router'
import { describe, expect, it } from 'vitest'
import { ToastProvider } from '../../components/ui/Toast'
import { ExpenseDetailPage } from '../expenses/ExpenseDetailPage'
import { confirmedByMe } from '../../test/fixtures'
import { fail, ok } from '../../test/handlers'
import { renderApp } from '../../test/render'
import { server } from '../../test/server'
import { PaymentFormPage } from './PaymentFormPage'
import { PaymentSubmittedPage } from './PaymentSubmittedPage'

function Screen() {
  return (
    <ToastProvider>
      <Routes>
        <Route path="expenses/:id/pay" element={<PaymentFormPage />} />
        <Route path="expenses/:id/paid" element={<PaymentSubmittedPage />} />
        <Route path="expenses/:id" element={<ExpenseDetailPage />} />
        <Route path="*" element={<p>elsewhere</p>} />
      </Routes>
    </ToastProvider>
  )
}
const renderAt = (path: string) => renderApp(<Screen />, { route: `/rooms/1/${path}`, path: '/rooms/:roomId/*' })

type Seen = { body: Record<string, unknown>; key: string | null }
/** Records every POST .../payments; `respond` may answer instead of the default mock (return undefined to fall through). */
function spy(respond?: (n: number) => Response | undefined) {
  const seen: Seen[] = []
  server.use(
    http.post('*/api/rooms/1/expenses/:id/payments', async ({ request }) => {
      seen.push({ body: (await request.clone().json()) as Record<string, unknown>, key: request.headers.get('Idempotency-Key') })
      return (respond?.(seen.length) ?? undefined) as never
    }),
  )
  return seen
}

const submit = () => screen.getByRole('button', { name: 'Submit payment record' })
const tick = () => userEvent.click(screen.getByRole('checkbox', { name: 'I have paid and checked the amount and recipient.' }))

describe('record payment form (Figma 16:1312)', () => {
  it('shows my share, the amber notice naming the payee and read-only payee and amount', async () => {
    renderAt('expenses/7/pay')
    expect(await screen.findByRole('heading', { name: 'Record an external payment' })).toBeInTheDocument()
    expect(screen.getByText('December electricity · My share')).toBeInTheDocument()
    expect(screen.getByText('¥ 62.15')).toBeInTheDocument()
    expect(screen.getByText('Pay Zhou Yu externally first, then record it here. Tongshe does not transfer funds.')).toBeInTheDocument()
    expect(screen.getByLabelText('Recipient')).toHaveValue('Zhou Yu · Paid upfront')
    expect(screen.getByLabelText('Recipient')).toHaveAttribute('readonly')
    expect(screen.getByLabelText('Amount paid (CNY)')).toHaveValue('62.15')
    expect(screen.getByLabelText('Amount paid (CNY)')).toHaveAttribute('readonly')
    expect(screen.getByRole('combobox', { name: 'Payment method' })).toHaveTextContent('WeChat transfer (external)')
    expect(screen.getByRole('link', { name: 'Back to expense' })).toHaveAttribute('href', '/rooms/1/expenses/7')
  })

  it('keeps submit disabled until the acknowledgement is ticked', async () => {
    renderAt('expenses/7/pay')
    await screen.findByText('¥ 62.15')
    expect(submit()).toBeDisabled()
    await tick()
    expect(submit()).toBeEnabled()
  })

  it('posts version, paidAt, method and acknowledged with an Idempotency-Key, then shows the submitted page', async () => {
    const seen = spy()
    renderAt('expenses/7/pay')
    await screen.findByText('¥ 62.15')
    await tick()
    await userEvent.click(submit())
    expect(await screen.findByRole('heading', { name: 'Payment record submitted' })).toBeInTheDocument()
    expect(seen).toHaveLength(1)
    expect(seen[0].key).toMatch(/^[0-9a-f-]{36}$/)
    expect(seen[0].body).toMatchObject({ version: 1, method: 'WECHAT', acknowledged: true })
    expect(seen[0].body).not.toHaveProperty('attachmentId')
    const paidAt = Date.parse(seen[0].body.paidAt as string)
    expect(Math.abs(Date.now() - paidAt)).toBeLessThan(5 * 60_000)
    expect(await screen.findByText('¥ 62.15 · Awaiting receipt confirmation')).toBeInTheDocument()
    expect(screen.getByText('Awaiting verification')).toBeInTheDocument()
  })

  it('sends the uploaded proof as attachmentId', async () => {
    const seen = spy()
    renderAt('expenses/7/pay')
    await screen.findByText('¥ 62.15')
    await userEvent.upload(screen.getByLabelText('Receipt file'), new File(['x'], 'shopping-receipt.jpg', { type: 'image/jpeg' }))
    expect(await screen.findByText('shopping-receipt.jpg')).toBeInTheDocument()
    await tick()
    await userEvent.click(submit())
    await screen.findByRole('heading', { name: 'Payment record submitted' })
    expect(seen[0].body).toMatchObject({ attachmentId: 900 })
  })

  it('rejects a payment time in the future inline and sends nothing', async () => {
    const seen = spy()
    renderAt('expenses/7/pay')
    await screen.findByText('¥ 62.15')
    fireEvent.change(screen.getByLabelText('Payment time'), { target: { value: '2099-01-01T10:00' } })
    await tick()
    await userEvent.click(submit())
    expect(await screen.findByText("Payment time can't be in the future.")).toBeInTheDocument()
    expect(seen).toHaveLength(0)
  })

  it('reuses the Idempotency-Key when a retry follows a network failure', async () => {
    const seen = spy((n) => (n === 1 ? HttpResponse.error() : undefined))
    renderAt('expenses/7/pay')
    await screen.findByText('¥ 62.15')
    await tick()
    await userEvent.click(submit())
    expect(await screen.findByRole('alert')).toHaveTextContent('Network error')
    await userEvent.click(submit())
    await screen.findByRole('heading', { name: 'Payment record submitted' })
    expect(seen).toHaveLength(2)
    expect(seen[1].key).toBe(seen[0].key)
  })

  it('rotates the Idempotency-Key after a definitive 4xx', async () => {
    const seen = spy((n) => (n === 1 ? fail(400, 'VALIDATION', 'Check the form') : undefined))
    renderAt('expenses/7/pay')
    await screen.findByText('¥ 62.15')
    await tick()
    await userEvent.click(submit())
    expect(await screen.findByRole('alert')).toHaveTextContent('Check the form')
    await userEvent.click(submit())
    await screen.findByRole('heading', { name: 'Payment record submitted' })
    expect(seen[1].key).not.toBe(seen[0].key)
  })

  it('disables the button while the request is pending and sends one request on a double click', async () => {
    let release: () => void = () => {}
    const gate = new Promise<void>((r) => (release = r))
    let calls = 0
    server.use(
      http.post('*/api/rooms/1/expenses/:id/payments', async () => {
        calls += 1
        await gate
        return fail(500, 'INTERNAL', 'boom')
      }),
    )
    renderAt('expenses/7/pay')
    await screen.findByText('¥ 62.15')
    await tick()
    await userEvent.dblClick(submit())
    const busy = await screen.findByRole('button', { name: 'Submitting…' })
    expect(busy).toBeDisabled()
    expect(busy).toHaveAttribute('aria-busy', 'true')
    release()
    await waitFor(() => expect(submit()).toBeEnabled())
    expect(calls).toBe(1)
  })

  it('shows the cannot-pay message and no form for a share that is not payable', async () => {
    renderAt('expenses/1/pay') // my share is still PENDING confirmation
    expect(await screen.findByText("This share can't be paid right now.")).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Back to expense' })).toHaveAttribute('href', '/rooms/1/expenses/1')
    expect(screen.queryByRole('button', { name: 'Submit payment record' })).not.toBeInTheDocument()
  })

  it('shows the same message after a 409 INVALID_STATE on submit', async () => {
    spy(() => fail(409, 'INVALID_STATE', 'nope'))
    renderAt('expenses/7/pay')
    await screen.findByText('¥ 62.15')
    await tick()
    await userEvent.click(submit())
    expect(await screen.findByText("This share can't be paid right now.")).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Back to expense' })).toHaveAttribute('href', '/rooms/1/expenses/7')
  })

  it('shows the Expense updated card after a 409 VERSION_CONFLICT', async () => {
    spy(() => fail(409, 'VERSION_CONFLICT', 'changed'))
    renderAt('expenses/7/pay')
    await screen.findByText('¥ 62.15')
    await tick()
    await userEvent.click(submit())
    expect(await screen.findByText('Expense updated')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'View latest expense' })).toBeInTheDocument()
  })

  it('shows the not-found copy for a malformed id and for a 404', async () => {
    const { unmount } = renderAt('expenses/abc/pay')
    expect(await screen.findByText("This expense doesn't exist or isn't in this room.")).toBeInTheDocument()
    unmount()
    renderAt('expenses/999/pay')
    expect(await screen.findByText("This expense doesn't exist or isn't in this room.")).toBeInTheDocument()
  })

  it('shows loadFailed when the read fails', async () => {
    server.use(http.get('*/api/rooms/1/expenses/7', () => fail(500, 'INTERNAL', 'x')))
    renderAt('expenses/7/pay')
    expect(await screen.findByText("Couldn't load this page", {}, { timeout: 4000 })).toBeInTheDocument()
  })
})

describe('payment submitted page (Figma 16:1414)', () => {
  it('renders the disabled notifications link with a phase 3 tooltip', async () => {
    spy()
    renderAt('expenses/7/pay')
    await screen.findByText('¥ 62.15')
    await tick()
    await userEvent.click(submit())
    const link = await screen.findByRole('link', { name: 'View notifications' })
    expect(link).toHaveAttribute('aria-disabled', 'true')
    expect(link).toHaveAttribute('tabindex', '0')
    expect(screen.getByText('Waiting for Zhou Yu to verify receipt. This share is not yet settled.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Back to expenses' })).toHaveAttribute('href', '/rooms/1/expenses')
    await userEvent.hover(link)
    expect((await screen.findAllByText('Coming in phase 3')).length).toBeGreaterThan(0)
  })

  it('links the receipt I attached, and shows no link when there is none', async () => {
    const mine = (attachmentId: number | null) =>
      server.use(
        http.get('*/api/rooms/1/expenses/7', () =>
          ok({
            ...confirmedByMe,
            shares: confirmedByMe.shares.map((s) =>
              s.userId === 1
                ? { ...s, paymentStatus: 'PENDING_VERIFY' as const, activePayment: { id: 9, amount: s.amount, payeeName: 'Zhou Yu', paidAt: '2026-12-10T01:00:00Z', method: 'WECHAT' as const, status: 'PENDING_VERIFY' as const, attachmentId } }
                : s,
            ),
          }),
        ),
      )
    mine(88)
    const first = renderAt('expenses/7/paid')
    expect(await screen.findByRole('link', { name: 'View receipt' })).toHaveAttribute('href', '/rooms/1/attachments/88')
    first.unmount()
    mine(null)
    renderAt('expenses/7/paid')
    await screen.findByText('Payment record submitted')
    expect(screen.queryByRole('link', { name: 'View receipt' })).not.toBeInTheDocument()
  })

  it('shows a calm line and a link to the expense when there is no active payment', async () => {
    renderAt('expenses/7/paid')
    expect(await screen.findByText('No payment record found for your share yet.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'View this expense' })).toHaveAttribute('href', '/rooms/1/expenses/7')
  })
})

describe('linked repair line (Figma 16:3282, 16:3384)', () => {
  const repair = { id: 12, code: 'R-202612-003', title: 'Leaking tap' }
  const serve = (withRepair: boolean) =>
    server.use(
      http.get('*/api/rooms/1/expenses/7', () =>
        ok({
          ...confirmedByMe,
          repair: withRepair ? repair : null,
          shares: confirmedByMe.shares.map((s) =>
            s.userId === 1
              ? { ...s, paymentStatus: 'PENDING_VERIFY' as const, activePayment: { id: 9, amount: s.amount, payeeName: 'Zhou Yu', paidAt: '2026-12-10T01:00:00Z', method: 'WECHAT' as const, status: 'PENDING_VERIFY' as const, attachmentId: null } }
              : s,
          ),
          permissions: { ...confirmedByMe.permissions, canPay: true },
        }),
      ),
    )

  it.each(['pay', 'paid'])('shows it on the %s page for a repair cost', async (page) => {
    serve(true)
    renderAt(`expenses/7/${page}`)
    const link = await screen.findByRole('link', { name: 'R-202612-003 · Leaking tap' })
    expect(link).toHaveAttribute('href', '/rooms/1/repairs/12')
    expect(screen.getByText(/Linked repair/)).toBeInTheDocument()
  })

  it.each(['pay', 'paid'])('does not show it on the %s page otherwise', async (page) => {
    serve(false)
    renderAt(`expenses/7/${page}`)
    await screen.findByRole('heading', { level: 1 })
    await screen.findByText(page === 'pay' ? 'December electricity · My share' : 'Payment record submitted')
    expect(screen.queryByText(/Linked repair/)).not.toBeInTheDocument()
  })
})

describe('end to end', () => {
  it('detail -> Record payment -> submit -> submitted', async () => {
    renderAt('expenses/7')
    await userEvent.click(await screen.findByRole('link', { name: 'Record payment' }))
    expect(await screen.findByRole('heading', { name: 'Record an external payment' })).toBeInTheDocument()
    await tick()
    await userEvent.click(submit())
    expect(await screen.findByText('¥ 62.15 · Awaiting receipt confirmation')).toBeInTheDocument()
  })
})
