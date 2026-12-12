import AppHeader from '@/components/app-header'
import { requireOrg } from '@/lib/session'
import Link from 'next/link'
import { createCampaign } from '@/app/campaigns/actions'
import PersonalOccasionForm from '@/components/personal-occasion-form'
import { NotifyToggle } from '@/components/pwa'
import { campaignState, steps, type Done } from '@/lib/campaign'
import { daysBetween, fmt, isoDate, parseDate, planSteps, saleDateOf, todayInKuwait } from '@/lib/plan'

// Defaults from the prototype until per-org settings exist.
const DEFAULT_BUFFER = 5
const DEFAULT_LEAD = 7

export default async function AgendaPage() {
  const { supabase, orgs, current } = await requireOrg()

  const { data: occasions, error } = await supabase
    .from('occasions')
    .select('id, name_ar, kind, group_tag, date, prep_days, approx')
    .order('date')
  if (error) throw new Error('تعذر تحميل المناسبات')

  const { data: camps } = await supabase
    .from('campaigns')
    .select('id, occasion_id, title, sale_date, buffer_days, lead_days, done')
    .eq('org_id', current.orgId)
  const hasCampaign = new Set((camps ?? []).map((c) => c.occasion_id))
  const canEdit = current.role !== 'viewer'

  const today = todayInKuwait()
  const rows = (occasions ?? [])
    .map((o) => {
      const date = parseDate(o.date)
      const sale = saleDateOf(date, o.prep_days)
      const quote = planSteps(sale, DEFAULT_BUFFER, DEFAULT_LEAD).quote
      return { o, date, sale, quote, daysTo: daysBetween(today, date), quoteLeft: daysBetween(today, quote) }
    })
    .filter((r) => r.daysTo >= -1)

  // The org's own personal occasions sit in the same months, marked «خاصة».
  const own = (camps ?? [])
    .filter((c) => c.title !== null)
    .map((c) => {
      const date = parseDate(c.sale_date)
      const st = campaignState(steps(c.sale_date, c.buffer_days, c.lead_days, true), (c.done ?? {}) as Done, today)
      return { c, date, st, daysTo: daysBetween(today, date) }
    })
    .filter((r) => r.daysTo >= -1)

  type Row = ({ t: 'occ' } & (typeof rows)[number]) | ({ t: 'own' } & (typeof own)[number])
  const all: Row[] = [
    ...rows.map((r) => ({ t: 'occ' as const, ...r })),
    ...own.map((r) => ({ t: 'own' as const, ...r })),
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
            {canEdit && <PersonalOccasionForm minDate={isoDate(today)} />}
            <NotifyToggle />
            <p className="legend">
              «تقريبي»: المناسبات الهجرية حسب الحسابات الفلكية، وتتأكد برؤية الهلال. العودة للمدارس تاريخ متوقع. أيام العمل
              من الأحد إلى الخميس. المواعيد هنا محسوبة على تسليم قبل البيع بـ {DEFAULT_BUFFER} أيام وتنفيذ {DEFAULT_LEAD} أيام عمل، وتقدر تغيرها داخل كل حملة.
            </p>
          </aside>
          <div className="agenda-main">
          {months.size === 0 && <p className="empty">لا توجد مناسبات قادمة.</p>}
          {[...months].map(([month, list]) => (
            <section className="month" key={month}>
              <h2>
                {month}
                <span>{list.length} مناسبة</span>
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
                const { o, date, sale, quote, daysTo, quoteLeft } = r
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
