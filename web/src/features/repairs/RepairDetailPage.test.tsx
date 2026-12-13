import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http } from 'msw'
import { Route, Routes, useLocation } from 'react-router'
import { describe, expect, it } from 'vitest'
import type { RepairDetailVO, RepairPermissionsVO, RepairStatus, RepairUpdateVO } from '../../api/types'
import { fail, ok } from '../../test/handlers'
import { roomAsMember } from '../../test/fixtures'
import { renderApp } from '../../test/render'
import { server } from '../../test/server'
import { ReceiptPage } from '../attachments/ReceiptPage'
import { RepairDetailPage } from './RepairDetailPage'
import { RepairDonePage } from './RepairDonePage'

const NO_PERMS: RepairPermissionsVO = {
  canAdvance: false,
  canReview: false,
  canWithdraw: false,
  hasLinkedCosts: false,
  canAddNote: false,
  canEditAssignee: false,
  canAddPhoto: false,
  canRecordCost: false,
}
const OPEN: RepairPermissionsVO = { ...NO_PERMS, canAdvance: true, canWithdraw: true, canAddNote: true, canEditAssignee: true, canAddPhoto: true, canRecordCost: true }

const updates: RepairUpdateVO[] = [
  { id: 3, actorName: 'Chen Yi', fromStatus: null, toStatus: null, note: 'Valve replaced. Leak testing is underway.', createdAt: '2026-12-09T02:32:00Z' },
  { id: 2, actorName: 'Xu Ning', fromStatus: 'ACCEPTED', toStatus: 'IN_PROGRESS', note: null, createdAt: '2026-12-09T01:20:00Z' },
  { id: 1, actorName: 'Zhou Yu', fromStatus: null, toStatus: 'SUBMITTED', note: null, createdAt: '2026-12-08T12:14:00Z' },
]

function detail(status: RepairStatus, over: Partial<RepairDetailVO> = {}): RepairDetailVO {
  const closed = status === 'DONE' || status === 'CANCELLED'
  return {
    id: 7,
    code: 'R-202612-003',
    title: 'Leaking balcony tap',
    location: 'Balcony / Tap',
    description: 'Keeps dripping when closed.',
    status,
    reporter: { id: 2, name: 'Zhou Yu' },
    assigneeName: null,
    assigneePhone: null,
    createdAt: '2026-12-08T12:14:00Z',
    updatedAt: '2026-12-09T02:32:00Z',
    closedAt: closed ? '2026-12-09T03:00:00Z' : null,
    photos: [],
    updates,
    linkedExpenses: [],
    permissions: closed ? NO_PERMS : OPEN,
    ...over,
  }
}

function Where() {
  return <p data-testid="url">{useLocation().pathname + useLocation().search}</p>
}
function renderDetail(initial: RepairDetailVO, { member = false } = {}) {
  let current = initial
  server.use(http.get('*/api/rooms/1/repairs/7', () => ok(current)))
  if (member) server.use(http.get('*/api/rooms/1', () => ok(roomAsMember)))
  const utils = renderApp(
    <Routes>
      <Route path="repairs/:id" element={<RepairDetailPage />} />
      <Route path="repairs/:id/done" element={<RepairDonePage />} />
      <Route path="attachments/:attachmentId" element={<ReceiptPage />} />
      <Route path="*" element={<Where />} />
    </Routes>,
    { route: '/rooms/1/repairs/7' },
  )
  return { ...utils, set: (next: RepairDetailVO) => (current = next) }
}
const setup = () => userEvent.setup({ applyAccept: false })
const heading = (name: string) => screen.findByRole('heading', { name })

/** Records a POST body and answers with `reply`. */
function capture(path: string, reply: () => RepairDetailVO | Response, method: 'post' | 'put' = 'post') {
  const calls: { body: unknown; key: string | null }[] = []
  server.use(
    http[method](`*/api/rooms/1/repairs/7/${path}`, async ({ request }) => {
      calls.push({ body: await request.json(), key: request.headers.get('Idempotency-Key') })
      const r = reply()
      return r instanceof Response ? r : ok(r)
    }),
  )
  return calls
}

