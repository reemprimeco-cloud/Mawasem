// Web Push sender with no dependencies: VAPID (RFC 8292) + aes128gcm payload
// encryption (RFC 8291), WebCrypto only. Runs on Deno (Edge Functions) and Node.

export type Vapid = { publicKey: string; privateKey: string; subject: string }
export type Target = { endpoint: string; p256dh: string; auth: string }

const enc = new TextEncoder()

export function b64urlDecode(s: string): Uint8Array {
  const pad = '='.repeat((4 - (s.length % 4)) % 4)
  const bin = atob((s + pad).replace(/-/g, '+').replace(/_/g, '/'))
  return Uint8Array.from(bin, (c) => c.charCodeAt(0))
}

export function b64urlEncode(b: Uint8Array): string {
  let s = ''
  for (const x of b) s += String.fromCharCode(x)
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function concat(...parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0))
  let o = 0
  for (const p of parts) { out.set(p, o); o += p.length }
  return out
}

async function hmac(key: Uint8Array, data: Uint8Array): Promise<Uint8Array> {
  const k = await crypto.subtle.importKey('raw', key, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  return new Uint8Array(await crypto.subtle.sign('HMAC', k, data))
}

// ---------------------------------------------------------------- VAPID

const jwtCache = new Map<string, { jwt: string; exp: number }>()

async function vapidAuth(endpoint: string, v: Vapid): Promise<string> {
  const aud = new URL(endpoint).origin
  const now = Math.floor(Date.now() / 1000)
  const hit = jwtCache.get(aud)
  if (hit && hit.exp - now > 3600) return `vapid t=${hit.jwt}, k=${v.publicKey}`

  const pub = b64urlDecode(v.publicKey)
  const key = await crypto.subtle.importKey(
    'jwk',
    { kty: 'EC', crv: 'P-256', d: v.privateKey, x: b64urlEncode(pub.slice(1, 33)), y: b64urlEncode(pub.slice(33, 65)), ext: true },
    { name: 'ECDSA', namedCurve: 'P-256' },
    false,
    ['sign'],
  )
  const exp = now + 12 * 3600
  const head = b64urlEncode(enc.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })))
  const body = b64urlEncode(enc.encode(JSON.stringify({ aud, exp, sub: v.subject })))
  const sig = new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, enc.encode(`${head}.${body}`)))
  const jwt = `${head}.${body}.${b64urlEncode(sig)}`
  jwtCache.set(aud, { jwt, exp })
  return `vapid t=${jwt}, k=${v.publicKey}`
}

// ---------------------------------------------------------------- RFC 8291

export async function encrypt(t: Target, payload: Uint8Array): Promise<Uint8Array> {
  const uaPublic = b64urlDecode(t.p256dh)
  const authSecret = b64urlDecode(t.auth)
  if (uaPublic.length !== 65 || authSecret.length !== 16) throw new Error('bad subscription keys')

  const uaKey = await crypto.subtle.importKey('raw', uaPublic, { name: 'ECDH', namedCurve: 'P-256' }, false, [])
  const as = (await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits'])) as CryptoKeyPair
  const asPublic = new Uint8Array(await crypto.subtle.exportKey('raw', as.publicKey))
  const ecdh = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: uaKey }, as.privateKey, 256))

  const prkKey = await hmac(authSecret, ecdh)
  const ikm = await hmac(prkKey, concat(enc.encode('WebPush: info\0'), uaPublic, asPublic, new Uint8Array([1])))
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const prk = await hmac(salt, ikm)
  const cek = (await hmac(prk, enc.encode('Content-Encoding: aes128gcm\0\x01'))).slice(0, 16)
  const nonce = (await hmac(prk, enc.encode('Content-Encoding: nonce\0\x01'))).slice(0, 12)

  const key = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt'])
  const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, key, concat(payload, new Uint8Array([2]))))

  const header = new Uint8Array(21)
  header.set(salt, 0)
  new DataView(header.buffer).setUint32(16, 4096)
  header[20] = 65
  return concat(header, asPublic, cipher)
}

// Returns the push service's HTTP status (201 = accepted; 404/410 = gone).
export async function send(t: Target, data: unknown, v: Vapid, ttl = 86400): Promise<number> {
  const body = await encrypt(t, enc.encode(JSON.stringify(data)))
  const res = await fetch(t.endpoint, {
    method: 'POST',
    headers: {
      authorization: await vapidAuth(t.endpoint, v),
      'content-encoding': 'aes128gcm',
      'content-type': 'application/octet-stream',
      ttl: String(ttl),
      urgency: 'normal',
    },
    body,
  })
  await res.body?.cancel()
  return res.status
}
