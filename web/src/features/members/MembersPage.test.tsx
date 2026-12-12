import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http } from 'msw'
import { StrictMode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ToastProvider } from '../../components/ui/Toast'
import { roomAsMember } from '../../test/fixtures'
import { fail, inviteMock, ok } from '../../test/handlers'
import { renderApp } from '../../test/render'
import { server } from '../../test/server'
import { MembersPage } from './MembersPage'

const EXISTING = { code: 'QH7K2M', expiresAt: '2026-12-17T16:00:00Z' } // Fri Dec 18 00:00 in Asia/Shanghai

function renderPage(strict = false) {
  const page = (
    <ToastProvider>
      <MembersPage />
    </ToastProvider>
  )
  return renderApp(strict ? <StrictMode>{page}</StrictMode> : page)
}

/** userEvent.setup() installs its own clipboard stub; replace it after setup so the test owns the mock. */
function setup(writeText = vi.fn().mockResolvedValue(undefined)) {
  const user = userEvent.setup()
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
  return { user, writeText }
}

/** Counts invite requests so tests can assert on what was (not) sent. */
function spyInvites() {
  const calls: string[] = []
  const onRequest = ({ request }: { request: Request }) => {
    if (new URL(request.url).pathname.includes('/invites')) calls.push(`${request.method} ${new URL(request.url).pathname}`)
  }
  server.events.on('request:start', onRequest)
  return { calls, stop: () => server.events.removeListener('request:start', onRequest) }
}

