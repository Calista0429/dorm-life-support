import { Link, useLocation, useNavigate, useParams } from 'react-router'
import { useReceiptLink } from '../../api/hooks/useReceiptLink'
import { formatSize } from '../../api/hooks/useUpload'
import lockIcon from '../../assets/icons/receipt-lock.svg'
import { StateCard } from '../../components/states/StateCard'
import { buttonClass } from '../../components/ui/Button'
import { Panel } from '../../components/ui/Panel'
import { isNotFound, parseId } from '../../lib/ids'

function NotFound({ roomId }: { roomId: number }) {
  return (
    <Panel className="max-w-[560px] px-[23px] py-6" role="status">
      <h1 className="text-[19px] leading-[29px] font-bold text-ink">This receipt doesn&apos;t exist or isn&apos;t in this room.</h1>
      <p className="mt-2 text-sm text-muted">It may have been removed, or the link may be wrong.</p>
      <Link to={`/rooms/${roomId}/expenses`} className={buttonClass('secondary', 'mt-5 w-[143px] text-xs')}>
        Back to expenses
      </Link>
    </Panel>
  )
}

/** In-app receipt viewer (Figma 16:3062). The link is fetched fresh on mount and renewed before it expires. */
export function ReceiptPage() {
  const params = useParams()
  const roomId = Number(params.roomId)
  const id = parseId(params.attachmentId)
  const idOk = !Number.isNaN(id)
  const navigate = useNavigate()
  const location = useLocation()
  const { data: file, error, isError, refetch } = useReceiptLink(roomId, id, idOk)

  if (!idOk) return <NotFound roomId={roomId} />
  if (isError && !file) {
    if (isNotFound(error)) return <NotFound roomId={roomId} />
    return <StateCard preset="loadFailed" onAction={() => void refetch()} />
  }

  // Repair photos link here with `{ from: 'repair', repairId }`; receipts carry no state.
  const state = location.state as { from?: string; repairId?: number } | null
  const fromRepair = state?.from === 'repair' && typeof state.repairId === 'number'
  const list = fromRepair ? `/rooms/${roomId}/repairs/${state.repairId}` : `/rooms/${roomId}/expenses`
  // `key` is "default" for the first entry of the session, i.e. there is nowhere in the app to go back to.
  const hasHistory = location.key !== 'default'
  const isImage = file?.contentType.startsWith('image/') ?? false
  const isPdf = file?.contentType === 'application/pdf'

  return (
    <div>
      <header className="relative mb-[37px]">
        <h1 className="text-[30px] leading-[45px] font-bold text-ink">{fromRepair ? 'Photo' : 'Receipt'}</h1>
        <p className="mt-1 text-sm leading-[21px] text-muted">{file ? `${file.fileName} · ${formatSize(file.size)}` : ' '}</p>
        <Link
          to={list}
          onClick={(e) => {
            if (!hasHistory) return
            e.preventDefault()
            navigate(-1)
          }}
          className={buttonClass('secondary', 'absolute top-[7px] right-0 w-[143px] text-xs')}
        >
          {fromRepair ? 'Back to ticket' : 'Back to expenses'}
        </Link>
      </header>

      <Panel className="mx-auto w-[884px] max-w-full px-[31px] pt-[25px] pb-[28px]">
        <div className="flex h-[546px] items-center justify-center overflow-hidden rounded-[12px] bg-receipt p-[30px]">
          {!file ? (
            <div role="status" aria-label={fromRepair ? 'Loading photo' : 'Loading receipt'} className="h-full w-full animate-pulse rounded-input bg-gray" />
          ) : isImage ? (
            <img src={file.url} alt={file.fileName} className="max-h-full max-w-full border border-line bg-paper object-contain" />
          ) : isPdf ? (
            <iframe src={file.url} title={file.fileName} className="h-full w-full border border-line bg-paper" />
          ) : (
            <p className="text-sm text-muted">This file type can&apos;t be previewed. Use Download to open it.</p>
          )}
        </div>
        <div className="mt-[34px] flex items-center gap-3">
          <img src={lockIcon} alt="" width={20} height={20} />
          <p className="flex-1 text-sm leading-[21px] text-muted">Room membership is required. Download links expire shortly.</p>
          {file && (
            <a href={file.url} download={file.fileName} rel="noopener" className={buttonClass('secondary', 'w-[136px] text-[13px]')}>
              Download
            </a>
          )}
        </div>
      </Panel>
    </div>
  )
}
