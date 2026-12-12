import { useQueryClient } from '@tanstack/react-query'
import { RefreshCw } from 'lucide-react'
import { time } from '../../lib/dates'
import { useSyncStatus } from '../../lib/syncStatus'

/** Top-bar connection indicator. Text always carries the state; the dot is decoration. */
export function SyncStatus({ timeZone = 'Asia/Shanghai' }: { timeZone?: string }) {
  const { ok, lastSuccessAt } = useSyncStatus()
  const queryClient = useQueryClient()

  if (ok) {
    return (
      <div className="flex min-w-[115px] items-center gap-2 text-xs text-muted" role="status">
        <span aria-hidden className="size-[7px] rounded-full bg-green" />
        <span>Synced</span>
      </div>
    )
  }
  const label = lastSuccessAt
    ? `Connection lost · Last updated ${time(lastSuccessAt.toISOString(), timeZone)}`
    : 'Connection lost'
  return (
    <div className="flex items-center gap-2 text-xs text-muted" role="status">
      <span aria-hidden className="size-[7px] rounded-full bg-amber" />
      <span>{label}</span>
      <button
        type="button"
        aria-label="Refresh"
        onClick={() => void queryClient.invalidateQueries()}
        className="cursor-pointer rounded-input p-1 text-green focus-visible:outline-2 focus-visible:outline-green"
      >
        <RefreshCw size={14} aria-hidden />
      </button>
    </div>
  )
}
