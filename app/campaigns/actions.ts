'use server'

// Campaign writes. RLS is the real guard (members read, owner/editor write);
// these checks give clear messages and pin every write to the current org.
import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { requireOrg } from '@/lib/session'
import { daysBetween, isoDate, parseDate, saleDateOf, todayInKuwait } from '@/lib/plan'
import { CATEGORIES, normalizePhone } from '@/lib/campaign'

export type SaveResult = { ok: true; id?: string } | { ok: false; error: string }

export type ItemRow = {
  id: string
  name: string
  qty: number | null
  unit: string | null
  spec: string | null
  category: string
  supplier_id: string | null
  position: number
}
export type ItemsResult = { ok: true; items: ItemRow[] } | { ok: false; error: string }
const ITEM_COLS = 'id, name, qty, unit, spec, category, supplier_id, position'


const uuid = z.uuid()
const isoDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((s) => !Number.isNaN(parseDate(s).getTime()))
const stepKey = z.enum(['design', 'quote', 'order', 'deliver', 'sale'])

async function writer() {
  const ctx = await requireOrg()
  if (ctx.current.role === 'viewer') return null
  return ctx
}

const FAIL = { ok: false, error: 'تعذر الحفظ. حاول مرة ثانية.' } as const
const VIEWER = { ok: false, error: 'صلاحيتك مشاهدة فقط.' } as const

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

// Personal occasion: the user names their own event and its day. The event day
// is stored as sale_date; the personal_event checklist is pre-filled.
export type CreateState = { error: string } | null
const personal = z.object({
  title: z.string().trim().min(1, 'اكتب اسم المناسبة').max(120, 'الاسم طويل'),
  date: isoDay,
})

export async function createPersonalOccasion(_prev: CreateState, form: FormData): Promise<CreateState> {
  const ctx = await writer()
  if (!ctx) return { error: VIEWER.error }
  const parsed = personal.safeParse({ title: form.get('title'), date: form.get('date') })
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.path[0] === 'title' ? parsed.error.issues[0].message : 'اختر تاريخ المناسبة' }
  }
  if (daysBetween(todayInKuwait(), parseDate(parsed.data.date)) < 0) return { error: 'التاريخ فات. اختر يوم قادم.' }

  const { data, error } = await ctx.supabase
    .from('campaigns')
    .insert({
      org_id: ctx.current.orgId,
      title: parsed.data.title,
      campaign_type: 'personal_event',
      sale_date: parsed.data.date,
      buffer_days: 3,
      lead_days: 7,
    })
    .select('id')
    .single()
  if (error || !data) return { error: FAIL.error }
  await prefillFromType(ctx, data.id, 'personal_event')
  revalidatePath('/campaigns')
  revalidatePath('/personal')
  revalidatePath('/')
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
  revalidatePath('/personal')
  revalidatePath('/')
  return { ok: true }
}

// ---------------------------------------------------------------- details

const details = z
  .object({
    occasion_id: z.string().min(1).max(40),
    title: z.string().trim().min(1).max(120),
    sale_date: isoDay,
    buffer_days: z.number().int().min(0).max(60),
    lead_days: z.number().int().min(1).max(120),
  })
  .partial()

