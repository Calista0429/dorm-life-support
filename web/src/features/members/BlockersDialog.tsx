import { useEffect } from 'react'
import { Link } from 'react-router'
import { ApiError } from '../../api/client'
import { useMemberActions } from '../../api/hooks/useMemberActions'
import { useMemberBlockers } from '../../api/hooks/useMemberBlockers'
import type { BlockerReason, BlockerVO, MemberVO } from '../../api/types'
import { Button } from '../../components/ui/Button'
import { Dialog } from '../../components/ui/Dialog'
import { useToast } from '../../components/ui/Toast'
import { formatMoney } from '../../lib/money'

const reasonText: Record<BlockerReason, (amount: string) => string> = {
  UNPAID: (a) => `${formatMoney(a)} not paid yet`,
  PAYMENT_PENDING: (a) => `${formatMoney(a)} paid, waiting for verification`,
  OWED: (a) => `roommates still owe ${formatMoney(a)}`,
  TO_VERIFY: (a) => `${formatMoney(a)} from roommates to verify`,
  RECORDED: () => 'recorded here, not settled yet',
}

/**
 * Leave (yourself) or remove (someone else): shows what is still open, or, when nothing is, asks for confirmation.
 * A `MEMBER_NOT_SETTLED` answer refetches the list, so the dialog switches to it.
 */
export function BlockersDialog({
  roomId,
  roomNo,
  member,
  isSelf,
  onClose,
  onLeft,
}: {
  roomId: number
  roomNo: string
  member: MemberVO
  isSelf: boolean
  onClose: () => void
  /** Called with the rooms that remain, after leaving succeeded. */
  onLeft: (remainingRoomIds: number[]) => void
}) {
  const toast = useToast()
  const blockers = useMemberBlockers(roomId, member.userId, true)
  const { leave, remove } = useMemberActions(roomId)
  const action = isSelf ? leave : remove
  const { refetch } = blockers

  // A stale "settled" answer: the server refused, so show the latest list instead.
  const unsettled = action.error instanceof ApiError && action.error.errorCode === 'MEMBER_NOT_SETTLED'
  useEffect(() => {
    if (unsettled) void refetch()
  }, [unsettled, refetch])

  function confirm() {
    const onError = (e: Error) => {
      if (!(e instanceof ApiError && e.errorCode === 'MEMBER_NOT_SETTLED')) toast({ title: e.message, tone: 'error' })
    }
    if (isSelf) {
      leave.mutate(undefined, {
        onSuccess: (me) => {
          onClose()
          onLeft(me.rooms.map((r) => r.roomId).filter((id) => id !== roomId))
        },
        onError,
      })
    } else {
      remove.mutate(member.userId, { onSuccess: onClose, onError })
    }
  }

  const list: BlockerVO[] = blockers.data ?? []
  const loading = blockers.isPending || (unsettled && blockers.isFetching && list.length === 0)
  // Closing mid-request would hide the outcome (and skip the navigation after leaving).
  const closeDialog = (open: boolean) => !open && !action.isPending && onClose()

  if (blockers.isError) {
    return (
      <Dialog open onOpenChange={closeDialog} title={isSelf ? "Couldn't check yet" : `Couldn't check ${member.name} yet`} description={blockers.error.message} footer={<Button onClick={() => void refetch()}>Try again</Button>} />
    )
  }
  if (loading) {
    return (
      <Dialog open onOpenChange={closeDialog} title={isSelf ? `Leave Room ${roomNo}?` : `Remove ${member.name} from Room ${roomNo}?`}>
        <div role="status" aria-label="Checking open expenses" className="h-16 animate-pulse rounded-panel bg-gray" />
      </Dialog>
    )
  }
  if (list.length > 0) {
    return (
      <Dialog
        open
        onOpenChange={closeDialog}
        title={isSelf ? "You can't leave yet" : `${member.name} can't leave yet`}
        footer={<Button onClick={onClose}>Close</Button>}
      >
        <p className="text-sm text-muted">Settle these first:</p>
        <ul className="mt-2 max-h-[40vh] overflow-y-auto">
          {list.map((b) => (
            <li key={`${b.expenseId}-${b.reason}`} className="border-b border-line last:border-b-0">
              <Link to={`/rooms/${roomId}/expenses/${b.expenseId}`} className="block py-2 text-sm text-green underline">
                {`${b.title}: ${reasonText[b.reason](b.amount)}`}
              </Link>
            </li>
          ))}
        </ul>
      </Dialog>
    )
  }
  return (
    <Dialog
      open
      onOpenChange={closeDialog}
      title={isSelf ? `Leave Room ${roomNo}?` : `Remove ${member.name} from Room ${roomNo}?`}
      description={`${isSelf ? "You'll" : "They'll"} lose access right away. Past shares and confirmations are kept.`}
      footer={
        <>
          <Button variant="secondary" disabled={action.isPending} onClick={onClose}>
            Cancel
          </Button>
          <Button loading={action.isPending} onClick={confirm}>
            {isSelf ? 'Leave room' : 'Remove'}
          </Button>
        </>
      }
    />
  )
}
