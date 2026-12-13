import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http } from 'msw'
import { describe, expect, it } from 'vitest'
import { AuthProvider } from '../../auth/AuthProvider'
import { token } from '../../auth/token'
import { ToastProvider } from '../../components/ui/Toast'
import { createQueryClient } from '../../api/queryClient'
import { ok } from '../../test/handlers'
import { fail, server } from '../../test/server'
import { QueryClientProvider } from '@tanstack/react-query'
import { render } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { AccountPage } from './AccountPage'

function setup(queryClient = createQueryClient()) {
  token.set('old-token')
  render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <ToastProvider>
          <AuthProvider>
            <AccountPage />
          </AuthProvider>
        </ToastProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  )
  return userEvent.setup()
}

async function fill(user: ReturnType<typeof userEvent.setup>) {
  await user.type(await screen.findByLabelText('Current password'), 'old-password')
  await user.type(screen.getByLabelText('New password'), 'brand-new-pw')
  await user.type(screen.getByLabelText('Confirm new password'), 'brand-new-pw')
  await user.click(screen.getByRole('button', { name: 'Change password' }))
}

describe('AccountPage', () => {
  it('shows the name and account', async () => {
    setup()
    expect(await screen.findByText('Lin Xiao · linxiao')).toBeInTheDocument()
  })

  it('wrongCurrent_showsUnderField_andStaysSignedIn', async () => {
    server.use(http.put('*/api/me/password', () => fail(400, 'VALIDATION', 'Current password is incorrect.')))
    const user = setup()
    await fill(user)
    const msg = await screen.findByText('Current password is incorrect.')
    expect(screen.getByLabelText('Current password')).toHaveAccessibleDescription(msg.textContent!)
    expect(token.get()).toBe('old-token')
  })

  it('success_toastAndNewToken', async () => {
    server.use(http.put('*/api/me/password', () => ok({ token: 'fresh-token', user: { id: 1, name: 'Lin Xiao', account: 'linxiao', mustChangePassword: false } })))
    const user = setup()
    await fill(user)
    expect(await screen.findByText('Password changed. Other devices were signed out.')).toBeInTheDocument()
    await waitFor(() => expect(token.get()).toBe('fresh-token'))
    expect(screen.getByLabelText('Current password')).toHaveValue('')
  })

  it('keepsNoPasswordInTheMutationCache', async () => {
    const queryClient = createQueryClient()
    server.use(http.put('*/api/me/password', () => ok({ token: 'fresh-token', user: { id: 1, name: 'Lin Xiao', account: 'linxiao', mustChangePassword: false } })))
    const user = setup(queryClient)
    await fill(user)
    await screen.findByText('Password changed. Other devices were signed out.')
    await waitFor(() => expect(JSON.stringify(queryClient.getMutationCache().getAll().map((m) => m.state.variables))).not.toMatch(/old-password|brand-new-pw/))
  })

  it('keepsNoPasswordInTheMutationCacheAfterAFailure', async () => {
    const queryClient = createQueryClient()
    server.use(http.put('*/api/me/password', () => fail(400, 'VALIDATION', 'Current password is incorrect.')))
    const user = setup(queryClient)
    await fill(user)
    await screen.findByText('Current password is incorrect.')
    await waitFor(() => expect(JSON.stringify(queryClient.getMutationCache().getAll().map((m) => m.state.variables))).not.toMatch(/old-password|brand-new-pw/))
  })
})