export async function updateCampaign(id: string, patch: z.input<typeof details>): Promise<SaveResult> {
  const ctx = await writer()
  if (!ctx) return VIEWER
  const parsed = details.safeParse(patch)
  if (!uuid.safeParse(id).success || !parsed.success) return FAIL
  const { error, count } = await ctx.supabase
    .from('campaigns')
    .update(parsed.data, { count: 'exact' })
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
  category: z.enum(CATEGORIES),
  supplierId: uuid.nullable(),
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
  const { id, name, qty, unit, spec, position, category, supplierId } = parsed.data
  // The composite FK (supplier_id, campaign_id, org_id) rejects a supplier of another campaign.
  const fields = {
    name,
    qty: parseQty(qty),
    unit: unit || null,
    spec: spec || null,
    position,
    category,
    supplier_id: supplierId,
  }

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

// ---------------------------------------------------------------- type + hints

// Sets the campaign type. Pre-fills the type's checklist only while the
// campaign has no items, so a type change never duplicates or wipes work.
export async function setCampaignType(id: string, type: string | null): Promise<ItemsResult> {
  const ctx = await writer()
  if (!ctx) return VIEWER
  const t = z.string().min(1).max(40).nullable().safeParse(type)
  if (!uuid.safeParse(id).success || !t.success) return FAIL

  const { error, count } = await ctx.supabase
    .from('campaigns')
    .update({ campaign_type: t.data }, { count: 'exact' })
    .eq('id', id)
    .eq('org_id', ctx.current.orgId)
  if (error || count !== 1) return FAIL
  revalidatePath('/campaigns')
  if (!t.data) return { ok: true, items: [] }
  return prefillFromType(ctx, id, t.data)
}

async function prefillFromType(
  ctx: NonNullable<Awaited<ReturnType<typeof writer>>>,
  id: string,
  type: string,
): Promise<ItemsResult> {
  const { count: existing } = await ctx.supabase
    .from('campaign_items')
    .select('id', { count: 'exact', head: true })
    .eq('campaign_id', id)
    .eq('org_id', ctx.current.orgId)
  if (existing !== 0) return { ok: true, items: [] }

  const { data: tpl } = await ctx.supabase
    .from('type_templates')
    .select('category, name, unit, spec, position')
    .eq('campaign_type', type)
    .order('position')
  if (!tpl?.length) return { ok: true, items: [] }

  const { data, error: insErr } = await ctx.supabase
    .from('campaign_items')
    .insert(
      tpl.map((r, i) => ({
        campaign_id: id,
        org_id: ctx.current.orgId,
        category: r.category,
        name: r.name,
        unit: r.unit,
        spec: r.spec,
        position: i,
      })),
    )
    .select(ITEM_COLS)
  if (insErr || !data) return FAIL
  return { ok: true, items: data }
}

const ruleId = z.string().min(1).max(60)

export async function dismissHint(campaignId: string, rule: string): Promise<SaveResult> {
  const ctx = await writer()
  if (!ctx) return VIEWER
  if (!uuid.safeParse(campaignId).success || !ruleId.safeParse(rule).success) return FAIL
  const { error } = await ctx.supabase
    .from('dismissed_hints')
    .insert({ campaign_id: campaignId, org_id: ctx.current.orgId, rule_id: rule })
  if (error && error.code !== '23505') return FAIL // already dismissed is fine
  return { ok: true }
}

// Adds the rule's suggested item. The item comes from the rule row, not the client.
export async function addHintItem(campaignId: string, rule: string, position: number): Promise<ItemsResult> {
  const ctx = await writer()
  if (!ctx) return VIEWER
  const pos = z.number().int().min(0).max(10_000).safeParse(position)
  if (!uuid.safeParse(campaignId).success || !ruleId.safeParse(rule).success || !pos.success) return FAIL

  const { data: r } = await ctx.supabase
    .from('hint_rules')
    .select('missing_category, suggested_item')
    .eq('id', rule)
    .maybeSingle()
  if (!r) return FAIL
  const s = z
    .object({
      category: z.enum(CATEGORIES).optional(),
      name: z.string().trim().min(1).max(200),
      unit: z.string().max(40).optional(),
      spec: z.string().max(1000).optional(),
    })
    .safeParse(r.suggested_item)
  if (!s.success) return FAIL
  const category = s.data.category ?? (CATEGORIES as readonly string[]).find((c) => c === r.missing_category) ?? 'other'

  const { data, error } = await ctx.supabase
    .from('campaign_items')
    .insert({
      campaign_id: campaignId,
      org_id: ctx.current.orgId,
      category,
      name: s.data.name,
      unit: s.data.unit || null,
      spec: s.data.spec || null,
      position: pos.data,
    })
    .select(ITEM_COLS)
  if (error || !data) return FAIL
  revalidatePath('/campaigns')
  return { ok: true, items: data }
}

// ---------------------------------------------------------------- suppliers

const supplier = z.object({
  id: uuid.optional(),
  name: z.string().trim().min(1).max(120),
  phone: z.string().max(40),
  position: z.number().int().min(0).max(1000),
})

export async function saveSupplier(campaignId: string, input: z.input<typeof supplier>): Promise<SaveResult> {
  const ctx = await writer()
  if (!ctx) return VIEWER
  const parsed = supplier.safeParse(input)
  if (!uuid.safeParse(campaignId).success || !parsed.success) return FAIL
  const { id, name, phone, position } = parsed.data
  const fields = { name, phone: normalizePhone(phone) || null, position }

  if (id) {
    const { error, count } = await ctx.supabase
      .from('campaign_suppliers')
      .update(fields, { count: 'exact' })
      .eq('id', id)
      .eq('campaign_id', campaignId)
      .eq('org_id', ctx.current.orgId)
    if (error || count !== 1) return FAIL
    revalidatePath('/campaigns')
    return { ok: true, id }
  }
  const { data, error } = await ctx.supabase
    .from('campaign_suppliers')
    .insert({ ...fields, campaign_id: campaignId, org_id: ctx.current.orgId })
    .select('id')
    .single()
  if (error || !data) return FAIL
  revalidatePath('/campaigns')
  return { ok: true, id: data.id }
}

// Items assigned to the supplier stay, with no supplier (FK on delete set null).
export async function deleteSupplier(campaignId: string, id: string): Promise<SaveResult> {
  const ctx = await writer()
  if (!ctx) return VIEWER
  if (!uuid.safeParse(campaignId).success || !uuid.safeParse(id).success) return FAIL
  const { error } = await ctx.supabase
    .from('campaign_suppliers')
    .delete()
    .eq('id', id)
    .eq('campaign_id', campaignId)
    .eq('org_id', ctx.current.orgId)
  if (error) return FAIL
  revalidatePath('/campaigns')
  return { ok: true }
}
