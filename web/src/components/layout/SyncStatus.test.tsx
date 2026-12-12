import { QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '../../api/client'
import { createQueryClient } from '../../api/queryClient'
import { syncStatus } from '../../lib/syncStatus'
import { SyncStatus } from './SyncStatus'

const fail = (client: ReturnType<typeof createQueryClient>, error: Error) =>
  act(() =>
    client
      .fetchQuery({
        queryKey: ['probe'],
        queryFn: () => {
          throw error
        },
        retry: false,
      })
      .catch(() => undefined),
  )

describe('SyncStatus', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-10T02:32:00Z')) // 10:32 in Asia/Shanghai
    act(() => syncStatus.success())
  })
  afterEach(() => vi.useRealTimers())

  const setup = () => {
    const client = createQueryClient()
    render(
      <QueryClientProvider client={client}>
        <SyncStatus timeZone="Asia/Shanghai" />
      </QueryClientProvider>,
    )
    return client
  }

  it('shows Synced when ok', () => {
    setup()
    expect(screen.getByText('Synced')).toBeInTheDocument()
  })

  it('shows Connection lost with last-updated time and a refresh button after a network error', async () => {
    const client = setup()
    await fail(client, new ApiError(0, 'NETWORK', 'offline'))
    expect(screen.getByText('Connection lost · Last updated 10:32')).toBeInTheDocument()
    const spy = vi.spyOn(client, 'invalidateQueries')
    await userEvent.setup({ advanceTimers: vi.advanceTimersByTime }).click(screen.getByRole('button', { name: 'Refresh' }))
    expect(spy).toHaveBeenCalled()
  })

  it('treats a 5xx as lost connection', async () => {
    const client = setup()
    await fail(client, new ApiError(503, 'INTERNAL', 'down'))
    expect(screen.getByText(/Connection lost/)).toBeInTheDocument()
  })

  it('does not show Connection lost for a 404 (a normal app state)', async () => {
    const client = setup()
    await fail(client, new ApiError(404, 'NOT_FOUND', 'missing'))
    expect(screen.getByText('Synced')).toBeInTheDocument()
    expect(screen.queryByText(/Connection lost/)).not.toBeInTheDocument()
  })

  it('does not show Connection lost for 403 or 409', async () => {
    const client = setup()
    await fail(client, new ApiError(403, 'FORBIDDEN_ROOM', 'no'))
    await fail(client, new ApiError(409, 'VERSION_CONFLICT', 'stale'))
    expect(screen.queryByText(/Connection lost/)).not.toBeInTheDocument()
  })
})
