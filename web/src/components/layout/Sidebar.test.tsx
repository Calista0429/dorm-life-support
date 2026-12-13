import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { renderApp } from '../../test/render'
import { Sidebar } from './Sidebar'
import { room } from '../../test/fixtures'

describe('Sidebar', () => {
  it('links Overview, Expenses and Room & members', () => {
    renderApp(<Sidebar roomId={1} room={room} />)
    expect(screen.getByRole('link', { name: 'Overview' })).toHaveAttribute('href', '/rooms/1')
    expect(screen.getByRole('link', { name: 'Expenses' })).toHaveAttribute('href', '/rooms/1/expenses')
    expect(screen.getByRole('link', { name: 'Room & members' })).toHaveAttribute('href', '/rooms/1/members')
  })

  it('Shared purchases is a link', () => {
    renderApp(<Sidebar roomId={1} room={room} />)
    expect(screen.getByRole('link', { name: 'Shared purchases' })).toHaveAttribute('href', '/rooms/1/purchases')
  })

  it('Repairs is a link', () => {
    renderApp(<Sidebar roomId={1} room={room} />)
    expect(screen.getByRole('link', { name: 'Repairs' })).toHaveAttribute('href', '/rooms/1/repairs')
  })

  it('highlights Expenses on a receipt page', () => {
    renderApp(<Sidebar roomId={1} room={room} />, { route: '/rooms/1/attachments/7' })
    expect(screen.getByRole('link', { name: 'Expenses' })).toHaveClass('bg-nav-active')
    expect(screen.getByRole('link', { name: 'Repairs' })).not.toHaveClass('bg-nav-active')
  })

  it('highlights Repairs, not Expenses, on a viewer opened from a repair photo', () => {
    renderApp(<Sidebar roomId={1} room={room} />, { route: { pathname: '/rooms/1/attachments/7', state: { from: 'repair', repairId: 3 } } })
    expect(screen.getByRole('link', { name: 'Repairs' })).toHaveClass('bg-nav-active')
    expect(screen.getByRole('link', { name: 'Expenses' })).not.toHaveClass('bg-nav-active')
  })

  it('Notifications tooltip says Coming in phase 3', async () => {
    renderApp(<Sidebar roomId={1} room={room} />)
    await userEvent.hover(screen.getByText('Notifications'))
    expect(await screen.findByRole('tooltip')).toHaveTextContent('Coming in phase 3')
  })

  it('renders not-yet-built items as focusable, disabled links without an href', () => {
    renderApp(<Sidebar roomId={1} room={room} />)
    for (const name of ['Monthly reports', 'Notifications']) {
      const item = screen.getByRole('link', { name })
      expect(item).toHaveAttribute('aria-disabled', 'true')
      expect(item).not.toHaveAttribute('href')
      expect(item).toHaveAttribute('tabindex', '0')
    }
  })

  it('does nothing when a disabled item is activated', async () => {
    renderApp(<Sidebar roomId={1} room={room} />)
    const user = userEvent.setup()
    const reports = screen.getByRole('link', { name: 'Monthly reports' })
    await user.click(reports)
    await user.keyboard('{Enter}')
    expect(reports).not.toHaveAttribute('aria-current')
    expect(screen.getByRole('link', { name: 'Overview' })).toHaveAttribute('aria-current', 'page') // route unchanged
  })

  it('opens the tooltip when a disabled item receives keyboard focus', async () => {
    renderApp(<Sidebar roomId={1} room={room} />)
    screen.getByRole('link', { name: 'Monthly reports' }).focus()
    expect(await screen.findByRole('tooltip')).toHaveTextContent('Coming in phase 3')
  })

  it('says phase 3 for Monthly reports', async () => {
    renderApp(<Sidebar roomId={1} room={room} />)
    await userEvent.hover(screen.getByText('Monthly reports'))
    expect(await screen.findByRole('tooltip')).toHaveTextContent('Coming in phase 3')
  })

  it('nameLinksToAccount', () => {
    renderApp(<Sidebar roomId={1} room={room} />)
    const link = screen.getByRole('link', { name: 'Account settings' })
    expect(link).toHaveAttribute('href', '/rooms/1/account')
    expect(link).toHaveTextContent('Lin Xiao')
  })
})
