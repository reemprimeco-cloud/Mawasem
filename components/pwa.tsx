'use client'

import { useCallback, useEffect, useRef, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { IconClose } from '@/components/icons'

// ---------------------------------------------------------------- helpers

const VAPID = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? ''
const DISMISS_KEY = 'mw_install_dismissed'
const DISMISS_DAYS = 30
const OPEN_EVENT = 'mw:install'

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> }

// The install sheet offers itself at most once per DISMISS_DAYS. The stamp is written when the
// sheet is shown (not only when it is closed), so ignoring it never brings it back on the next
// page or the next sign-in. Without usable storage (private mode) we can't remember, so we
// don't offer on our own; the manual opener still works.
function offeredRecently(): boolean {
  try {
    return Date.now() - Number(localStorage.getItem(DISMISS_KEY) ?? 0) < DISMISS_DAYS * 864e5
  } catch {
    return true
  }
}

function stampOffered() {
  try {
    localStorage.setItem(DISMISS_KEY, String(Date.now()))
  } catch {}
}

function isIOS() {
  const ua = navigator.userAgent
  return /iPad|iPhone|iPod/.test(ua) || (ua.includes('Macintosh') && navigator.maxTouchPoints > 1)
}

function isStandalone() {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  )
}

function pushSupported() {
  return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
}

function keyBytes(base64url: string) {
  const pad = '='.repeat((4 - (base64url.length % 4)) % 4)
  const raw = atob((base64url + pad).replace(/-/g, '+').replace(/_/g, '/'))
  return Uint8Array.from(raw, (c) => c.charCodeAt(0))
}

async function registration() {
  await navigator.serviceWorker.register('/sw.js')
  return navigator.serviceWorker.ready
}

async function saveSubscription(sub: PushSubscription) {
  const j = sub.toJSON()
  const { error } = await createClient().rpc('save_push_subscription', {
    p_endpoint: sub.endpoint,
    p_p256dh: j.keys?.p256dh ?? '',
    p_auth: j.keys?.auth ?? '',
    p_user_agent: navigator.userAgent,
  })
  if (error) throw error
}

// Removes this device's subscription (used when turning off and on sign-out).
export async function forgetThisDevice() {
  if (!pushSupported()) return
  const reg = await navigator.serviceWorker.getRegistration()
  const sub = await reg?.pushManager.getSubscription()
  if (!sub) return
  await createClient().from('push_subscriptions').delete().eq('endpoint', sub.endpoint)
  await sub.unsubscribe()
}

// ---------------------------------------------------------------- service worker

// Registered on every page so the app installs and works offline (public shell only).
export function ServiceWorker() {
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return
    navigator.serviceWorker.register('/sw.js').catch(() => {})
  }, [])
  return null
}

// ---------------------------------------------------------------- pull to refresh

const PULL_MAX = 110
const PULL_TRIGGER = 64

