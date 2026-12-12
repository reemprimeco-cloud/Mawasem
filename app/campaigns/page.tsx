import Link from 'next/link'
import AppHeader from '@/components/app-header'
import SettingsSection from '@/components/settings-section'
import { requireOrg } from '@/lib/session'
import { campaignState, steps, type Done } from '@/lib/campaign'
import { fmt, parseDate, todayInKuwait } from '@/lib/plan'

export default async function CampaignsPage() {
  const { supabase, orgs, current } = await requireOrg()
  const { data, error } = await supabase
    .from('campaigns')
    .select('id, title, sale_date, buffer_days, lead_days, done, occasions(name_ar), campaign_items(count), campaign_suppliers(name, position)')
    .eq('org_id', current.orgId)
    .order('sale_date')
  if (error) throw new Error('تعذر تحميل الحملات')

  const today = todayInKuwait()
  const rows = (data ?? []).map((c) => {
    const st = campaignState(steps(c.sale_date, c.buffer_days, c.lead_days, c.title !== null), (c.done ?? {}) as Done, today)
    const count = (c.campaign_items as unknown as { count: number }[])[0]?.count ?? 0
    return { c, st, count, sale: parseDate(c.sale_date) }
  })

  return (
    <>
      <AppHeader orgs={orgs} current={current} active="campaigns" />
      <main>
        <div className="wrap">
          {rows.length === 0 ? (
            <div className="empty">ما عندك حملات. افتح الأجندة واضغط «جهّز» على أي مناسبة، أو أضف مناسبة من تاب «مناسباتي».</div>
          ) : (
            <section className="sec">
              <h3>
                حملاتي<span>{rows.length}</span>
              </h3>
              <div className="camps">
              {rows.map(({ c, st, count, sale }) => (
                <div className="arow has-btn" key={c.id}>
                  <div className="day n">
                    <b>{sale.getUTCDate()}</b>
                    <small>{fmt(sale, { month: 'short' })}</small>
                  </div>
                  <div className="what">
                    <b>{c.title ? <bdi>{c.title}</bdi> : (c.occasions?.name_ar ?? 'مناسبة')}</b>
                    {c.title && <span className="tag">خاصة</span>}
                    <p>
                      {count} منتج · <bdi>{supplierNames(c.campaign_suppliers) || 'بدون مورد'}</bdi>
                    </p>
                    <p className={st.bad ? 'late' : undefined}>{st.t}</p>
                  </div>
                  <Link className="btn" href={`/campaigns/${c.id}`}>
                    فتح
                  </Link>
                </div>
              ))}
              </div>
            </section>
          )}
        </div>
        <SettingsSection />
      </main>
    </>
  )
}

function supplierNames(list: { name: string; position: number }[] | null): string {
  return (list ?? [])
    .slice()
    .sort((a, b) => a.position - b.position)
    .map((s) => s.name)
    .join('، ')
}
