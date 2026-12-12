import { render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import App from './App'
import { token } from './auth/token'

beforeEach(() => token.set('test-token'))
afterEach(() => {
  token.clear()
  window.history.pushState({}, '', '/')
})

describe('App routes', () => {
  it('shows a calm not-found card with a way back for an unknown page inside a room', async () => {
    window.history.pushState({}, '', '/rooms/1/not-a-page')
    render(<App />)
    expect(await screen.findByRole('heading', { name: 'Page not found' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Back to overview' })).toHaveAttribute('href', '/rooms/1')
  })
})
