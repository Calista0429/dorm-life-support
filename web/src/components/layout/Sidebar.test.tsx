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

  it('renders phase 2/3 items as disabled, non-link entries', () => {
    renderApp(<Sidebar roomId={1} room={room} />)
    for (const name of ['Shared purchases', 'Repairs', 'Monthly reports']) {
      expect(screen.queryByRole('link', { name })).not.toBeInTheDocument()
      const item = screen.getByText(name).closest('[aria-disabled]')
      expect(item).toHaveAttribute('aria-disabled', 'true')
      expect(item).not.toHaveAttribute('tabindex')
    }
  })

  it('explains the disabled items in a tooltip', async () => {
    renderApp(<Sidebar roomId={1} room={room} />)
    await userEvent.hover(screen.getByText('Repairs'))
    expect(await screen.findByRole('tooltip')).toHaveTextContent('Coming in phase 2')
  })

  it('says phase 3 for Monthly reports', async () => {
    renderApp(<Sidebar roomId={1} room={room} />)
    await userEvent.hover(screen.getByText('Monthly reports'))
    expect(await screen.findByRole('tooltip')).toHaveTextContent('Coming in phase 3')
  })
})
