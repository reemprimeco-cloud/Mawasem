import Logo from '@/components/logo'
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { JoinForm } from '@/components/forms'
import { extractInviteCode } from '@/lib/safe'
import { requireUser } from '@/lib/session'

export const metadata: Metadata = { title: 'دعوة', referrer: 'no-referrer' }

// The invite is accepted only on an explicit click (POST), never on page load,
// so link previews and prefetches cannot consume it.
export default async function JoinPage({ params }: { params: Promise<{ code: string }> }) {
  const { code: raw } = await params
  const code = extractInviteCode(raw)
  if (!code) notFound()
  const { user } = await requireUser()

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
          <h2 className="ctitle">دعوة للانضمام</h2>
          <p className="lead">وصلتك دعوة للانضمام إلى فريق في مواسم. اضغط «انضم» لتكملة الانضمام بحسابك الحالي.</p>
          <JoinForm code={code} />
        </div>
      </main>
    </>
  )
}
