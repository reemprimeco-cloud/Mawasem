'use client'

import { signOut } from '@/app/actions'
import { forgetThisDevice } from '@/components/pwa'

// Signing out also stops this device's reminders, so a shared phone never
// keeps getting the previous person's notifications.
export default function SignOutButton() {
  return (
    <form
      action={async () => {
        await Promise.race([forgetThisDevice().catch(() => {}), new Promise((r) => setTimeout(r, 2000))])
        await signOut()
      }}
    >
      <button className="link" type="submit">
        تسجيل الخروج
      </button>
    </form>
  )
}
