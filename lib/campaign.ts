// Campaign logic shared by server pages and the client editor.
// Ported from legacy-mvp/index.html: plan(), state(), msg(), wa().
import { daysBetween, fmt, parseDate, planSteps, type StepKey } from '@/lib/plan'

export type Done = Partial<Record<StepKey, boolean>>

export type Step = { k: StepKey; d: Date; n: string; p: string }

export function steps(saleDate: string, bufferDays: number, leadDays: number): Step[] {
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
      p: `قبل بداية البيع بـ ${bufferDays} أيام كحد أدنى، للتغليف والعرض.`,
    },
    { k: 'sale', d: s.sale, n: 'بداية البيع', p: 'المنتجات جاهزة على الرف وفي الحسابات.' },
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
