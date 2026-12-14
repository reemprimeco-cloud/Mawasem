'use client'

import { useState, useTransition } from 'react'
import { dismissFeedback, submitFeedback } from '@/app/feedback/actions'

const STEPS = [1, 2, 3, 4, 5]

// Asked once, after a week of use and more than one campaign (decided in the database by
// feedback_due()). «مو الحين» hides it for 30 days; an answer hides it for good.
export default function FeedbackCard() {
  const [step, setStep] = useState<'ask' | 'form' | 'thanks' | 'gone'>('ask')
  const [rating, setRating] = useState<number | null>(null)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [pending, start] = useTransition()

  if (step === 'gone') return null

  const later = () => {
    setStep('gone')
    start(() => void dismissFeedback())
  }

  const send = () => {
    setError('')
    start(async () => {
      const r = await submitFeedback({ rating, message })
      if (r.ok) setStep('thanks')
      else setError(r.error)
    })
  }

  return (
    <section className="fb" aria-labelledby="fb-h">
      {step === 'thanks' ? (
        <>
          <h3 id="fb-h">شكراً لك</h3>
          <p>وصل رأيك لإدارة مواسم.</p>
          <div className="bar">
            <button className="btn" type="button" onClick={() => setStep('gone')}>
              تمام
            </button>
          </div>
        </>
      ) : step === 'ask' ? (
        <>
          <h3 id="fb-h">وش رأيك بمواسم؟</h3>
          <p>صار لك أسبوع تستخدمه وجهّزت أكثر من حملة. رأيك وملاحظاتك تساعدنا نطوّره.</p>
          <div className="bar">
            <button className="btn solid" type="button" onClick={() => setStep('form')}>
              أعطنا رأيك
            </button>
            <button className="link" type="button" onClick={later}>
              مو الحين
            </button>
          </div>
        </>
      ) : (
        <>
          <h3 id="fb-h">وش رأيك بمواسم؟</h3>
          <div className="field">
            <label id="fb-rate">التقييم</label>
            <div className="seg" role="group" aria-labelledby="fb-rate">
              {STEPS.map((n) => (
                <button key={n} type="button" aria-pressed={rating === n} onClick={() => setRating(rating === n ? null : n)}>
                  {n}
                </button>
              ))}
            </div>
            <div className="fb-ends" aria-hidden="true">
              <span>ما عجبني</span>
              <span>عجبني كثير</span>
            </div>
          </div>
          <div className="field">
            <label htmlFor="fb-msg">ملاحظاتك أو اقتراحاتك (اختياري)</label>
            <textarea
              id="fb-msg"
              value={message}
              maxLength={2000}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="شنو عجبك؟ شنو ينقص؟ شنو يتعبك في الاستخدام؟"
            />
          </div>
          <p className="note">يوصل لإدارة مواسم مع اسم جهتك وإيميلك.</p>
          {error && (
            <p className="saving bad" role="alert">
              {error}
            </p>
          )}
          <div className="bar">
            <button className="btn solid" type="button" disabled={pending || (rating === null && !message.trim())} onClick={send}>
              {pending ? 'جاري الإرسال…' : 'إرسال'}
            </button>
            <button className="link" type="button" onClick={() => setStep('ask')} disabled={pending}>
              رجوع
            </button>
          </div>
        </>
      )}
    </section>
  )
}
