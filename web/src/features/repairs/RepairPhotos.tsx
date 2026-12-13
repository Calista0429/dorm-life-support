import { useId, useRef, useState, type Dispatch, type SetStateAction } from 'react'
import { ApiError } from '../../api/client'
import { useAttachmentLink } from '../../api/hooks/useAttachment'
import { checkPhoto, useUpload } from '../../api/hooks/useUpload'
import type { AttachmentVO } from '../../api/types'
import uploadIcon from '../../assets/icons/state-upload.svg'
import { Button } from '../../components/ui/Button'
import { MaskIcon } from '../../components/ui/MaskIcon'

export const MAX_PHOTOS = 6
const ACCEPT = '.jpg,.jpeg,.png,image/jpeg,image/png'

function uploadMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.errorCode === 'FILE_TOO_LARGE') return 'Photos can be up to 10 MB.'
    if (error.errorCode === 'FILE_TYPE_NOT_ALLOWED') return 'Photos must be JPG or PNG.'
    if (error.errorCode === 'NETWORK') return 'Network error. The photo was not uploaded. Choose it again.'
    return `${error.message} Choose the photo again.`
  }
  return 'Something went wrong. Choose the photo again.'
}

function Thumb({ roomId, photo, index, onRemove, disabled }: { roomId: number; photo: AttachmentVO; index: number; onRemove: () => void; disabled: boolean }) {
  const link = useAttachmentLink(roomId, photo.id)
  return (
    <li className="relative h-[84px] w-[84px] overflow-hidden rounded-input border border-line bg-paper">
      {link.data ? (
        <img src={link.data.url} alt={`Photo ${index + 1}`} className="h-full w-full object-cover" />
      ) : (
        <div aria-hidden className="h-full w-full animate-pulse bg-gray" />
      )}
      <button
        type="button"
        onClick={onRemove}
        disabled={disabled}
        aria-label={`Remove photo ${index + 1}`}
        className="absolute top-1 right-1 flex h-5 w-5 cursor-pointer items-center justify-center rounded-full bg-ink/70 text-xs leading-none text-white focus-visible:outline-2 focus-visible:outline-green disabled:cursor-not-allowed disabled:opacity-50"
      >
        ×
      </button>
    </li>
  )
}

/** Photo picker (Figma 16:2232): uploads each file as it is chosen, up to six JPG/PNG photos. */
export function RepairPhotos({
  roomId,
  photos,
  onChange,
  onBusyChange,
}: {
  roomId: number
  photos: AttachmentVO[]
  onChange: Dispatch<SetStateAction<AttachmentVO[]>>
  onBusyChange?: (busy: boolean) => void
}) {
  const inputId = useId()
  const input = useRef<HTMLInputElement>(null)
  const upload = useUpload(roomId)
  const [message, setMessage] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const setBusyBoth = (b: boolean) => {
    setBusy(b)
    onBusyChange?.(b)
  }

  const onFiles = async (files: File[]) => {
    if (input.current) input.current.value = '' // allow picking the same file again
    if (files.length === 0) return
    setMessage(null)
    setBusyBoth(true)
    let count = photos.length // Remove is disabled while busy, so only this batch changes the count
    try {
      for (const file of files) {
        if (count >= MAX_PHOTOS) {
          setMessage('A ticket can have at most 6 photos.')
          break
        }
        const problem = checkPhoto(file)
        if (problem) {
          setMessage(problem === 'TYPE' ? 'Photos must be JPG or PNG.' : 'Photos can be up to 10 MB.')
          continue
        }
        try {
          const attachment = await upload.mutateAsync(file)
          count += 1
          // Functional update: never write back a stale copy of the list over a removal.
          onChange((prev) => [...prev, attachment])
        } catch (e) {
          setMessage(uploadMessage(e))
          break
        }
      }
    } finally {
      setBusyBoth(false)
    }
  }

  return (
    <div>
      <div className="rounded-[10px] border border-line bg-gray px-[23px] py-5" aria-busy={busy || undefined}>
        <div className="flex flex-col items-center gap-2 text-center">
          <MaskIcon src={uploadIcon} size={28} className="text-green" />
          <p className="text-[13px] leading-5 text-muted">Upload up to 6 photos, 10 MB each</p>
          <Button variant="secondary" className="h-9! text-[13px]" disabled={busy} onClick={() => input.current?.click()}>
            {busy ? 'Uploading…' : 'Choose photos'}
          </Button>
        </div>
        {photos.length > 0 && (
          <ul className="mt-4 flex flex-wrap gap-3">
            {photos.map((p, i) => (
              <Thumb key={p.id} roomId={roomId} photo={p} index={i} onRemove={() => onChange((prev) => prev.filter((x) => x.id !== p.id))} disabled={busy} />
            ))}
          </ul>
        )}
        <input
          ref={input}
          id={inputId}
          type="file"
          multiple
          aria-label="Photo files"
          accept={ACCEPT}
          className="sr-only"
          tabIndex={-1}
          disabled={busy}
          onChange={(e) => void onFiles(Array.from(e.target.files ?? []))}
        />
      </div>
      {message && (
        <p role="alert" className="mt-3 rounded-input bg-rose px-4 py-3 text-[13px] leading-5 text-red">
          {message}
        </p>
      )}
    </div>
  )
}
