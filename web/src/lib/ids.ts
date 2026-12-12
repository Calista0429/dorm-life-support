import { ApiError } from '../api/client'

const ID_RE = /^\d+$/

/** A positive safe integer from a route param, or NaN. */
export function parseId(raw: string | undefined): number {
  return ID_RE.test(raw ?? '') && Number.isSafeInteger(Number(raw)) && Number(raw) > 0 ? Number(raw) : NaN
}

export const isNotFound = (error: unknown) => error instanceof ApiError && (error.status === 404 || error.errorCode === 'NOT_FOUND')
