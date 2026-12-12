const PREFIX = 'tongshe.draft.'

export function saveDraft(key: string, value: unknown): void {
  sessionStorage.setItem(PREFIX + key, JSON.stringify(value))
}

export function loadDraft<T>(key: string): T | undefined {
  const raw = sessionStorage.getItem(PREFIX + key)
  if (raw === null) return undefined
  try {
    return JSON.parse(raw) as T
  } catch {
    return undefined
  }
}

export function clearDraft(key: string): void {
  sessionStorage.removeItem(PREFIX + key)
}
