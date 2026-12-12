import { useRef, useState } from 'react'
import { useParams } from 'react-router'
import { useRoom } from '../../api/hooks/useRoom'
import type { MemberVO, Role } from '../../api/types'
import { useAuth } from '../../auth/authContext'
import roomLock from '../../assets/icons/room-lock.svg'
import { StateCard } from '../../components/states/StateCard'
import { Avatar } from '../../components/ui/Avatar'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Panel } from '../../components/ui/Panel'
import { InviteDialog } from './InviteDialog'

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

function MemberRow({ member, isMe, warm }: { member: MemberVO; isMe: boolean; warm: boolean }) {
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
              <MemberRow key={m.userId} member={m} isMe={m.userId === me?.id} warm={i === 3} />
            ))}
          </ul>
        </Panel>
        <Panel className="min-h-[502px] px-[23px] pt-[23px]">
          <h2 className="text-[19px] leading-[29px] font-bold text-ink">Room access</h2>
          <img src={roomLock} alt="" width={26} height={26} className="mt-[39px]" />
          <p className="mt-[18px] text-[22px] leading-[33px] font-bold text-ink">Only members of this room can view shared expenses.</p>
          <p className="mt-4 text-sm leading-[21px] text-muted">Technicians see assigned tickets only,<br />not member accounts or payment receipts.</p>
          <p className="mt-11 text-[13px] leading-5 text-muted">Leaving the room ends access.<br />Past shares and confirmations are kept.</p>
        </Panel>
      </div>

      {room.myRole === 'ADMIN' && (
        <InviteDialog roomId={roomId} timezone={room.timezone} open={inviteOpen} onOpenChange={setInviteOpen} returnFocusTo={inviteTrigger} />
      )}
    </div>
  )
}