describe('MembersPage (Figma 16:2954)', () => {
  beforeEach(() => {
    inviteMock.current = null
  })

  it('shows the header, room plate and members in join order with role badges and descriptions', async () => {
    renderPage()
    expect(await screen.findByRole('heading', { level: 1, name: 'We live in Room 602' })).toBeInTheDocument()
    expect(screen.getByText('Qinghe Residence · Building 3 · Shared expenses and repairs for your room.')).toBeInTheDocument()
    expect(screen.getByText('Qinghe · Building 3')).toBeInTheDocument()
    expect(screen.getByText('4 members · Admin: Lin Xiao · Room time zone: Asia/Shanghai')).toBeInTheDocument()
    expect(screen.getByText('Your role determines available actions. Data always belongs to the current room.')).toBeInTheDocument()

    const items = within(screen.getByRole('list', { name: 'Your roommates' })).getAllByRole('listitem')
    expect(items.map((li) => within(li).getByTestId('member-name').textContent)).toEqual(['Lin Xiao (me)', 'Zhou Yu', 'Chen Yi', 'Xu Ning'])
    expect(within(items[0]).getByText('Room admin')).toBeInTheDocument()
    expect(within(items[0]).getByText('Manage members, rules and room records')).toBeInTheDocument()
    for (const li of items.slice(1)) {
      expect(within(li).getByText('Room member')).toBeInTheDocument()
      expect(within(li).getByText('Add expenses, confirm shares and manage repairs')).toBeInTheDocument()
    }
  })

  it('shows the Room access card and hides "View access denied example" in phase 1', async () => {
    renderPage()
    expect(await screen.findByRole('heading', { name: 'Room access' })).toBeInTheDocument()
    expect(screen.getByText('Only members of this room can view shared expenses.')).toBeInTheDocument()
    expect(screen.getByText(/Technicians see assigned tickets only,/)).toBeInTheDocument()
    expect(screen.getByText(/Leaving the room ends access\./)).toBeInTheDocument()
    expect(screen.queryByText('View access denied example')).not.toBeInTheDocument()
  })

  it('renders loadFailed when the room cannot be read, with a working retry', async () => {
    let fails = true
    server.use(http.get('*/api/rooms/1', () => (fails ? fail(400, 'VALIDATION', 'boom') : ok({ ...roomAsMember, myRole: 'ADMIN' }))))
    renderPage()
    expect(await screen.findByText("Couldn't load this page")).toBeInTheDocument()
    fails = false
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'We live in Room 602' })).toBeInTheDocument()
  })

  describe('visibility', () => {
    it('shows the invite button to the admin', async () => {
      renderPage()
      expect(await screen.findByRole('button', { name: 'Invite a roommate' })).toBeInTheDocument()
    })

    it('hides it from a plain member, who never calls an invite endpoint', async () => {
      server.use(http.get('*/api/rooms/1', () => ok(roomAsMember)))
      const spy = spyInvites()
      renderPage()
      await screen.findByRole('heading', { level: 1, name: 'We live in Room 602' })
      expect(screen.queryByRole('button', { name: /Invite/ })).not.toBeInTheDocument()
      expect(screen.getByText('Lin Xiao (me)')).toBeInTheDocument()
      expect(spy.calls).toEqual([])
      spy.stop()
    })
  })

  describe('invite dialog', () => {
    it('shows the current code and expiry without generating', async () => {
      inviteMock.current = EXISTING
      const spy = spyInvites()
      const { user } = setup()
      renderPage()
      await user.click(await screen.findByRole('button', { name: 'Invite a roommate' }))
      const dialog = await screen.findByRole('dialog', { name: 'Invite roommates' })
      expect(await within(dialog).findByLabelText('Invite code QH7K2M')).toHaveTextContent('QH7K2M')
      expect(within(dialog).getByText('Expires Friday, Dec 18')).toBeInTheDocument()
      expect(spy.calls).toEqual(['GET /api/rooms/1/invites/current'])
      spy.stop()
    })

    it('auto-generates a code exactly once when there is none, even under StrictMode', async () => {
      const spy = spyInvites()
      const { user } = setup()
      renderPage(true)
      await user.click(await screen.findByRole('button', { name: 'Invite a roommate' }))
      const dialog = await screen.findByRole('dialog', { name: 'Invite roommates' })
      expect(await within(dialog).findByLabelText('Invite code QH7K2M')).toBeInTheDocument()
      expect(spy.calls.filter((c) => c.startsWith('POST'))).toEqual(['POST /api/rooms/1/invites'])
      spy.stop()
    })

    it('copies the code and confirms with a Copied state', async () => {
      inviteMock.current = EXISTING
      const { user, writeText } = setup()
      renderPage()
      await user.click(await screen.findByRole('button', { name: 'Invite a roommate' }))
      await user.click(await screen.findByRole('button', { name: 'Copy invite code' }))
      expect(writeText).toHaveBeenCalledWith('QH7K2M')
      expect(await screen.findByRole('button', { name: 'Copied' })).toBeInTheDocument()
    })

    it('copies the join link built from the origin', async () => {
      inviteMock.current = EXISTING
      const { user, writeText } = setup()
      renderPage()
      await user.click(await screen.findByRole('button', { name: 'Invite a roommate' }))
      await user.click(await screen.findByRole('button', { name: 'Copy invite link' }))
      expect(writeText).toHaveBeenCalledWith(`${window.location.origin}/join?code=QH7K2M`)
    })

    it('tells the admin to copy manually when the clipboard rejects', async () => {
      inviteMock.current = EXISTING
      const { user } = setup(vi.fn().mockRejectedValue(new Error('denied')))
      renderPage()
      await user.click(await screen.findByRole('button', { name: 'Invite a roommate' }))
      await user.click(await screen.findByRole('button', { name: 'Copy invite code' }))
      expect(await screen.findByText("Couldn't copy. Select the code and copy it manually.")).toBeInTheDocument()
    })

    it('tells the admin to copy manually when the clipboard is unavailable', async () => {
      inviteMock.current = EXISTING
      const user = userEvent.setup()
      Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true })
      renderPage()
      await user.click(await screen.findByRole('button', { name: 'Invite a roommate' }))
      await user.click(await screen.findByRole('button', { name: 'Copy invite code' }))
      expect(await screen.findByText("Couldn't copy. Select the code and copy it manually.")).toBeInTheDocument()
    })

    it('asks before generating; Cancel sends nothing', async () => {
      inviteMock.current = EXISTING
      const { user } = setup()
      renderPage()
      await user.click(await screen.findByRole('button', { name: 'Invite a roommate' }))
      await user.click(await screen.findByRole('button', { name: 'Generate new code' }))
      expect(screen.getByText('Generate a new code? The current code stops working right away.')).toBeInTheDocument()
      const spy = spyInvites()
      await user.click(screen.getByRole('button', { name: 'Cancel' }))
      expect(spy.calls).toEqual([])
      expect(screen.getByLabelText('Invite code QH7K2M')).toBeInTheDocument()
      spy.stop()
    })

    it('Generate replaces the code with the new one', async () => {
      inviteMock.current = { ...EXISTING, code: 'KP5D8E' }
      const { user } = setup()
      renderPage()
      await user.click(await screen.findByRole('button', { name: 'Invite a roommate' }))
      await user.click(await screen.findByRole('button', { name: 'Generate new code' }))
      await user.click(screen.getByRole('button', { name: 'Generate' }))
      expect(await screen.findByLabelText('Invite code QH7K2M')).toBeInTheDocument()
      expect(screen.queryByLabelText('Invite code KP5D8E')).not.toBeInTheDocument()
      expect(inviteMock.current?.code).toBe('QH7K2M')
    })

    it('shows an inline error with Retry when loading fails', async () => {
      let fails = true
      server.use(http.get('*/api/rooms/1/invites/current', () => (fails ? fail(400, 'VALIDATION', 'boom') : ok(EXISTING))))
      const { user } = setup()
      renderPage()
      await user.click(await screen.findByRole('button', { name: 'Invite a roommate' }))
      const dialog = await screen.findByRole('dialog', { name: 'Invite roommates' })
      expect(await within(dialog).findByRole('alert')).toBeInTheDocument()
      fails = false
      await user.click(within(dialog).getByRole('button', { name: 'Retry' }))
      expect(await within(dialog).findByLabelText('Invite code QH7K2M')).toBeInTheDocument()
    })

    it('shows an inline error when a network failure interrupts Generate, keeping the old code', async () => {
      inviteMock.current = EXISTING
      const { user } = setup()
      renderPage()
      await user.click(await screen.findByRole('button', { name: 'Invite a roommate' }))
      await user.click(await screen.findByRole('button', { name: 'Generate new code' }))
      server.use(http.post('*/api/rooms/1/invites', () => Response.error()))
      await user.click(screen.getByRole('button', { name: 'Generate' }))
      expect(await screen.findByRole('alert')).toHaveTextContent('Network error')
      expect(screen.getByLabelText('Invite code QH7K2M')).toBeInTheDocument()
    })

    /** A POST /invites that stays pending until `release()`; records how many POSTs arrived. */
    function gatedPost() {
      let release!: () => void
      const gate = new Promise<void>((r) => (release = r))
      const posts = { n: 0 }
      server.use(
        http.post('*/api/rooms/1/invites', async () => {
          posts.n += 1
          await gate
          inviteMock.current = { code: 'QH7K2M', expiresAt: EXISTING.expiresAt }
          return ok(inviteMock.current)
        }),
      )
      return { posts, release }
    }

    it('does not POST again when the dialog is closed and reopened while the first POST is in flight', async () => {
      const { posts, release } = gatedPost()
      const { user } = setup()
      renderPage()
      const trigger = await screen.findByRole('button', { name: 'Invite a roommate' })
      await user.click(trigger)
      await screen.findByRole('dialog', { name: 'Invite roommates' })
      await waitFor(() => expect(posts.n).toBe(1))
      await user.keyboard('{Escape}')
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
      await user.click(trigger)
      await screen.findByRole('dialog', { name: 'Invite roommates' })
      await new Promise((r) => setTimeout(r, 100))
      expect(posts.n).toBe(1)
      release()
      expect(await screen.findByLabelText('Invite code QH7K2M')).toBeInTheDocument()
      expect(posts.n).toBe(1)
    })

    it('keeps the generated code when the POST resolves while the dialog is closed, and does not generate again on reopen', async () => {
      const { posts, release } = gatedPost()
      const { user } = setup()
      const { queryClient } = renderPage()
      const trigger = await screen.findByRole('button', { name: 'Invite a roommate' })
      await user.click(trigger)
      await waitFor(() => expect(posts.n).toBe(1))
      await user.keyboard('{Escape}')
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
      release()
      await waitFor(() => expect(queryClient.getQueryData(['room', 1, 'invite'])).toEqual(inviteMock.current))
      await user.click(trigger)
      expect(await screen.findByLabelText('Invite code QH7K2M')).toBeInTheDocument()
      expect(posts.n).toBe(1)
    })

    it('does not show a stale Generate error after closing and reopening', async () => {
      inviteMock.current = EXISTING
      const { user } = setup()
      renderPage()
      const trigger = await screen.findByRole('button', { name: 'Invite a roommate' })
      await user.click(trigger)
      await user.click(await screen.findByRole('button', { name: 'Generate new code' }))
      server.use(http.post('*/api/rooms/1/invites', () => fail(400, 'VALIDATION', 'boom')))
      await user.click(screen.getByRole('button', { name: 'Generate' }))
      expect(await screen.findByRole('alert')).toBeInTheDocument()
      await user.keyboard('{Escape}')
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
      await user.click(trigger)
      await screen.findByLabelText('Invite code QH7K2M')
      expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    })

    it('disables both Copy buttons while a new code is being generated', async () => {
      inviteMock.current = EXISTING
      const { user } = setup()
      renderPage()
      await user.click(await screen.findByRole('button', { name: 'Invite a roommate' }))
      await user.click(await screen.findByRole('button', { name: 'Generate new code' }))
      const { release } = gatedPost()
      await user.click(screen.getByRole('button', { name: 'Generate' }))
      expect(await screen.findByRole('button', { name: 'Copy invite code' })).toBeDisabled()
      expect(screen.getByRole('button', { name: 'Copy invite link' })).toBeDisabled()
      release()
      await waitFor(() => expect(screen.getByRole('button', { name: 'Copy invite code' })).toBeEnabled())
    })

    it('announces copying through a polite live region', async () => {
      inviteMock.current = EXISTING
      const { user } = setup()
      renderPage()
      await user.click(await screen.findByRole('button', { name: 'Invite a roommate' }))
      await screen.findByLabelText('Invite code QH7K2M')
      const live = document.querySelector('[aria-live="polite"][role="status"]')!
      expect(live).toBeInTheDocument()
      expect(live).toBeEmptyDOMElement()
      await user.click(screen.getByRole('button', { name: 'Copy invite code' }))
      await waitFor(() => expect(live).toHaveTextContent('Invite code copied'))
    })

    it('returns focus to the trigger on close', async () => {
      inviteMock.current = EXISTING
      const { user } = setup()
      renderPage()
      const trigger = await screen.findByRole('button', { name: 'Invite a roommate' })
      await user.click(trigger)
      await screen.findByLabelText('Invite code QH7K2M')
      await user.keyboard('{Escape}')
      await waitFor(() => expect(trigger).toHaveFocus())
    })
  })
})
