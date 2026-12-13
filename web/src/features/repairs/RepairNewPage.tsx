import { zodResolver } from '@hookform/resolvers/zod'
import { useRef, useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link, useNavigate, useParams } from 'react-router'
import { ApiError } from '../../api/client'
import { useCreateRepair } from '../../api/hooks/useRepairs'
import { useRoom } from '../../api/hooks/useRoom'
import type { AttachmentVO } from '../../api/types'
import peopleIcon from '../../assets/icons/people.svg'
import { useAuth } from '../../auth/authContext'
import { Button, buttonClass } from '../../components/ui/Button'
import { Field } from '../../components/ui/Field'
import { Input, controlClass } from '../../components/ui/Input'
import { MaskIcon } from '../../components/ui/MaskIcon'
import { Panel } from '../../components/ui/Panel'
import { idemKey } from '../../lib/idemKey'
import { newUuid } from '../../lib/uuid'
import { RepairPhotos } from './RepairPhotos'
import { repairSchema, type RepairFormValues } from './repairSchema'

/** Report-a-repair form (Figma 16:2232). */
export function RepairNewPage() {
  const roomId = Number(useParams().roomId)
  const navigate = useNavigate()
  const { me } = useAuth()
  const { data: room } = useRoom(roomId)
  const create = useCreateRepair(roomId)
  const idemId = `repair.${me?.id}.${roomId}`
  const [photos, setPhotos] = useState<AttachmentVO[]>([])
  const [uploading, setUploading] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [reused, setReused] = useState(false)
  const [initialKey] = useState(() => idemKey.get(idemId) ?? newUuid())
  const keyRef = useRef(initialKey)
  const inflight = useRef(false)

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<RepairFormValues>({ resolver: zodResolver(repairSchema), defaultValues: { title: '', location: '', description: '' } })

  const submit = async (values: RepairFormValues) => {
    if (inflight.current || uploading) return
    inflight.current = true
    setSubmitError(null)
    setReused(false)
    idemKey.set(idemId, keyRef.current)
    try {
      const dto = { ...repairSchema.parse(values), photoAttachmentIds: photos.map((p) => p.id) }
      const saved = await create.mutateAsync({ dto, key: keyRef.current })
      idemKey.clear(idemId)
      void navigate(`/rooms/${roomId}/repairs/${saved.id}`)
    } catch (err) {
      if (err instanceof ApiError && err.status >= 400 && err.status < 500 && err.errorCode !== 'NETWORK') {
        // A definitive rejection: nothing was saved, so the next attempt gets a fresh key.
        keyRef.current = newUuid()
        idemKey.clear(idemId)
      }
      if (err instanceof ApiError && err.errorCode === 'IDEMPOTENCY_KEY_REUSED') {
        // An earlier ambiguous attempt may have landed; do not invite a second ticket.
        setReused(true)
        return
      }
      setSubmitError(
        err instanceof ApiError
          ? err.errorCode === 'NETWORK'
            ? "We couldn't confirm it was saved. Your input is kept; trying again with the same details is safe."
            : err.message
          : 'Something went wrong. Please try again.',
      )
    } finally {
      inflight.current = false
    }
  }

  if (!room) return <div role="status" aria-label="Loading form" className="h-[400px] animate-pulse rounded-panel bg-gray" />

  return (
    <div>
      <header className="relative mb-[29px]">
        <h1 className="text-[30px] leading-[45px] font-bold text-ink">Report a repair issue</h1>
        <p className="mt-1 text-sm leading-[21px] text-muted">Describe the issue and add photos so roommates can follow progress.</p>
        <Link to={`/rooms/${roomId}/repairs`} className={buttonClass('secondary', 'absolute top-[7px] right-0 w-32')}>
          Back to board
        </Link>
      </header>

      <div className="grid grid-cols-[1fr_376px] items-start gap-6">
        <Panel className="p-[23px]">
          <form onSubmit={(e) => void handleSubmit(submit)(e)} noValidate className="flex flex-col gap-6">
            <Field label="Issue title *" error={errors.title?.message}>
              {(f) => <Input {...f} placeholder="Desk lamp not working" autoComplete="off" {...register('title')} />}
            </Field>
            <Field label="Location *" error={errors.location?.message}>
              {(f) => <Input {...f} placeholder="Room 602 / Shared study area" autoComplete="off" {...register('location')} />}
            </Field>
            <Field label="Description *" error={errors.description?.message}>
              {(f) => (
                <textarea
                  {...f}
                  rows={4}
                  placeholder="What is wrong, and what have you tried?"
                  aria-invalid={f.invalid || undefined}
                  className={`${controlClass} h-auto py-3 ${f.invalid ? 'border-red' : 'border-line'}`}
                  {...register('description')}
                />
              )}
            </Field>
            <div className="flex flex-col gap-2">
              <span className="text-[13px] leading-5 font-medium text-ink">Photos</span>
              <RepairPhotos roomId={roomId} photos={photos} onChange={setPhotos} onBusyChange={setUploading} />
            </div>
            {submitError && (
              <p role="alert" className="rounded-input bg-rose px-4 py-3 text-[13px] leading-5 text-red">
                {submitError}
              </p>
            )}
            {reused && (
              <p role="alert" className="rounded-input bg-rose px-4 py-3 text-[13px] leading-5 text-red">
                This ticket may already be saved. Check the repair board before trying again.{' '}
                <Link to={`/rooms/${roomId}/repairs`} className="font-bold underline">
                  Go to the repair board
                </Link>
              </p>
            )}
            <Button type="submit" loading={create.isPending} disabled={uploading} className="w-full">
              Report an issue
            </Button>
          </form>
        </Panel>

        <Panel className="p-[23px]">
          <div className="flex items-center gap-3 rounded-[10px] bg-mint px-4 py-4">
            <MaskIcon src={peopleIcon} size={20} className="text-green" />
            <p className="text-sm leading-[21px] font-bold text-green">{`Visible to all Room ${room.roomNo} members`}</p>
          </div>
          <p className="mt-8 text-[13px] leading-5 text-muted">For immediate danger, contact the dorm manager or campus emergency services first.</p>
        </Panel>
      </div>
    </div>
  )
}
