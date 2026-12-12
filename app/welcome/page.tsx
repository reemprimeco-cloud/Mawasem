import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'

export const metadata: Metadata = { title: 'مرحباً' }

// First screen for signed-out visitors: the stacked mark, the slogan, and a quiet way in.
export default async function WelcomePage() {
  const supabase = await createClient()
  const { data } = await supabase.auth.getUser()
  if (data.user) redirect('/')

  return (
    <main className="welcome">
      <div className="welcome-mark">
        <img src="/logo/svg/mawasem-logo-stacked-paper.svg" alt="مواسم" width={652} height={412} />
        <p lang="en" dir="ltr">
          Never miss an occasion
        </p>
      </div>
      <Link className="welcome-in" href="/login">
        تسجيل الدخول
      </Link>
    </main>
  )
}