// Home Screen apps have no browser pull-to-refresh (iOS), so the app adds one:
// pull down from the top, the brand dial winds up, release to fetch fresh data.
// Only in standalone mode; in a browser tab the browser's own gesture stays.
export function PullToRefresh() {
  const router = useRouter()
  const [enabled, setEnabled] = useState(false)
  const [pull, setPull] = useState(0)
  const [spinning, setSpinning] = useState(false)
  const [pending, startTransition] = useTransition()
  const busy = useRef(false)

  useEffect(() => {
    if (isStandalone()) setEnabled(true)
  }, [])

  useEffect(() => {
    if (!pending && spinning) {
      const t = setTimeout(() => { setSpinning(false); busy.current = false }, 350)
      return () => clearTimeout(t)
    }
  }, [pending, spinning])

  useEffect(() => {
    if (!enabled) return
    document.documentElement.classList.add('ptr-on')
    let startY: number | null = null
    let dist = 0

    const onStart = (e: TouchEvent) => {
      const target = e.target as HTMLElement | null
      if (busy.current || window.scrollY > 0 || e.touches.length !== 1 || target?.closest('.a2hs, input, textarea, select')) {
        startY = null
        return
      }
      startY = e.touches[0]!.clientY
      dist = 0
    }
    const onMove = (e: TouchEvent) => {
      if (startY === null) return
      const dy = e.touches[0]!.clientY - startY
      if (dy <= 0 || window.scrollY > 0) {
        if (dist) { dist = 0; setPull(0) }
        if (window.scrollY > 0) startY = null
        return
      }
      // Resistance: the further you pull, the slower it follows.
      dist = Math.min(PULL_MAX, dy * 0.55)
      setPull(dist)
    }
    const onEnd = () => {
      if (startY === null) return
      startY = null
      if (dist >= PULL_TRIGGER) {
        busy.current = true
        setSpinning(true)
        navigator.vibrate?.(8)
        startTransition(() => router.refresh())
      }
      dist = 0
      setPull(0)
    }

    window.addEventListener('touchstart', onStart, { passive: true })
    window.addEventListener('touchmove', onMove, { passive: true })
    window.addEventListener('touchend', onEnd, { passive: true })
    window.addEventListener('touchcancel', onEnd, { passive: true })
    return () => {
      document.documentElement.classList.remove('ptr-on')
      window.removeEventListener('touchstart', onStart)
      window.removeEventListener('touchmove', onMove)
      window.removeEventListener('touchend', onEnd)
      window.removeEventListener('touchcancel', onEnd)
    }
  }, [enabled, router])

  if (!enabled || (!pull && !spinning)) return null
  const shown = spinning ? PULL_TRIGGER : pull
  const ready = pull >= PULL_TRIGGER
  return (
    <div
      className={`ptr${spinning ? ' spin' : ''}${ready ? ' ready' : ''}`}
      style={{ transform: `translate(-50%, ${shown - 44}px)`, opacity: Math.min(1, shown / 40) }}
      role="status"
      aria-label={spinning ? 'جاري التحديث' : ready ? 'اترك للتحديث' : 'اسحب للتحديث'}
    >
      <svg viewBox="0 0 120 120" width="26" height="26" aria-hidden="true">
        <g stroke="currentColor" strokeWidth="9" strokeLinecap="round">
          {[0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300].map((deg, i) => (
            <line
              key={deg}
              x1="60" y1="24" x2="60" y2="10"
              transform={`rotate(${deg} 60 60)`}
              opacity={spinning || pull / PULL_TRIGGER > i / 11 ? 1 : 0.18}
            />
          ))}
        </g>
        <line
          className="ptr-hand"
          x1="60" y1="60" x2="60" y2="18"
          stroke="var(--b-sand)" strokeWidth="11" strokeLinecap="round"
          style={{ transform: spinning ? undefined : `rotate(${(pull / PULL_TRIGGER) * 330}deg)` }}
        />
        <circle cx="60" cy="60" r="9" fill="var(--b-blue)" />
      </svg>
    </div>
  )
}

// ---------------------------------------------------------------- add to home screen

function ShareIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 3v12M8 7l4-4 4 4" />
      <path d="M6 11H5a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1h-1" />
    </svg>
  )
}

function PlusSquareIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="4" y="4" width="16" height="16" rx="2" />
      <path d="M12 8v8M8 12h8" />
    </svg>
  )
}

