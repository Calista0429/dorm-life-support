import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http } from 'msw'
import { useLocation } from 'react-router'
import { describe, expect, it } from 'vitest'
import type { PurchaseCardVO } from '../../api/types'
import { ok } from '../../test/handlers'
import { renderApp } from '../../test/render'
import { server } from '../../test/server'
import { PurchasesPage } from './PurchasesPage'

const card = (n: number, over: Partial<PurchaseCardVO> = {}): PurchaseCardVO => ({
  expenseId: 40 + n,
  code: `E-202612-0${40 + n}`,
  title: `Cleaning supplies ${n}`,
  payerName: 'Chen Yi',
  occurredOn: '2026-12-06',
  totalAmount: '104.00',
  itemCount: 5,
  items: [
    { name: 'Kitchen towels', quantity: '2', amount: '32.00' },
    { name: 'Laundry detergent', quantity: null, amount: '45.00' },
    { name: 'Trash bags', quantity: '3', amount: '18.00' },
  ],
  settledCount: 2,
  participantCount: 4,
  paymentState: 'PARTIAL',
  ...over,
})

function Where() {
  const { pathname, search } = useLocation()
  return <p data-testid="url">{pathname + search}</p>
}
const renderPage = () =>
  renderApp(
    <>
      <PurchasesPage />
      <Where />
    </>,
    { route: '/rooms/1/purchases' },
  )

function serve(all: PurchaseCardVO[]) {
  server.use(
    http.get('*/api/rooms/1/purchases', ({ request }) => {
      const p = new URL(request.url).searchParams
      const page = Number(p.get('page') ?? 1)
      const size = Number(p.get('pageSize') ?? 10)
      return ok({ total: all.length, records: all.slice((page - 1) * size, page * size) })
    }),
  )
}

describe('PurchasesPage', () => {
  it('lists purchase cards with first three items, item count, total and settle line', async () => {
    serve([card(1), card(2, { paymentState: 'SETTLED', settledCount: 4, itemCount: 3, title: 'Done one' })])
    renderPage()
    const first = (await screen.findByText('Cleaning supplies 1')).closest('article')!
    expect(within(first).getByText('Chen Yi · Dec 6')).toBeInTheDocument()
    expect(within(first).getByText('Kitchen towels × 2')).toBeInTheDocument()
    expect(within(first).getByText('Laundry detergent')).toBeInTheDocument()
    expect(within(first).getByText('¥ 45.00')).toBeInTheDocument()
    expect(within(first).getByText('Trash bags × 3')).toBeInTheDocument()
    expect(within(first).getByText('5 items purchased · Total paid')).toBeInTheDocument()
    expect(within(first).getByText('¥ 104.00')).toBeInTheDocument()
    expect(within(first).getByText('E-202612-041 · 2/4 settled')).toBeInTheDocument()
    const second = screen.getByText('Done one').closest('article')!
    expect(within(second).getByText('3 items purchased · Total paid')).toBeInTheDocument()
    expect(within(second).getByText('E-202612-042 · All settled')).toBeInTheDocument()
  })

  it('card links to the expense detail', async () => {
    serve([card(1), card(2)])
    renderPage()
    expect(await screen.findByRole('link', { name: 'View Cleaning supplies 1 purchase & receipt' })).toHaveAttribute('href', '/rooms/1/expenses/41')
    expect(screen.getByRole('link', { name: 'View Cleaning supplies 2 purchase & receipt' })).toBeInTheDocument()
  })

  it('Record a purchase goes to /expenses/new?purchase=1', async () => {
    serve([card(1)])
    renderPage()
    await screen.findByText('Cleaning supplies 1')
    expect(screen.getByRole('link', { name: 'Record a purchase' })).toHaveAttribute('href', '/rooms/1/expenses/new?purchase=1')
  })

  it('empty state shows No purchases yet with the button', async () => {
    serve([])
    renderPage()
    expect(await screen.findByText('No purchases yet')).toBeInTheDocument()
    const links = screen.getAllByRole('link', { name: 'Record a purchase' })
    expect(links.length).toBeGreaterThan(0)
    expect(links.at(-1)).toHaveAttribute('href', '/rooms/1/expenses/new?purchase=1')
  })

  it('pagination', async () => {
    serve(Array.from({ length: 12 }, (_, i) => card(i + 1)))
    renderPage()
    await screen.findByText('Cleaning supplies 1')
    expect(screen.queryByText('Cleaning supplies 11')).not.toBeInTheDocument()
    expect(screen.getByText('Showing 1–10 of 12')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Previous' })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Next' }))
    expect(await screen.findByText('Cleaning supplies 11')).toBeInTheDocument()
    expect(screen.getByTestId('url')).toHaveTextContent('/rooms/1/purchases?page=2')
    expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled()
    await userEvent.click(screen.getByRole('button', { name: 'Previous' }))
    expect(await screen.findByText('Cleaning supplies 1')).toBeInTheDocument()
  })
})
