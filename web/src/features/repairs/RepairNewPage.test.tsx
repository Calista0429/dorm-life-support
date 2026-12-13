import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http } from 'msw'
import { Route, Routes, useLocation } from 'react-router'
import { describe, expect, it } from 'vitest'
import { checkPhoto } from '../../api/hooks/useUpload'
import { fail, ok } from '../../test/handlers'
import { renderApp } from '../../test/render'
import { server } from '../../test/server'
import { RepairNewPage } from './RepairNewPage'

function Where() {
  return <p data-testid="url">{useLocation().pathname}</p>
}
const renderForm = () =>
  renderApp(
    <Routes>
      <Route path="repairs/new" element={<RepairNewPage />} />
      <Route path="*" element={<Where />} />
    </Routes>,
    { route: '/rooms/1/repairs/new' },
  )

const jpg = (name = 'tap.jpg') => new File(['x'], name, { type: 'image/jpeg' })
const setup = () => userEvent.setup({ applyAccept: false })
const created = { id: 77, code: 'R-202612-004' }

function serveUploads() {
  let n = 900
  const uploaded: number[] = []
  server.use(
    http.post('*/api/rooms/1/attachments', () => {
      const id = ++n
      uploaded.push(id)
      return ok({ id, fileName: `p${id}.jpg`, contentType: 'image/jpeg', size: 1000 })
    }),
  )
  return uploaded
}
async function fillValid(user: ReturnType<typeof setup>) {
  await user.type(await screen.findByLabelText(/issue title/i), 'Leaking tap')
  await user.type(screen.getByLabelText(/location/i), 'Balcony')
  await user.type(screen.getByLabelText(/description/i), 'Keeps dripping when closed.')
}
const submit = (user: ReturnType<typeof setup>) => user.click(screen.getByRole('button', { name: 'Report an issue' }))

describe('checkPhoto', () => {
  it('accepts JPG/PNG, rejects PDF and oversize', () => {
    expect(checkPhoto({ name: 'a.png', type: 'image/png', size: 1 })).toBeNull()
    expect(checkPhoto({ name: 'a.pdf', type: 'application/pdf', size: 1 })).toBe('TYPE')
    expect(checkPhoto({ name: 'a.jpg', type: 'image/jpeg', size: 10_485_761 })).toBe('SIZE')
  })
})

