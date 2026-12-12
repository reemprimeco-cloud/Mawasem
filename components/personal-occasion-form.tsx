'use client'

import { useActionState } from 'react'
import { useFormStatus } from 'react-dom'
import { createPersonalOccasion, type CreateState } from '@/app/campaigns/actions'
import { IconPlus } from '@/components/icons'

function Submit() {
  const { pending } = useFormStatus()
  return (
    <button className="btn solid" type="submit" disabled={pending}>
      {!pending && <IconPlus />}
      {pending ? 'جاري الإنشاء…' : 'أنشئ مناسبتك'}
    </button>
  )
}

// Individuals add their own event (a party, a wedding, a graduation at home)
// and get the same reverse schedule and supplier messages as a business.
export default function PersonalOccasionForm({ minDate }: { minDate: string }) {
  const [state, action] = useActionState<CreateState, FormData>(createPersonalOccasion, null)
  return (
    <section className="sec own" aria-labelledby="own-h">
      <h2 id="own-h">
        مناسبتك الخاصة<span>للأفراد</span>
      </h2>
      <p className="note">حفلة، عرس، تخرج، عيد ميلاد… سمّها واختر يومها، ونجهز لك قائمة تجهيز وجدول مواعيد ورسائل للموردين.</p>
      <form action={action} className="own-form">
        <div className="own-name">
          <label htmlFor="own-title">اسم المناسبة</label>
          <input id="own-title" name="title" required maxLength={120} dir="auto" placeholder="مثلاً: حفلة تخرج سارة" />
        </div>
        <div className="own-date">
          <label htmlFor="own-date">تاريخ المناسبة</label>
          <input id="own-date" name="date" type="date" required min={minDate} />
        </div>
        <Submit />
      </form>
      {state?.error && (
        <p className="status bad" role="alert">
          {state.error}
        </p>
      )}
    </section>
  )
}
