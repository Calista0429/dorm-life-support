import { QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http } from 'msw'
import { MemoryRouter, Route, Routes } from 'react-router'
import { describe, expect, it } from 'vitest'
import { createQueryClient } from '../../api/queryClient'
import { AuthProvider } from '../../auth/AuthProvider'
import { token } from '../../auth/token'
import { renderAuthRoutes } from '../../test/render'
import { fail, server } from '../../test/server'
import { ok } from '../../test/handlers'
import { ChangePasswordPage } from './ChangePasswordPage'

function setup() {
  token.set('old-token')
  server.use(http.get('*/api/me', () => ok({ id: 1, name: 'Lin Xiao', account: 'linxiao', mustChangePassword: true, rooms: [] })))
  renderAuthRoutes('/change-password', { login: <p>LOGIN</p>, join: <p>JOIN</p>, root: <ChangePasswordPage /> })
  return userEvent.setup()
}

async function fill(user: ReturnType<typeof userEvent.setup>, pw: string, confirm: string) {
  await user.type(await screen.findByLabelText('New password'), pw)
  await user.type(screen.getByLabelText('Confirm new password'), confirm)
  await user.click(screen.getByRole('button', { name: 'Save and continue' }))
}

describe('ChangePasswordPage', () => {
  it('mismatch_showsError', async () => {
    const user = setup()
    await fill(user, 'brand-new-pw', 'different-pw')
    expect(await screen.findByText('Passwords do not match')).toBeInTheDocument()
  })

  it('success_storesTokenAndGoesHome', async () => {
    server.use(http.put('*/api/me/password', () => ok({ token: 'fresh-token', user: { id: 1, name: 'Lin Xiao', account: 'linxiao', mustChangePassword: false } })))
    const user = setup()
    await fill(user, 'brand-new-pw', 'brand-new-pw')
    await waitFor(() => expect(token.get()).toBe('fresh-token'))
  })

  it('sameAsTemporary_showsBackendMessage', async () => {
    server.use(http.put('*/api/me/password', () => fail(400, 'VALIDATION', 'Choose a password different from the temporary one.')))
    const user = setup()
    await fill(user, 'temporary-pw', 'temporary-pw')
    expect(await screen.findByText('Choose a password different from the temporary one.')).toBeInTheDocument()
    expect(token.get()).toBe('old-token')
  })

  it('notForced_redirectsHome', async () => {
    token.set('t')
    render(
      <QueryClientProvider client={createQueryClient()}>
        <MemoryRouter initialEntries={['/change-password']}>
          <AuthProvider>
            <Routes>
              <Route path="/change-password" element={<ChangePasswordPage />} />
              <Route path="*" element={<p>HOME</p>} />
            </Routes>
          </AuthProvider>
        </MemoryRouter>
      </QueryClientProvider>,
    )
    expect(await screen.findByText('HOME')).toBeInTheDocument()
    expect(screen.queryByText('Set a new password')).not.toBeInTheDocument()
  })
})
