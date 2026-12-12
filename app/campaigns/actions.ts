'use server'

// Campaign writes. RLS is the real guard (members read, owner/editor write);
// these checks give clear messages and pin every write to the current org.
import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { requireOrg } from '@/lib/session'
import { isoDate, parseDate, saleDateOf } from '@/lib/plan'
import { normalizePhone } from '@/lib/campaign'

export type SaveResult = { ok: true; id?: string } | { ok: false; error: string }

const uuid = z.uuid()
const isoDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((s) => !Number.isNaN(parseDate(s).getTime()))
const stepKey = z.enum(['design', 'quote', 'order', 'deliver', 'sale'])

async function writer() {
  const ctx = await requireOrg()
  if (ctx.current.role === 'viewer') return null
  return ctx
}

const FAIL: SaveResult = { ok: false, error: 'تعذر الحفظ. حاول مرة ثانية.' }
const VIEWER: SaveResult = { ok: false, error: 'صلاحيتك مشاهدة فقط.' }

// ---------------------------------------------------------------- create / delete

export async function createCampaign(form: FormData) {
  const ctx = await writer()
  if (!ctx) redirect('/')
  const occasionId = z.string().min(1).max(40).safeParse(form.get('occasion'))
  if (!occasionId.success) redirect('/')

  const { data: occ } = await ctx.supabase
    .from('occasions')
    .select('id, date, prep_days')
    .eq('id', occasionId.data)
    .maybeSingle()
  if (!occ) redirect('/')

  const { data, error } = await ctx.supabase
    .from('campaigns')
    .insert({
      org_id: ctx.current.orgId,
      occasion_id: occ.id,
      sale_date: isoDate(saleDateOf(parseDate(occ.date), occ.prep_days)),
      buffer_days: 5,
      lead_days: 7,
    })
    .select('id')
    .single()
  if (error || !data) throw new Error('تعذر إنشاء الحملة')
  revalidatePath('/campaigns')
  redirect(`/campaigns/${data.id}`)
}

export async function deleteCampaign(id: string): Promise<SaveResult> {
  const ctx = await writer()
  if (!ctx) return VIEWER
  if (!uuid.safeParse(id).success) return FAIL
  const { error, count } = await ctx.supabase
    .from('campaigns')
    .delete({ count: 'exact' })
    .eq('id', id)
    .eq('org_id', ctx.current.orgId)
  if (error || count !== 1) return FAIL
  revalidatePath('/campaigns')
  revalidatePath('/')
  return { ok: true }
}

// ---------------------------------------------------------------- details

const details = z
  .object({
    occasion_id: z.string().min(1).max(40),
    sale_date: isoDay,
    buffer_days: z.number().int().min(0).max(60),
    lead_days: z.number().int().min(1).max(120),
    supplier_name: z.string().max(120),
    supplier_phone: z.string().max(40),
  })
  .partial()

export async function updateCampaign(id: string, patch: z.input<typeof details>): Promise<SaveResult> {
  const ctx = await writer()
  if (!ctx) return VIEWER
  const parsed = details.safeParse(patch)
  if (!uuid.safeParse(id).success || !parsed.success) return FAIL

  const { supplier_name, supplier_phone, ...rest } = parsed.data
  const row: Partial<{
    occasion_id: string
    sale_date: string
    buffer_days: number
    lead_days: number
    supplier_name: string | null
    supplier_phone: string | null
  }> = { ...rest }
  if (supplier_name !== undefined) row.supplier_name = supplier_name.trim() || null
  if (supplier_phone !== undefined) row.supplier_phone = normalizePhone(supplier_phone) || null

  const { error, count } = await ctx.supabase
    .from('campaigns')
    .update(row, { count: 'exact' })
    .eq('id', id)
    .eq('org_id', ctx.current.orgId)
  if (error || count !== 1) return FAIL
  revalidatePath('/campaigns')
  return { ok: true }
}

export async function setStepDone(id: string, step: string, done: boolean): Promise<SaveResult> {
  const ctx = await writer()
  if (!ctx) return VIEWER
  const key = stepKey.safeParse(step)
  if (!uuid.safeParse(id).success || !key.success || typeof done !== 'boolean') return FAIL

  const { data: cur } = await ctx.supabase
    .from('campaigns')
    .select('done')
    .eq('id', id)
    .eq('org_id', ctx.current.orgId)
    .maybeSingle()
  if (!cur) return FAIL
  const next = { ...((cur.done as Record<string, boolean>) ?? {}), [key.data]: done }
  const { error, count } = await ctx.supabase
    .from('campaigns')
    .update({ done: next }, { count: 'exact' })
    .eq('id', id)
    .eq('org_id', ctx.current.orgId)
  if (error || count !== 1) return FAIL
  revalidatePath('/campaigns')
  return { ok: true }
}

// ---------------------------------------------------------------- items

const item = z.object({
  id: uuid.optional(),
  name: z.string().trim().min(1).max(200),
  qty: z.string().max(20),
  unit: z.string().trim().max(40),
  spec: z.string().trim().max(1000),
  position: z.number().int().min(0).max(10_000),
})

// qty is optional; "١٢٠" (Arabic digits) and "1,000" are accepted.
function parseQty(raw: string): number | null {
  const ascii = raw.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/[,،\s]/g, '')
  if (!ascii) return null
  const n = Number(ascii)
  return Number.isFinite(n) && n >= 0 && n < 1e9 ? Math.round(n * 1000) / 1000 : null
}

export async function saveItem(campaignId: string, input: z.input<typeof item>): Promise<SaveResult> {
  const ctx = await writer()
  if (!ctx) return VIEWER
  const parsed = item.safeParse(input)
  if (!uuid.safeParse(campaignId).success || !parsed.success) return FAIL
  const { id, name, qty, unit, spec, position } = parsed.data
  const fields = { name, qty: parseQty(qty), unit: unit || null, spec: spec || null, position }

  if (id) {
    const { error, count } = await ctx.supabase
      .from('campaign_items')
      .update(fields, { count: 'exact' })
      .eq('id', id)
      .eq('campaign_id', campaignId)
      .eq('org_id', ctx.current.orgId)
    if (error || count !== 1) return FAIL
    return { ok: true, id }
  }
  // The composite FK (campaign_id, org_id) rejects a campaign from another org.
  const { data, error } = await ctx.supabase
    .from('campaign_items')
    .insert({ ...fields, campaign_id: campaignId, org_id: ctx.current.orgId })
    .select('id')
    .single()
  if (error || !data) return FAIL
  revalidatePath('/campaigns')
  return { ok: true, id: data.id }
}

export async function deleteItem(campaignId: string, id: string): Promise<SaveResult> {
  const ctx = await writer()
  if (!ctx) return VIEWER
  if (!uuid.safeParse(campaignId).success || !uuid.safeParse(id).success) return FAIL
  const { error } = await ctx.supabase
    .from('campaign_items')
    .delete()
    .eq('id', id)
    .eq('campaign_id', campaignId)
    .eq('org_id', ctx.current.orgId)
  if (error) return FAIL
  revalidatePath('/campaigns')
  return { ok: true }
}
