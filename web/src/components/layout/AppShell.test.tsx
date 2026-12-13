import { QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http } from 'msw'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createQueryClient } from '../../api/queryClient'
import { AuthProvider } from '../../auth/AuthProvider'
import { RootRedirect } from '../../auth/RootRedirect'
import { token } from '../../auth/token'
import { me } from '../../test/fixtures'
import { ok } from '../../test/handlers'
import { fail } from '../../test/server'
import { server } from '../../test/server'
import { renderApp } from '../../test/render'
import { loadLastRoom } from '../../lib/lastRoom'
import { AppShell } from './AppShell'

describe('AppShell', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-12T04:00:00Z'))
  })
  afterEach(() => vi.useRealTimers())

  it('renders the footer from the room and the current month in the room timezone', async () => {
    renderApp(<AppShell />)
    expect(await screen.findByText('Tongshe / Qinghe Residence · Building 3, Room 602')).toBeInTheDocument()
    expect(screen.getByText('December 2026')).toBeInTheDocument()
    expect(screen.queryByText(/Sample data/)).not.toBeInTheDocument()
  })

  it('remembers the room for the login page once it loads', async () => {
    renderApp(<AppShell />)
    await screen.findByText('December 2026')
    expect(loadLastRoom()).toMatchObject({ apartment: 'Qinghe Residence', roomNo: '602', memberCount: 4 })
  })

  it('rolls over to the next month using the room timezone, not UTC', async () => {
    vi.setSystemTime(new Date('2026-12-31T17:00:00Z')) // already Jan 1 in Asia/Shanghai
    renderApp(<AppShell />)
    expect(await screen.findByText('January 2027')).toBeInTheDocument()
  })

  it('shows the noRoomAccess card in the content area on 403 FORBIDDEN_ROOM', async () => {
    server.use(http.get('*/api/rooms/1', () => fail(403, 'FORBIDDEN_ROOM', 'Not a member')))
    renderApp(<AppShell />)
    expect(await screen.findByRole('heading', { name: 'Room access denied' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Overview' })).toBeInTheDocument()
  })

  it('shows the noRoomAccess card on 404 too', async () => {
    server.use(http.get('*/api/rooms/1', () => fail(404, 'NOT_FOUND', 'No such room')))
    renderApp(<AppShell />)
    expect(await screen.findByRole('heading', { name: 'Room access denied' })).toBeInTheDocument()
  })

  it.each(['abc', '1.5', '-1', '0'])('shows noRoomAccess for an invalid room id "%s"', async (id) => {
    renderApp(<AppShell />, { route: `/rooms/${id}` })
    expect(await screen.findByRole('heading', { name: 'Room access denied' })).toBeInTheDocument()
    for (const link of screen.getAllByRole('link')) expect(link.getAttribute('href') ?? '').not.toContain('NaN')
  })

  it('Switch room after being removed asks the server who I am now, instead of bouncing back', async () => {
    token.set('t')
    let meCalls = 0
    server.use(
      http.get('*/api/me', () => ok(++meCalls === 1 ? me : { ...me, rooms: [] })), // removed from the only room since the first load
      http.get('*/api/rooms/1', () => fail(403, 'FORBIDDEN_ROOM', 'Not a member')),
    )
    render(
      <QueryClientProvider client={createQueryClient()}>
        <MemoryRouter initialEntries={['/rooms/1']}>
          <AuthProvider>
            <Routes>
              <Route path="/rooms/:roomId/*" element={<AppShell />} />
              <Route path="/join" element={<p>JOIN PAGE</p>} />
              <Route path="*" element={<RootRedirect />} />
            </Routes>
          </AuthProvider>
        </MemoryRouter>
      </QueryClientProvider>,
    )
    await userEvent.click(await within(await screen.findByRole('main')).findByRole('button', { name: 'Switch room' }))
    expect(await screen.findByText('JOIN PAGE')).toBeInTheDocument()
  })
})
