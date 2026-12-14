'use server'

// Feedback card answers. The RPCs (security definer) are the guard: they pin the row to the
// signed-in user, keep the org only if the user is a member, and cap answers at 3 a day.
import { z } from 'zod'
import { requireOrg } from '@/lib/session'

export type FeedbackResult = { ok: true } | { ok: false; error: string }

const input = z.object({
  rating: z.number().int().min(1).max(5).nullable(),
  message: z.string().trim().max(2000),
})

export async function submitFeedback(raw: { rating: number | null; message: string }): Promise<FeedbackResult> {
  const p = input.safeParse(raw)
  if (!p.success) return { ok: false, error: 'الملاحظة طويلة. اختصرها لأقل من ٢٠٠٠ حرف.' }
  if (p.data.rating === null && p.data.message === '') {
    return { ok: false, error: 'اختر تقييم أو اكتب ملاحظة.' }
  }

  const { supabase, current } = await requireOrg()
  const { error } = await supabase.rpc('submit_feedback', {
    p_rating: p.data.rating,
    p_message: p.data.message || null,
    p_org: current.orgId,
  })
  if (error?.code === 'MW429') return { ok: false, error: 'أرسلت أكثر من مرة اليوم. جرّب بكرة.' }
  if (error) return { ok: false, error: 'تعذر الإرسال. حاول مرة ثانية.' }
  return { ok: true }
}

export async function dismissFeedback(): Promise<void> {
  const { supabase } = await requireOrg()
  await supabase.rpc('dismiss_feedback')
}
