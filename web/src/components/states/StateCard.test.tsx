import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { StateCard } from './StateCard'

describe('StateCard', () => {
  it('renders the expenseUpdated copy and a primary action that calls onAction', async () => {
    const onAction = vi.fn()
    render(<StateCard preset="expenseUpdated" onAction={onAction} />)
    expect(screen.getByRole('heading', { name: 'Expense updated' })).toBeInTheDocument()
    expect(screen.getByText('This expense has changed since you opened it.')).toBeInTheDocument()
    expect(screen.getByText('Review the latest version.')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'View latest expense' }))
    expect(onAction).toHaveBeenCalledTimes(1)
  })

  it('renders the noRoomAccess copy', () => {
    render(<StateCard preset="noRoomAccess" onAction={() => {}} />)
    expect(screen.getByRole('heading', { name: 'Room access denied' })).toBeInTheDocument()
    expect(screen.getByText('You are no longer in this room.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Switch room' })).toBeInTheDocument()
  })

  it('lets callers supply dynamic body lines', () => {
    render(<StateCard preset="shareMismatch" lines={['Allocated ¥50.00 of ¥100.00.', 'Adjust the remaining ¥50.00 to continue.']} />)
    expect(screen.getByText('Allocated ¥50.00 of ¥100.00.')).toBeInTheDocument()
  })

  it('renders the loadFailed copy for a failed read', async () => {
    const onAction = vi.fn()
    render(<StateCard preset="loadFailed" onAction={onAction} />)
    expect(screen.getByRole('heading', { name: "Couldn't load this page" })).toBeInTheDocument()
    expect(screen.getByText('Your data is safe.')).toBeInTheDocument()
    expect(screen.getByText('Check your connection and try again.')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(onAction).toHaveBeenCalledTimes(1)
  })
})
