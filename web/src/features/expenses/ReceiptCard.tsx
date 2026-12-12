import { Link } from 'react-router'
import { useAttachmentLink } from '../../api/hooks/useAttachment'
import type { AttachmentVO } from '../../api/types'
import fileIcon from '../../assets/icons/file.svg'
import { MaskIcon } from '../../components/ui/MaskIcon'

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

/** Receipt (Figma 16:1028). The original opens in the in-app viewer. */
export function ReceiptCard({ roomId, attachment }: { roomId: number; attachment: AttachmentVO | null }) {
  const isImage = attachment?.contentType.startsWith('image/') ?? false
  const link = useAttachmentLink(roomId, attachment?.id, isImage)

  if (!attachment) {
    return (
      <div className="mt-[22px] flex h-[222px] items-center justify-center rounded-[10px] border border-line bg-dropzone px-6 text-center">
        <p className="text-[13px] leading-5 text-muted">No receipt attached.</p>
      </div>
    )
  }

  return (
    <div className="mt-[22px] rounded-[10px] border border-line bg-dropzone p-[23px]">
      {isImage && link.data && (
        <img src={link.data.url} alt={`Receipt ${attachment.fileName}`} className="mb-4 h-[96px] w-full rounded-input border border-line bg-paper object-cover" />
      )}
      <div className="flex items-start gap-3">
        {!isImage && <MaskIcon src={fileIcon} size={20} className="mt-1 text-muted" />}
        <div className="min-w-0">
          <p className="truncate text-[17px] leading-[26px] font-bold text-ink">{attachment.fileName}</p>
          <p className="text-[13px] leading-5 text-muted">{formatSize(attachment.size)}</p>
        </div>
      </div>
      <Link to={`/rooms/${roomId}/attachments/${attachment.id}`} className="mt-4 inline-block text-xs leading-[18px] font-medium text-green hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green">
        View original receipt
      </Link>
    </div>
  )
}
