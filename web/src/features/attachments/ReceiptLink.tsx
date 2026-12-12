import { Link } from 'react-router'

/** Opens a stored receipt. Callers render it only where a payment actually carries one. */
export function ReceiptLink({ roomId, attachmentId, className = '' }: { roomId: number; attachmentId: number; className?: string }) {
  return (
    <Link
      to={`/rooms/${roomId}/attachments/${attachmentId}`}
      className={`font-medium text-green hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green ${className}`}
    >
      View receipt
    </Link>
  )
}
