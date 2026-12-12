'use server'

import { SUPABASE_URL } from '@/lib/env'
import { isPlatformAdmin, requireUser } from '@/lib/session'

export type TestState = { ok?: string; error?: string } | null

// Sends a test notification to the signed-in admin's own devices.
// The Edge Function re-checks admin status in the database.
export async function sendTestPush(): Promise<TestState> {
  const { supabase } = await requireUser()
  if (!(await isPlatformAdmin())) return { error: 'غير مسموح.' }
  const { data } = await supabase.auth.getSession()
  const token = data.session?.access_token
  if (!token) return { error: 'سجّل دخول من جديد.' }

  const res = await fetch(`${SUPABASE_URL}/functions/v1/send-reminders`, {
    method: 'POST',
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: JSON.stringify({ test: true }),
    cache: 'no-store',
  }).catch(() => null)
  if (!res?.ok) return { error: 'ما قدرنا نرسل التجربة. جرّب بعد شوي.' }
  const r = (await res.json()) as { devices: number; sent: number; failed: number; gone: number }
  if (r.devices === 0) return { error: 'ما في أجهزة مفعّل عليها التنبيهات لحسابك. فعّلها من تاب الفريق (الإعدادات) أول.' }
  const parts = [`انرسلت لـ ${r.sent} من ${r.devices} جهاز.`]
  if (r.gone) parts.push(`${r.gone} جهاز ما عاد موجود وانشال.`)
  if (r.failed) parts.push(`${r.failed} فشل.`)
  return r.sent ? { ok: parts.join(' ') } : { error: parts.join(' ') }
}
