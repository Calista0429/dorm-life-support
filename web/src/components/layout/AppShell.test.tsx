import { screen } from '@testing-library/react'
import { http } from 'msw'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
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
})
