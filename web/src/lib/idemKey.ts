// The create-expense Idempotency-Key survives a reload, so a retry after an ambiguous failure reuses it.
const PREFIX = 'tongshe.idem.'

export const idemKey = {
  get: (id: string): string | null => sessionStorage.getItem(PREFIX + id),
  set: (id: string, key: string): void => sessionStorage.setItem(PREFIX + id, key),
  clear: (id: string): void => sessionStorage.removeItem(PREFIX + id),
}
