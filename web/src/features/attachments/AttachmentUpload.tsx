import { useEffect, useId, useRef, useState } from 'react'
import { ApiError } from '../../api/client'
import { checkReceipt, formatSize, useUpload } from '../../api/hooks/useUpload'
import type { AttachmentVO } from '../../api/types'
import checkIcon from '../../assets/icons/check.svg'
import fileIcon from '../../assets/icons/file.svg'
import { StateCard } from '../../components/states/StateCard'
import { Button } from '../../components/ui/Button'

const ACCEPT = '.jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf'

type Failure = { lines?: [string, string] } | null

function failureFor(error: unknown): NonNullable<Failure> {
  if (error instanceof ApiError) {
    if (error.errorCode === 'FILE_TOO_LARGE') return {}
    if (error.errorCode === 'FILE_TYPE_NOT_ALLOWED') return { lines: ['Only JPG, PNG or PDF files are accepted.', 'Choose another file.'] }
    if (error.errorCode === 'NETWORK') return { lines: ['Network error. Nothing was uploaded.', 'Check your connection and choose the file again.'] }
    return { lines: [error.message, 'Choose the file again.'] }
  }
  return { lines: ['Something went wrong.', 'Choose the file again.'] }
}

/** Receipt picker (Figma 16:778): uploads on select, shows name and size, Replace and Remove. */
export function AttachmentUpload({
  roomId,
  value,
  onChange,
  onBusyChange,
}: {
  roomId: number
  value: AttachmentVO | null
  onChange: (attachment: AttachmentVO | null) => void
  onBusyChange?: (busy: boolean) => void
}) {
  const inputId = useId()
  const input = useRef<HTMLInputElement>(null)
  const upload = useUpload(roomId)
  const [failure, setFailure] = useState<Failure>(null)
  const busy = upload.isPending

  useEffect(() => {
    onBusyChange?.(busy)
  }, [busy, onBusyChange])

  const choose = () => {
    setFailure(null)
    input.current?.click()
  }

  const onFile = (file: File | undefined) => {
    if (input.current) input.current.value = '' // allow picking the same file again
    if (!file) return
    const problem = checkReceipt(file)
    if (problem === 'SIZE') return setFailure({})
    if (problem === 'TYPE') return setFailure({ lines: ['Only JPG, PNG or PDF files are accepted.', 'Choose another file.'] })
    setFailure(null)
    upload.mutate(file, {
      onSuccess: (attachment) => onChange(attachment),
      onError: (e) => setFailure(failureFor(e)),
    })
  }

  return (
    <div>
      <div className="flex h-[100px] items-center gap-[18px] rounded-[10px] border border-line bg-dropzone px-[23px]" aria-busy={busy || undefined}>
        <img src={fileIcon} alt="" width={30} height={30} className="shrink-0" />
        <div className="min-w-0 flex-1">
          {busy ? (
            <>
              <p className="text-[15px] leading-[23px] font-medium text-ink">Uploading…</p>
              <p className="text-xs leading-[18px] text-muted" role="status">Please wait before saving.</p>
            </>
          ) : value ? (
            <>
              <p className="truncate text-[15px] leading-[23px] font-medium text-ink">{value.fileName}</p>
              <p className="text-xs leading-[18px] text-muted">{`Uploaded · ${formatSize(value.size)} · Room members only`}</p>
            </>
          ) : (
            <>
              <p className="text-[15px] leading-[23px] font-medium text-ink">No receipt attached</p>
              <p className="text-xs leading-[18px] text-muted">Optional. Roommates can open it from the expense.</p>
            </>
          )}
        </div>
        {value && !busy && (
          <>
            <Button variant="ghost" className="h-9! px-2 text-[13px]" onClick={choose}>
              Replace
            </Button>
            <Button variant="ghost" className="h-9! px-2 text-[13px] text-red!" onClick={() => onChange(null)}>
              Remove
            </Button>
            <img src={checkIcon} alt="" width={20} height={20} className="shrink-0" />
          </>
        )}
        {!value && !busy && (
          <Button variant="secondary" className="h-9! text-[13px]" onClick={choose}>
            Choose file
          </Button>
        )}
        <input
          ref={input}
          id={inputId}
          type="file"
          aria-label="Receipt file"
          accept={ACCEPT}
          className="sr-only"
          tabIndex={-1}
          disabled={busy}
          onChange={(e) => onFile(e.target.files?.[0])}
        />
      </div>
      {failure && (
        <div className="mt-3" role="alert">
          <StateCard preset="uploadFailed" lines={failure.lines} onAction={choose} />
        </div>
      )}
    </div>
  )
}
