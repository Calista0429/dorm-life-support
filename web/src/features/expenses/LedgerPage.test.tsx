import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http } from 'msw'
import { useLocation, useNavigate } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ExpenseListItemVO } from '../../api/types'
import { expenseList, room, summary, summaryWithBacklog } from '../../test/fixtures'
import { fail, ok, queryExpenses } from '../../test/handlers'
import { renderApp } from '../../test/render'
import { server } from '../../test/server'
import { LedgerPage } from './LedgerPage'

function Probe() {
  const { pathname, search } = useLocation()
  const navigate = useNavigate()
  return (
    <>
      <p data-testid="url">{pathname + search}</p>
      <button onClick={() => void navigate(-1)}>history back</button>
    </>
  )
}

function Screen() {
  // Stand-in for the router: the new-expense page is not part of this task.
  return useLocation().pathname.endsWith('/new') ? <Probe /> : (
    <>
      <LedgerPage />
      <Probe />
    </>
  )
}

const renderLedger = (route = '/rooms/1/expenses') => renderApp(<Screen />, { route, path: '/rooms/:roomId/*' })

/** Records every list request and serves `all` through the server-side semantics. */
function spyList(all: ExpenseListItemVO[] = expenseList) {
  const seen: URL[] = []
  server.use(
    http.get('*/api/rooms/1/expenses', ({ request }) => {
      const url = new URL(request.url)
      if (url.searchParams.get('pageSize') !== '1') seen.push(url) // the room-wide empty probe is not a ledger request
      return ok(queryExpenses(all, url))
    }),
  )
  return seen
}
const spySummary = () => {
  const seen: URL[] = []
  server.use(
    http.get('*/api/rooms/1/expenses/summary', ({ request }) => {
      seen.push(new URL(request.url))
      return ok(summary)
    }),
  )
  return seen
}

const many = (n: number): ExpenseListItemVO[] =>
  Array.from({ length: n }, (_, i) => ({ ...expenseList[0], id: 100 + i, code: `E-202612-${100 + i}`, title: `Expense ${i + 1}` }))

const url = () => screen.getByTestId('url').textContent

// jsdom lacks these; Radix Select needs them to open its listbox.
Element.prototype.scrollIntoView ??= () => {}
Element.prototype.hasPointerCapture ??= () => false
Element.prototype.releasePointerCapture ??= () => {}

