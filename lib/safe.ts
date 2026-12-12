// Only allow same-site relative redirects (blocks //evil.com and /\evil.com).
export function safeNext(value: unknown, fallback = '/'): string {
  if (typeof value !== 'string') return fallback
  if (!value.startsWith('/') || value.startsWith('//') || value.startsWith('/\\')) return fallback
  if (value.startsWith('/login')) return fallback
  return value
}

// Accepts a full invite link or the bare 32-hex code.
export function extractInviteCode(input: string): string | null {
  const m = input.trim().toLowerCase().match(/(?:^|\/join\/)([0-9a-f]{32})(?:[/?#]|$)/)
  return m?.[1] ?? null
}

export const ROLE_LABEL: Record<string, string> = {
  owner: 'مالك',
  editor: 'محرر',
  viewer: 'مشاهد',
}
