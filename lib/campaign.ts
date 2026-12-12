// Campaign logic shared by server pages and the client editor.
// Ported from legacy-mvp/index.html: plan(), state(), msg(), wa().
import { daysBetween, fmt, parseDate, planSteps, type StepKey } from '@/lib/plan'

export type Done = Partial<Record<StepKey, boolean>>

export type Step = { k: StepKey; d: Date; n: string; p: string }

// personal = an individual's own event: the last step is the event day, not a sale.
export function steps(saleDate: string, bufferDays: number, leadDays: number, personal = false): Step[] {
  const s = planSteps(parseDate(saleDate), bufferDays, leadDays)
  return [
    { k: 'design', d: s.design, n: 'ابدأ التصميم', p: 'جهّز التصاميم والمقاسات والنصوص. ٥ أيام عمل.' },
    { k: 'quote', d: s.quote, n: 'أرسل طلب عرض السعر', p: 'أرسل قائمة المنتجات والكميات للمورد.' },
    {
      k: 'order',
      d: s.order,
      n: 'اعتمد العرض وادفع العربون',
      p: `آخر يوم لاعتماد الطلب حتى يلحق التنفيذ (${leadDays} أيام عمل).`,
    },
    {
      k: 'deliver',
      d: s.deliver,
      n: 'استلام الطلب',
      p: personal
        ? `قبل المناسبة بـ ${bufferDays} أيام كحد أدنى، للترتيب والتجهيز.`
        : `قبل بداية البيع بـ ${bufferDays} أيام كحد أدنى، للتغليف والعرض.`,
    },
    personal
      ? { k: 'sale', d: s.sale, n: 'يوم المناسبة', p: 'كل شي جاهز ومرتب.' }
      : { k: 'sale', d: s.sale, n: 'بداية البيع', p: 'المنتجات جاهزة على الرف وفي الحسابات.' },
  ]
}

export function campaignState(list: Step[], done: Done, today: Date): { t: string; bad: boolean } {
  const next = list.find((s) => !done[s.k])
  if (!next) return { t: 'مكتملة', bad: false }
  const n = daysBetween(today, next.d)
  if (n < 0) return { t: `متأخرة: «${next.n}» كان موعدها قبل ${-n} يوم`, bad: true }
  if (n === 0) return { t: `اليوم: ${next.n}`, bad: false }
  return { t: `الخطوة القادمة: ${next.n} بعد ${n} يوم`, bad: false }
}

export type MsgItem = { name: string; qty: string; unit: string; spec: string }

export function quoteMessage(opts: {
  supplier: string
  occasion: string
  items: MsgItem[]
  deliver: Date
  signature: string
}): string {
  const lines = opts.items
    .filter((i) => i.name.trim())
    .map((i, k) => `${k + 1}) ${i.name.trim()} — الكمية: ${i.qty.trim() || '؟'} ${i.unit.trim()}${i.spec.trim() ? ' — ' + i.spec.trim() : ''}`)
  const sup = opts.supplier.trim()
  return `السلام عليكم${sup ? ' ' + sup : ''}،
نرجو تزويدنا بعرض سعر للطلب التالي لمناسبة ${opts.occasion}:

${lines.join('\n') || '(أضف المنتجات)'}

موعد التسليم المطلوب: ${fmt(opts.deliver, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })} كحد أقصى.
نرجو توضيح السعر بالدينار الكويتي ومدة التنفيذ وطريقة الدفع.
${opts.signature.trim() ? '\n' + opts.signature.trim() : ''}
وشكراً`
}

// Kuwait numbers are 8 digits; add 965 when the user typed a local number.
export function waLink(phone: string, text: string): string {
  let p = phone.replace(/\D/g, '')
  if (p.length === 8) p = '965' + p
  return `https://wa.me/${p}?text=${encodeURIComponent(text)}`
}

// Stored form: optional leading +, digits and spaces, max 20 (matches the DB check).
export function normalizePhone(raw: string): string {
  const t = raw.trim()
  const plus = t.startsWith('+') ? '+' : ''
  return (plus + t.replace(/[^\d ]/g, '').replace(/\s+/g, ' ').trim()).slice(0, 20)
}

// ---------------------------------------------------------------- step 5

export const CATEGORIES = ['print', 'decor', 'booth', 'hospitality', 'transport', 'giveaways', 'other'] as const
export type Category = (typeof CATEGORIES)[number]
export const CATEGORY_LABEL: Record<Category, string> = {
  print: 'طباعة',
  decor: 'ديكور',
  booth: 'بوث',
  hospitality: 'ضيافة',
  transport: 'نقل وفاليه',
  giveaways: 'توزيعات وهدايا',
  other: 'أخرى',
}

export type HintRule = {
  id: string
  campaignType: string | null
  missingCategory: string
  condition: { if_has?: string[] }
  question: string
  suggested: { category?: string; name?: string; unit?: string; spec?: string }
  position: number
}

// Hints for this campaign: matching type (or for all types), not dismissed,
// the category is still missing, and any "if_has" condition is met.
export function activeHints(
  rules: HintRule[],
  type: string | null,
  itemCategories: string[],
  dismissed: Set<string>,
): HintRule[] {
  if (!type) return []
  const have = new Set(itemCategories)
  return rules
    .filter((r) => r.campaignType === type || r.campaignType === null)
    .filter((r) => !dismissed.has(r.id) && !have.has(r.missingCategory))
    .filter((r) => !r.condition.if_has?.length || r.condition.if_has.some((c) => have.has(c)))
    .sort((a, b) => a.position - b.position)
}

export type GroupItem = MsgItem & { supplierId: string }
export type GroupSupplier = { id: string; name: string; phone: string }
export type MessageGroup = { key: string; supplier: GroupSupplier | null; items: GroupItem[] }

// One quote message per supplier. With 0 or 1 supplier everything goes in one
// message (as in the prototype). With several, unassigned items get their own group.
export function groupBySupplier(items: GroupItem[], suppliers: GroupSupplier[]): MessageGroup[] {
  const named = items.filter((i) => i.name.trim())
  if (suppliers.length <= 1) return [{ key: suppliers[0]?.id ?? 'all', supplier: suppliers[0] ?? null, items: named }]
  const groups: MessageGroup[] = suppliers
    .map((s) => ({ key: s.id, supplier: s, items: named.filter((i) => i.supplierId === s.id) }))
    .filter((g) => g.items.length > 0)
  const known = new Set(suppliers.map((s) => s.id))
  const loose = named.filter((i) => !known.has(i.supplierId))
  if (loose.length) groups.push({ key: 'none', supplier: null, items: loose })
  if (!groups.length) groups.push({ key: 'empty', supplier: null, items: [] })
  return groups
}
