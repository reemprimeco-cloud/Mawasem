import AppHeader from '@/components/app-header'
import { requireOrg } from '@/lib/session'
import Link from 'next/link'
import FeedbackCard from '@/components/feedback-card'
import { createCampaign } from '@/app/campaigns/actions'
import { campaignState, steps, type Done } from '@/lib/campaign'
import { daysBetween, fmt, parseDate, planSteps, saleDateOf, todayInKuwait } from '@/lib/plan'
import { daysLabel, HOLIDAY_KIND, rangeLabel, spanDays, type Holiday } from '@/lib/holidays'

// Defaults from the prototype until per-org settings exist.
const DEFAULT_BUFFER = 5
const DEFAULT_LEAD = 7

/** «٣ مناسبة · ١ عطلة» in the month heading: holidays are counted apart from occasions. */
function monthCount(list: { t: 'occ' | 'own' | 'hol' }[]): string {
  const hol = list.filter((r) => r.t === 'hol').length
  const occ = list.length - hol
  return [occ > 0 ? `${occ} مناسبة` : '', hol > 0 ? `${hol} عطلة` : ''].filter(Boolean).join(' · ')
}

export default async function AgendaPage() {
  const { supabase, orgs, current } = await requireOrg()

  // Is this user due for the feedback card? Asked in parallel with the agenda data.
  const feedbackDue = supabase.rpc('feedback_due')

  const { data: occasions, error } = await supabase
    .from('occasions')
    .select('id, name_ar, kind, group_tag, date, prep_days, approx')
    .order('date')
  if (error) throw new Error('تعذر تحميل المناسبات')

  // Official + school holidays. Secondary data: if it fails the agenda still renders without them.
  const { data: holidayRows, error: holidayError } = await supabase
    .from('public_holidays')
    .select('id, name_ar, kind, start_date, end_date, approx, occasion_id, note')
    .order('start_date')
  if (holidayError) console.error('public_holidays', holidayError.message)
  const holidays: Holiday[] = holidayRows ?? []
  // Holidays tied to an occasion (Eid, New Year…) show inside that occasion's row.
  const holidaysOf = new Map<string, Holiday[]>()
  for (const h of holidays) {
    if (h.occasion_id) holidaysOf.set(h.occasion_id, [...(holidaysOf.get(h.occasion_id) ?? []), h])
  }

  const { data: camps } = await supabase
    .from('campaigns')
    .select('id, occasion_id, title, sale_date, buffer_days, lead_days, done')
    .eq('org_id', current.orgId)
  const hasCampaign = new Set((camps ?? []).map((c) => c.occasion_id))
  const canEdit = current.role !== 'viewer'

  const showFeedback = (await feedbackDue).data === true

  const today = todayInKuwait()
  const rows = (occasions ?? [])
    .map((o) => {
      const date = parseDate(o.date)
      const sale = saleDateOf(date, o.prep_days)
      const quote = planSteps(sale, DEFAULT_BUFFER, DEFAULT_LEAD).quote
      return { o, date, sale, quote, daysTo: daysBetween(today, date), quoteLeft: daysBetween(today, quote) }
    })
    .filter((r) => r.daysTo >= -1)

  // The org's own occasions (created in the «مناسباتي» tab) sit in the same months, marked «خاصة».
  const own = (camps ?? [])
    .filter((c) => c.title !== null)
    .map((c) => {
      const date = parseDate(c.sale_date)
      const st = campaignState(steps(c.sale_date, c.buffer_days, c.lead_days, true), (c.done ?? {}) as Done, today)
      return { c, date, st, daysTo: daysBetween(today, date) }
    })
    .filter((r) => r.daysTo >= -1)

  // Holidays with no occasion of their own (Isra and Mi'raj, school breaks) get their own rows.
  const standalone = holidays
    .filter((h) => h.occasion_id === null)
    .map((h) => {
      const date = parseDate(h.start_date)
      const end = parseDate(h.end_date)
      return { h, date, end, daysTo: daysBetween(today, date), endsIn: daysBetween(today, end) }
    })
    .filter((r) => r.endsIn >= 0)

  type Row =
    | ({ t: 'occ' } & (typeof rows)[number])
    | ({ t: 'own' } & (typeof own)[number])
    | ({ t: 'hol' } & (typeof standalone)[number])
  // Array sort is stable: on the same day occasions come before holidays.
  const all: Row[] = [
    ...rows.map((r) => ({ t: 'occ' as const, ...r })),
    ...own.map((r) => ({ t: 'own' as const, ...r })),
    ...standalone.map((r) => ({ t: 'hol' as const, ...r })),
  ].sort((a, b) => a.date.getTime() - b.date.getTime())

  const months = new Map<string, Row[]>()
  for (const r of all) {
    const key = fmt(r.date, { month: 'long', year: 'numeric' })
    months.set(key, [...(months.get(key) ?? []), r])
  }

  return (
    <>
      <AppHeader orgs={orgs} current={current} active="agenda" />
      <main>
        <div className="wrap agenda">
          <aside className="agenda-side">
            <p className="legend">
              «تقريبي»: المناسبات الهجرية حسب الحسابات الفلكية، وتتأكد برؤية الهلال. العودة للمدارس تاريخ متوقع. العطل الرسمية من قرارات
              مجلس الوزراء، وعطل المدارس من تقويم وزارة التربية؛ «تقريبي» فيها يعني ما صدر إعلان بعد. أيام العمل
              من الأحد إلى الخميس. المواعيد هنا محسوبة على تسليم قبل البيع بـ {DEFAULT_BUFFER} أيام وتنفيذ {DEFAULT_LEAD} أيام عمل، وتقدر تغيرها داخل كل حملة.
            </p>
          </aside>
          <div className="agenda-main">
          {showFeedback && <FeedbackCard />}
          {months.size === 0 && <p className="empty">لا توجد مناسبات قادمة.</p>}
          {[...months].map(([month, list]) => (
            <section className="month" key={month}>
              <h2>
                {month}
                <span>{monthCount(list)}</span>
              </h2>
              {list.map((r) => {
                if (r.t === 'own') {
                  const { c, date, st, daysTo } = r
                  return (
                    <div className="arow has-btn" key={c.id}>
                      <div className="day n">
                        <b>{date.getUTCDate()}</b>
                        <small>{fmt(date, { weekday: 'short' })}</small>
                      </div>
                      <div className="what">
                        <b>
                          <bdi>{c.title}</bdi>
                        </b>
                        <span className="tag">خاصة</span>
                        <p className="n">{daysTo <= 0 ? 'اليوم' : `بعد ${daysTo} يوم`}</p>
                        <p className={st.bad ? 'late' : undefined}>{st.t}</p>
                      </div>
                      <Link className="btn" href={`/campaigns/${c.id}`}>
                        فتح
                      </Link>
                    </div>
                  )
                }
                if (r.t === 'hol') {
                  const { h, date, end, daysTo } = r
                  return (
                    <div className="arow hday" key={h.id}>
                      <div className="day n">
                        <b>{date.getUTCDate()}</b>
                        <small>{fmt(date, { weekday: 'short' })}</small>
                      </div>
                      <div className="what">
                        <b>{h.name_ar}</b>
                        <span className="tag">{HOLIDAY_KIND[h.kind] ?? h.kind}</span>
                        {h.approx && <span className="tag">تقريبي</span>}
                        <p className="n">{daysTo <= 0 ? 'جارية الآن' : `بعد ${daysTo} يوم`}</p>
                        <p className="n">
                          {rangeLabel(date, end)} · {daysLabel(spanDays(date, end))}
                        </p>
                        {h.note && <p>{h.note}</p>}
                      </div>
                    </div>
                  )
                }
                const { o, date, sale, quote, daysTo, quoteLeft } = r
                const hols = holidaysOf.get(o.id) ?? []
                return (
                <div className={`arow${canEdit ? ' has-btn' : ''}`} key={o.id}>
                  <div className="day n">
                    <b>{date.getUTCDate()}</b>
                    <small>{fmt(date, { weekday: 'short' })}</small>
                  </div>
                  <div className="what">
                    <b>{o.name_ar}</b>
                    <span className="tag">{o.kind}</span>
                    {o.group_tag && <span className="tag">{o.group_tag}</span>}
                    {o.approx && <span className="tag">تقريبي</span>}
                    <p className="n">
                      بعد {daysTo} يوم · البيع يبدأ {fmt(sale, { day: 'numeric', month: 'long' })}
                    </p>
                    <p className={`n${quoteLeft < 0 ? ' late' : ''}`}>
                      {quoteLeft < 0
                        ? `فات موعد طلب عرض السعر بـ ${-quoteLeft} يوم`
                        : `اطلب عرض السعر قبل ${fmt(quote, { day: 'numeric', month: 'long' })} · باقي ${quoteLeft} يوم`}
                    </p>
                    {hols.map((h) => (
                      <div className="hol" key={h.id}>
                        <p>
                          <span className="hk">{HOLIDAY_KIND[h.kind] ?? h.kind}</span>:{' '}
                          {rangeLabel(parseDate(h.start_date), parseDate(h.end_date))} ·{' '}
                          {daysLabel(spanDays(parseDate(h.start_date), parseDate(h.end_date)))}
                          {h.approx && !o.approx ? ' · تقريبي' : ''}
                        </p>
                        {h.note && <p>{h.note}</p>}
                      </div>
                    ))}
                  </div>
                  {canEdit && (
                    <form action={createCampaign}>
                      <input type="hidden" name="occasion" value={o.id} />
                      <button className={`btn${hasCampaign.has(o.id) ? ' ghost' : ''}`} type="submit">
                        {hasCampaign.has(o.id) ? 'حملة جديدة' : 'جهّز'}
                      </button>
                    </form>
                  )}
                </div>
                )
              })}
            </section>
          ))}
          </div>
        </div>
      </main>
    </>
  )
}
