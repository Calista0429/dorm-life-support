import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http } from 'msw'
import { Route, Routes, useLocation } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import type { BlockerVO } from '../../api/types'
import { ToastProvider } from '../../components/ui/Toast'
import { me, room, roomAsMember } from '../../test/fixtures'
import { fail, ok } from '../../test/handlers'
import { renderApp } from '../../test/render'
import { server } from '../../test/server'
import { MembersPage } from './MembersPage'

function Where() {
  return <p data-testid="where">{useLocation().pathname}</p>
}

function renderPage() {
  return renderApp(
    <ToastProvider>
      <Routes>
        <Route path="/rooms/:roomId/*" element={
            <>
              <MembersPage />
              <Where />
            </>
          }
        />
        <Route path="*" element={<Where />} />
      </Routes>
    </ToastProvider>,
    { path: '*' },
  )
}

const blocker = (reason: BlockerVO['reason'], amount: string, expenseId = 11): BlockerVO => ({
  expenseId,
  code: `EX-${expenseId}`,
  title: `Bill ${expenseId}`,
  occurredOn: '2026-12-01',
  reason,
  amount,
})

function blockers(userId: number, list: BlockerVO[]) {
  server.use(http.get(`*/api/rooms/1/members/${userId}/blockers`, () => ok(list)))
}

const asMember = () => server.use(http.get('*/api/rooms/1', () => ok(roomAsMember)))
// Member view where Lin Xiao (id 1) is the viewer but a plain member.
const memberMe = { ...me, rooms: [{ ...me.rooms[0], role: 'MEMBER' as const }] }

