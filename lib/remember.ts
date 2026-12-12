// "Keep me signed in". Supabase sets its session cookies for 400 days by default.
// When the user unticks the box we drop maxAge/expires so the session cookies
// end when the browser closes. Deletions (maxAge 0) are left untouched.

export const REMEMBER_COOKIE = 'mw_remember'

type Opts = { maxAge?: number; expires?: Date; [k: string]: unknown }

export function rememberOn(value: string | undefined): boolean {
  return value !== '0'
}

export function sessionOptions<T extends Opts>(options: T, remember: boolean): T {
  if (remember) return options
  const isDelete = options.maxAge === 0 || (options.expires instanceof Date && options.expires.getTime() <= Date.now())
  if (isDelete) return options
  const { maxAge: _m, expires: _e, ...rest } = options
  return rest as T
}
