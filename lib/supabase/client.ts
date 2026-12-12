import { createBrowserClient, parseCookieHeader, serializeCookieHeader } from '@supabase/ssr'
import type { Database } from '@/lib/database.types'
import { SUPABASE_KEY, SUPABASE_URL } from '@/lib/env'
import { REMEMBER_COOKIE, rememberOn, sessionOptions } from '@/lib/remember'

function readRemember(): boolean {
  return rememberOn(parseCookieHeader(document.cookie).find((c) => c.name === REMEMBER_COOKIE)?.value)
}

export function createClient() {
  return createBrowserClient<Database>(SUPABASE_URL, SUPABASE_KEY, {
    cookies: {
      getAll: () => parseCookieHeader(document.cookie),
      setAll(list) {
        const remember = readRemember()
        for (const { name, value, options } of list) {
          document.cookie = serializeCookieHeader(name, value, sessionOptions(options, remember))
        }
      },
    },
  })
}

// Called on the login form before verifying the code.
export function setRemember(remember: boolean) {
  const secure = location.protocol === 'https:' ? '; Secure' : ''
  document.cookie = remember
    ? `${REMEMBER_COOKIE}=1; Path=/; Max-Age=${400 * 24 * 60 * 60}; SameSite=Lax${secure}`
    : `${REMEMBER_COOKIE}=0; Path=/; SameSite=Lax${secure}`
}