describe('member actions', () => {
  it('admin_seesMenuOnOthersOnly', async () => {
    renderPage()
    await screen.findByRole('heading', { level: 1, name: 'We live in Room 602' })
    expect(screen.queryByRole('button', { name: 'Actions for Lin Xiao' })).not.toBeInTheDocument()
    for (const n of ['Zhou Yu', 'Chen Yi', 'Xu Ning']) expect(screen.getByRole('button', { name: `Actions for ${n}` })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Actions for Zhou Yu' }))
    expect(screen.getByRole('button', { name: 'Reset password' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Make admin' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Remove from room' })).toBeInTheDocument()
  })

  it('member_seesLeaveOnOwnRowOnly', async () => {
    server.use(http.get('*/api/rooms/1', () => ok({ ...roomAsMember, members: room.members.map((m) => (m.userId === 1 ? { ...m, role: 'MEMBER' } : m.userId === 2 ? { ...m, role: 'ADMIN' } : m)) })))
    renderPage()
    await screen.findByRole('heading', { level: 1, name: 'We live in Room 602' })
    expect(screen.queryByRole('button', { name: /^Actions for/ })).not.toBeInTheDocument()
    const rows = screen.getAllByRole('listitem')
    expect(within(rows[0]).getByRole('button', { name: 'Leave room' })).toBeEnabled()
    expect(screen.getAllByRole('button', { name: 'Leave room' })).toHaveLength(1)
  })

  it('admin_leaveDisabledWithHint', async () => {
    const user = userEvent.setup()
    renderPage()
    const leave = await screen.findByRole('button', { name: 'Leave room' })
    expect(leave).toBeDisabled()
    await user.hover(leave.parentElement!)
    expect((await screen.findAllByText('Make someone else admin first.')).length).toBeGreaterThan(0)
  })

  it('admin_leaveDisabledWithHint when alone', async () => {
    const user = userEvent.setup()
    server.use(http.get('*/api/rooms/1', () => ok({ ...room, members: [room.members[0]] })))
    renderPage()
    const leave = await screen.findByRole('button', { name: 'Leave room' })
    await user.hover(leave.parentElement!)
    expect((await screen.findAllByText("You're the only member of this room.")).length).toBeGreaterThan(0)
  })

  it('leave_blocked_listsBlockersWithLinks', async () => {
    const user = userEvent.setup()
    blockers(2, [
      blocker('UNPAID', '10.00', 15),
      blocker('PAYMENT_PENDING', '20.50', 14),
      blocker('OWED', '30.00', 13),
      blocker('TO_VERIFY', '40.00', 12),
      blocker('RECORDED', '50.00', 11),
    ])
    renderPage()
    await user.click(await screen.findByRole('button', { name: 'Actions for Zhou Yu' }))
    await user.click(screen.getByRole('button', { name: 'Remove from room' }))
    const dialog = await screen.findByRole('dialog', { name: "Zhou Yu can't leave yet" })
    expect(await within(dialog).findByText('Settle these first:')).toBeInTheDocument()
    const expected: [string, string][] = [
      ['Bill 15: ¥ 10.00 not paid yet', '/rooms/1/expenses/15'],
      ['Bill 14: ¥ 20.50 paid, waiting for verification', '/rooms/1/expenses/14'],
      ['Bill 13: roommates still owe ¥ 30.00', '/rooms/1/expenses/13'],
      ['Bill 12: ¥ 40.00 from roommates to verify', '/rooms/1/expenses/12'],
      ['Bill 11: recorded here, not settled yet', '/rooms/1/expenses/11'],
    ]
    for (const [text, href] of expected) expect(within(dialog).getByRole('link', { name: text })).toHaveAttribute('href', href)
    expect(within(dialog).getAllByRole('button').map((b) => b.getAttribute('aria-label') ?? b.textContent)).toContain('Close')
    expect(within(dialog).queryByRole('button', { name: 'Remove' })).not.toBeInTheDocument()
  })

  it('leave_settled_confirmThenLeave', async () => {
    const user = userEvent.setup()
    asMember()
    server.use(http.get('*/api/me', () => ok({ ...memberMe, rooms: [] })))
    blockers(1, [])
    let left = 0
    server.use(http.post('*/api/rooms/1/leave', () => (left++, ok(null))))
    renderPage()
    await user.click(await screen.findByRole('button', { name: 'Leave room' }))
    const dialog = await screen.findByRole('dialog', { name: 'Leave Room 602?' })
    expect(await within(dialog).findByText("You'll lose access right away. Past shares and confirmations are kept.")).toBeInTheDocument()
    expect(left).toBe(0)
    await user.click(within(dialog).getByRole('button', { name: 'Leave room' }))
    await waitFor(() => expect(left).toBe(1))
  })

  it('leave_409_switchesToList', async () => {
    const user = userEvent.setup()
    asMember()
    let list: BlockerVO[] = []
    server.use(
      http.get('*/api/rooms/1/members/1/blockers', () => ok(list)),
      http.post('*/api/rooms/1/leave', () => {
        list = [blocker('UNPAID', '12.00')]
        return fail(409, 'MEMBER_NOT_SETTLED', 'Settle the open expenses first')
      }),
    )
    renderPage()
    await user.click(await screen.findByRole('button', { name: 'Leave room' }))
    const dialog = await screen.findByRole('dialog', { name: 'Leave Room 602?' })
    await user.click(await within(dialog).findByRole('button', { name: 'Leave room' }))
    expect(await screen.findByRole('dialog', { name: "You can't leave yet" })).toBeInTheDocument()
    expect(await screen.findByRole('link', { name: 'Bill 11: ¥ 12.00 not paid yet' })).toBeInTheDocument()
  })

  it('leave_lastRoom_goesToJoin', async () => {
    const user = userEvent.setup()
    asMember()
    blockers(1, [])
    server.use(http.post('*/api/rooms/1/leave', () => ok(null)), http.get('*/api/me', () => ok({ ...memberMe, rooms: [] })))
    renderPage()
    await user.click(await screen.findByRole('button', { name: 'Leave room' }))
    await user.click(await within(await screen.findByRole('dialog')).findByRole('button', { name: 'Leave room' }))
    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent('/join'))
  })

  it('leave_otherRoom_goesThere', async () => {
    const user = userEvent.setup()
    asMember()
    blockers(1, [])
    const other = { roomId: 7, apartment: 'Qinghe Residence', building: 'Building 1', roomNo: '101', role: 'MEMBER' as const }
    server.use(http.post('*/api/rooms/1/leave', () => ok(null)), http.get('*/api/me', () => ok({ ...memberMe, rooms: [other] })))
    renderPage()
    await user.click(await screen.findByRole('button', { name: 'Leave room' }))
    await user.click(await within(await screen.findByRole('dialog')).findByRole('button', { name: 'Leave room' }))
    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent('/rooms/7'))
  })

  it('remove_confirmCopy', async () => {
    const user = userEvent.setup()
    blockers(3, [])
    let removed = 0
    server.use(http.post('*/api/rooms/1/members/3/remove', () => (removed++, ok(room))))
    renderPage()
    await user.click(await screen.findByRole('button', { name: 'Actions for Chen Yi' }))
    await user.click(screen.getByRole('button', { name: 'Remove from room' }))
    const dialog = await screen.findByRole('dialog', { name: 'Remove Chen Yi from Room 602?' })
    expect(await within(dialog).findByText("They'll lose access right away. Past shares and confirmations are kept.")).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Remove' }))
    await waitFor(() => expect(removed).toBe(1))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('makeAdmin_confirmThenRefetchRoom', async () => {
    const user = userEvent.setup()
    let roomReads = 0
    let promoted = false
    server.use(
      http.get('*/api/rooms/1', () => (roomReads++, ok(promoted ? { ...roomAsMember } : room))),
      http.post('*/api/rooms/1/members/2/make-admin', () => ((promoted = true), ok(roomAsMember))),
    )
    renderPage()
    await user.click(await screen.findByRole('button', { name: 'Actions for Zhou Yu' }))
    await user.click(screen.getByRole('button', { name: 'Make admin' }))
    const dialog = await screen.findByRole('dialog', { name: 'Make Zhou Yu the room admin?' })
    expect(within(dialog).getByText("You'll become a room member. Only the admin can invite roommates, remove members and reset passwords.")).toBeInTheDocument()
    const before = roomReads
    await user.click(within(dialog).getByRole('button', { name: 'Make admin' }))
    await waitFor(() => expect(roomReads).toBeGreaterThan(before))
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Invite a roommate' })).not.toBeInTheDocument())
  })

  describe('reset password', () => {
    const reset = () => server.use(http.post('*/api/rooms/1/members/2/reset-password', () => ok({ temporaryPassword: 'Ab3dEf7hJk' })))

    async function openReset(user: ReturnType<typeof userEvent.setup>) {
      await user.click(await screen.findByRole('button', { name: 'Actions for Zhou Yu' }))
      await user.click(screen.getByRole('button', { name: 'Reset password' }))
    }

    it('resetPassword_showsTemporaryPasswordOnce', async () => {
      const user = userEvent.setup()
      reset()
      const { queryClient } = renderPage()
      await openReset(user)
      const confirm = await screen.findByRole('dialog', { name: "Reset Zhou Yu's password?" })
      expect(within(confirm).getByText("They'll be signed out everywhere and must choose a new password after signing in with a temporary one.")).toBeInTheDocument()
      await user.click(within(confirm).getByRole('button', { name: 'Reset password' }))
      const result = await screen.findByRole('dialog', { name: 'Temporary password for Zhou Yu' })
      expect(within(result).getByText('Ab3dEf7hJk')).toBeInTheDocument()
      expect(within(result).getByText("Send it to Zhou Yu in WeChat. It won't be shown again.")).toBeInTheDocument()
      expect(JSON.stringify(queryClient.getQueryCache().getAll().map((q) => q.state.data))).not.toContain('Ab3dEf7hJk')
      await user.click(within(result).getByRole('button', { name: 'Done' }))
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
      const mutations = queryClient.getMutationCache().getAll()
      expect(JSON.stringify(mutations.map((m) => [m.state.data, m.state.variables]))).not.toContain('Ab3dEf7hJk')
      await openReset(user)
      expect(await screen.findByRole('dialog', { name: "Reset Zhou Yu's password?" })).toBeInTheDocument()
      expect(screen.queryByText('Ab3dEf7hJk')).not.toBeInTheDocument()
    })

    it('resetPassword_copyButton', async () => {
      const user = userEvent.setup()
      const writeText = vi.fn().mockResolvedValue(undefined)
      reset()
      renderPage()
      Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
      await openReset(user)
      await user.click(await within(await screen.findByRole('dialog')).findByRole('button', { name: 'Reset password' }))
      const result = await screen.findByRole('dialog', { name: 'Temporary password for Zhou Yu' })
      await user.click(within(result).getByRole('button', { name: 'Copy' }))
      expect(writeText).toHaveBeenCalledWith('Ab3dEf7hJk')
      expect(await within(result).findByRole('button', { name: 'Copied' })).toBeInTheDocument()
      await waitFor(() => expect(within(result).getByRole('button', { name: 'Copy' })).toBeInTheDocument(), { timeout: 3000 })
    })
  })

  describe('while a request is running the dialog cannot be dismissed', () => {
    function held() {
      let release: () => void = () => {}
      const gate = new Promise<void>((r) => (release = r))
      return { gate, release: () => release() }
    }

    it('resetPassword_escapeWhilePending_staysOpenThenShowsPassword', async () => {
      const user = userEvent.setup()
      const { gate, release } = held()
      server.use(
        http.post('*/api/rooms/1/members/2/reset-password', async () => {
          await gate
          return ok({ temporaryPassword: 'Ab3dEf7hJk' })
        }),
      )
      renderPage()
      await user.click(await screen.findByRole('button', { name: 'Actions for Zhou Yu' }))
      await user.click(screen.getByRole('button', { name: 'Reset password' }))
      const confirm = await screen.findByRole('dialog', { name: "Reset Zhou Yu's password?" })
      await user.click(within(confirm).getByRole('button', { name: 'Reset password' }))
      await user.keyboard('{Escape}')
      await user.click(within(confirm).getByRole('button', { name: 'Close' }))
      expect(screen.getByRole('dialog', { name: "Reset Zhou Yu's password?" })).toBeInTheDocument()
      release()
      const result = await screen.findByRole('dialog', { name: 'Temporary password for Zhou Yu' })
      expect(within(result).getByText('Ab3dEf7hJk')).toBeInTheDocument()
    })

    it('leave_escapeWhilePending_staysOpenThenNavigates', async () => {
      const user = userEvent.setup()
      const { gate, release } = held()
      asMember()
      blockers(1, [])
      server.use(
        http.post('*/api/rooms/1/leave', async () => {
          await gate
          return ok(null)
        }),
        http.get('*/api/me', () => ok({ ...memberMe, rooms: [] })),
      )
      renderPage()
      await user.click(await screen.findByRole('button', { name: 'Leave room' }))
      const dialog = await screen.findByRole('dialog', { name: 'Leave Room 602?' })
      await user.click(await within(dialog).findByRole('button', { name: 'Leave room' }))
      await user.keyboard('{Escape}')
      await user.click(within(dialog).getByRole('button', { name: 'Close' }))
      expect(screen.getByRole('dialog', { name: 'Leave Room 602?' })).toBeInTheDocument()
      release()
      await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent('/join'))
    })

    it('makeAdmin_escapeWhilePending_staysOpen', async () => {
      const user = userEvent.setup()
      const { gate, release } = held()
      server.use(
        http.post('*/api/rooms/1/members/2/make-admin', async () => {
          await gate
          return ok(roomAsMember)
        }),
      )
      renderPage()
      await user.click(await screen.findByRole('button', { name: 'Actions for Zhou Yu' }))
      await user.click(screen.getByRole('button', { name: 'Make admin' }))
      const dialog = await screen.findByRole('dialog', { name: 'Make Zhou Yu the room admin?' })
      await user.click(within(dialog).getByRole('button', { name: 'Make admin' }))
      await user.keyboard('{Escape}')
      expect(screen.getByRole('dialog', { name: 'Make Zhou Yu the room admin?' })).toBeInTheDocument()
      release()
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    })
  })

  it('roomAccess_noTechnicianCopy', async () => {
    renderPage()
    await screen.findByRole('heading', { name: 'Room access' })
    expect(screen.queryByText(/Technicians/)).not.toBeInTheDocument()
    expect(screen.getByText(/Leaving the room ends access\./)).toBeInTheDocument()
  })
})
