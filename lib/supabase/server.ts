import 'server-only'
import { cookies } from 'next/headers'
import { createServerClient } from '@supabase/ssr'
import type { Database } from '@/lib/database.types'
import { SUPABASE_KEY, SUPABASE_URL } from '@/lib/env'
import { REMEMBER_COOKIE, rememberOn, sessionOptions } from '@/lib/remember'

// One client per request (never share across requests).
export async function createClient() {
  const store = await cookies()
  const remember = rememberOn(store.get(REMEMBER_COOKIE)?.value)
  return createServerClient<Database>(SUPABASE_URL, SUPABASE_KEY, {
    cookies: {
      getAll: () => store.getAll(),
      setAll(list) {
        try {
          list.forEach(({ name, value, options }) => store.set(name, value, sessionOptions(options, remember)))
        } catch {
          // Called from a Server Component: cookies are read-only there.
          // proxy.ts refreshes the session on every request, so this is safe to ignore.
        }
      },
    },
  })
}
