import type { Metadata } from 'next'
import AppHeader from '@/components/app-header'
import SettingsSection from '@/components/settings-section'
import { CopyButton, InviteForm, RemoveForm, RenameOrgForm, RoleForm } from '@/components/forms'
import { revokeInvite } from '@/app/actions'
import { SITE_URL } from '@/lib/env'
import { ROLE_LABEL } from '@/lib/safe'
import { requireOrg } from '@/lib/session'

export const metadata: Metadata = { title: 'الفريق' }

const fmt = (iso: string) =>
  new Date(iso).toLocaleDateString('ar-KW-u-nu-latn', { timeZone: 'Asia/Kuwait', day: 'numeric', month: 'long' })

export default async function TeamPage() {
  const { supabase, user, orgs, current } = await requireOrg()
  const isOwner = current.role === 'owner'

  const [{ data: members, error: mErr }, invitesRes] = await Promise.all([
    supabase.rpc('list_org_members', { p_org: current.orgId }),
    isOwner
      ? supabase
          .from('invites')
          .select('id, code, role, expires_at')
          .eq('org_id', current.orgId)
          .is('used_at', null)
          .gt('expires_at', new Date().toISOString())
          .order('created_at', { ascending: false })
      : Promise.resolve({ data: [] as { id: string; code: string; role: string; expires_at: string }[] }),
  ])
  if (mErr) throw new Error('تعذر تحميل الفريق')
  const invites = invitesRes.data ?? []

  return (
    <>
      <AppHeader orgs={orgs} current={current} active="team" />
      <main>
        <div className="wrap team">
          <h2 className="ctitle">الفريق</h2>
          <p className="lead">
            <bdi>{current.name}</bdi> · صلاحيتك: {ROLE_LABEL[current.role]}
          </p>

          {isOwner && (
            <section className="sec t-org">
              <h3>الجهة</h3>
              <RenameOrgForm name={current.name} />
            </section>
          )}

          <section className="sec t-mem">
            <h3>
              الأعضاء<span className="n">{members?.length ?? 0}</span>
            </h3>
            {(members ?? []).map((m) => {
              const self = m.user_id === user.id
              return (
                <div className="row" key={m.user_id}>
                  <div>
                    <b>
                      <bdi dir="ltr">{m.email}</bdi>
                    </b>
                    {self && <span className="tag">أنت</span>}
                    <p>
                      {ROLE_LABEL[m.role]} · انضم {fmt(m.joined_at)}
                    </p>
                  </div>
                  <div className="bar">
                    {isOwner && <RoleForm userId={m.user_id} role={m.role} />}
                    {(isOwner || self) && <RemoveForm userId={m.user_id} self={self} />}
                  </div>
                </div>
              )
            })}
            <p className="note">
              المالك: يدير الفريق والدعوات. المحرر: يضيف ويعدل الحملات. المشاهد: يشوف فقط.
            </p>
          </section>

          {isOwner && (
            <section className="sec t-inv">
              <h3>
                دعوة عضو<span className="n">{invites.length} دعوة فعالة</span>
              </h3>
              <InviteForm />
              {invites.map((inv) => (
                <div className="row" key={inv.id}>
                  <div>
                    <b>{ROLE_LABEL[inv.role]}</b>
                    <p>تنتهي {fmt(inv.expires_at)}</p>
                  </div>
                  <div className="bar">
                    <CopyButton text={`${SITE_URL}/join/${inv.code}`} label="نسخ الرابط" />
                    <form action={revokeInvite}>
                      <input type="hidden" name="id" value={inv.id} />
                      <button className="btn danger" type="submit">
                        إلغاء
                      </button>
                    </form>
                  </div>
                </div>
              ))}
            </section>
          )}
        </div>
        <SettingsSection />
      </main>
    </>
  )
}
