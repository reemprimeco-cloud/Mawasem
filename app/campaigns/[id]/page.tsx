import { notFound } from 'next/navigation'
import { z } from 'zod'
import AppHeader from '@/components/app-header'
import { requireOrg } from '@/lib/session'
import CampaignEditor from './editor'

export default async function CampaignPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!z.uuid().safeParse(id).success) notFound()
  const { supabase, orgs, current } = await requireOrg()

  const [{ data: c }, { data: items }, { data: occasions }] = await Promise.all([
    supabase
      .from('campaigns')
      .select('id, occasion_id, sale_date, buffer_days, lead_days, supplier_name, supplier_phone, done')
      .eq('id', id)
      .eq('org_id', current.orgId)
      .maybeSingle(),
    supabase
      .from('campaign_items')
      .select('id, name, qty, unit, spec, position')
      .eq('campaign_id', id)
      .eq('org_id', current.orgId)
      .order('position')
      .order('created_at'),
    supabase.from('occasions').select('id, name_ar, date, prep_days').order('date'),
  ])
  if (!c) notFound()

  return (
    <>
      <AppHeader orgs={orgs} current={current} active="campaigns" />
      <main>
        <div className="wrap">
          <CampaignEditor
            key={c.id}
            canEdit={current.role !== 'viewer'}
            signature={current.name}
            occasions={(occasions ?? []).map((o) => ({ id: o.id, name: o.name_ar, date: o.date, prepDays: o.prep_days }))}
            campaign={{
              id: c.id,
              occasionId: c.occasion_id,
              saleDate: c.sale_date,
              bufferDays: c.buffer_days,
              leadDays: c.lead_days,
              supplierName: c.supplier_name ?? '',
              supplierPhone: c.supplier_phone ?? '',
              done: (c.done ?? {}) as Record<string, boolean>,
            }}
            items={(items ?? []).map((i) => ({
              id: i.id,
              name: i.name,
              qty: i.qty == null ? '' : String(Number(i.qty)),
              unit: i.unit ?? '',
              spec: i.spec ?? '',
            }))}
          />
        </div>
      </main>
    </>
  )
}