describe('RepairDetailPage', () => {
  it('timeline renders updateLine for each update, newest first', async () => {
    renderDetail(detail('IN_PROGRESS'))
    const items = within(await screen.findByRole('list', { name: 'Progress updates' })).getAllByRole('listitem')
    expect(items).toHaveLength(3)
    expect(items[0]).toHaveTextContent('Chen Yi · Progress update')
    expect(items[0]).toHaveTextContent('Valve replaced. Leak testing is underway.')
    expect(items[1]).toHaveTextContent('Repair started · recorded by Xu Ning')
    expect(items[2]).toHaveTextContent('Zhou Yu · Issue reported')
  })

  it('stepper highlights current status', async () => {
    renderDetail(detail('IN_PROGRESS'))
    const steps = within(await screen.findByRole('list', { name: 'Repair progress' })).getAllByRole('listitem')
    expect(steps.map((s) => s.textContent)).toEqual(['Submitted', 'Accepted', 'In progress', 'Review due', 'Completed'])
    expect(steps.filter((s) => s.getAttribute('aria-current') === 'step')).toHaveLength(1)
    expect(steps[2]).toHaveAttribute('aria-current', 'step')
  })

  it('status banner reads per status', async () => {
    renderDetail(detail('IN_PROGRESS', { assigneeName: 'Wang' }))
    expect(await heading('Wang is working on it')).toBeInTheDocument()
  })

  it('banner without an assignee reads Repair in progress', async () => {
    renderDetail(detail('IN_PROGRESS'))
    expect(await heading('Repair in progress')).toBeInTheDocument()
  })

  it.each([
    ['SUBMITTED', 'Mark accepted', 'ACCEPTED'],
    ['ACCEPTED', 'Mark started', 'IN_PROGRESS'],
    ['IN_PROGRESS', 'Mark work done', 'REVIEW'],
  ] as const)('%s shows %s and posts the transition', async (status, label, to) => {
    const user = setup()
    const calls = capture('status', () => detail(to))
    renderDetail(detail(status))
    await user.click(await screen.findByRole('button', { name: label }))
    await waitFor(() => expect(calls).toHaveLength(1))
    expect(calls[0].body).toEqual({ expectedStatus: status, toStatus: to })
  })

  it('REVIEW + canReview shows Accept repair and Still an issue · Reopen; reopen needs a reason', async () => {
    const user = setup()
    const calls = capture('status', () => detail('IN_PROGRESS'))
    renderDetail(detail('REVIEW', { permissions: { ...OPEN, canAdvance: false, canReview: true } }))
    expect(await screen.findByRole('button', { name: 'Accept repair' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Still an issue · Reopen' }))
    const dialog = within(await screen.findByRole('dialog'))
    const submit = dialog.getByRole('button', { name: 'Reopen' })
    expect(submit).toBeDisabled()
    await user.type(dialog.getByLabelText('Reason'), 'Still dripping')
    expect(submit).toBeEnabled()
    await user.click(submit)
    await waitFor(() => expect(calls).toHaveLength(1))
    expect(calls[0].body).toEqual({ expectedStatus: 'REVIEW', toStatus: 'IN_PROGRESS', note: 'Still dripping' })
  })

  it('REVIEW without canReview shows Waiting for {reporter} to review', async () => {
    renderDetail(detail('REVIEW', { permissions: { ...OPEN, canAdvance: false, canReview: false } }), { member: true })
    expect(await screen.findByText('Waiting for Zhou Yu to review')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Accept repair' })).not.toBeInTheDocument()
  })

  it('Accept repair navigates to /repairs/:id/done', async () => {
    const user = setup()
    capture('status', () => detail('DONE'))
    const { set } = renderDetail(detail('REVIEW', { permissions: { ...OPEN, canAdvance: false, canReview: true } }))
    const accept = await screen.findByRole('button', { name: 'Accept repair' })
    set(detail('DONE')) // what the server now serves; the done page only shows for a DONE ticket
    await user.click(accept)
    // The detail page's own DONE banner is also headed "Repair complete" and shows for a moment before the route
    // changes, so wait for something only the done page has.
    expect(await heading('One less thing to worry about.')).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1, name: 'Repair complete' })).toBeInTheDocument()
    expect(screen.getByText('Ticket R-202612-003 is closed. Its history stays in your room.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Back to repair board' })).toHaveAttribute('href', '/rooms/1/repairs')
  })

  it('409 REPAIR_UPDATED shows the repairUpdated card; View latest refetches', async () => {
    const user = setup()
    capture('status', () => fail(409, 'REPAIR_UPDATED', 'This ticket was just updated'))
    const { set } = renderDetail(detail('ACCEPTED'))
    await user.click(await screen.findByRole('button', { name: 'Mark started' }))
    expect(await heading('This ticket was just updated')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Mark started' })).not.toBeInTheDocument()
    set(detail('IN_PROGRESS', { assigneeName: 'Wang' }))
    await user.click(screen.getByRole('button', { name: 'View latest' }))
    expect(await heading('Wang is working on it')).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'This ticket was just updated' })).not.toBeInTheDocument()
  })

  it('409 on Accept repair shows the card and does not navigate to the done page', async () => {
    const user = setup()
    capture('status', () => fail(409, 'REPAIR_UPDATED', 'This ticket was just updated'))
    renderDetail(detail('REVIEW', { permissions: { ...OPEN, canAdvance: false, canReview: true } }))
    await user.click(await screen.findByRole('button', { name: 'Accept repair' }))
    expect(await heading('This ticket was just updated')).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'One less thing to worry about.' })).not.toBeInTheDocument()
    expect(screen.queryByTestId('url')).not.toBeInTheDocument() // still on the detail route
    expect(screen.getByRole('heading', { name: 'Leaking balcony tap' })).toBeInTheDocument()
  })

  it('Withdraw is hidden for a roommate who is not the reporter or an admin', async () => {
    renderDetail(detail('SUBMITTED', { reporter: { id: 2, name: 'Zhou Yu' } }), { member: true })
    await screen.findByRole('button', { name: 'Mark accepted' })
    expect(screen.queryByRole('button', { name: 'Withdraw ticket' })).not.toBeInTheDocument()
  })

  it('Withdraw shows to the admin; disabled with a hint while costs are linked', async () => {
    renderDetail(detail('SUBMITTED', { permissions: { ...OPEN, canWithdraw: false, hasLinkedCosts: true } }))
    const button = await screen.findByRole('button', { name: 'Withdraw ticket' })
    expect(button).toBeDisabled()
    expect(screen.getByText('Void the linked repair costs first.')).toBeInTheDocument()
  })

  it('Withdraw is hidden on a closed ticket even for the admin', async () => {
    renderDetail(detail('DONE'))
    await heading('Repair complete')
    expect(screen.queryByRole('button', { name: 'Withdraw ticket' })).not.toBeInTheDocument()
  })

  it('Withdraw posts the reason for the reporter', async () => {
    const user = setup()
    const calls = capture('status', () => detail('CANCELLED'))
    renderDetail(detail('SUBMITTED', { reporter: { id: 1, name: 'Lin Xiao' } }), { member: true })
    await user.click(await screen.findByRole('button', { name: 'Withdraw ticket' }))
    const dialog = within(await screen.findByRole('dialog'))
    await user.type(dialog.getByLabelText('Reason'), 'Fixed it myself')
    await user.click(dialog.getByRole('button', { name: 'Withdraw' }))
    await waitFor(() => expect(calls).toHaveLength(1))
    expect(calls[0].body).toEqual({ expectedStatus: 'SUBMITTED', toStatus: 'CANCELLED', note: 'Fixed it myself' })
  })

  it('note composer posts with an Idempotency-Key and clears', async () => {
    const user = setup()
    const calls = capture('notes', () => detail('IN_PROGRESS'))
    renderDetail(detail('IN_PROGRESS'))
    const box = await screen.findByLabelText('Progress note')
    await user.type(box, 'Plumber coming at 5')
    await user.click(screen.getByRole('button', { name: 'Post note' }))
    await waitFor(() => expect(calls).toHaveLength(1))
    expect(calls[0].body).toEqual({ note: 'Plumber coming at 5' })
    expect(calls[0].key).toBeTruthy()
    await waitFor(() => expect(box).toHaveValue(''))
  })

  it('note retry reuses the key; the next note gets a fresh one', async () => {
    const user = setup()
    let n = 0
    const calls = capture('notes', () => (++n === 1 ? fail(500, 'INTERNAL', 'Server error') : detail('IN_PROGRESS')))
    renderDetail(detail('IN_PROGRESS'))
    const box = await screen.findByLabelText('Progress note')
    await user.type(box, 'First')
    await user.click(screen.getByRole('button', { name: 'Post note' }))
    await screen.findByRole('alert')
    expect(box).toHaveValue('First')
    await user.click(screen.getByRole('button', { name: 'Post note' }))
    await waitFor(() => expect(calls).toHaveLength(2))
    expect(calls[1].key).toBe(calls[0].key)
    await waitFor(() => expect(box).toHaveValue(''))
    await user.type(box, 'Second')
    await user.click(screen.getByRole('button', { name: 'Post note' }))
    await waitFor(() => expect(calls).toHaveLength(3))
    expect(calls[2].key).not.toBe(calls[0].key)
  })

  it('assignee dialog saves name and phone', async () => {
    const user = setup()
    const calls = capture('assignee', () => detail('IN_PROGRESS', { assigneeName: 'Wang', assigneePhone: '13800000000' }), 'put')
    const { set } = renderDetail(detail('IN_PROGRESS'))
    const edit = await screen.findByRole('button', { name: 'Edit assignee' })
    set(detail('IN_PROGRESS', { assigneeName: 'Wang', assigneePhone: '13800000000' })) // what the refetch after the save returns
    await user.click(edit)
    const dialog = within(await screen.findByRole('dialog'))
    await user.type(dialog.getByLabelText('Name'), 'Wang')
    await user.type(dialog.getByLabelText('Phone'), '13800000000')
    await user.click(dialog.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(calls).toHaveLength(1))
    expect(calls[0].body).toEqual({ name: 'Wang', phone: '13800000000' })
    expect(await screen.findByText('13800000000')).toBeInTheDocument()
  })

  it('assignee dialog drops discarded text when reopened', async () => {
    const user = setup()
    renderDetail(detail('IN_PROGRESS', { assigneeName: 'Wang', assigneePhone: '138' }))
    await user.click(await screen.findByRole('button', { name: 'Edit assignee' }))
    let dialog = within(await screen.findByRole('dialog'))
    await user.type(dialog.getByLabelText('Name'), ' Extra')
    expect(dialog.getByLabelText('Name')).toHaveValue('Wang Extra')
    await user.click(dialog.getByRole('button', { name: 'Cancel' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    await user.click(screen.getByRole('button', { name: 'Edit assignee' }))
    dialog = within(await screen.findByRole('dialog'))
    expect(dialog.getByLabelText('Name')).toHaveValue('Wang')
    expect(dialog.getByLabelText('Phone')).toHaveValue('138')
  })

  it('Add photo uploads then attaches the photo', async () => {
    const user = setup()
    const calls = capture('photos', () => detail('IN_PROGRESS'))
    server.use(http.post('*/api/rooms/1/attachments', () => ok({ id: 55, fileName: 'a.jpg', contentType: 'image/jpeg', size: 10 })))
    renderDetail(detail('IN_PROGRESS'))
    await screen.findByRole('button', { name: 'Add photo' })
    await user.upload(screen.getByLabelText('Add photo file'), new File(['x'], 'a.jpg', { type: 'image/jpeg' }))
    await waitFor(() => expect(calls).toHaveLength(1))
    expect(calls[0].body).toEqual({ attachmentId: 55 })
  })

  it('a site photo opens the viewer as Photo with Back to ticket', async () => {
    const user = setup()
    renderDetail(detail('IN_PROGRESS', { photos: [{ id: 55, fileName: 'tap.jpg', contentType: 'image/jpeg', size: 10 }] }))
    await user.click(await screen.findByRole('link', { name: 'Photo 1' }))
    expect(await heading('Photo')).toBeInTheDocument()
    await user.click(screen.getByRole('link', { name: 'Back to ticket' }))
    expect(await heading('Leaking balcony tap')).toBeInTheDocument()
  })

  it('Add photo hidden at 6 photos', async () => {
    const photos = Array.from({ length: 6 }, (_, i) => ({ id: 100 + i, fileName: `p${i}.jpg`, contentType: 'image/jpeg', size: 10 }))
    renderDetail(detail('IN_PROGRESS', { photos }))
    await screen.findByRole('img', { name: 'Photo 6' })
    expect(screen.queryByRole('button', { name: 'Add photo' })).not.toBeInTheDocument()
  })

  it('Linked expenses lists code, total and settle line', async () => {
    renderDetail(
      detail('IN_PROGRESS', {
        linkedExpenses: [
          { id: 31, code: 'E-202612-009', title: 'Tap valve', totalAmount: '48.00', settledCount: 1, participantCount: 4, paymentState: 'PARTIAL' },
          { id: 32, code: 'E-202612-010', title: 'Plumber', totalAmount: '80.00', settledCount: 4, participantCount: 4, paymentState: 'SETTLED' },
        ],
      }),
    )
    const first = await screen.findByRole('link', { name: /E-202612-009/ })
    expect(first).toHaveAttribute('href', '/rooms/1/expenses/31')
    expect(first).toHaveTextContent('¥ 48.00')
    expect(first).toHaveTextContent('1/4 settled')
    expect(screen.getByRole('link', { name: /E-202612-010/ })).toHaveTextContent('All settled')
  })

  it('no linked expenses shows None and the separate-confirmation hint', async () => {
    renderDetail(detail('IN_PROGRESS'))
    expect(await screen.findByText('None')).toBeInTheDocument()
    expect(screen.getByText('Record and confirm repair costs separately.')).toBeInTheDocument()
  })

  it('Record repair cost links to /expenses/new?repairId={id}', async () => {
    renderDetail(detail('IN_PROGRESS'))
    expect(await screen.findByRole('link', { name: 'Record repair cost' })).toHaveAttribute('href', '/rooms/1/expenses/new?repairId=7')
  })

  it('closed ticket shows no composer or actions', async () => {
    renderDetail(detail('DONE'))
    await heading('Repair complete')
    expect(screen.queryByLabelText('Progress note')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Mark |Accept repair|Reopen|Withdraw|Add photo|Edit assignee/ })).not.toBeInTheDocument()
  })

  it('has no Priority row', async () => {
    renderDetail(detail('IN_PROGRESS'))
    await screen.findByText('Ticket details')
    expect(screen.queryByText(/priority/i)).not.toBeInTheDocument()
  })
})

