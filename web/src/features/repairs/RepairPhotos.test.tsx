import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClientProvider } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { createQueryClient } from '../../api/queryClient'
import type { AttachmentVO } from '../../api/types'
import { RepairPhotos } from './RepairPhotos'

// jsdom's File inside a FormData cannot be sent through undici here, so the upload hook is stubbed; the test controls when it resolves.
let pending: Promise<AttachmentVO>
vi.mock('../../api/hooks/useUpload', async (orig) => ({
  ...(await orig<typeof import('../../api/hooks/useUpload')>()),
  useUpload: () => ({ mutateAsync: () => pending }),
}))

const att = (id: number): AttachmentVO => ({ id, fileName: `p${id}.jpg`, contentType: 'image/jpeg', size: 10 })

let current: AttachmentVO[] = []
function Harness({ initial }: { initial: AttachmentVO[] }) {
  const [photos, setPhotos] = useState(initial)
  useEffect(() => {
    current = photos
  }, [photos])
  return (
    <div>
      <button type="button" onClick={() => setPhotos((p) => p.filter((x) => x.id !== 1))}>
        parent removes 1
      </button>
      <RepairPhotos roomId={1} photos={photos} onChange={setPhotos} />
    </div>
  )
}
const renderPhotos = (initial: AttachmentVO[]) =>
  render(
    <QueryClientProvider client={createQueryClient()}>
      <MemoryRouter>
        <Harness initial={initial} />
      </MemoryRouter>
    </QueryClientProvider>,
  )

describe('RepairPhotos', () => {
  it('disables Remove while an upload is in flight and keeps a removal made meanwhile', async () => {
    let release: () => void = () => {}
    pending = new Promise<AttachmentVO>((r) => (release = () => r(att(9))))
    const user = userEvent.setup({ applyAccept: false })
    renderPhotos([att(1), att(2)])
    await user.upload(screen.getByLabelText('Photo files'), new File(['x'], 'new.jpg', { type: 'image/jpeg' }))
    expect(await screen.findByRole('button', { name: 'Uploading…' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Remove photo 1' })).toBeDisabled()
    // Even if the parent removes a photo mid-batch, the finishing upload must not bring it back.
    await user.click(screen.getByRole('button', { name: 'parent removes 1' }))
    expect(current.map((p) => p.id)).toEqual([2])
    await act(async () => release())
    await waitFor(() => expect(current.map((p) => p.id)).toEqual([2, 9]))
  })
})
