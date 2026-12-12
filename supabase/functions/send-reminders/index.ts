// send-reminders: daily season reminders (pg_cron, 06:00 UTC = 09:00 Kuwait)
// and the admin "send a test" button.
//
// Cron:  POST + header x-cron-secret (from Vault; checked inside the database).
// Test:  POST + Authorization: Bearer <user access token> + {"test":true};
//        sends only to that user's own devices, and only if they are a
//        platform admin.
// Secrets (Edge Function env only): VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY,
// VAPID_SUBJECT. SUPABASE_URL / keys are provided by the platform.

import { send, type Target, type Vapid } from './webpush.ts'

const URL_ = Deno.env.get('SUPABASE_URL')!
const SERVICE = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
const ANON = Deno.env.get('SUPABASE_ANON_KEY')!

type Row = Target & { sub_id: string; title?: string; body?: string; url?: string; campaign_id?: string; kind?: string }

const json = (status: number, data: unknown) =>
  new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json' } })

async function rpc<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  const res = await fetch(`${URL_}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: { apikey: SERVICE, authorization: `Bearer ${SERVICE}`, 'content-type': 'application/json' },
    body: JSON.stringify(args),
  })
  if (!res.ok) throw Object.assign(new Error(`${fn} ${res.status}`), { status: res.status })
  return res.json()
}

async function dropGone(ids: string[]) {
  if (!ids.length) return
  await fetch(`${URL_}/rest/v1/push_subscriptions?id=in.(${ids.join(',')})`, {
    method: 'DELETE',
    headers: { apikey: SERVICE, authorization: `Bearer ${SERVICE}` },
  })
}

async function deliver(rows: Row[], vapid: Vapid) {
  let sent = 0, failed = 0
  const gone: string[] = []
  for (let i = 0; i < rows.length; i += 10) {
    await Promise.all(rows.slice(i, i + 10).map(async (r) => {
      try {
        const status = await send(r, {
          title: r.title ?? 'مواسم',
          body: r.body ?? '',
          url: r.url ?? '/',
          tag: r.campaign_id ? `mw-${r.campaign_id}-${r.kind}` : 'mw-test',
        }, vapid)
        if (status >= 200 && status < 300) sent++
        else if (status === 404 || status === 410) gone.push(r.sub_id)
        else failed++
      } catch {
        failed++
      }
    }))
  }
  await dropGone(gone)
  return { sent, failed, gone: gone.length }
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json(405, { error: 'method' })

  const vapid: Vapid = {
    publicKey: Deno.env.get('VAPID_PUBLIC_KEY') ?? '',
    privateKey: Deno.env.get('VAPID_PRIVATE_KEY') ?? '',
    subject: Deno.env.get('VAPID_SUBJECT') ?? '',
  }
  if (!vapid.publicKey || !vapid.privateKey || !vapid.subject) return json(500, { error: 'vapid not configured' })

  const secret = req.headers.get('x-cron-secret')
  if (secret) {
    try {
      const rows = await rpc<Row[]>('cron_claim_reminders', { p_secret: secret })
      const result = await deliver(rows, vapid)
      console.log('reminders', JSON.stringify({ devices: rows.length, ...result }))
      return json(200, { devices: rows.length, ...result })
    } catch (e) {
      const status = (e as { status?: number }).status
      return json(status === 403 || status === 401 ? 403 : 500, { error: status === 403 ? 'forbidden' : 'failed' })
    }
  }

  // Admin test: the caller's own devices.
  const token = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '')
  if (!token) return json(401, { error: 'unauthorized' })
  const userRes = await fetch(`${URL_}/auth/v1/user`, { headers: { apikey: ANON, authorization: `Bearer ${token}` } })
  if (!userRes.ok) return json(401, { error: 'unauthorized' })
  const user = await userRes.json()
  const body = await req.json().catch(() => ({}))
  if (body?.test !== true) return json(400, { error: 'bad request' })

  const rows = (await rpc<Row[]>('admin_test_targets', { p_user: user.id })).map((r) => ({
    ...r,
    body: 'تجربة: التنبيهات شغالة على هذا الجهاز',
    url: '/admin',
  }))
  if (!rows.length) return json(200, { devices: 0, sent: 0, failed: 0, gone: 0 })
  return json(200, { devices: rows.length, ...(await deliver(rows, vapid)) })
})