describe('RepairDonePage', () => {
  it('shows the Repair complete heading, the ticket code line and Back to repair board', async () => {
    server.use(http.get('*/api/rooms/1/repairs/7', () => ok(detail('DONE'))))
    renderApp(
      <Routes>
        <Route path="repairs/:id/done" element={<RepairDonePage />} />
      </Routes>,
      { route: '/rooms/1/repairs/7/done' },
    )
    expect(await heading('Repair complete')).toBeInTheDocument()
    expect(screen.getByText('Leaking balcony tap accepted. Room progress is up to date.')).toBeInTheDocument()
    expect(screen.getByText('Ticket R-202612-003 is closed. Its history stays in your room.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Back to repair board' })).toBeInTheDocument()
  })
})

describe('RepairDonePage guards', () => {
  const renderDone = () =>
    renderApp(
      <Routes>
        <Route path="repairs/:id/done" element={<RepairDonePage />} />
        <Route path="repairs/:id" element={<p>Detail page</p>} />
        <Route path="*" element={<p>Fallback</p>} />
      </Routes>,
      { route: '/rooms/1/repairs/7/done' },
    )

  it('sends a ticket that is not DONE back to its detail page', async () => {
    server.use(http.get('*/api/rooms/1/repairs/7', () => ok(detail('IN_PROGRESS'))))
    renderDone()
    expect(await screen.findByText('Detail page')).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Repair complete' })).not.toBeInTheDocument()
  })

  it('shows the not-found state for a missing ticket', async () => {
    server.use(http.get('*/api/rooms/1/repairs/7', () => fail(404, 'NOT_FOUND', 'Not found')))
    renderDone()
    expect(await screen.findByRole('heading', { name: 'Page not found' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument()
  })
})
