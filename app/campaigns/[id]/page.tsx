import { notFound } from 'next/navigation'
import { z } from 'zod'
import AppHeader from '@/components/app-header'
import { requireOrg } from '@/lib/session'
import type { HintRule } from '@/lib/campaign'
import CampaignEditor from './editor'

export default async function CampaignPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!z.uuid().safeParse(id).success) notFound()
  const { supabase, orgs, current } = await requireOrg()

  const [{ data: c }, { data: items }, { data: suppliers }, { data: occasions }, { data: types }, { data: rules }, { data: dismissed }] =
    await Promise.all([
      supabase
        .from('campaigns')
        .select('id, occasion_id, title, campaign_type, sale_date, buffer_days, lead_days, done')
        .eq('id', id)
        .eq('org_id', current.orgId)
        .maybeSingle(),
      supabase
        .from('campaign_items')
        .select('id, name, qty, unit, spec, category, supplier_id, position')
        .eq('campaign_id', id)
        .eq('org_id', current.orgId)
        .order('position')
        .order('created_at'),
      supabase
        .from('campaign_suppliers')
        .select('id, name, phone')
        .eq('campaign_id', id)
        .eq('org_id', current.orgId)
        .order('position')
        .order('created_at'),
      supabase.from('occasions').select('id, name_ar, date, prep_days').order('date'),
      supabase.from('campaign_types').select('id, name_ar').order('position'),
      supabase
        .from('hint_rules')
        .select('id, campaign_type, missing_category, condition, question_ar, suggested_item, position')
        .order('position'),
      supabase.from('dismissed_hints').select('rule_id').eq('campaign_id', id).eq('org_id', current.orgId),
    ])
  if (!c) notFound()

  const hintRules: HintRule[] = (rules ?? []).map((r) => ({
    id: r.id,
    campaignType: r.campaign_type,
    missingCategory: r.missing_category,
    condition: (r.condition ?? {}) as HintRule['condition'],
    question: r.question_ar,
    suggested: (r.suggested_item ?? {}) as HintRule['suggested'],
    position: r.position,
  }))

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
            types={(types ?? []).map((t) => ({ id: t.id, name: t.name_ar }))}
            hintRules={hintRules}
            dismissed={(dismissed ?? []).map((d) => d.rule_id)}
            campaign={{
              id: c.id,
              occasionId: c.occasion_id,
              title: c.title,
              type: c.campaign_type,
              saleDate: c.sale_date,
              bufferDays: c.buffer_days,
              leadDays: c.lead_days,
              done: (c.done ?? {}) as Record<string, boolean>,
            }}
            suppliers={(suppliers ?? []).map((s) => ({ id: s.id, name: s.name, phone: s.phone ?? '' }))}
            items={items ?? []}
          />
        </div>
      </main>
    </>
  )
}
