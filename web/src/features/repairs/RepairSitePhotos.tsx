import { useId, useRef, useState } from 'react'
import { Link } from 'react-router'
import { ApiError } from '../../api/client'
import { useAttachmentLink } from '../../api/hooks/useAttachment'
import { checkPhoto, useUpload } from '../../api/hooks/useUpload'
import type { AttachmentVO } from '../../api/types'
import { Button } from '../../components/ui/Button'
import { MAX_PHOTOS } from './RepairPhotos'

function Thumb({ roomId, repairId, photo, index }: { roomId: number; repairId: number; photo: AttachmentVO; index: number }) {
  const link = useAttachmentLink(roomId, photo.id)
  return (
    <li className="h-[96px] w-[96px] overflow-hidden rounded-input border border-line bg-paper">
      <Link to={`/rooms/${roomId}/attachments/${photo.id}`} state={{ from: 'repair', repairId }} className="block h-full w-full focus-visible:outline-2 focus-visible:outline-green">
        {link.data ? (
          <img src={link.data.url} alt={`Photo ${index + 1}`} className="h-full w-full object-cover" />
        ) : (
          <div role="img" aria-label={`Photo ${index + 1}`} className="h-full w-full animate-pulse bg-gray" />
        )}
      </Link>
    </li>
  )
}

function message(e: unknown): string {
  if (e instanceof ApiError) {
    if (e.errorCode === 'FILE_TOO_LARGE') return 'Photos can be up to 10 MB.'
    if (e.errorCode === 'NETWORK') return 'Network error. The photo was not added. Try again.'
    return e.message
  }
  return 'Something went wrong. Try again.'
}

/** Site record (Figma 16:1958): the ticket's photos, and an Add photo button while there is room for more. */
export function RepairSitePhotos({
  roomId,
  repairId,
  photos,
  canAdd,
  onAdd,
}: {
  roomId: number
  repairId: number
  photos: AttachmentVO[]
  canAdd: boolean
  /** Attaches an uploaded attachment to the ticket. */
  onAdd: (attachmentId: number) => Promise<unknown>
}) {
  const inputId = useId()
  const input = useRef<HTMLInputElement>(null)
  const upload = useUpload(roomId)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const showAdd = canAdd && photos.length < MAX_PHOTOS

  const pick = async (file: File | undefined) => {
    if (input.current) input.current.value = ''
    if (!file || busy) return
    setError(null)
    const problem = checkPhoto(file)
    if (problem) return setError(problem === 'TYPE' ? 'Photos must be JPG or PNG.' : 'Photos can be up to 10 MB.')
    setBusy(true)
    try {
      const attachment = await upload.mutateAsync(file)
      await onAdd(attachment.id)
    } catch (e) {
      setError(message(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div>
      {photos.length === 0 ? (
        <p className="rounded-input bg-gray px-4 py-6 text-center text-[13px] leading-5 text-muted">No photos yet.</p>
      ) : (
        <ul className="flex flex-wrap gap-3">
          {photos.map((p, i) => (
            <Thumb key={p.id} roomId={roomId} repairId={repairId} photo={p} index={i} />
          ))}
        </ul>
      )}
      {showAdd && (
        <>
          <Button variant="secondary" className="mt-4 h-9! text-[13px]" disabled={busy} onClick={() => input.current?.click()}>
            {busy ? 'Uploading…' : 'Add photo'}
          </Button>
          <input
            ref={input}
            id={inputId}
            type="file"
            aria-label="Add photo file"
            accept=".jpg,.jpeg,.png,image/jpeg,image/png"
            className="sr-only"
            tabIndex={-1}
            disabled={busy}
            onChange={(e) => void pick(e.target.files?.[0])}
          />
        </>
      )}
      {error && (
        <p role="alert" className="mt-3 text-[13px] leading-5 text-red">
          {error}
        </p>
      )}
    </div>
  )
}