describe('LedgerPage', () => {
  afterEach(() => vi.useRealTimers())

  it('shows the three stat cards from the month summary', async () => {
    const seen = spySummary()
    renderLedger()
    // First test in the file pays the cold start (room + summary round trips); under a loaded full run that exceeds findBy's 1s default.
    expect(await screen.findByText('¥ 1,248.60', undefined, { timeout: 5000 })).toBeInTheDocument()
    expect(screen.getByText('4 expenses · ¥ 312.15 per person')).toBeInTheDocument()
    expect(screen.getByText('2 items')).toBeInTheDocument()
    expect(screen.getByText('¥ 262.15')).toBeInTheDocument()
    expect(seen[0].searchParams.get('month')).toBe('2026-12')
  })

  it('outstanding card shows the all-time to-pay and awaiting verification, whatever the month', async () => {
    server.use(
      http.get('*/api/rooms/1/expenses/summary', ({ request }) => {
        const month = new URL(request.url).searchParams.get('month')
        return ok(month === summaryWithBacklog.month ? summaryWithBacklog : { ...summaryWithBacklog, month, myToPay: '0.00', myShare: '0.00', totalAmount: '0.00', expenseCount: 0, perPerson: '0.00' })
      }),
    )
    const { unmount } = renderLedger()
    expect(await screen.findByText('¥ 262.15')).toBeInTheDocument()
    expect(screen.getByText('Awaiting verification ¥ 40.00')).toBeInTheDocument()
    expect(screen.queryByText('¥ 10.00')).not.toBeInTheDocument()
    unmount()
    renderLedger('/rooms/1/expenses?month=2026-11')
    expect(await screen.findByText('Shared spending in November 2026')).toBeInTheDocument()
    expect(await screen.findByText('¥ 262.15')).toBeInTheDocument()
    expect(screen.getByText('Awaiting verification ¥ 40.00')).toBeInTheDocument()
  })

  it('renders each row with code, recorder, category, amounts, badges and a View link', async () => {
    renderLedger()
    const water = await screen.findByRole('row', { name: /Water/ })
    expect(within(water).getByText('E-202612-004 · Xu Ning')).toBeInTheDocument()
    expect(within(water).getByText('Utilities')).toBeInTheDocument()
    expect(within(water).getByText('¥ 96.00')).toBeInTheDocument()
    expect(within(water).getByText('¥ 24.00')).toBeInTheDocument()
    expect(within(water).getByText('All confirmed')).toBeInTheDocument()
    expect(within(water).getByText('Settled')).toBeInTheDocument()
    expect(within(water).getByRole('link', { name: 'View Water' })).toHaveAttribute('href', '/rooms/1/expenses/4')
    const power = screen.getByRole('row', { name: /Electricity/ })
    expect(within(power).getByText('2/4 confirmed')).toBeInTheDocument()
    expect(within(power).getByText('Unpaid')).toBeInTheDocument()
  })

  it('shows a dash when I have no share', async () => {
    spyList([{ ...expenseList[0], myShare: null, myConfirmStatus: null, myPaymentStatus: null }])
    renderLedger()
    const row = await screen.findByRole('row', { name: /Water/ })
    expect(within(row).getAllByText('—').length).toBeGreaterThanOrEqual(1)
  })

  it('has no Export button and an Add expense link', async () => {
    renderLedger()
    await screen.findByRole('row', { name: /Water/ })
    expect(screen.queryByRole('button', { name: /export/i })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /export/i })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Add expense' })).toHaveAttribute('href', '/rooms/1/expenses/new')
  })

  it('To confirm sends tab=toConfirm without month and disables month and voided; Unsettled sends tab=unsettled', async () => {
    const seen = spyList()
    const user = userEvent.setup()
    renderLedger()
    await screen.findByRole('row', { name: /Water/ })
    expect(seen[0].searchParams.get('tab')).toBe('all')
    expect(seen[0].searchParams.get('month')).toBe('2026-12')
    expect(screen.getByRole('combobox', { name: 'Month' })).toBeEnabled()

    await user.click(screen.getByRole('tab', { name: 'To confirm · 2' }))
    await waitFor(() => expect(seen.at(-1)!.searchParams.get('tab')).toBe('toConfirm'))
    expect(seen.at(-1)!.searchParams.has('month')).toBe(false)
    expect(seen.at(-1)!.searchParams.has('includeVoid')).toBe(false)
    expect(screen.getByRole('combobox', { name: 'Month' })).toBeDisabled()
    expect(screen.getByRole('checkbox', { name: 'Show voided' })).toBeDisabled()
    expect(url()).toBe('/rooms/1/expenses?tab=toConfirm')

    await user.click(screen.getByRole('tab', { name: 'Unsettled' }))
    await waitFor(() => expect(seen.at(-1)!.searchParams.get('tab')).toBe('unsettled'))
  })

  it('debounces the search by 300 ms, trims it, and writes q to the URL', async () => {
    const seen = spyList()
    const user = userEvent.setup()
    renderLedger()
    await screen.findByRole('row', { name: /Water/ })
    const before = seen.length
    await user.type(screen.getByRole('searchbox', { name: 'Search expenses' }), ' water ')
    expect(seen.length).toBe(before)
    await waitFor(() => expect(seen.at(-1)!.searchParams.get('q')).toBe('water'))
    expect(url()).toBe('/rooms/1/expenses?q=water')
    expect(await screen.findAllByRole('row')).toHaveLength(2) // header + Water
  })

  it('shows the URL value in the search box when the URL changes externally', async () => {
    const user = userEvent.setup()
    renderLedger('/rooms/1/expenses?q=water')
    const box = await screen.findByRole('searchbox', { name: 'Search expenses' })
    expect(box).toHaveValue('water')
    await user.clear(box)
    await waitFor(() => expect(url()).toBe('/rooms/1/expenses'))
    await user.click(screen.getByRole('button', { name: 'history back' }))
    await waitFor(() => expect(box).toHaveValue('water'))
  })

  it('Show voided sends includeVoid=true and voided rows carry a Voided badge', async () => {
    const seen = spyList([...expenseList, { ...expenseList[0], id: 9, code: 'E-202612-009', title: 'Old kettle', status: 'VOID' }])
    const user = userEvent.setup()
    renderLedger()
    await screen.findByRole('row', { name: /Water/ })
    expect(screen.queryByText('Voided')).not.toBeInTheDocument()
    await user.click(screen.getByRole('checkbox', { name: 'Show voided' }))
    await waitFor(() => expect(seen.at(-1)!.searchParams.get('includeVoid')).toBe('true'))
    expect(url()).toBe('/rooms/1/expenses?includeVoid=true')
    const row = await screen.findByRole('row', { name: /Old kettle/ })
    expect(within(row).getByText('Voided')).toBeInTheDocument()
  })

  it('paginates: Next sends page=2, shows the range, and is disabled on the last page', async () => {
    const seen = spyList(many(25))
    const user = userEvent.setup()
    renderLedger()
    expect(await screen.findByText('Showing 1–10 of 25')).toBeInTheDocument()
    expect(seen[0].searchParams.get('pageSize')).toBe('10')
    expect(screen.queryByRole('button', { name: 'Previous' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Next' }))
    await waitFor(() => expect(seen.at(-1)!.searchParams.get('page')).toBe('2'))
    expect(await screen.findByText('Showing 11–20 of 25')).toBeInTheDocument()
    expect(url()).toBe('/rooms/1/expenses?page=2')
    await user.click(screen.getByRole('button', { name: 'Next' }))
    expect(await screen.findByText('Showing 21–25 of 25')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled()
    await user.click(screen.getByRole('button', { name: 'Previous' }))
    expect(await screen.findByText('Showing 11–20 of 25')).toBeInTheDocument()
  })

  it('changing a filter resets the page, and back restores the previous state', async () => {
    spyList(many(25))
    const user = userEvent.setup()
    renderLedger('/rooms/1/expenses?page=2')
    await screen.findByText('Showing 11–20 of 25')
    await user.click(screen.getByRole('tab', { name: 'Unsettled' }))
    await waitFor(() => expect(url()).toBe('/rooms/1/expenses?tab=unsettled'))
    await user.click(screen.getByRole('button', { name: 'history back' }))
    expect(await screen.findByText('Showing 11–20 of 25')).toBeInTheDocument()
    expect(url()).toBe('/rooms/1/expenses?page=2')
  })

  it('defaults to the current month in the room timezone, not the browser one', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-11-30T16:30:00Z')) // 2026-12-01 00:30 in Asia/Shanghai
    const seen = spyList()
    spySummary()
    renderLedger()
    expect(await screen.findByRole('combobox', { name: 'Month' })).toHaveTextContent('December 2026')
    await waitFor(() => expect(seen.length).toBeGreaterThan(0))
    expect(seen[0].searchParams.get('month')).toBe('2026-12')
    expect(url()).toBe('/rooms/1/expenses')
  })

  it('shows an out-of-range month from the URL as selected and sends it', async () => {
    const seen = spyList()
    renderLedger('/rooms/1/expenses?month=2019-03')
    expect(await screen.findByRole('combobox', { name: 'Month' })).toHaveTextContent('March 2019')
    await waitFor(() => expect(seen[0].searchParams.get('month')).toBe('2019-03'))
  })

  it('offers the 24 months ending at the current month, newest first', async () => {
    const user = userEvent.setup()
    renderLedger()
    const trigger = await screen.findByRole('combobox', { name: 'Month' })
    trigger.focus()
    await user.keyboard('{Enter}')
    const options = await screen.findAllByRole('option')
    expect(options).toHaveLength(24)
    expect(options[0]).toHaveTextContent('December 2026')
    expect(options[23]).toHaveTextContent('January 2025')
  })

  it('shows the no-expenses card in the table area of an empty room, keeping header, stats and tabs', async () => {
    spyList([])
    server.use(http.get('*/api/rooms/1/expenses/summary', () => ok({ ...summary, expenseCount: 0, totalAmount: '0.00' })))
    const user = userEvent.setup()
    renderLedger()
    expect(await screen.findByRole('heading', { name: 'No shared expenses yet' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1, name: 'Expenses' })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'All expenses' })).toBeInTheDocument()
    expect(screen.getByRole('combobox', { name: 'Month' })).toBeInTheDocument()
    expect(screen.getByText('To confirm')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Add first expense' }))
    expect(url()).toBe('/rooms/1/expenses/new')
  })

  it('keeps the ledger when only an earlier month has expenses, and To confirm lists the pending one', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-05T02:00:00Z'))
    const november: ExpenseListItemVO = { ...expenseList[0], id: 50, code: 'E-202611-001', title: 'November power', occurredOn: '2026-11-20', myConfirmStatus: 'PENDING' }
    spyList([november])
    server.use(http.get('*/api/rooms/1/expenses/summary', () => ok({ ...summary, expenseCount: 0, totalAmount: '0.00' })))
    const user = userEvent.setup()
    renderLedger()
    expect(await screen.findByText('Nothing here for this month.')).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'No shared expenses yet' })).not.toBeInTheDocument()
    expect(screen.getByRole('combobox', { name: 'Month' })).toBeInTheDocument()
    await user.click(screen.getByRole('tab', { name: 'To confirm · 2' }))
    expect(await screen.findByRole('row', { name: /November power/ })).toBeInTheDocument()
  })

  it.each(['Infinity', '1e21', '-3', 'abc', '0'])('treats ?page=%s as page 1', async (bad) => {
    const seen = spyList()
    renderLedger(`/rooms/1/expenses?page=${bad}`)
    await screen.findByRole('row', { name: /Water/ })
    expect(seen[0].searchParams.get('page')).toBe('1')
  })

  it('shows a quiet line for an empty search, with a Clear search button', async () => {
    const user = userEvent.setup()
    renderLedger('/rooms/1/expenses?q=zzz')
    expect(await screen.findByText('No expenses match “zzz”.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Clear search' }))
    expect(await screen.findByRole('row', { name: /Water/ })).toBeInTheDocument()
    expect(url()).toBe('/rooms/1/expenses')
  })

  it.each([
    ['toConfirm', 'Nothing to confirm.'],
    ['unsettled', 'Everything is settled.'],
  ])('shows the %s empty line', async (tab, text) => {
    spyList([expenseList[0]]) // a settled, confirmed expense: the room is not empty, the tab is
    renderLedger(`/rooms/1/expenses?tab=${tab}`)
    expect(await screen.findByText(text)).toBeInTheDocument()
  })

  it('shows the load-failed card only when there is no data, and retries', async () => {
    let fails = true
    server.use(http.get('*/api/rooms/1/expenses', ({ request }) => (fails ? fail(500, 'INTERNAL', 'boom') : ok(queryExpenses(expenseList, new URL(request.url))))))
    const user = userEvent.setup()
    renderLedger()
    expect(await screen.findByRole('heading', { name: "Couldn't load this page" }, { timeout: 5000 })).toBeInTheDocument()
    fails = false
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('row', { name: /Water/ })).toBeInTheDocument()
  })
})

describe('members who left', () => {
  it('marks a payer who is no longer in the room with (left), and not one who is', async () => {
    server.use(http.get('*/api/rooms/1', () => ok({ ...room, members: room.members.filter((m) => m.userId !== 2) })))
    renderLedger()
    expect(await screen.findByText('E-202612-001 · Zhou Yu (left)')).toBeInTheDocument()
    expect(screen.getByText('E-202612-003 · Chen Yi')).toBeInTheDocument()
  })

  it('shows no (left) once the payer is back in the room', async () => {
    renderLedger()
    expect(await screen.findByText('E-202612-001 · Zhou Yu')).toBeInTheDocument()
    expect(screen.queryByText(/\(left\)/)).not.toBeInTheDocument()
  })
})
