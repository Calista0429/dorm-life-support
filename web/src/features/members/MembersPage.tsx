import { useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { useMemberActions } from '../../api/hooks/useMemberActions'
import { useRoom } from '../../api/hooks/useRoom'
import type { MemberVO, Role } from '../../api/types'
import { useAuth } from '../../auth/authContext'
import roomLock from '../../assets/icons/room-lock.svg'
import { StateCard } from '../../components/states/StateCard'
import { Avatar } from '../../components/ui/Avatar'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Panel } from '../../components/ui/Panel'
import { Tooltip } from '../../components/ui/Tooltip'
import { useToast } from '../../components/ui/Toast'
import { BlockersDialog } from './BlockersDialog'
import { ConfirmMemberDialog } from './ConfirmMemberDialog'
import { InviteDialog } from './InviteDialog'
import { MemberMenu, type MenuAction } from './MemberMenu'
import { ResetPasswordDialog } from './ResetPasswordDialog'

type Pending = { kind: 'leave' | 'remove' | 'makeAdmin' | 'reset'; member: MemberVO }

// Copy from Figma 16:2954.
const roles: Record<Role, { badge: string; tone: 'green' | 'gray'; description: string }> = {
  ADMIN: { badge: 'Room admin', tone: 'green', description: 'Manage members, rules and room records' },
  MEMBER: { badge: 'Room member', tone: 'gray', description: 'Add expenses, confirm shares and manage repairs' },
}

function Skeleton() {
  return (
    <div role="status" aria-label="Loading room" className="animate-pulse">
      <div className="h-[45px] w-[360px] rounded-input bg-gray" />
      <div className="mt-1 h-[21px] w-[420px] rounded-input bg-gray" />
      <div className="mt-[29px] h-[164px] rounded-panel bg-gray" />
      <div className="mt-6 grid grid-cols-[minmax(0,1fr)_376px] gap-6">
        <div className="h-[502px] rounded-panel bg-gray" />
        <div className="h-[502px] rounded-panel bg-gray" />
      </div>
    </div>
  )
}

function MemberRow({
  member,
  isMe,
  warm,
  myRole,
  onlyMember,
  onLeave,
  onAction,
}: {
  member: MemberVO
  isMe: boolean
  warm: boolean
  myRole: Role
  onlyMember: boolean
  onLeave: () => void
  onAction: (action: MenuAction) => void
}) {
  const role = roles[member.role]
  return (
    <li className="flex items-start gap-4 border-b border-line pt-[19px] pb-[23px]">
      <Avatar name={member.name} tone={warm ? 'memberWarm' : 'mint'} className="mt-0.5 size-10" />
      <div className="min-w-0 flex-1">
        <p data-testid="member-name" className="text-base leading-6 font-bold text-ink">
          {member.name}
          {isMe && ' (me)'}
        </p>
        <p className="mt-[7px] text-xs leading-[18px] text-muted">{role.description}</p>
      </div>
      <Badge tone={role.tone} className="mt-0.5 mr-1.5 w-36">
        {role.badge}
      </Badge>
      {isMe ? (
        myRole === 'ADMIN' ? (
          <Tooltip content={onlyMember ? "You're the only member of this room." : 'Make someone else admin first.'}>
            <span tabIndex={0} className="mt-0.5 inline-block">
              <Button variant="secondary" disabled className="h-8 text-xs">
                Leave room
              </Button>
            </span>
          </Tooltip>
        ) : (
          <Button variant="secondary" className="mt-0.5 h-8 text-xs" onClick={onLeave}>
            Leave room
          </Button>
        )
      ) : (
        myRole === 'ADMIN' && <MemberMenu name={member.name} onSelect={onAction} />
      )}
    </li>
  )
}

