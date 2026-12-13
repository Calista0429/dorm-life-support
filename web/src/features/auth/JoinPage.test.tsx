import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http } from 'msw'
import { useLocation } from 'react-router'
import { describe, expect, it } from 'vitest'
import { RootRedirect } from '../../auth/RootRedirect'
import { token } from '../../auth/token'
import { me } from '../../test/fixtures'
import { fail, server } from '../../test/server'
import { renderAuthRoutes } from '../../test/render'
import { JoinPage } from './JoinPage'
import { LoginPage } from './LoginPage'

const renderJoin = (route = '/join') =>
  renderAuthRoutes(route, { login: <LoginPage />, join: <JoinPage />, root: <RootRedirect /> })

function Where() {
  return <p data-testid="where">{useLocation().pathname}</p>
}

type User = ReturnType<typeof userEvent.setup>

async function enterCode(user: User, code = 'qh6028') {
  await user.type(screen.getByLabelText('Invite code'), code)
}
async function fillRegistration(user: User, confirm = 'password-1') {
  await user.type(screen.getByLabelText('Name'), 'Wang Wei')
  await user.type(screen.getByLabelText('Phone or student ID'), 'wangwei01')
  await user.type(screen.getByLabelText('Password'), 'password-1')
  await user.type(screen.getByLabelText('Confirm password'), confirm)
}

describe('JoinPage for a signed-in user who must change the password', () => {
  it('redirects to /change-password', async () => {
    token.set('t')
    server.use(http.get('*/api/me', () => Response.json({ code: 1, msg: null, errorCode: null, data: { ...me, rooms: [], mustChangePassword: true } })))
    renderAuthRoutes('/join', { login: <LoginPage />, join: <JoinPage />, root: <Where /> })
    expect(await screen.findByTestId('where')).toHaveTextContent('/change-password')
  })
})

