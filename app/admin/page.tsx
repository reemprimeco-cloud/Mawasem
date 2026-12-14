import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import SignupsChart, { type Range } from '@/components/signups-chart'
import AppHeader from '@/components/app-header'
import { isPlatformAdmin, requireOrg } from '@/lib/session'
import TestPush from './test-push'

export const metadata: Metadata = { title: 'الإدارة' }

type Signups = { daily: { day: string; n: number }[]; monthly: { month: string; n: number }[] }

type FeedbackAdmin = {
  count: number
  avg: number | null
  eligible: number
  answered: number
  items: { id: string; rating: number | null; message: string | null; created_at: string; org: string | null; email: string | null }[]
}

type Overview = {
  today: string
  totals: Record<'users' | 'users_active' | 'users_7d' | 'orgs' | 'campaigns' | 'upcoming' | 'personal' | 'devices' | 'device_users' | 'reminders_30d', number>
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
const dm = (iso: string) => {
  const [, m, d] = iso.split('-')
  return `${Number(d)}/${Number(m)}`
}
const kw = (iso: string, opts: Intl.DateTimeFormatOptions) =>
  new Date(`${iso.slice(0, 10)}T12:00:00+03:00`).toLocaleDateString('ar-KW-u-nu-latn', { timeZone: 'Asia/Kuwait', ...opts })

// Signups as three simple ranges: 7 days and 30 days by day, 12 months by month.
function signupRanges(sg: Signups): Range[] {
  const bar = (n: number, label: string, title: string) => ({ n, nText: nf.format(n), label, title })
  const days = sg.daily.map((d) => ({ ...d, title: kw(d.day, { weekday: 'long', day: 'numeric', month: 'long' }) }))
  const week = days.slice(-7).map((d) => bar(d.n, kw(d.day, { weekday: 'short' }), d.title))
  // 30 bars: name every 5th day counting back from today, so today is always labelled.
  const month = days.map((d, i) => bar(d.n, (days.length - 1 - i) % 5 === 0 ? dm(d.day) : '', d.title))
  const year = sg.monthly.map((m) =>
    bar(m.n, kw(m.month, { month: 'long' }), kw(m.month, { month: 'long', year: 'numeric' })),
  )
  const sum = (bars: { n: number }[]) => nf.format(bars.reduce((a, b) => a + b.n, 0))
  return [
    { key: 'week', tab: 'أسبوع', caption: 'آخر ٧ أيام', total: sum(week), bars: week },
    { key: 'month', tab: 'شهر', caption: 'آخر ٣٠ يوم', total: sum(month), bars: month },
    { key: 'year', tab: 'سنة', caption: 'آخر ١٢ شهر', total: sum(year), bars: year },
  ]
}
const stamp = (iso: string) =>
  new Date(iso).toLocaleString('ar-KW-u-nu-latn', {
    timeZone: 'Asia/Kuwait', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit',
  })

export default async function AdminPage() {
  const { supabase, orgs, current } = await requireOrg()
  if (!(await isPlatformAdmin())) notFound()
  const [{ data, error }, { data: sg, error: sgErr }, { data: fbData }] = await Promise.all([
    supabase.rpc('admin_overview'),
    supabase.rpc('admin_signups'),
    supabase.rpc('admin_feedback'),
  ])
  if (error || !data || sgErr || !sg) throw new Error('تعذر تحميل لوحة الإدارة')
  // Feedback is secondary: if it fails the rest of the dashboard still loads.
  const fb = (fbData ?? null) as unknown as FeedbackAdmin | null
  const o = data as unknown as Overview
  const t = o.totals
  const ranges = signupRanges(sg as unknown as Signups)

  const stats: [string, number, string?][] = [
    // Signed up vs. actually set up: a user is active once they created or joined an org.
    ['المستخدمين', t.users, t.users > t.users_active ? `${nf.format(t.users_active)} فعّالين · ${nf.format(t.users - t.users_active)} ما كملوا` : undefined],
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

          <SignupsChart ranges={ranges} />

          <section className="sec adm-fb">
            <h3>
              آراء المستخدمين
              {fb && <span>{nf.format(fb.count)} رد{fb.avg !== null ? ` · المتوسط ${fb.avg}/5` : ''}</span>}
            </h3>
            {!fb ? (
              <p className="note">تعذر تحميل الآراء.</p>
            ) : (
              <>
                <p className="note">
                  يظهر الطلب للمستخدم بعد أسبوع من الاستخدام وإنشاء أكثر من حملة. {nf.format(fb.eligible)} مؤهل،{' '}
                  {nf.format(fb.answered)} جاوب.
                </p>
                {fb.items.length === 0 ? (
                  <p className="note">ما وصل أي رأي للحين.</p>
                ) : (
                  <ul className="adm-fb-list">
                    {fb.items.map((f) => (
                      <li key={f.id}>
                        <div className="adm-fb-head">
                          <b className="n">{f.rating ? `${f.rating}/5` : 'بدون تقييم'}</b>
                          <span>
                            <bdi>{f.org ?? '—'}</bdi>
                          </span>
                          {f.email && (
                            <span className="mute">
                              <bdi dir="ltr">{f.email}</bdi>
                            </span>
                          )}
                          <span className="mute">{stamp(f.created_at)}</span>
                        </div>
                        {f.message && <p className="adm-fb-msg">{f.message}</p>}
                      </li>
                    ))}
                  </ul>
                )}
              </>
            )}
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
