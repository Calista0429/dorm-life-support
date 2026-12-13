import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http } from 'msw'
import { Route, Routes } from 'react-router'
import { describe, expect, it } from 'vitest'
import { fail, ok } from '../../test/handlers'
import { renderApp } from '../../test/render'
import { server } from '../../test/server'
import { ReceiptPage } from './ReceiptPage'

const renderAt = (id: string) =>
  renderApp(
    <Routes>
      <Route path="attachments/:attachmentId" element={<ReceiptPage />} />
      <Route path="expenses" element={<p>ledger page</p>} />
    </Routes>,
    { route: `/rooms/1/attachments/${id}`, path: '/rooms/:roomId/*' },
  )

const renderFromRepair = () =>
  renderApp(
    <Routes>
      <Route path="attachments/:attachmentId" element={<ReceiptPage />} />
      <Route path="repairs/:id" element={<p>ticket page</p>} />
      <Route path="expenses" element={<p>ledger page</p>} />
    </Routes>,
    { route: { pathname: '/rooms/1/attachments/55', state: { from: 'repair', repairId: 7 } }, path: '/rooms/:roomId/*' },
  )

const link = (over: Record<string, unknown> = {}, counter?: { n: number }) =>
  http.get('*/api/rooms/1/attachments/:id', () => {
    if (counter) counter.n += 1
    return ok({ id: 55, fileName: 'electricity-bill.jpg', contentType: 'image/jpeg', size: 1_258_291, url: `https://files.example.test/r.jpg?sig=${counter?.n ?? 0}`, expiresAt: new Date(Date.now() + 600_000).toISOString(), ...over })
  })

describe('receipt viewer (Figma 16:3062)', () => {
  it('renders an image with the presigned url and a download link', async () => {
    renderAt('55')
    expect(await screen.findByRole('heading', { name: 'Receipt' })).toBeInTheDocument()
    const img = await screen.findByRole('img', { name: 'electricity-bill.jpg' })
    expect(img).toHaveAttribute('src', 'https://files.example.test/receipt.jpg?sig=fresh')
    const dl = screen.getByRole('link', { name: /Download/ })
    expect(dl).toHaveAttribute('href', 'https://files.example.test/receipt.jpg?sig=fresh')
    expect(dl).toHaveAttribute('download', 'electricity-bill.jpg')
    expect(dl).toHaveAttribute('rel', 'noopener')
    expect(screen.getByText('Room membership is required. Download links expire shortly.')).toBeInTheDocument()
  })

  it('renders a PDF in an iframe', async () => {
    server.use(link({ fileName: 'bill.pdf', contentType: 'application/pdf', url: 'https://files.example.test/bill.pdf?sig=1' }))
    renderAt('56')
    const frame = await screen.findByTitle('bill.pdf')
    expect(frame.tagName).toBe('IFRAME')
    expect(frame).toHaveAttribute('src', 'https://files.example.test/bill.pdf?sig=1')
    expect(screen.queryByRole('img', { name: 'bill.pdf' })).not.toBeInTheDocument()
  })

  it('fetches a fresh link on every mount, never reusing a cached one', async () => {
    const counter = { n: 0 }
    server.use(link({}, counter))
    const first = renderAt('55')
    await screen.findByRole('img', { name: 'electricity-bill.jpg' })
    first.unmount()
    renderAt('55')
    await waitFor(() => expect(counter.n).toBe(2))
    expect(await screen.findByRole('img', { name: 'electricity-bill.jpg' })).toHaveAttribute('src', 'https://files.example.test/r.jpg?sig=2')
  })

  it('refetches shortly before the url expires', async () => {
    const counter = { n: 0 }
    server.use(link({ expiresAt: new Date(Date.now() + 61_500).toISOString() }, counter))
    renderAt('55')
    await screen.findByRole('img', { name: 'electricity-bill.jpg' })
    await waitFor(() => expect(counter.n).toBeGreaterThanOrEqual(2), { timeout: 4000 })
  })

  it('shows the not-found copy for 404 and for a malformed id', async () => {
    server.use(http.get('*/api/rooms/1/attachments/:id', () => fail(404, 'NOT_FOUND', 'x')))
    const { unmount } = renderAt('999')
    expect(await screen.findByText("This receipt doesn't exist or isn't in this room.")).toBeInTheDocument()
    unmount()
    renderAt('abc')
    expect(await screen.findByText("This receipt doesn't exist or isn't in this room.")).toBeInTheDocument()
  })

  it('shows loadFailed on a read error', async () => {
    server.use(http.get('*/api/rooms/1/attachments/:id', () => fail(500, 'INTERNAL', 'x')))
    renderAt('55')
    expect(await screen.findByText("Couldn't load this page", {}, { timeout: 4000 })).toBeInTheDocument()
  })

  it('opened from a repair photo it says Photo and Back to ticket', async () => {
    renderFromRepair()
    expect(await screen.findByRole('heading', { name: 'Photo' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Receipt' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Back to expenses' })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('link', { name: 'Back to ticket' }))
    expect(await screen.findByText('ticket page')).toBeInTheDocument()
  })

  it('a receipt link keeps the Receipt and Back to expenses wording', async () => {
    renderAt('55')
    expect(await screen.findByRole('heading', { name: 'Receipt' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Back to ticket' })).not.toBeInTheDocument()
  })

  it('Back goes to the expenses list when there is no history', async () => {
    renderAt('55')
    await userEvent.click(await screen.findByRole('link', { name: 'Back to expenses' }))
    expect(await screen.findByText('ledger page')).toBeInTheDocument()
  })
})
