import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import AppHeader from '@/components/app-header'
import { isPlatformAdmin, requireOrg } from '@/lib/session'
import TestPush from './test-push'

export const metadata: Metadata = { title: 'الإدارة' }

type Overview = {
  today: string
  totals: Record<'users' | 'users_7d' | 'orgs' | 'campaigns' | 'upcoming' | 'personal' | 'devices' | 'device_users' | 'reminders_30d', number>
  signups: { week: string; n: number }[]
  next_reminders: { day: string; kind: '30d' | '14d'; n: number }[]
  recent_reminders: { sent_at: string; kind: '30d' | '14d'; occasion: string; org: string }[]
  orgs: { name: string; created_at: string; members: number; campaigns: number; devices: number }[]
  cron_runs: { start: string; status: string; message: string | null }[]
}

const KIND = { '30d': 'قبل ٣٠ يوم', '14d': 'قبل ١٤ يوم' } as const
const nf = new Intl.NumberFormat('ar-KW-u-nu-latn')
const day = (iso: string) =>
  new Date(iso.length === 10 ? `${iso}T12:00:00+03:00` : iso).toLocaleDateString('ar-KW-u-nu-latn', {
    timeZone: 'Asia/Kuwait', weekday: 'short', day: 'numeric', month: 'long',
  })
// «7/12» (day/month) in plain digits; the Arabic locale's bidi marks scramble it to «712/».
const weekLabel = (iso: string) => {
  const [, m, d] = iso.split('-')
  return `${Number(d)}/${Number(m)}`
}
const stamp = (iso: string) =>
  new Date(iso).toLocaleString('ar-KW-u-nu-latn', {
    timeZone: 'Asia/Kuwait', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit',
  })

export default async function AdminPage() {
  const { supabase, orgs, current } = await requireOrg()
  if (!(await isPlatformAdmin())) notFound()
  const { data, error } = await supabase.rpc('admin_overview')
  if (error || !data) throw new Error('تعذر تحميل لوحة الإدارة')
  const o = data as unknown as Overview
  const t = o.totals
  const maxSign = Math.max(1, ...o.signups.map((s) => s.n))

  const stats: [string, number, string?][] = [
    ['المستخدمين', t.users, t.users_7d ? `+${nf.format(t.users_7d)} هالأسبوع` : undefined],
    ['الجهات', t.orgs],
    ['الحملات', t.campaigns, `${nf.format(t.upcoming)} قادمة`],
    ['مناسبات خاصة', t.personal],
    ['أجهزة التنبيهات', t.devices, `${nf.format(t.device_users)} مستخدم`],
    ['تنبيهات آخر ٣٠ يوم', t.reminders_30d],
  ]

  return (
    <>
      <AppHeader orgs={orgs} current={current} active="admin" />
      <main>
        <div className="wrap admin">
          <div className="adm-head">
            <h2 className="ctitle">لوحة الإدارة</h2>
            <p className="lead">أرقام المنصة كلها. أسماء الجهات بس، بدون محتوى الحملات.</p>
          </div>

          <dl className="adm-stats">
            {stats.map(([label, n, sub]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{nf.format(n)}</dd>
                {sub && <dd className="sub">{sub}</dd>}
              </div>
            ))}
          </dl>

          <section className="sec adm-next">
            <h3>التنبيهات القادمة<span>٣٠ يوم</span></h3>
            {o.next_reminders.length === 0 ? (
              <p className="note">ما في تنبيهات خلال الثلاثين يوم الجاية.</p>
            ) : (
              <ul className="adm-list">
                {o.next_reminders.map((r) => (
                  <li key={r.day + r.kind}>
                    <span>{day(r.day)}</span>
                    <span className="mute">{KIND[r.kind]}</span>
                    <b>{nf.format(r.n)} حملة</b>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="sec adm-cron">
            <h3>التشغيل اليومي<span>٩ الصبح</span></h3>
            {o.cron_runs.length === 0 ? (
              <p className="note">ما اشتغل للحين. أول تشغيل بكرة الساعة ٩ الصبح بتوقيت الكويت.</p>
            ) : (
              <ul className="adm-list">
                {o.cron_runs.map((r) => (
                  <li key={r.start}>
                    <span>{stamp(r.start)}</span>
                    <b className={r.status === 'succeeded' ? 'ok' : 'bad'}>{r.status === 'succeeded' ? 'تم' : 'فشل'}</b>
                  </li>
                ))}
              </ul>
            )}
            <h4>تجربة التنبيهات</h4>
            <p className="note">يوصل تنبيه تجربة لكل جهاز مفعّل عليه التنبيهات في حسابك.</p>
            <TestPush />
          </section>

          <section className="sec adm-sent">
            <h3>آخر التنبيهات المرسلة</h3>
            {o.recent_reminders.length === 0 ? (
              <p className="note">ما انرسل أي تنبيه للحين.</p>
            ) : (
              <ul className="adm-list">
                {o.recent_reminders.map((r, i) => (
                  <li key={i}>
                    <span>{stamp(r.sent_at)}</span>
                    <span><bdi>{r.org}</bdi> · {r.occasion}</span>
                    <span className="mute">{KIND[r.kind]}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="sec adm-sign">
            <h3>التسجيلات<span>آخر ٨ أسابيع</span></h3>
            <ol className="adm-bars" aria-label="عدد المسجلين كل أسبوع">
              {o.signups.map((s) => (
                <li key={s.week} title={`${day(s.week)}: ${s.n}`}>
                  <span className="n">{nf.format(s.n)}</span>
                  <span className="bar-fill" style={{ height: `${Math.round((s.n / maxSign) * 100)}%` }} />
                  <span className="w">{weekLabel(s.week)}</span>
                </li>
              ))}
            </ol>
          </section>

          <section className="sec adm-orgs">
            <h3>الجهات<span>{nf.format(t.orgs)}</span></h3>
            <div className="adm-table" role="region" aria-label="الجهات" tabIndex={0}>
              <table>
                <thead>
                  <tr><th>الجهة</th><th>أُنشئت</th><th>أعضاء</th><th>حملات</th><th>أجهزة</th></tr>
                </thead>
                <tbody>
                  {o.orgs.map((g, i) => (
                    <tr key={i}>
                      <td><bdi>{g.name}</bdi></td>
                      <td>{day(g.created_at)}</td>
                      <td>{nf.format(g.members)}</td>
                      <td>{nf.format(g.campaigns)}</td>
                      <td>{nf.format(g.devices)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      </main>
    </>
  )
}
