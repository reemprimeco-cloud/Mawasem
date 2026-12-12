'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { z } from 'zod'
import { createClient, setRemember } from '@/lib/supabase/client'

const emailSchema = z.email().max(254)
const codeSchema = z.string().regex(/^\d{6,8}$/)
const RESEND_SECONDS = 60

function authMessage(err: { status?: number; code?: string; message?: string }): string {
  if (err.status === 429 || err.code === 'over_email_send_rate_limit' || err.code === 'over_request_rate_limit') {
    return 'طلبات كثيرة. انتظر دقيقة ثم حاول مرة ثانية.'
  }
  if (err.code === 'otp_expired' || err.code === 'invalid_credentials') {
    return 'الرمز غير صحيح أو انتهت صلاحيته. اطلب رمزاً جديداً.'
  }
  return 'صار خطأ. حاول مرة ثانية.'
}

export default function LoginForm({ next }: { next: string }) {
  const router = useRouter()
  const [step, setStep] = useState<'email' | 'code'>('email')
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [wait, setWait] = useState(0)
  const [remember, setRememberBox] = useState(true)

  useEffect(() => {
    if (wait <= 0) return
    const t = setTimeout(() => setWait((w) => w - 1), 1000)
    return () => clearTimeout(t)
  }, [wait])

  async function sendCode(e?: React.FormEvent) {
    e?.preventDefault()
    setError(null)
    const parsed = emailSchema.safeParse(email.trim().toLowerCase())
    if (!parsed.success) {
      setError('اكتب إيميل صحيح.')
      return
    }
    setBusy(true)
    const { error } = await createClient().auth.signInWithOtp({
      email: parsed.data,
      options: { shouldCreateUser: true },
    })
    setBusy(false)
    if (error) {
      setError(authMessage(error))
      return
    }
    setEmail(parsed.data)
    setStep('code')
    setCode('')
    setWait(RESEND_SECONDS)
  }

  async function verify(e?: React.FormEvent, filled?: string) {
    e?.preventDefault()
    if (busy) return
    setError(null)
    const token = (filled ?? code).replace(/\s/g, '')
    if (!codeSchema.safeParse(token).success) {
      setError('الرمز أرقام فقط (٦ أرقام أو أكثر).')
      return
    }
    setBusy(true)
    setRemember(remember)
    const { error } = await createClient().auth.verifyOtp({ email, token, type: 'email' })
    if (error) {
      setBusy(false)
      setError(authMessage(error))
      return
    }
    router.replace(next)
    router.refresh()
  }

  if (step === 'email') {
    return (
      <form onSubmit={sendCode} noValidate>
        <div className="field">
          <label htmlFor="email">الإيميل</label>
          <input
            id="email"
            type="email"
            dir="ltr"
            inputMode="email"
            autoComplete="email"
            autoFocus
            required
            maxLength={254}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>
        {error && <p className="status bad" role="alert">{error}</p>}
        <div className="bar">
          <button className="btn solid" type="submit" disabled={busy}>
            {busy ? 'جاري الإرسال…' : 'أرسل رمز الدخول'}
          </button>
        </div>
      </form>
    )
  }

  return (
    <form onSubmit={verify} noValidate>
      <p className="note">
        أرسلنا رمزاً إلى <bdi dir="ltr">{email}</bdi>. إذا ما وصل، شيك على البريد غير المرغوب.
      </p>
      <div className="field">
        <label htmlFor="code">رمز الدخول</label>
        <input
          id="code"
          dir="ltr"
          inputMode="numeric"
          autoComplete="one-time-code"
          autoFocus
          required
          maxLength={8}
          pattern="\d*"
          className="n"
          value={code}
          onChange={(e) => {
            const digits = e.target.value.replace(/\D/g, '')
            // Code filled from the keyboard suggestion or pasted in one go:
            // sign in straight away, no extra tap. Typing digit by digit waits for «دخول».
            const filledAtOnce = digits.length - code.length >= 4 && codeSchema.safeParse(digits).success
            setCode(digits)
            if (filledAtOnce) verify(undefined, digits)
          }}
        />
      </div>
      <label className="check">
        <input type="checkbox" checked={remember} onChange={(e) => setRememberBox(e.target.checked)} />
        ابقني مسجلاً على هذا الجهاز
      </label>
      {error && <p className="status bad" role="alert">{error}</p>}
      <div className="bar">
        <button className="btn solid" type="submit" disabled={busy}>
          {busy ? 'جاري التحقق…' : 'دخول'}
        </button>
        <button className="btn ghost" type="button" disabled={busy || wait > 0} onClick={() => sendCode()}>
          {wait > 0 ? `إعادة الإرسال بعد ${wait} ث` : 'أعد إرسال الرمز'}
        </button>
        <button
          className="btn stone"
          type="button"
          disabled={busy}
          onClick={() => {
            setStep('email')
            setError(null)
          }}
        >
          تغيير الإيميل
        </button>
      </div>
    </form>
  )
}
