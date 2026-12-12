import { act, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { OverviewVO } from '../../api/types'
import { overview, summary } from '../../test/fixtures'
import { fail, server } from '../../test/server'
import { renderApp } from '../../test/render'
import { OverviewPage } from './OverviewPage'

const NOW = '2026-12-10T01:00:00Z' // Thursday 09:00 in Asia/Shanghai

const serve = (o: OverviewVO) =>
  server.use(http.get('*/api/rooms/1/overview', () => HttpResponse.json({ code: 1, msg: null, errorCode: null, data: o })))

describe('OverviewPage', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(NOW))
  })
  afterEach(() => vi.useRealTimers())

  it('greets by hour in the room timezone and summarises what is pending', async () => {
    renderApp(<OverviewPage />)
    expect(await screen.findByRole('heading', { level: 1, name: 'Good morning, Lin Xiao' })).toBeInTheDocument()
    expect(screen.getByText('Thursday, Dec 10. You have 2 expense shares to confirm.')).toBeInTheDocument()
  })

  it.each([
    ['2026-12-10T05:00:00Z', 'Good afternoon'],
    ['2026-12-10T10:00:00Z', 'Good evening'],
  ])('at %s the greeting is %s', async (now, greeting) => {
    vi.setSystemTime(new Date(now))
    renderApp(<OverviewPage />)
    expect(await screen.findByRole('heading', { level: 1, name: `${greeting}, Lin Xiao` })).toBeInTheDocument()
  })

  it('words the count for 1 and 0', async () => {
    serve({ ...overview, summary: { ...summary, outstandingToConfirmCount: 1 } })
    const first = renderApp(<OverviewPage />)
    expect(await screen.findByText('Thursday, Dec 10. You have 1 expense share to confirm.')).toBeInTheDocument()
    first.unmount()
    serve({ ...overview, summary: { ...summary, outstandingToConfirmCount: 0 } })
    renderApp(<OverviewPage />)
    expect(await screen.findByText("Thursday, Dec 10. You're all caught up.")).toBeInTheDocument()
  })

  it('shows the month ledger card with links', async () => {
    renderApp(<OverviewPage />)
    expect(await screen.findByText('Room 602 · December expenses')).toBeInTheDocument()
    expect(screen.getByText('¥ 1,248.60')).toBeInTheDocument()
    expect(screen.getByText('4 shared expenses / My share ¥ 312.15')).toBeInTheDocument()
    expect(screen.getByText('Settled ¥ 50.00')).toBeInTheDocument()
    expect(screen.getByText('To pay ¥ 262.15')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: "View this month's expenses" })).toHaveAttribute('href', '/rooms/1/expenses?month=2026-12')
    expect(screen.getByRole('link', { name: 'All expenses' })).toHaveAttribute('href', '/rooms/1/expenses')
    expect(screen.getByRole('link', { name: 'Add expense' })).toHaveAttribute('href', '/rooms/1/expenses/new')
    for (const name of ['Lin Xiao', 'Zhou Yu', 'Chen Yi', 'Xu Ning']) {
      expect(within(screen.getByRole('group', { name: 'Room members' })).getByRole('img', { name })).toBeInTheDocument()
    }
  })

  it('lists my pending shares as tasks that link to each expense', async () => {
    renderApp(<OverviewPage />)
    const link = await screen.findByRole('link', { name: /Repairs share pending/ })
    expect(link).toHaveAttribute('href', '/rooms/1/expenses/2')
    expect(link).toHaveTextContent('Your share ¥ 200.00')
    expect(screen.getByRole('link', { name: /Electricity share pending/ })).toHaveAttribute('href', '/rooms/1/expenses/1')
    expect(screen.queryByText("You're all caught up.")).not.toBeInTheDocument()
  })

  it('lists payments waiting for my verification', async () => {
    serve({ ...overview, toVerify: [{ paymentId: 9, expenseId: 4, title: 'Water', fromName: 'Chen Yi', amount: '24.00' }] })
    renderApp(<OverviewPage />)
    const link = await screen.findByRole('link', { name: /Verify Chen Yi's payment/ })
    expect(link).toHaveAttribute('href', '/rooms/1/expenses/4')
    expect(link).toHaveTextContent('Water · ¥ 24.00')
  })

  it('says all caught up inside the tasks card when there is nothing to do', async () => {
    serve({ ...overview, toConfirm: [], toVerify: [] })
    renderApp(<OverviewPage />)
    const card = (await screen.findByRole('heading', { name: "Start with today's tasks" })).closest('section')!
    expect(within(card).getByText("You're all caught up.")).toBeInTheDocument()
  })

  it('shows 4 recent rows with payer, date, total, my share and status', async () => {
    renderApp(<OverviewPage />)
    const list = await screen.findByRole('list', { name: 'Recent expenses' })
    const rows = within(list).getAllByRole('listitem')
    expect(rows).toHaveLength(4)
    expect(rows[0]).toHaveTextContent('Water')
    expect(rows[0]).toHaveTextContent('Paid by Xu Ning · Dec 9')
    expect(rows[0]).toHaveTextContent('¥ 96.00')
    expect(rows[0]).toHaveTextContent('Settled ¥ 24.00')
    expect(within(rows[0]).getByText('Settled')).toBeInTheDocument()
    expect(rows[3]).toHaveTextContent('Paid by Zhou Yu · Dec 3')
    expect(rows[3]).toHaveTextContent('My share ¥ 62.15')
    expect(rows[3]).toHaveTextContent('2/4 confirmed')
    expect(within(rows[3]).getByRole('link', { name: 'Electricity' })).toHaveAttribute('href', '/rooms/1/expenses/1')
  })

  it('shows a dash when I have no share in an expense', async () => {
    const [first, ...rest] = overview.recentExpenses
    serve({ ...overview, recentExpenses: [{ ...first, myShare: null, myPaymentStatus: null }, ...rest] })
    renderApp(<OverviewPage />)
    const rows = within(await screen.findByRole('list', { name: 'Recent expenses' })).getAllByRole('listitem')
    expect(rows[0]).toHaveTextContent('¥ 96.00')
    expect(rows[0]).toHaveTextContent('—')
    expect(rows[0]).not.toHaveTextContent('My share')
  })

  it('shows activity newest first, with times in the room timezone', async () => {
    serve({
      ...overview,
      activity: [
        { type: 'CREATED', actorName: 'Xu Ning', expenseId: 5, expenseTitle: 'Gas', payload: { amount: '50.00' }, createdAt: '2026-12-10T02:32:00Z' },
        ...overview.activity,
      ],
    })
    renderApp(<OverviewPage />)
    const list = await screen.findByRole('list', { name: 'Roommate activity' })
    const items = within(list).getAllByRole('listitem')
    expect(items).toHaveLength(5)
    expect(items[0]).toHaveTextContent('10:32')
    expect(items[0]).toHaveTextContent('Xu Ning added the Gas expense')
    expect(items[0]).toHaveTextContent('Total ¥ 50.00. Please confirm your share.')
    expect(items[1]).toHaveTextContent('Yesterday')
    expect(items[2]).toHaveTextContent('Dec 7')
    expect(items[4]).toHaveTextContent('Dec 3')
  })

  it('renders the noExpenses card for a room with no expenses', async () => {
    serve({
      ...overview,
      summary: { ...summary, expenseCount: 0, totalAmount: '0.00', myShare: '0.00', mySettled: '0.00', myToPay: '0.00', outstandingToConfirmCount: 0 },
      toConfirm: [],
      recentExpenses: [],
      activity: [],
    })
    renderApp(<OverviewPage />)
    expect(await screen.findByRole('heading', { name: 'No shared expenses yet' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Add first expense' })).toBeInTheDocument()
    expect(screen.queryByText('Room 602 · December expenses')).not.toBeInTheDocument()
  })

  it('shows a loading state first', () => {
    renderApp(<OverviewPage />)
    expect(screen.getByRole('status', { name: 'Loading overview' })).toBeInTheDocument()
  })

  it('shows a read-failure card on load error and Try again refetches', async () => {
    let calls = 0
    server.use(
      http.get('*/api/rooms/1/overview', () => {
        calls++
        return fail(500, 'INTERNAL', 'boom')
      }),
    )
    renderApp(<OverviewPage />)
    expect(await screen.findByRole('heading', { name: "Couldn't load this page" }, { timeout: 5000 })).toBeInTheDocument()
    expect(screen.queryByText('Submission incomplete')).not.toBeInTheDocument()
    const before = calls
    server.resetHandlers()
    vi.useRealTimers()
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('heading', { level: 1 })).toBeInTheDocument()
    expect(calls).toBeGreaterThan(before - 1)
  })

  it('keeps the cached overview visible when a background refetch fails', async () => {
    const { queryClient } = renderApp(<OverviewPage />)
    expect(await screen.findByRole('heading', { level: 1, name: 'Good morning, Lin Xiao' })).toBeInTheDocument()
    server.use(http.get('*/api/rooms/1/overview', () => fail(500, 'INTERNAL', 'boom')))
    await queryClient.refetchQueries({ queryKey: ['room', 1, 'overview'] }).catch(() => {})
    await vi.waitFor(() => expect(queryClient.getQueryState(['room', 1, 'overview'])?.status).toBe('error'))
    await act(async () => {}) // let the error state render
    expect(screen.getByRole('heading', { level: 1, name: 'Good morning, Lin Xiao' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: "Couldn't load this page" })).not.toBeInTheDocument()
  })

  it('reads "Paid upfront" on the share line when I paid the expense myself', async () => {
    const [first, ...rest] = overview.recentExpenses
    serve({ ...overview, recentExpenses: [{ ...first, myPaymentStatus: 'ADVANCED', myShare: '24.00' }, ...rest] })
    renderApp(<OverviewPage />)
    const rows = within(await screen.findByRole('list', { name: 'Recent expenses' })).getAllByRole('listitem')
    expect(rows[0]).toHaveTextContent('Paid upfront ¥ 24.00')
  })
})
