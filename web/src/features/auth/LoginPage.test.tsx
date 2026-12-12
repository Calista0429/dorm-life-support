import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http } from 'msw'
import { describe, expect, it } from 'vitest'
import { RootRedirect } from '../../auth/RootRedirect'
import { token } from '../../auth/token'
import { saveLastRoom } from '../../lib/lastRoom'
import { room } from '../../test/fixtures'
import { fail, server } from '../../test/server'
import { renderAuthRoutes } from '../../test/render'
import { JoinPage } from './JoinPage'
import { LoginPage } from './LoginPage'

const renderLogin = (route = '/login') =>
  renderAuthRoutes(route, { login: <LoginPage />, join: <JoinPage />, root: <RootRedirect /> })

async function signIn(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText('Account'), 'linxiao')
  await user.type(screen.getByLabelText('Password'), 'secret-pass')
  await user.click(screen.getByRole('button', { name: 'Sign in to your room' }))
}

describe('LoginPage', () => {
  it('signs in with valid credentials and lands on the first room', async () => {
    const user = userEvent.setup()
    renderLogin()
    await signIn(user)
    expect(await screen.findByText('ROOM 1 at /rooms/1')).toBeInTheDocument()
    expect(token.get()).toBe('test-token')
  })

  it('shows an inline error and keeps the input on LOGIN_FAILED', async () => {
    server.use(http.post('*/api/auth/login', () => fail(401, 'LOGIN_FAILED', 'bad')))
    const user = userEvent.setup()
    renderLogin()
    await signIn(user)
    expect(await screen.findByRole('alert')).toHaveTextContent('Account or password is incorrect.')
    expect(screen.getByLabelText('Account')).toHaveValue('linxiao')
    expect(token.get()).toBeNull()
  })

  it('shows a network error without losing input', async () => {
    server.use(http.post('*/api/auth/login', () => Response.error()))
    const user = userEvent.setup()
    renderLogin()
    await signIn(user)
    expect(await screen.findByRole('alert')).toHaveTextContent('Network error')
    expect(screen.getByLabelText('Password')).toHaveValue('secret-pass')
  })

  it('requires both fields before calling the server', async () => {
    const user = userEvent.setup()
    renderLogin()
    await user.click(screen.getByRole('button', { name: 'Sign in to your room' }))
    expect(await screen.findByText('Enter your account')).toBeInTheDocument()
    expect(screen.getByText('Enter your password')).toBeInTheDocument()
  })

  it('shows the Session expired banner for ?expired=1', () => {
    renderLogin('/login?expired=1')
    expect(screen.getByRole('status')).toHaveTextContent('Session expired. Sign in again to continue.')
  })

  it('opens the Forgot password dialog with the admin hint', async () => {
    const user = userEvent.setup()
    renderLogin()
    await user.click(screen.getByRole('button', { name: 'Forgot password?' }))
    const dialog = await screen.findByRole('dialog', { name: 'Forgot password?' })
    expect(dialog).toHaveTextContent('Ask your room admin to reset your password.')
  })

  it('honors a same-origin next path', async () => {
    const user = userEvent.setup()
    renderLogin('/login?next=/rooms/1/expenses')
    await signIn(user)
    expect(await screen.findByText('ROOM 1 at /rooms/1/expenses')).toBeInTheDocument()
  })

  it('ignores a protocol-relative next such as //evil.com', async () => {
    const user = userEvent.setup()
    renderLogin('/login?next=//evil.com')
    await signIn(user)
    expect(await screen.findByText('ROOM 1 at /rooms/1')).toBeInTheDocument()
  })

  it('links to the join page', () => {
    renderLogin()
    expect(screen.getByRole('link', { name: 'Join with an invite code' })).toHaveAttribute('href', '/join')
  })

  describe('hero room card', () => {
    it('is absent when no room is remembered on this device', () => {
      renderLogin()
      expect(screen.queryByText('Qinghe Residence')).not.toBeInTheDocument()
      expect(screen.queryByText(/Everyday life/)).not.toBeInTheDocument()
      expect(screen.getByText(/One room\./)).toBeInTheDocument()
    })

    it('shows the last room with initials and member count', () => {
      saveLastRoom(room)
      renderLogin()
      expect(screen.getByText('Qinghe Residence')).toBeInTheDocument()
      expect(screen.getByText('602')).toBeInTheDocument()
      for (const initial of ['L', 'Z', 'C', 'X']) expect(screen.getByText(initial)).toBeInTheDocument()
      expect(screen.getByText('Everyday life, shared by four')).toBeInTheDocument()
    })

    it('ignores corrupted storage', () => {
      localStorage.setItem('tongshe.lastRoom', '{oops')
      renderLogin()
      expect(screen.queryByText(/Everyday life/)).not.toBeInTheDocument()
    })
  })
})
