import { useMutation } from '@tanstack/react-query'
import { apiFetch } from '../client'
import type { AttachmentVO } from '../types'

export const MAX_RECEIPT_BYTES = 10_485_760
const IMAGE_TYPES = ['image/jpeg', 'image/png']
const IMAGE_EXTENSIONS = ['jpg', 'jpeg', 'png']

export type ReceiptProblem = 'TYPE' | 'SIZE'
type FileInfo = Pick<File, 'name' | 'type' | 'size'>

/** Type matches by MIME type or extension. */
function checkFile(file: FileInfo, types: string[], extensions: string[]): ReceiptProblem | null {
  const ext = file.name.includes('.') ? file.name.split('.').pop()!.toLowerCase() : ''
  if (!types.includes(file.type) && !extensions.includes(ext)) return 'TYPE'
  if (file.size > MAX_RECEIPT_BYTES) return 'SIZE'
  return null
}

/** Client-side pre-check; the server enforces the same limits. */
export const checkReceipt = (file: FileInfo) => checkFile(file, [...IMAGE_TYPES, 'application/pdf'], [...IMAGE_EXTENSIONS, 'pdf'])

/** Repair photos: JPG or PNG only, same size limit. */
export const checkPhoto = (file: FileInfo) => checkFile(file, IMAGE_TYPES, IMAGE_EXTENSIONS)

/** "1.2 MB", "340 KB". */
export function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

/** Uploads one receipt as multipart `file` to the room's attachment store. */
export function useUpload(roomId: number) {
  return useMutation({
    mutationFn: (file: File) => {
      const body = new FormData()
      body.append('file', file)
      return apiFetch<AttachmentVO>(`/api/rooms/${roomId}/attachments`, { method: 'POST', body })
    },
  })
}