// Bottom sheet: one-tap install on Chrome/Android, two steps on iPhone Safari.
export function InstallPrompt() {
  const [mode, setMode] = useState<'hidden' | 'native' | 'ios'>('hidden')
  const [deferred, setDeferred] = useState<InstallEvent | null>(null)

  useEffect(() => {
    if (isStandalone()) return
    const recently = offeredRecently()

    let timer: ReturnType<typeof setTimeout> | undefined
    if (isIOS() && !recently) {
      timer = setTimeout(() => {
        stampOffered()
        setMode('ios')
      }, 1500)
    }

    const onPrompt = (e: Event) => {
      e.preventDefault()
      setDeferred(e as InstallEvent)
      if (!recently) {
        stampOffered()
        setMode('native')
      }
    }
    const onOpen = () => setMode(isIOS() ? 'ios' : 'native')
    const onInstalled = () => setMode('hidden')
    window.addEventListener('beforeinstallprompt', onPrompt)
    window.addEventListener(OPEN_EVENT, onOpen)
    window.addEventListener('appinstalled', onInstalled)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('beforeinstallprompt', onPrompt)
      window.removeEventListener(OPEN_EVENT, onOpen)
      window.removeEventListener('appinstalled', onInstalled)
    }
  }, [])

  const dismiss = () => {
    stampOffered()
    setMode('hidden')
  }

  const install = async () => {
    if (!deferred) return
    await deferred.prompt()
    await deferred.userChoice
    setDeferred(null)
    setMode('hidden')
  }

  if (mode === 'hidden') return null
  return (
    <div className="a2hs" role="dialog" aria-labelledby="a2hs-h" aria-modal="false">
      <button className="x a2hs-x" type="button" onClick={dismiss} aria-label="إغلاق">
        <IconClose />
      </button>
      <img className="a2hs-icon" src="/icons/apple-touch-icon-180.png" alt="" width={48} height={48} />
      <div className="a2hs-body">
        <h2 id="a2hs-h">أضف مواسم للشاشة الرئيسية</h2>
        {mode === 'ios' ? (
          <>
            <p>يفتح مثل التطبيق، وتقدر تفعّل التنبيهات قبل كل موسم.</p>
            <ol className="a2hs-steps">
              <li>
                اضغط زر المشاركة <ShareIcon /> تحت في Safari
              </li>
              <li>
                اختر «إضافة إلى الشاشة الرئيسية» <PlusSquareIcon />
              </li>
              <li>افتح مواسم من الأيقونة وفعّل التنبيهات</li>
            </ol>
          </>
        ) : deferred ? (
          <p>يفتح مثل التطبيق بضغطة وحدة، وتوصلك تنبيهات قبل كل موسم.</p>
        ) : (
          <p>من قائمة المتصفح اختر «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية»، وبعدها افتح مواسم من الأيقونة.</p>
        )}
        <div className="bar">
          {mode === 'native' && deferred && (
            <button className="btn solid" type="button" onClick={install}>
              أضف للشاشة الرئيسية
            </button>
          )}
          <button className="btn ghost" type="button" onClick={dismiss}>
            {mode === 'ios' ? 'تمام' : 'لاحقاً'}
          </button>
        </div>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------- notifications

type NState = 'loading' | 'install' | 'unsupported' | 'unavailable' | 'denied' | 'off' | 'on'

// Tick box that subscribes this device to season reminders (30 and 14 days before).
// Lives in the settings section at the foot of the pages (components/settings-section.tsx).
export function NotifyToggle() {
  const [state, setState] = useState<NState>('loading')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const refresh = useCallback(async () => {
    if (!VAPID) return setState('unavailable')
    if (isIOS() && !isStandalone()) return setState('install')
    if (!pushSupported()) return setState('unsupported')
    if (Notification.permission === 'denied') return setState('denied')
    const reg = await navigator.serviceWorker.getRegistration()
    const sub = await reg?.pushManager.getSubscription()
    setState(sub && Notification.permission === 'granted' ? 'on' : 'off')
  }, [])

  useEffect(() => {
    refresh()
    if (!('serviceWorker' in navigator)) return
    // The service worker asks for this when the browser rotates the subscription.
    const onMessage = async (e: MessageEvent) => {
      if (e.data?.type !== 'resubscribe' || Notification.permission !== 'granted') return
      const reg = await registration()
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(VAPID) })
      await saveSubscription(sub).catch(() => {})
    }
    navigator.serviceWorker.addEventListener('message', onMessage)
    return () => navigator.serviceWorker.removeEventListener('message', onMessage)
  }, [refresh])

  const toggle = async (on: boolean) => {
    setBusy(true)
    setError('')
    try {
      if (on) {
        // Ask first, straight from the click: Safari only allows it inside the user's tap.
        const perm = await Notification.requestPermission()
        if (perm !== 'granted') {
          setState(perm === 'denied' ? 'denied' : 'off')
          return
        }
        const reg = await registration()
        const sub =
          (await reg.pushManager.getSubscription()) ??
          (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(VAPID) }))
        await saveSubscription(sub)
        setState('on')
      } else {
        await forgetThisDevice()
        setState('off')
      }
    } catch (e) {
      const code = (e as { code?: string })?.code
      setError(code === 'MW429' ? 'محاولات كثيرة. جرّب بعد ربع ساعة.' : 'ما قدرنا نحفظ التنبيهات. جرّب مرة ثانية.')
      await refresh()
    } finally {
      setBusy(false)
    }
  }

  const canToggle = state === 'on' || state === 'off'
  return (
    <section className="sec notify" aria-labelledby="notify-h">
      <h3 id="notify-h">التنبيهات</h3>
      <p className="note">نذكّرك قبل كل موسم بـ ٣٠ يوم وبـ ١٤ يوم، الساعة ٩ الصبح. النص على شاشة القفل عام، بدون أسماء أو كميات.</p>

      {state === 'install' && (
        <>
          <ol className="notify-steps">
            <li>أضف مواسم للشاشة الرئيسية</li>
            <li>افتحه من الأيقونة</li>
            <li>فعّل الخانة تحت</li>
          </ol>
          <button className="btn" type="button" onClick={() => window.dispatchEvent(new Event(OPEN_EVENT))}>
            كيف أضيفه للشاشة الرئيسية؟
          </button>
        </>
      )}

      <label className={`check${canToggle ? '' : ' off'}`}>
        <input
          type="checkbox"
          checked={state === 'on'}
          disabled={!canToggle || busy}
          onChange={(e) => toggle(e.target.checked)}
        />
        {busy ? 'لحظة…' : 'فعّل التنبيهات على هذا الجهاز'}
      </label>

      {state === 'denied' && (
        <p className="note">التنبيهات مقفلة لهذا الموقع. افتح إعدادات المتصفح أو الجهاز واسمح بالتنبيهات لمواسم، وبعدين فعّل الخانة.</p>
      )}
      {state === 'unsupported' && <p className="note">هذا المتصفح ما يدعم التنبيهات. جرّب Chrome أو Safari بآخر إصدار.</p>}
      {state === 'unavailable' && <p className="note">التنبيهات غير متاحة حالياً.</p>}
      {error && (
        <p className="status bad" role="alert">
          {error}
        </p>
      )}
    </section>
  )
}
