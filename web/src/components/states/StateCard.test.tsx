import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { StateCard } from './StateCard'

describe('StateCard', () => {
  it('renders the expenseUpdated copy and a primary action that calls onAction', async () => {
    const onAction = vi.fn()
    render(<StateCard preset="expenseUpdated" onAction={onAction} />)
    expect(screen.getByRole('heading', { name: 'Expense updated' })).toBeInTheDocument()
    expect(screen.getByText('The amount or members have changed.')).toBeInTheDocument()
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
})
