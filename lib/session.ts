import 'server-only'
import { cache } from 'react'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'

export const ORG_COOKIE = 'mw_org'

export type Role = 'owner' | 'editor' | 'viewer'
export type OrgMembership = { orgId: string; name: string; role: Role }

// Authoritative user check (asks Supabase Auth, not just the cookie).
export const requireUser = cache(async () => {
  const supabase = await createClient()
  const { data, error } = await supabase.auth.getUser()
  if (error || !data.user) redirect('/login')
  return { supabase, user: data.user }
})

export const loadMemberships = cache(async (): Promise<OrgMembership[]> => {
  const { supabase, user } = await requireUser()
  const { data, error } = await supabase
    .from('memberships')
    .select('org_id, role, created_at, organizations(name)')
    .eq('user_id', user.id)
    .order('created_at')
  if (error) throw new Error('تعذر تحميل الجهات')
  return (data ?? []).map((m) => ({
    orgId: m.org_id,
    name: m.organizations?.name ?? '',
    role: m.role as Role,
  }))
})

// Current organization: the cookie choice if the user still belongs to it, else the first.
export const requireOrg = cache(async () => {
  const { supabase, user } = await requireUser()
  // The admin check runs alongside (cached), so the header never waits on it.
  const [orgs] = await Promise.all([loadMemberships(), isPlatformAdmin()])
  if (orgs.length === 0) redirect('/onboarding')
  const chosen = (await cookies()).get(ORG_COOKIE)?.value
  const current = orgs.find((o) => o.orgId === chosen) ?? orgs[0]!
  return { supabase, user, orgs, current }
})

export async function setOrgCookie(orgId: string) {
  ;(await cookies()).set(ORG_COOKIE, orgId, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 60 * 60 * 24 * 365,
  })
}

// Platform admin (the app's operators). Checked in the database on every call.
export const isPlatformAdmin = cache(async () => {
  const { supabase } = await requireUser()
  const { data } = await supabase.rpc('is_platform_admin')
  return data === true
})
