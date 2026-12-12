import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { remainderNote } from '../../lib/split'
import { SplitPreview, type SplitPreviewProps } from './SplitPreview'

const members = [
  { userId: 1, name: 'Lin Xiao', isMe: true },
  { userId: 2, name: 'Zhou Yu' },
  { userId: 3, name: 'Chen Yi' },
  { userId: 4, name: 'Xu Ning' },
]

function setup(over: Partial<SplitPreviewProps> = {}) {
  const props: SplitPreviewProps = {
    members,
    selected: [1, 2, 3],
    amount: '100.00',
    method: 'EQUAL',
    shares: {},
    locked: false,
    onMethodChange: vi.fn(),
    onToggle: vi.fn(),
    onShareChange: vi.fn(),
    onShareBlur: vi.fn(),
    submitLabel: 'Request confirmation',
    submitting: false,
    submitDisabled: false,
    ...over,
  }
  render(<SplitPreview {...props} />)
  return props
}

describe('SplitPreview', () => {
  it('splits 100.00 across three members with the remainder note and the allocated total', () => {
    setup()
    const rows = screen.getAllByRole('listitem')
    expect(within(rows[0]).getByText('¥ 33.34')).toBeInTheDocument()
    expect(within(rows[1]).getByText('¥ 33.33')).toBeInTheDocument()
    expect(within(rows[2]).getByText('¥ 33.33')).toBeInTheDocument()
    expect(screen.getByText(remainderNote('Lin Xiao'))).toBeInTheDocument()
    expect(screen.getByText('Allocated total')).toBeInTheDocument()
    expect(screen.getByText('¥ 100.00')).toBeInTheDocument()
    expect(screen.getByText('3 members selected. Shares match the total.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Request confirmation' })).toBeEnabled()
  })

  it('shows "Not included" for an unchecked member', () => {
    setup()
    const xu = screen.getAllByRole('listitem')[3]
    expect(within(xu).getByText('Not included')).toBeInTheDocument()
    expect(within(xu).getByRole('checkbox')).not.toBeChecked()
  })

  it('names every member who gets an extra cent', () => {
    setup({ amount: '100.02', selected: [1, 2, 3, 4] })
    expect(screen.getByText(remainderNote(['Lin Xiao', 'Zhou Yu']))).toBeInTheDocument()
  })

  it('has no remainder note when the split is even', () => {
    setup({ amount: '99.00' })
    expect(screen.queryByText(remainderNote('Lin Xiao'))).not.toBeInTheDocument()
  })

  it('flags custom shares that fall short of the total, and disables submit', () => {
    setup({ method: 'CUSTOM', shares: { 1: '33.33', 2: '33.33', 3: '33.33' } })
    expect(screen.getByRole('alert')).toHaveTextContent('Shares add up to ¥ 99.99, total is ¥ 100.00 (¥ 0.01 short).')
    expect(screen.getByRole('button', { name: 'Request confirmation' })).toBeDisabled()
  })

  it('says "over" when custom shares exceed the total', () => {
    setup({ method: 'CUSTOM', shares: { 1: '50.00', 2: '33.34', 3: '33.33' } })
    expect(screen.getByRole('alert')).toHaveTextContent('Shares add up to ¥ 116.67, total is ¥ 100.00 (¥ 16.67 over).')
  })

  it('accepts custom shares that add up, with one labelled input per selected member', () => {
    setup({ method: 'CUSTOM', shares: { 1: '50.00', 2: '30.00', 3: '20.00' } })
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.getByLabelText('Share for Zhou Yu')).toHaveValue('30.00')
    expect(screen.queryByLabelText('Share for Xu Ning')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Request confirmation' })).toBeEnabled()
  })

  it('rejects a custom share below 0.01', () => {
    setup({ method: 'CUSTOM', shares: { 1: '99.99', 2: '0.01', 3: '0.00' } })
    expect(screen.getByRole('alert')).toHaveTextContent('Every share must be at least ¥ 0.01.')
    expect(screen.getByRole('button', { name: 'Request confirmation' })).toBeDisabled()
  })

  it('explains an equal split that leaves a member under 0.01', () => {
    setup({ amount: '0.02' })
    expect(screen.getByRole('alert')).toHaveTextContent('Every share must be at least ¥ 0.01.')
    expect(screen.getByRole('button', { name: 'Request confirmation' })).toBeDisabled()
  })

  it('asks for at least one member and disables submit', () => {
    setup({ selected: [] })
    expect(screen.getByText('Select at least one member.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Request confirmation' })).toBeDisabled()
  })

  it('reports toggles and method changes', async () => {
    const user = userEvent.setup()
    const props = setup()
    await user.click(screen.getByRole('checkbox', { name: 'Xu Ning' }))
    expect(props.onToggle).toHaveBeenCalledWith(4, true)
    await user.click(screen.getByRole('button', { name: 'Custom amounts' }))
    expect(props.onMethodChange).toHaveBeenCalledWith('CUSTOM')
  })

  it('lists a member who left with a "(left)" suffix and cannot be re-added once unchecked', () => {
    setup({ members: [...members, { userId: 9, name: 'Wu Qi', left: true }], selected: [1, 9] })
    const row = screen.getByRole('checkbox', { name: 'Wu Qi (left)' })
    expect(row).toBeChecked()
    expect(row).toBeEnabled()
  })

  it('disables the left member checkbox when unchecked', () => {
    setup({ members: [...members, { userId: 9, name: 'Wu Qi', left: true }], selected: [1] })
    expect(screen.getByRole('checkbox', { name: 'Wu Qi (left)' })).toBeDisabled()
  })

  it('disables method, checkboxes and share inputs when locked', () => {
    setup({ locked: true, method: 'CUSTOM', shares: { 1: '50.00', 2: '30.00', 3: '20.00' } })
    expect(screen.getByRole('button', { name: 'Split equally' })).toBeDisabled()
    expect(screen.getByRole('checkbox', { name: 'Zhou Yu' })).toBeDisabled()
    expect(screen.getByLabelText('Share for Zhou Yu')).toBeDisabled()
  })
})
