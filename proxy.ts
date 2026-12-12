import { NextResponse, type NextRequest } from 'next/server'
import { createServerClient } from '@supabase/ssr'
import { REMEMBER_COOKIE, rememberOn, sessionOptions } from './lib/remember'
import { SUPABASE_KEY, SUPABASE_URL } from '@/lib/env'

// Pages reachable without a session.
const PUBLIC_PATHS = [/^\/login\/?$/, /^\/welcome\/?$/]

function buildCsp(nonce: string, dev: boolean, https: boolean) {
  const wss = SUPABASE_URL.replace(/^https:/, 'wss:')
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ''}`,
    // Dev tooling injects unstyled <style> tags; production uses nonces only.
    `style-src 'self' ${dev ? "'unsafe-inline'" : `'nonce-${nonce}'`}`,
    "img-src 'self' blob: data:",
    "font-src 'self'",
    `connect-src 'self' ${SUPABASE_URL} ${wss}`,
    "worker-src 'self'",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    // Only on https: Safari would otherwise upgrade http://localhost assets and load nothing.
    ...(https ? ['upgrade-insecure-requests'] : []),
  ].join('; ')
}

export async function proxy(request: NextRequest) {
  const nonce = Buffer.from(crypto.randomUUID()).toString('base64')
  const https = (request.headers.get('x-forwarded-proto') ?? request.nextUrl.protocol.replace(':', '')) === 'https'
  const csp = buildCsp(nonce, process.env.NODE_ENV === 'development', https)

  // Rebuilt whenever Supabase refreshes cookies, so the page sees the new session.
  const forward = () => {
    const headers = new Headers(request.headers)
    headers.set('x-nonce', nonce)
    headers.set('content-security-policy', csp)
    return NextResponse.next({ request: { headers } })
  }

  let response = forward()

  const remember = rememberOn(request.cookies.get(REMEMBER_COOKIE)?.value)
  const supabase = createServerClient(SUPABASE_URL, SUPABASE_KEY, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(list, cacheHeaders) {
        list.forEach(({ name, value }) => request.cookies.set(name, value))
        response = forward()
        list.forEach(({ name, value, options }) => response.cookies.set(name, value, sessionOptions(options, remember)))
        Object.entries(cacheHeaders).forEach(([k, v]) => response.headers.set(k, v))
      },
    },
  })

  // Verifies the JWT and refreshes an expired session. Do not remove.
  const { data } = await supabase.auth.getClaims()
  const signedIn = Boolean(data?.claims?.sub)
  const path = request.nextUrl.pathname

  if (!signedIn && !PUBLIC_PATHS.some((re) => re.test(path))) {
    const url = request.nextUrl.clone()
    // The home page opens on the welcome screen; deep links go straight to sign-in and come back.
    url.pathname = path === '/' ? '/welcome' : '/login'
    url.search = ''
    if (path !== '/') url.searchParams.set('next', path + request.nextUrl.search)
    const redirect = NextResponse.redirect(url)
    // Keep any cookie changes (e.g. a cleared expired session).
    response.cookies.getAll().forEach((c) => redirect.cookies.set(c))
    return redirect
  }

  response.headers.set('Content-Security-Policy', csp)
  return response
}

export const config = {
  matcher: [
    {
      source: '/((?!_next/static|_next/image|icons/|logo/|site.webmanifest|sw.js|offline.html|favicon.ico|robots.txt).*)',
      missing: [
        { type: 'header', key: 'next-router-prefetch' },
        { type: 'header', key: 'purpose', value: 'prefetch' },
      ],
    },
  ],
}
