import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http } from 'msw'
import { useLocation } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '../../api/client'
import { syncStatus } from '../../lib/syncStatus'
import type { RepairBoardVO, RepairCardVO } from '../../api/types'
import { ok } from '../../test/handlers'
import { renderApp } from '../../test/render'
import { server } from '../../test/server'
import { RepairBoardPage } from './RepairBoardPage'

const card = (id: number, status: RepairCardVO['status'], over: Partial<RepairCardVO> = {}): RepairCardVO => ({
  id,
  code: `R-202612-00${id}`,
  title: `Ticket ${id}`,
  location: 'Balcony',
  status,
  reporterName: 'Zhou Yu',
  assigneeName: null,
  createdAt: '2026-12-09T01:00:00Z',
  updatedAt: '2026-12-09T02:32:00Z',
  closedAt: null,
  hasLinkedCost: false,
  ...over,
})

const board: RepairBoardVO = {
  open: [card(1, 'SUBMITTED', { title: 'Desk lamp not working' }), card(2, 'ACCEPTED', { title: 'Leaking balcony tap' }), card(3, 'IN_PROGRESS', { title: 'Door lock sticks' }), card(4, 'REVIEW', { title: 'AC filter cleaning' })],
  done: [card(5, 'DONE', { title: 'Shared lighting replacement', closedAt: '2026-12-08T03:00:00Z', hasLinkedCost: true }), card(6, 'DONE', { title: 'Window latch', closedAt: '2026-12-07T03:00:00Z' })],
  latestNote: { repairId: 2, repairTitle: 'Leaking balcony tap', actorName: 'Wang', note: 'Valve replaced. Testing for leaks.', createdAt: '2026-12-09T02:32:00Z' },
}

function Where() {
  return <p data-testid="url">{useLocation().pathname}</p>
}
function renderBoard(data: RepairBoardVO = board) {
  server.use(http.get('*/api/rooms/1/repairs', () => ok(data)))
  return renderApp(
    <>
      <RepairBoardPage />
      <Where />
    </>,
    { route: '/rooms/1/repairs' },
  )
}
const column = async (name: string) => within(await screen.findByRole('region', { name: new RegExp(`^${name}`) }))

describe('RepairBoardPage', () => {
  it('four columns with counts', async () => {
    renderBoard()
    for (const [name, count] of [['Submitted', '1'], ['In progress', '2'], ['Review due', '1'], ['Completed', '2']]) {
      const col = await column(name)
      expect(col.getByRole('heading', { name })).toBeInTheDocument()
      expect(col.getByLabelText('Tickets')).toHaveTextContent(count)
    }
  })

  it('ACCEPTED and IN_PROGRESS share the In progress column with status chips', async () => {
    renderBoard()
    const col = await column('In progress')
    const tap = col.getByText('Leaking balcony tap').closest('a')!
    const lock = col.getByText('Door lock sticks').closest('a')!
    expect(within(tap).getByText('Accepted')).toBeInTheDocument()
    expect(within(lock).getByText('In progress', { selector: 'span' })).toBeInTheDocument()
    expect(tap).toHaveAttribute('href', '/rooms/1/repairs/2')
  })

  it("Done shows server's done list", async () => {
    renderBoard()
    const col = await column('Completed')
    expect(col.getByText('Shared lighting replacement')).toBeInTheDocument()
    expect(col.getByText('Window latch')).toBeInTheDocument()
    expect(col.getByText(/Expense linked/)).toBeInTheDocument()
  })

  it('shows the latest note when present', async () => {
    renderBoard()
    expect(await screen.findByText('“Valve replaced. Testing for leaks.”')).toBeInTheDocument()
    expect(screen.getByText(/Wang/, { selector: 'p' })).toBeInTheDocument()
  })

  it('latest note card hidden when null', async () => {
    renderBoard({ ...board, latestNote: null })
    await screen.findByText('Desk lamp not working')
    expect(screen.queryByText(/Valve replaced/)).not.toBeInTheDocument()
  })

  it('View closed tickets link', async () => {
    renderBoard()
    expect(await screen.findByRole('link', { name: 'View closed tickets' })).toHaveAttribute('href', '/rooms/1/repairs/closed')
    expect(screen.getByRole('link', { name: 'Report an issue' })).toHaveAttribute('href', '/rooms/1/repairs/new')
  })

  it('empty state No open repairs, with the closed tickets link still shown', async () => {
    renderBoard({ open: [], done: [], latestNote: null })
    expect(await screen.findByText('No open repairs')).toBeInTheDocument()
    expect(screen.queryByText('No repairs yet')).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'View closed tickets' })).toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: 'Report an issue' }).length).toBeGreaterThan(0)
  })

  describe('sync banner', () => {
    afterEach(() => {
      vi.useRealTimers()
      act(() => syncStatus.success())
    })

    it('shows the room number and the last-updated time', async () => {
      vi.useFakeTimers({ toFake: ['Date'] })
      vi.setSystemTime(new Date('2026-12-09T02:32:00Z')) // 10:32 in Asia/Shanghai
      renderBoard()
      expect(await screen.findByText('Room 602 repairs synced · Last updated 10:32')).toBeInTheDocument()
    })

    it('shows the connection-lost message with a refresh that refetches the board', async () => {
      let hits = 0
      server.use(http.get('*/api/rooms/1/repairs', () => (hits++, ok(board))))
      renderApp(<RepairBoardPage />, { route: '/rooms/1/repairs' })
      await screen.findByText('Desk lamp not working')
      act(() => syncStatus.failure(new ApiError(0, 'NETWORK', 'offline')))
      expect(await screen.findByText(/^Connection lost · Last updated \d\d:\d\d$/)).toBeInTheDocument()
      const before = hits
      await userEvent.click(screen.getByRole('button', { name: 'Refresh' }))
      await waitFor(() => expect(hits).toBeGreaterThan(before))
      await waitFor(() => expect(screen.getByText(/repairs synced/)).toBeInTheDocument())
    })
  })
})
