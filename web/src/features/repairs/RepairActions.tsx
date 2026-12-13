import { useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { ApiError } from '../../api/client'
import { useRepairActions } from '../../api/hooks/useRepairActions'
import type { RepairDetailVO, RepairStatus } from '../../api/types'
import { Button } from '../../components/ui/Button'
import { cx } from '../../components/ui/cx'
import { controlClass } from '../../components/ui/Input'
import { newUuid } from '../../lib/uuid'
import { ReasonDialog } from '../expenses/ReasonDialog'

const ADVANCE: Partial<Record<RepairStatus, { label: string; to: RepairStatus }>> = {
  SUBMITTED: { label: 'Mark accepted', to: 'ACCEPTED' },
  ACCEPTED: { label: 'Mark started', to: 'IN_PROGRESS' },
  IN_PROGRESS: { label: 'Mark work done', to: 'REVIEW' },
}
const NOTE_MAX = 200

/**
 * Everything you can do to an open ticket: record progress, review, withdraw and post a note. The technician has no
 * account, so any roommate records progress for them; only the reporter or an admin can accept, reopen or withdraw.
 */
export function RepairActions({
  roomId,
  repair,
  isReviewer,
  onStale,
  heading,
}: {
  roomId: number
  repair: RepairDetailVO
  isReviewer: boolean
  /** The ticket changed under us (409 REPAIR_UPDATED). */
  onStale: () => void
  heading: React.RefObject<HTMLElement | null>
}) {
  const navigate = useNavigate()
  const { changeStatus, addNote } = useRepairActions(roomId, repair.id)
  const perm = repair.permissions
  const [reopenOpen, setReopenOpen] = useState(false)
  const [withdrawOpen, setWithdrawOpen] = useState(false)
  const [actionError, setActionError] = useState<string>()
  const [note, setNote] = useState('')
  const [noteError, setNoteError] = useState<string>()
  const busy = useRef(false)
  // One Idempotency-Key per composed note: a retry of the same text reuses it, new text or a success rotates it.
  const noteKey = useRef<{ text: string; key: string }>({ text: '', key: newUuid() })

  /** A stale ticket is handled here; anything else is thrown to the caller to show. */
  const move = async (to: RepairStatus, reason?: string): Promise<boolean> => {
    try {
      await changeStatus.mutateAsync({ expectedStatus: repair.status, toStatus: to, ...(reason ? { note: reason } : {}) })
      return true
    } catch (e) {
      if (e instanceof ApiError && e.errorCode === 'REPAIR_UPDATED') {
        onStale()
        return false
      }
      throw e
    }
  }
  const inline = async (to: RepairStatus) => {
    if (busy.current) return
    busy.current = true
    setActionError(undefined)
    try {
      const applied = await move(to)
      if (applied && to === 'DONE') void navigate(`/rooms/${roomId}/repairs/${repair.id}/done`)
    } catch (e) {
      setActionError(e instanceof ApiError ? e.message : 'Something went wrong. Please try again')
    } finally {
      busy.current = false
    }
  }

  const trimmed = note.trim()
  const postNote = async () => {
    if (!trimmed || trimmed.length > NOTE_MAX || addNote.isPending) return
    if (noteKey.current.text !== trimmed) noteKey.current = { text: trimmed, key: newUuid() }
    setNoteError(undefined)
    try {
      await addNote.mutateAsync({ note: trimmed, key: noteKey.current.key })
      noteKey.current = { text: '', key: newUuid() }
      setNote('')
    } catch (e) {
      setNoteError(e instanceof ApiError ? e.message : 'Something went wrong. Please try again')
    }
  }

  const advance = ADVANCE[repair.status]
  const open = repair.status !== 'DONE' && repair.status !== 'CANCELLED'
  const showWithdraw = isReviewer && open
  const costsBlock = perm.hasLinkedCosts

  return (
    <div className="mt-auto pt-6">
      {perm.canAddNote && (
        <div className="mb-6">
          <label htmlFor="repair-note" className="text-[13px] leading-5 font-medium text-ink">
            Progress note
          </label>
          <textarea
            id="repair-note"
            rows={2}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="What changed? Visible to the whole room."
            className={cx(controlClass, 'mt-2 h-auto min-h-[64px] resize-y py-2.5', noteError ? 'border-red' : 'border-line')}
          />
          <div className="mt-2 flex items-center justify-between gap-4">
            <p className={cx('text-xs', trimmed.length > NOTE_MAX ? 'text-red' : 'text-muted')} aria-live="polite">{`${trimmed.length}/${NOTE_MAX}`}</p>
            <Button variant="secondary" className="h-9! text-[13px]" disabled={!trimmed || trimmed.length > NOTE_MAX} loading={addNote.isPending} onClick={() => void postNote()}>
              Post note
            </Button>
          </div>
          {noteError && (
            <p role="alert" className="mt-2 text-[13px] leading-5 text-red">
              {noteError}
            </p>
          )}
        </div>
      )}

      {actionError && (
        <p role="alert" className="mb-3 text-[13px] leading-5 text-red">
          {actionError}
        </p>
      )}

      {perm.canAdvance && advance && (
        <Button className="w-full" loading={changeStatus.isPending} onClick={() => void inline(advance.to)}>
          {advance.label}
        </Button>
      )}

      {repair.status === 'REVIEW' &&
        (perm.canReview ? (
          <div className="grid grid-cols-2 gap-6">
            <Button loading={changeStatus.isPending} onClick={() => void inline('DONE')}>
              Accept repair
            </Button>
            <Button variant="secondary" onClick={() => setReopenOpen(true)}>
              Still an issue · Reopen
            </Button>
          </div>
        ) : (
          <p className="rounded-input bg-ice px-4 py-3 text-[13px] leading-5 text-blue">{`Waiting for ${repair.reporter.name} to review`}</p>
        ))}

      {showWithdraw && (
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Button variant="secondary" className="text-red" disabled={costsBlock || !perm.canWithdraw} onClick={() => setWithdrawOpen(true)}>
            Withdraw ticket
          </Button>
          {costsBlock && <p className="text-[13px] leading-5 text-muted">Void the linked repair costs first.</p>}
        </div>
      )}

      <ReasonDialog
        open={reopenOpen}
        onOpenChange={setReopenOpen}
        title="Still an issue?"
        description="Say what is still wrong. The ticket goes back to in progress."
        submitLabel="Reopen"
        fallbackFocus={heading}
        onSubmit={async (reason) => void (await move('IN_PROGRESS', reason))}
      />
      <ReasonDialog
        open={withdrawOpen}
        onOpenChange={setWithdrawOpen}
        title="Withdraw this ticket?"
        description="The ticket closes and stays in the history. Say why."
        submitLabel="Withdraw"
        destructive
        fallbackFocus={heading}
        onSubmit={async (reason) => void (await move('CANCELLED', reason))}
      />
    </div>
  )
}