/** Room & members (Figma 16:2954): room plate, roommates, access note, and the admin's invite dialog. */
export function MembersPage() {
  const roomId = Number(useParams().roomId)
  const { me } = useAuth()
  const { data: room, isError, refetch } = useRoom(roomId)
  const [inviteOpen, setInviteOpen] = useState(false)
  const inviteTrigger = useRef<HTMLButtonElement>(null)
  const [pending, setPending] = useState<Pending | null>(null)
  const navigate = useNavigate()
  const toast = useToast()
  const { makeAdmin } = useMemberActions(roomId)

  if (isError && !room) return <StateCard preset="loadFailed" onAction={() => void refetch()} />
  if (!room) return <Skeleton />

  const admin = room.members.find((m) => m.role === 'ADMIN')
  const apartment = room.apartment.replace(/ Residence$/, '')

  return (
    <div>
      <header className="relative mb-[29px]">
        <h1 className="text-[30px] leading-[45px] font-bold text-ink">{`We live in Room ${room.roomNo}`}</h1>
        <p className="mt-1 text-sm leading-[21px] text-muted">
          {`${room.apartment} · ${room.building} · Shared expenses and repairs for your room.`}
        </p>
        {room.myRole === 'ADMIN' && (
          <Button
            ref={inviteTrigger}
            onClick={() => setInviteOpen(true)}
            className="absolute top-[7px] right-0 w-[151px] text-[11.5px]"
          >
            Invite a roommate
          </Button>
        )}
      </header>

      <Panel className="flex h-[164px] gap-[12px] border-line bg-mint pt-[19px] pl-[23px] text-green">
        <p className="w-[200px] text-[54px] leading-[81px] font-bold">{room.roomNo}</p>
        <div>
          <p className="mt-[7px] text-[23px] leading-[35px] font-bold">{`${apartment} · ${room.building}`}</p>
          <p className="mt-[10px] text-sm leading-[21px] whitespace-pre">
            {`${room.members.length} members   ·   Admin: ${admin?.name ?? '—'}   ·   Room time zone: ${room.timezone}`}
          </p>
          <p className="mt-[21px] text-[13px] leading-5">Your role determines available actions. Data always belongs to the current room.</p>
        </div>
      </Panel>

      <div className="mt-6 grid grid-cols-[minmax(0,1fr)_376px] gap-6">
        <Panel className="min-h-[502px] px-[23px] pt-[23px]">
          <h2 id="roommates-heading" className="text-[19px] leading-[29px] font-bold text-ink">
            Your roommates
          </h2>
          <ul aria-labelledby="roommates-heading" className="mt-[18px]">
            {room.members.map((m, i) => (
              <MemberRow
                key={m.userId}
                member={m}
                isMe={m.userId === me?.id}
                warm={i === 3}
                myRole={room.myRole}
                onlyMember={room.members.length === 1}
                onLeave={() => setPending({ kind: 'leave', member: m })}
                onAction={(action) => setPending({ kind: action === 'remove' ? 'remove' : action === 'reset' ? 'reset' : 'makeAdmin', member: m })}
              />
            ))}
          </ul>
        </Panel>
        <Panel className="min-h-[502px] px-[23px] pt-[23px]">
          <h2 className="text-[19px] leading-[29px] font-bold text-ink">Room access</h2>
          <img src={roomLock} alt="" width={26} height={26} className="mt-[39px]" />
          <p className="mt-[18px] text-[22px] leading-[33px] font-bold text-ink">Only members of this room can view shared expenses.</p>
          <p className="mt-11 text-[13px] leading-5 text-muted">Leaving the room ends access.<br />Past shares and confirmations are kept.</p>
        </Panel>
      </div>

      {(pending?.kind === 'leave' || pending?.kind === 'remove') && (
        <BlockersDialog
          roomId={roomId}
          roomNo={room.roomNo}
          member={pending.member}
          isSelf={pending.kind === 'leave'}
          onClose={() => setPending(null)}
          onLeft={(remaining) => navigate(remaining.length > 0 ? `/rooms/${remaining[0]}` : '/join')}
        />
      )}
      {pending?.kind === 'makeAdmin' && (
        <ConfirmMemberDialog
          title={`Make ${pending.member.name} the room admin?`}
          description="You'll become a room member. Only the admin can invite roommates, remove members and reset passwords."
          confirmLabel="Make admin"
          pending={makeAdmin.isPending}
          onClose={() => setPending(null)}
          onConfirm={() =>
            makeAdmin.mutate(pending.member.userId, {
              onSuccess: () => setPending(null),
              onError: (e) => toast({ title: e.message, tone: 'error' }),
            })
          }
        />
      )}
      {pending?.kind === 'reset' && <ResetPasswordDialog roomId={roomId} member={pending.member} onClose={() => setPending(null)} />}

      {room.myRole === 'ADMIN' && (
        <InviteDialog roomId={roomId} timezone={room.timezone} open={inviteOpen} onOpenChange={setInviteOpen} returnFocusTo={inviteTrigger} />
      )}
    </div>
  )
}