describe('RepairNewPage', () => {
  it('requires title, location, description with length limits', async () => {
    const user = setup()
    renderForm()
    await screen.findByLabelText(/issue title/i)
    await submit(user)
    expect(await screen.findByText('Enter a title')).toBeInTheDocument()
    expect(screen.getByText('Enter a location')).toBeInTheDocument()
    expect(screen.getByText('Describe the issue')).toBeInTheDocument()
    await user.type(screen.getByLabelText(/issue title/i), 'x'.repeat(41))
    await user.type(screen.getByLabelText(/location/i), 'y'.repeat(41))
    await user.type(screen.getByLabelText(/description/i), 'z'.repeat(501))
    await submit(user)
    await screen.findByText('Use 500 characters or fewer')
    expect(screen.getAllByText('Use 40 characters or fewer')).toHaveLength(2)
    expect(screen.getByText('Use 500 characters or fewer')).toBeInTheDocument()
  })

  it('rejects a PDF photo and a 7th photo client-side', async () => {
    const user = setup()
    const uploaded = serveUploads()
    renderForm()
    const input = await screen.findByLabelText('Photo files')
    await user.upload(input, new File(['x'], 'scan.pdf', { type: 'application/pdf' }))
    expect(await screen.findByText('Photos must be JPG or PNG.')).toBeInTheDocument()
    expect(uploaded).toHaveLength(0)
    await user.upload(input, Array.from({ length: 6 }, (_, i) => jpg(`p${i}.jpg`)))
    await waitFor(() => expect(screen.getAllByRole('img', { name: /^Photo / })).toHaveLength(6))
    await user.upload(input, jpg('seventh.jpg'))
    expect(await screen.findByText('A ticket can have at most 6 photos.')).toBeInTheDocument()
    expect(uploaded).toHaveLength(6)
  })

  it('submits with an Idempotency-Key and photo ids then navigates to detail', async () => {
    const user = setup()
    serveUploads()
    let seen: { body: unknown; key: string | null } | undefined
    server.use(
      http.post('*/api/rooms/1/repairs', async ({ request }) => {
        seen = { body: await request.json(), key: request.headers.get('Idempotency-Key') }
        return ok(created)
      }),
    )
    renderForm()
    await fillValid(user)
    await user.upload(screen.getByLabelText('Photo files'), [jpg('a.jpg'), jpg('b.jpg')])
    await waitFor(() => expect(screen.getAllByRole('img', { name: /^Photo / })).toHaveLength(2))
    await submit(user)
    await waitFor(() => expect(screen.getByTestId('url')).toHaveTextContent('/rooms/1/repairs/77'))
    expect(seen?.key).toMatch(/\S{8,}/)
    expect(seen?.body).toEqual({ title: 'Leaking tap', location: 'Balcony', description: 'Keeps dripping when closed.', photoAttachmentIds: [901, 902] })
  })

  it('upload failure keeps typed fields', async () => {
    const user = setup()
    server.use(http.post('*/api/rooms/1/attachments', () => fail(400, 'FILE_TOO_LARGE', 'File exceeds 10 MB')))
    renderForm()
    await fillValid(user)
    await user.upload(screen.getByLabelText('Photo files'), jpg())
    expect(await screen.findByText('Photos can be up to 10 MB.')).toBeInTheDocument()
    expect(screen.getByLabelText(/issue title/i)).toHaveValue('Leaking tap')
    expect(screen.getByLabelText(/location/i)).toHaveValue('Balcony')
    expect(screen.getByLabelText(/description/i)).toHaveValue('Keeps dripping when closed.')
  })

  it('shows the room number and emergency note', async () => {
    renderForm()
    expect(await screen.findByText('Visible to all Room 602 members')).toBeInTheDocument()
    expect(screen.getByText(/immediate danger/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Back to board' })).toHaveAttribute('href', '/rooms/1/repairs')
  })

  it('does not render issue type, visit time, urgency or notification toggle', async () => {
    renderForm()
    await screen.findByLabelText(/issue title/i)
    for (const t of [/issue type/i, /visit time/i, /urgen/i, /progress notifications/i, /technicians can only/i]) {
      expect(screen.queryByText(t)).not.toBeInTheDocument()
    }
  })
})

describe('RepairNewPage ambiguous retry', () => {
  it('network error says it could not confirm; editing then retrying with a reused key shows the board link, not the server text', async () => {
    const user = setup()
    let n = 0
    server.use(
      http.post('*/api/rooms/1/repairs', () => {
        n += 1
        return n === 1 ? new Response(null, { status: 502 }) : fail(422, 'IDEMPOTENCY_KEY_REUSED', 'Idempotency-Key was already used for a different request')
      }),
    )
    renderForm()
    await fillValid(user)
    await submit(user)
    expect(await screen.findByText("We couldn't confirm it was saved. Your input is kept; trying again with the same details is safe.")).toBeInTheDocument()
    expect(screen.queryByText(/Nothing was saved/)).not.toBeInTheDocument()
    await user.type(screen.getByLabelText(/description/i), ' Edited.')
    await submit(user)
    const alert = await screen.findByText(/This ticket may already be saved\. Check the repair board before trying again\./)
    expect(alert).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Go to the repair board' })).toHaveAttribute('href', '/rooms/1/repairs')
    expect(screen.queryByText(/Idempotency-Key was already used/)).not.toBeInTheDocument()
    expect(screen.getByLabelText(/issue title/i)).toHaveValue('Leaking tap')
  })
})
