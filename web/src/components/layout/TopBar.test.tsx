import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { room } from '../../test/fixtures'
import { renderApp } from '../../test/render'
import { TopBar } from './TopBar'

describe('TopBar', () => {
  it('renders the bell as a real, focusable but inert button with a tooltip', async () => {
    renderApp(<TopBar room={room} />)
    const bell = screen.getByRole('button', { name: 'Notifications' })
    expect(bell.tagName).toBe('BUTTON')
    expect(bell).toHaveAttribute('aria-disabled', 'true')
    expect(bell).not.toBeDisabled()
    await userEvent.tab() // first tab stop in the top bar is the bell (sync status has none when ok)
    expect(bell).toHaveFocus()
    expect(await screen.findByRole('tooltip')).toHaveTextContent('Coming in phase 2')
  })
})
