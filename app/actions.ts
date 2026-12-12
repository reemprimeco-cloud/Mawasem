'use server'

import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { SITE_URL } from '@/lib/env'
import { extractInviteCode } from '@/lib/safe'
import { ORG_COOKIE, loadMemberships, requireOrg, requireUser, setOrgCookie } from '@/lib/session'

export type ActionState = { error?: string; ok?: string; link?: string } | null

const uuid = z.uuid()
const orgName = z.string().trim().min(1, 'اكتب اسم الجهة.').max(120, 'الاسم طويل (١٢٠ حرف كحد أقصى).')
const inviteRole = z.enum(['editor', 'viewer'])
const memberRole = z.enum(['owner', 'editor', 'viewer'])

// ---------------------------------------------------------------- auth

export async function signOut() {
  const { supabase } = await requireUser()
  await supabase.auth.signOut()
  ;(await cookies()).delete(ORG_COOKIE)
  redirect('/welcome')
}

// ---------------------------------------------------------------- organizations

export async function createOrg(_: ActionState, form: FormData): Promise<ActionState> {
  const { supabase } = await requireUser()
  const parsed = orgName.safeParse(form.get('name'))
  if (!parsed.success) return { error: parsed.error.issues[0]?.message }

  const { data, error } = await supabase.rpc('create_organization', { p_name: parsed.data })
  if (error || !data) return { error: 'تعذر إنشاء الجهة. حاول مرة ثانية.' }

  await setOrgCookie(data)
  redirect('/')
}

export async function joinOrg(_: ActionState, form: FormData): Promise<ActionState> {
  const { supabase } = await requireUser()
  const code = extractInviteCode(String(form.get('code') ?? ''))
  if (!code) return { error: 'الصق رابط الدعوة أو الرمز كما وصلك.' }

  const { data, error } = await supabase.rpc('accept_invite', { p_code: code })
  if (error?.code === 'MW429') return { error: 'محاولات كثيرة. حاول بعد ربع ساعة.' }
  if (error) return { error: 'صار خطأ. حاول مرة ثانية.' }
  if (!data) return { error: 'رابط الدعوة غير صالح أو مستخدم أو منتهي. اطلب رابطاً جديداً من مالك الجهة.' }

  await setOrgCookie(data)
  redirect('/')
}

export async function switchOrg(form: FormData) {
  const parsed = uuid.safeParse(form.get('org'))
  if (!parsed.success) return
  const orgs = await loadMemberships()
  if (!orgs.some((o) => o.orgId === parsed.data)) return
  await setOrgCookie(parsed.data)
  redirect('/')
}

export async function renameOrg(_: ActionState, form: FormData): Promise<ActionState> {
  const { supabase, current } = await requireOrg()
  if (current.role !== 'owner') return { error: 'تغيير الاسم للمالك فقط.' }
  const parsed = orgName.safeParse(form.get('name'))
  if (!parsed.success) return { error: parsed.error.issues[0]?.message }

  const { error, count } = await supabase
    .from('organizations')
    .update({ name: parsed.data }, { count: 'exact' })
    .eq('id', current.orgId)
  if (error || count !== 1) return { error: 'تعذر حفظ الاسم.' }
  revalidatePath('/', 'layout')
  return { ok: 'تم حفظ الاسم.' }
}

// ---------------------------------------------------------------- invites (owners)

export async function createInvite(_: ActionState, form: FormData): Promise<ActionState> {
  const { supabase, current } = await requireOrg()
  if (current.role !== 'owner') return { error: 'الدعوات للمالك فقط.' }
  const role = inviteRole.safeParse(form.get('role'))
  if (!role.success) return { error: 'اختر الصلاحية.' }

  const { data, error } = await supabase
    .from('invites')
    .insert({ org_id: current.orgId, role: role.data })
    .select('code')
    .single()
  if (error || !data) return { error: 'تعذر إنشاء الدعوة.' }

  revalidatePath('/team')
  return { link: `${SITE_URL}/join/${data.code}` }
}

export async function revokeInvite(form: FormData) {
  const { supabase, current } = await requireOrg()
  const id = uuid.safeParse(form.get('id'))
  if (!id.success || current.role !== 'owner') return
  await supabase.from('invites').delete().eq('id', id.data).eq('org_id', current.orgId)
  revalidatePath('/team')
}

// ---------------------------------------------------------------- members

export async function changeRole(_: ActionState, form: FormData): Promise<ActionState> {
  const { supabase, current } = await requireOrg()
  if (current.role !== 'owner') return { error: 'تغيير الصلاحيات للمالك فقط.' }
  const userId = uuid.safeParse(form.get('user'))
  const role = memberRole.safeParse(form.get('role'))
  if (!userId.success || !role.success) return { error: 'بيانات غير صحيحة.' }

  const { error, count } = await supabase
    .from('memberships')
    .update({ role: role.data }, { count: 'exact' })
    .eq('org_id', current.orgId)
    .eq('user_id', userId.data)
  if (error?.code === '23514') return { error: 'لازم يبقى مالك واحد على الأقل.' }
  if (error || count !== 1) return { error: 'تعذر تغيير الصلاحية.' }
  revalidatePath('/team')
  return { ok: 'تم.' }
}

export async function removeMember(_: ActionState, form: FormData): Promise<ActionState> {
  const { supabase, user, current } = await requireOrg()
  const userId = uuid.safeParse(form.get('user'))
  if (!userId.success) return { error: 'بيانات غير صحيحة.' }
  const self = userId.data === user.id
  if (!self && current.role !== 'owner') return { error: 'إزالة الأعضاء للمالك فقط.' }

  const { error, count } = await supabase
    .from('memberships')
    .delete({ count: 'exact' })
    .eq('org_id', current.orgId)
    .eq('user_id', userId.data)
  if (error?.code === '23514') {
    return { error: self ? 'أنت المالك الوحيد. عيّن مالكاً آخر قبل المغادرة.' : 'لازم يبقى مالك واحد على الأقل.' }
  }
  if (error || count !== 1) return { error: 'تعذرت الإزالة.' }

  if (self) {
    ;(await cookies()).delete(ORG_COOKIE)
    redirect('/')
  }
  revalidatePath('/team')
  return { ok: 'تمت الإزالة.' }
}
