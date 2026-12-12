import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { Badge, StatusBadge, type StatusBadgeProps } from './Badge'
import { Button } from './Button'

describe('Button', () => {
  it('is a real button; loading shows Submitting…, sets aria-busy and disables it', async () => {
    const onClick = vi.fn()
    const { rerender } = render(<Button onClick={onClick}>Save</Button>)
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(onClick).toHaveBeenCalledTimes(1)

    rerender(<Button loading onClick={onClick}>Save</Button>)
    const busy = screen.getByRole('button', { name: 'Submitting…' })
    expect(busy).toBeDisabled()
    expect(busy).toHaveAttribute('aria-busy', 'true')
  })
})

describe('StatusBadge', () => {
  it.each([
    ['confirm', 'PENDING', 'Pending'],
    ['confirm', 'CONFIRMED', 'Confirmed'],
    ['confirm', 'DISPUTED', 'Concern raised'],
    ['payment', 'UNPAID', 'Unpaid'],
    ['payment', 'PENDING_VERIFY', 'Awaiting verification'],
    ['payment', 'SETTLED', 'Settled'],
    ['payment', 'ADVANCED', 'Paid upfront'],
  ] as const)('%s %s renders "%s" as text', (kind, value, label) => {
    render(<StatusBadge {...({ kind, value } as StatusBadgeProps)} />)
    expect(screen.getByText(label)).toBeInTheDocument()
  })

  it('renders expense progress', () => {
    const { rerender } = render(<StatusBadge kind="expense" confirmedCount={2} participantCount={4} />)
    expect(screen.getByText('2/4 confirmed')).toBeInTheDocument()
    rerender(<StatusBadge kind="expense" confirmedCount={4} participantCount={4} />)
    expect(screen.getByText('All confirmed')).toBeInTheDocument()
  })

  it('Badge applies the tone', () => {
    render(<Badge tone="amber">Hello</Badge>)
    expect(screen.getByText('Hello').className).toContain('text-amber')
  })
})
