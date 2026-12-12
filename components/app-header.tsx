import Link from 'next/link'
import NavLink from './nav-link'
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
  active: 'agenda' | 'personal' | 'campaigns' | 'team' | 'admin'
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
          <NavLink href="/" active={active === 'agenda'}>
            الأجندة
          </NavLink>
          <NavLink href="/personal" active={active === 'personal'}>
            مناسباتي
          </NavLink>
          <NavLink href="/campaigns" active={active === 'campaigns'}>
            الحملات
          </NavLink>
          <NavLink href="/team" active={active === 'team'}>
            الفريق
          </NavLink>
          {admin && (
            <NavLink href="/admin" active={active === 'admin'}>
              الإدارة
            </NavLink>
          )}
        </nav>
      </div>
      <InstallPrompt />
    </header>
  )
}
