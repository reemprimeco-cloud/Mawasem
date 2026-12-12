'use client'

import { useActionState } from 'react'
import { sendTestPush } from './actions'

export default function TestPush() {
  const [state, action, pending] = useActionState(sendTestPush, null)
  return (
    <form action={action}>
      <div className="bar">
        <button className="btn" type="submit" disabled={pending}>
          {pending ? 'لحظة…' : 'أرسل تنبيه تجربة لأجهزتي'}
        </button>
      </div>
      {state?.error && <p className="status bad" role="alert">{state.error}</p>}
      {state?.ok && <p className="status ok" role="status">{state.ok}</p>}
    </form>
  )
}
