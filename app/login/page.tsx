import Logo from '@/components/logo'
import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { safeNext } from '@/lib/safe'
import LoginForm from './login-form'

export const metadata: Metadata = { title: 'تسجيل الدخول' }

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string | string[] }>
}) {
  const { next } = await searchParams
  const target = safeNext(Array.isArray(next) ? next[0] : next)

  const supabase = await createClient()
  const { data } = await supabase.auth.getUser()
  if (data.user) redirect(target)

  return (
    <>
      <header className="hdr">
        <div className="wrap top">
          <h1>
            <Logo />
          </h1>
          <span className="yr">أجندة المواسم والمناسبات</span>
        </div>
      </header>
      <main>
        <div className="wrap narrow">
          <h2 className="ctitle">تسجيل الدخول</h2>
          <p className="lead">نرسل لك رمز دخول على الإيميل. لا يوجد كلمة مرور.</p>
          <LoginForm next={target} />
        </div>
      </main>
    </>
  )
}
