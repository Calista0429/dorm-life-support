/** Returns `raw` only when it is a same-origin path ("/x", never "//host" or "/\host"); otherwise null. */
export function safeNext(raw: string | null): string | null {
  if (!raw || !raw.startsWith('/') || raw.startsWith('//') || raw.startsWith('/\\')) return null
  return raw
}
