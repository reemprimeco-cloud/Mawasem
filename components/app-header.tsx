import Link from 'next/link'
import Logo from './logo'
import { switchOrg } from '@/app/actions'
import SignOutButton from './sign-out-button'
import { InstallPrompt } from './pwa'
import { isPlatformAdmin, type OrgMembership } from '@/lib/session'
import { fmt, todayInKuwait } from '@/lib/plan'

export default async function AppHeader({
  orgs,
  current,
  active,
}: {
  orgs: OrgMembership[]
  current: OrgMembership
  active: 'agenda' | 'campaigns' | 'team' | 'admin'
}) {
  const admin = await isPlatformAdmin()
  const today = fmt(todayInKuwait(), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
  return (
    <header className="hdr">
      <div className="wrap">
        <div className="top">
          <h1>
            <Link href="/" aria-label="مواسم: الأجندة">
              <Logo />
            </Link>
          </h1>
          <span className="yr">اليوم {today}</span>
        </div>
        <div className="acct">
          {orgs.length > 1 ? (
            <form action={switchOrg} className="org-switch">
              <label htmlFor="org" className="sr">
                الجهة
              </label>
              <select id="org" name="org" defaultValue={current.orgId}>
                {orgs.map((o) => (
                  <option key={o.orgId} value={o.orgId}>
                    {o.name}
                  </option>
                ))}
              </select>
              <button className="link" type="submit">
                تبديل
              </button>
            </form>
          ) : (
            <bdi>{current.name}</bdi>
          )}
          <SignOutButton />
        </div>
        <nav className="nav" aria-label="القائمة">
          <Link href="/" aria-current={active === 'agenda' ? 'page' : undefined}>
            الأجندة
          </Link>
          <Link href="/campaigns" aria-current={active === 'campaigns' ? 'page' : undefined}>
            الحملات
          </Link>
          <Link href="/team" aria-current={active === 'team' ? 'page' : undefined}>
            الفريق
          </Link>
          {admin && (
            <Link href="/admin" aria-current={active === 'admin' ? 'page' : undefined}>
              الإدارة
            </Link>
          )}
        </nav>
      </div>
      <InstallPrompt />
    </header>
  )
}
