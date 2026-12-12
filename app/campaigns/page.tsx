import Link from 'next/link'
import AppHeader from '@/components/app-header'
import { requireOrg } from '@/lib/session'
import { campaignState, steps, type Done } from '@/lib/campaign'
import { fmt, parseDate, todayInKuwait } from '@/lib/plan'

export default async function CampaignsPage() {
  const { supabase, orgs, current } = await requireOrg()
  const { data, error } = await supabase
    .from('campaigns')
    .select('id, sale_date, buffer_days, lead_days, supplier_name, done, occasions(name_ar), campaign_items(count)')
    .eq('org_id', current.orgId)
    .order('sale_date')
  if (error) throw new Error('تعذر تحميل الحملات')

  const today = todayInKuwait()
  const rows = (data ?? []).map((c) => {
    const st = campaignState(steps(c.sale_date, c.buffer_days, c.lead_days), (c.done ?? {}) as Done, today)
    const count = (c.campaign_items as unknown as { count: number }[])[0]?.count ?? 0
    return { c, st, count, sale: parseDate(c.sale_date) }
  })

  return (
    <>
      <AppHeader orgs={orgs} current={current} active="campaigns" />
      <main>
        <div className="wrap">
          {rows.length === 0 ? (
            <div className="empty">ما عندك حملات. افتح الأجندة واضغط «جهّز» على أي مناسبة.</div>
          ) : (
            <section className="sec">
              <h3>
                حملاتي<span>{rows.length}</span>
              </h3>
              {rows.map(({ c, st, count, sale }) => (
                <div className="arow has-btn" key={c.id}>
                  <div className="day n">
                    <b>{sale.getUTCDate()}</b>
                    <small>{fmt(sale, { month: 'short' })}</small>
                  </div>
                  <div className="what">
                    <b>{c.occasions?.name_ar ?? 'مناسبة'}</b>
                    <p>
                      {count} منتج · {c.supplier_name || 'بدون مورد'}
                    </p>
                    <p className={st.bad ? 'late' : undefined}>{st.t}</p>
                  </div>
                  <Link className="btn" href={`/campaigns/${c.id}`}>
                    فتح
                  </Link>
                </div>
              ))}
            </section>
          )}
        </div>
      </main>
    </>
  )
}
