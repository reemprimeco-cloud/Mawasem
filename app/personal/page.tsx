import type { Metadata } from 'next'
import Link from 'next/link'
import AppHeader from '@/components/app-header'
import PersonalOccasionForm from '@/components/personal-occasion-form'
import SettingsSection from '@/components/settings-section'
import { campaignState, steps, type Done } from '@/lib/campaign'
import { daysBetween, fmt, isoDate, parseDate, todayInKuwait } from '@/lib/plan'
import { requireOrg } from '@/lib/session'

export const metadata: Metadata = { title: 'المناسبات الخاصة' }

export default async function PersonalPage() {
  const { supabase, orgs, current } = await requireOrg()
  const canEdit = current.role !== 'viewer'

  const { data, error } = await supabase
    .from('campaigns')
    .select('id, title, sale_date, buffer_days, lead_days, done, campaign_items(count)')
    .eq('org_id', current.orgId)
    .not('title', 'is', null)
    .order('sale_date')
  if (error) throw new Error('تعذر تحميل المناسبات الخاصة')

  const today = todayInKuwait()
  const all = (data ?? []).map((c) => {
    const date = parseDate(c.sale_date)
    const st = campaignState(steps(c.sale_date, c.buffer_days, c.lead_days, true), (c.done ?? {}) as Done, today)
    const count = (c.campaign_items as unknown as { count: number }[])[0]?.count ?? 0
    return { c, date, st, count, daysTo: daysBetween(today, date) }
  })
  const upcoming = all.filter((r) => r.daysTo >= 0)
  const past = all.filter((r) => r.daysTo < 0).reverse()

  const row = ({ c, date, st, count, daysTo }: (typeof all)[number]) => (
    <div className="arow has-btn" key={c.id}>
      <div className="day n">
        <b>{date.getUTCDate()}</b>
        <small>{fmt(date, { month: 'short' })}</small>
      </div>
      <div className="what">
        <b>
          <bdi>{c.title}</bdi>
        </b>
        <p className="n">
          {daysTo === 0 ? 'اليوم' : daysTo > 0 ? `بعد ${daysTo} يوم` : `قبل ${-daysTo} يوم`} · {count} منتج
        </p>
        {daysTo >= 0 && <p className={st.bad ? 'late' : undefined}>{st.t}</p>}
      </div>
      <Link className="btn" href={`/campaigns/${c.id}`}>
        فتح
      </Link>
    </div>
  )

  return (
    <>
      <AppHeader orgs={orgs} current={current} active="personal" />
      <main>
        <div className="wrap personal">
          <h2 className="ctitle">المناسبات الخاصة</h2>
          <p className="lead">أي مناسبة تخصك خارج أجندة المواسم.</p>

          {canEdit ? (
            <PersonalOccasionForm minDate={isoDate(today)} />
          ) : (
            <p className="note">صلاحيتك مشاهدة فقط، فما تقدر تضيف مناسبة.</p>
          )}

          <div className="p-list">
            {all.length === 0 && <p className="empty">ما عندك مناسبات خاصة بعد.</p>}
            {upcoming.length > 0 && (
              <section className="sec">
                <h3>
                  القادمة<span>{upcoming.length}</span>
                </h3>
                {upcoming.map(row)}
              </section>
            )}
            {past.length > 0 && (
              <section className="sec">
                <h3>
                  السابقة<span>{past.length}</span>
                </h3>
                {past.map(row)}
              </section>
            )}
          </div>
        </div>
        <SettingsSection />
      </main>
    </>
  )
}
