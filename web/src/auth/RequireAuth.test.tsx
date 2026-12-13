import { QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http } from 'msw'
import { MemoryRouter, Route, Routes } from 'react-router'
import { describe, expect, it } from 'vitest'
import { createQueryClient } from '../api/queryClient'
import { me } from '../test/fixtures'
import { fail, server } from '../test/server'
import { AuthProvider } from './AuthProvider'
import { RequireAuth } from './RequireAuth'
import { RootRedirect } from './RootRedirect'
import { token } from './token'

const okMe = (data: unknown) => Response.json({ code: 1, msg: null, errorCode: null, data })

function renderAt(route: string) {
  return render(
    <QueryClientProvider client={createQueryClient()}>
      <MemoryRouter initialEntries={[route]}>
        <AuthProvider>
          <Routes>
            <Route path="/login" element={<p>LOGIN PAGE</p>} />
            <Route path="/join" element={<p>JOIN PAGE</p>} />
            <Route element={<RequireAuth />}>
              <Route path="/change-password" element={<p>CHANGE PASSWORD</p>} />
              <Route path="/private" element={<p>PRIVATE</p>} />
            </Route>
            <Route path="/rooms/:roomId" element={<p>ROOM PAGE</p>} />
            <Route path="*" element={<RootRedirect />} />
          </Routes>
        </AuthProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('RootRedirect', () => {
  it('sends a logged-out visitor to /login', async () => {
    renderAt('/')
    expect(await screen.findByText('LOGIN PAGE')).toBeInTheDocument()
  })
  it('sends a member to their first room', async () => {
    token.set('t')
    renderAt('/')
    expect(await screen.findByText('ROOM PAGE')).toBeInTheDocument()
  })
  it('sends a logged-in user without rooms to /join', async () => {
    token.set('t')
    server.use(http.get('*/api/me', () => okMe({ ...me, rooms: [] })))
    renderAt('/')
    expect(await screen.findByText('JOIN PAGE')).toBeInTheDocument()
  })
  it('sends a forced-change user without rooms to /change-password, not /join', async () => {
    token.set('t')
    server.use(http.get('*/api/me', () => okMe({ ...me, rooms: [], mustChangePassword: true })))
    renderAt('/')
    expect(await screen.findByText('CHANGE PASSWORD')).toBeInTheDocument()
    expect(screen.queryByText('JOIN PAGE')).not.toBeInTheDocument()
  })
})

describe('RequireAuth', () => {
  it('shows a loading state while /api/me loads', async () => {
    token.set('t')
    renderAt('/private')
    expect(screen.getByRole('status')).toHaveTextContent('Loading')
    expect(await screen.findByText('PRIVATE')).toBeInTheDocument()
  })

  it('offers a retry when /api/me fails with a server error', async () => {
    token.set('t')
    let fail500 = true
    server.use(http.get('*/api/me', () => (fail500 ? fail(500, 'INTERNAL', 'boom') : okMe(me))))
    const user = userEvent.setup()
    renderAt('/private')
    const retry = await screen.findByRole('button', { name: 'Try again' })
    fail500 = false
    await user.click(retry)
    expect(await screen.findByText('PRIVATE')).toBeInTheDocument()
  })

  it('goes to the login page when a 401 arrives', async () => {
    token.set('t')
    server.use(http.get('*/api/me', () => fail(401, 'UNAUTHORIZED', 'Please sign in again')))
    renderAt('/private')
    expect(await screen.findByText('LOGIN PAGE')).toBeInTheDocument()
    expect(token.get()).toBeNull()
  })

  it('mustChange_redirectsToChangePassword', async () => {
    token.set('t')
    server.use(http.get('*/api/me', () => okMe({ ...me, mustChangePassword: true })))
    renderAt('/private')
    expect(await screen.findByText('CHANGE PASSWORD')).toBeInTheDocument()
    expect(screen.queryByText('PRIVATE')).not.toBeInTheDocument()
  })

  it('mustChange_onChangePasswordPage_rendersIt', async () => {
    token.set('t')
    server.use(http.get('*/api/me', () => okMe({ ...me, mustChangePassword: true })))
    renderAt('/change-password')
    expect(await screen.findByText('CHANGE PASSWORD')).toBeInTheDocument()
  })
})
