import { useEffect, useRef, useState } from 'react'
import { useMemberActions } from '../../api/hooks/useMemberActions'
import type { MemberVO } from '../../api/types'
import { Button } from '../../components/ui/Button'
import { Dialog } from '../../components/ui/Dialog'
import { useToast } from '../../components/ui/Toast'

/**
 * Two steps: confirm, then show the temporary password once. The password reaches this component through
 * `onPassword` and lives only in its state (it must never be returned from the mutation, which TanStack keeps cached),
 * so closing the dialog, which unmounts it, drops it. It cannot be closed while the request runs.
 */
export function ResetPasswordDialog({
  roomId,
  member,
  onClose,
}: {
  roomId: number
  member: MemberVO
  onClose: () => void
}) {
  const toast = useToast()
  const { resetPassword } = useMemberActions(roomId)
  const [password, setPassword] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])

  function reset() {
    resetPassword.mutate(
      { userId: member.userId, onPassword: setPassword },
      {
        onError: (e) => toast({ title: e.message, tone: 'error' }),
      },
    )
  }

  async function copy() {
    if (!password) return
    try {
      await navigator.clipboard.writeText(password)
    } catch {
      toast({
        title: "Couldn't copy. Select the password and copy it manually.",
        tone: 'error',
      })
      return
    }
    setCopied(true)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setCopied(false), 2000)
  }

  if (password === null) {
    return (
      <Dialog
        open
        onOpenChange={(open) => !open && !resetPassword.isPending && onClose()}
        title={`Reset ${member.name}'s password?`}
        description="They'll be signed out everywhere and must choose a new password after signing in with a temporary one."
        footer={
          <>
            <Button
              variant="secondary"
              disabled={resetPassword.isPending}
              onClick={onClose}
            >
              Cancel
            </Button>
            <Button loading={resetPassword.isPending} onClick={reset}>
              Reset password
            </Button>
          </>
        }
      />
    )
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={`Temporary password for ${member.name}`}
      description={`Send it to ${member.name} in WeChat. It won't be shown again.`}
      footer={<Button onClick={onClose}>Done</Button>}
    >
      <div className="flex items-center gap-3">
        <code className="flex-1 rounded-input bg-mint px-4 py-3 text-center font-mono text-[22px] font-bold tracking-[0.15em] text-green select-all">
          {password}
        </code>
        <Button variant="secondary" onClick={() => void copy()}>
          {copied ? 'Copied' : 'Copy'}
        </Button>
      </div>
    </Dialog>
  )
}
