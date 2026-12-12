import Logo from '@/components/logo'
import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { CreateOrgForm, JoinForm } from '@/components/forms'
import { loadMemberships, requireUser } from '@/lib/session'
import { signOut } from '@/app/actions'

export const metadata: Metadata = { title: 'البداية' }

export default async function Onboarding({ searchParams }: { searchParams: Promise<{ add?: string }> }) {
  const { user } = await requireUser()
  const orgs = await loadMemberships()
  const { add } = await searchParams
  if (orgs.length > 0 && add !== '1') redirect('/')

  return (
    <>
      <header className="hdr">
        <div className="wrap top">
          <h1>
            <Logo />
          </h1>
          <span className="yr">
            <bdi dir="ltr">{user.email}</bdi>
          </span>
        </div>
      </header>
      <main>
        <div className="wrap narrow">
          <h2 className="ctitle">أهلاً بك</h2>
          <p className="lead">كل الحملات تُحفظ داخل جهة (شركتك أو فريقك). أنشئ جهة جديدة، أو انضم لجهة موجودة برابط دعوة.</p>

          <section className="sec">
            <h3>جهة جديدة</h3>
            <CreateOrgForm />
          </section>

          <section className="sec">
            <h3>عندي رابط دعوة</h3>
            <JoinForm />
          </section>

          <div className="bar">
            {orgs.length > 0 && (
              <Link className="btn stone" href="/">
                رجوع
              </Link>
            )}
            <form action={signOut}>
              <button className="btn stone" type="submit">
                خروج
              </button>
            </form>
          </div>
        </div>
      </main>
    </>
  )
}