describe('JoinPage', () => {
  it('uppercases the code and previews the room, admin and member count', async () => {
    const user = userEvent.setup()
    renderJoin()
    await enterCode(user)
    expect(screen.getByLabelText('Invite code')).toHaveValue('QH6028')
    expect(await screen.findByText('Qinghe Residence · Building 3, Room 602')).toBeInTheDocument()
    expect(screen.getByText('Admin: Lin Xiao · 4 current members')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Join Room 602' })).toBeEnabled()
  })

  it('does not call the server until the code is 6 valid characters', async () => {
    let calls = 0
    server.use(
      http.get('*/api/invites/:code', () => {
        calls++
        return fail(400, 'INVITE_INVALID', 'x')
      }),
    )
    const user = userEvent.setup()
    renderJoin()
    await enterCode(user, 'qh60')
    await new Promise((r) => setTimeout(r, 450))
    expect(calls).toBe(0)
    expect(screen.getByRole('button', { name: 'Join room' })).toBeDisabled()
  })

  it('prefills the code from ?code=', async () => {
    renderJoin('/join?code=qh6028')
    expect(await screen.findByText('Qinghe Residence · Building 3, Room 602')).toBeInTheDocument()
  })

  it('shows the registration fields when logged out', () => {
    renderJoin()
    for (const label of ['Name', 'Phone or student ID', 'Password', 'Confirm password']) {
      expect(screen.getByLabelText(label)).toBeInTheDocument()
    }
  })

  it('flags a password mismatch', async () => {
    const user = userEvent.setup()
    renderJoin()
    await enterCode(user)
    await screen.findByText('Admin: Lin Xiao · 4 current members')
    await fillRegistration(user, 'password-2')
    await user.click(screen.getByRole('button', { name: 'Join Room 602' }))
    expect(await screen.findByText('Passwords do not match')).toBeInTheDocument()
    expect(token.get()).toBeNull()
  })

  it('validates name, account and password lengths', async () => {
    const user = userEvent.setup()
    renderJoin()
    await enterCode(user)
    await screen.findByText('Admin: Lin Xiao · 4 current members')
    await user.type(screen.getByLabelText('Phone or student ID'), 'a!')
    await user.type(screen.getByLabelText('Password'), 'short')
    await user.click(screen.getByRole('button', { name: 'Join Room 602' }))
    expect(await screen.findByText('Enter your name')).toBeInTheDocument()
    expect(screen.getByText('Use 3 to 32 letters or digits')).toBeInTheDocument()
    expect(screen.getByText('Use 8 to 64 characters')).toBeInTheDocument()
  })

  it('registers, stores the token and opens the room', async () => {
    let body: unknown
    server.use(
      http.post('*/api/invites/:code/join', async ({ request }) => {
        body = await request.json()
        return Response.json({
          code: 1,
          msg: null,
          errorCode: null,
          data: { token: 'join-token', user: { id: 9, name: 'Wang Wei', account: 'wangwei01' }, roomId: 1 },
        })
      }),
    )
    const user = userEvent.setup()
    renderJoin()
    await enterCode(user)
    await screen.findByText('Admin: Lin Xiao · 4 current members')
    await fillRegistration(user)
    await user.click(screen.getByRole('button', { name: 'Join Room 602' }))
    expect(await screen.findByText('ROOM 1 at /rooms/1')).toBeInTheDocument()
    expect(token.get()).toBe('join-token')
    expect(body).toEqual({ name: 'Wang Wei', account: 'wangwei01', password: 'password-1' })
  })

  it('shows INVITE_INVALID under the code field', async () => {
    const user = userEvent.setup()
    renderJoin()
    await enterCode(user, 'zzzzzz')
    expect(await screen.findByText('This invite code is invalid or has expired.')).toBeInTheDocument()
  })

  it('maps ACCOUNT_TAKEN to the account field', async () => {
    server.use(http.post('*/api/invites/:code/join', () => fail(409, 'ACCOUNT_TAKEN', 'taken')))
    const user = userEvent.setup()
    renderJoin()
    await enterCode(user)
    await screen.findByText('Admin: Lin Xiao · 4 current members')
    await fillRegistration(user)
    await user.click(screen.getByRole('button', { name: 'Join Room 602' }))
    expect(await screen.findByText('This account is already registered.')).toBeInTheDocument()
    expect(screen.getByLabelText('Phone or student ID')).toHaveAttribute('aria-invalid', 'true')
  })

  it('shows a form-level server message on VALIDATION', async () => {
    server.use(http.post('*/api/invites/:code/join', () => fail(400, 'VALIDATION', 'name: must not be blank')))
    const user = userEvent.setup()
    renderJoin()
    await enterCode(user)
    await screen.findByText('Admin: Lin Xiao · 4 current members')
    await fillRegistration(user)
    await user.click(screen.getByRole('button', { name: 'Join Room 602' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('name: must not be blank')
  })

  it('keeps the input and says nothing was saved on a network error', async () => {
    server.use(http.post('*/api/invites/:code/join', () => Response.error()))
    const user = userEvent.setup()
    renderJoin()
    await enterCode(user)
    await screen.findByText('Admin: Lin Xiao · 4 current members')
    await fillRegistration(user)
    await user.click(screen.getByRole('button', { name: 'Join Room 602' }))
    expect(await screen.findByText('Network error. Nothing was saved.')).toBeInTheDocument()
    expect(screen.getByLabelText('Name')).toHaveValue('Wang Wei')
  })

  it('does not double submit', async () => {
    let calls = 0
    server.use(
      http.post('*/api/invites/:code/join', async () => {
        calls++
        await new Promise((r) => setTimeout(r, 100))
        return Response.json({
          code: 1,
          msg: null,
          errorCode: null,
          data: { token: 'join-token', user: { id: 9, name: 'W', account: 'wangwei01' }, roomId: 1 },
        })
      }),
    )
    const user = userEvent.setup()
    renderJoin()
    await enterCode(user)
    await screen.findByText('Admin: Lin Xiao · 4 current members')
    await fillRegistration(user)
    const button = screen.getByRole('button', { name: 'Join Room 602' })
    await user.click(button)
    await user.click(button)
    await screen.findByText('ROOM 1 at /rooms/1')
    expect(calls).toBe(1)
  })

  describe('when logged in', () => {
    it('shows no registration fields and joins directly', async () => {
      token.set('existing')
      let auth: string | null = null
      let body: unknown = 'unset'
      server.use(
        http.post('*/api/invites/:code/join', async ({ request }) => {
          auth = request.headers.get('Authorization')
          body = await request.text()
          return Response.json({
            code: 1,
            msg: null,
            errorCode: null,
            data: { token: 'renewed', user: { id: 1, name: 'Lin Xiao', account: 'linxiao' }, roomId: 1 },
          })
        }),
      )
      const user = userEvent.setup()
      renderJoin()
      await screen.findByLabelText('Invite code')
      await waitFor(() => expect(screen.queryByLabelText('Confirm password')).not.toBeInTheDocument())
      expect(screen.queryByLabelText('Name')).not.toBeInTheDocument()
      await enterCode(user)
      await user.click(await screen.findByRole('button', { name: 'Join Room 602' }))
      expect(await screen.findByText('ROOM 1 at /rooms/1')).toBeInTheDocument()
      expect(auth).toBe('Bearer existing')
      expect(body).toBe('')
    })

    it('links to the room on ALREADY_MEMBER', async () => {
      token.set('existing')
      server.use(http.post('*/api/invites/:code/join', () => fail(409, 'ALREADY_MEMBER', 'already')))
      const user = userEvent.setup()
      renderJoin()
      await screen.findByLabelText('Invite code')
      await enterCode(user)
      await user.click(await screen.findByRole('button', { name: 'Join Room 602' }))
      expect(await screen.findByText(/already in this room/i)).toBeInTheDocument()
      expect(screen.getByRole('link', { name: 'Open Room 602' })).toHaveAttribute('href', '/rooms/1')
    })
  })

  it('ignores a protocol-relative next such as //evil.com', async () => {
    token.set('existing')
    const user = userEvent.setup()
    renderJoin('/join?next=//evil.com')
    await screen.findByLabelText('Invite code')
    await enterCode(user)
    await user.click(await screen.findByRole('button', { name: 'Join Room 602' }))
    expect(await screen.findByText('ROOM 1 at /rooms/1')).toBeInTheDocument()
  })

  it('links back to sign in', () => {
    renderJoin()
    expect(screen.getByRole('link', { name: 'Back to sign in' })).toHaveAttribute('href', '/login')
  })
})
