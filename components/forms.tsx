'use client'

import { useActionState, useState } from 'react'
import { useFormStatus } from 'react-dom'
import {
  changeRole,
  createInvite,
  createOrg,
  joinOrg,
  removeMember,
  renameOrg,
  type ActionState,
} from '@/app/actions'
import { ROLE_LABEL } from '@/lib/safe'

function Submit({ children, pending, className = 'btn solid' }: { children: React.ReactNode; pending: string; className?: string }) {
  const { pending: busy } = useFormStatus()
  return (
    <button className={className} type="submit" disabled={busy}>
      {busy ? pending : children}
    </button>
  )
}

function Status({ state }: { state: ActionState }) {
  if (state?.error) return <p className="status bad" role="alert">{state.error}</p>
  if (state?.ok) return <p className="status ok" role="status">{state.ok}</p>
  return null
}

export function CreateOrgForm() {
  const [state, action] = useActionState(createOrg, null)
  return (
    <form action={action}>
      <div className="field">
        <label htmlFor="org-name">اسم الجهة أو الشركة</label>
        <input id="org-name" name="name" required maxLength={120} autoComplete="organization" dir="auto" />
      </div>
      <Status state={state} />
      <div className="bar">
        <Submit pending="جاري الإنشاء…">أنشئ الجهة</Submit>
      </div>
    </form>
  )
}

export function JoinForm({ code = '' }: { code?: string }) {
  const [state, action] = useActionState(joinOrg, null)
  return (
    <form action={action}>
      {code ? (
        <input type="hidden" name="code" value={code} />
      ) : (
        <div className="field">
          <label htmlFor="invite">رابط الدعوة أو الرمز</label>
          <input id="invite" name="code" dir="ltr" required maxLength={300} autoComplete="off" />
        </div>
      )}
      <Status state={state} />
      <div className="bar">
        <Submit pending="جاري الانضمام…" className={code ? 'btn solid' : 'btn'}>
          انضم
        </Submit>
      </div>
    </form>
  )
}

export function RenameOrgForm({ name }: { name: string }) {
  const [state, action] = useActionState(renameOrg, null)
  return (
    <form action={action}>
      <div className="inline">
        <div>
          <label htmlFor="rename">اسم الجهة</label>
          <input id="rename" name="name" defaultValue={name} required maxLength={120} dir="auto" />
        </div>
        <Submit pending="…" className="btn">
          حفظ
        </Submit>
      </div>
      <Status state={state} />
    </form>
  )
}

export function CopyButton({ text, label = 'نسخ' }: { text: string; label?: string }) {
  const [done, setDone] = useState(false)
  return (
    <button
      type="button"
      className="btn"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text)
          setDone(true)
          setTimeout(() => setDone(false), 1800)
        } catch {
          setDone(false)
        }
      }}
    >
      {done ? 'تم النسخ' : label}
    </button>
  )
}

export function InviteForm() {
  const [state, action] = useActionState(createInvite, null)
  return (
    <form action={action}>
      <div className="inline">
        <div>
          <label htmlFor="invite-role">الصلاحية</label>
          <select id="invite-role" name="role" defaultValue="editor">
            <option value="editor">محرر: يضيف ويعدل الحملات</option>
            <option value="viewer">مشاهد: يشوف فقط</option>
          </select>
        </div>
        <Submit pending="…" className="btn solid">
          رابط دعوة جديد
        </Submit>
      </div>
      <Status state={state} />
      {state?.link && (
        <div>
          <p className="code">{state.link}</p>
          <p className="note">الرابط يُستخدم مرة واحدة وينتهي بعد ٧ أيام.</p>
          <div className="bar">
            <CopyButton text={state.link} label="نسخ الرابط" />
            <a
              className="btn plum"
              href={`https://wa.me/?text=${encodeURIComponent('دعوة للانضمام إلى فريقنا في مواسم:\n' + state.link)}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              إرسال واتساب
            </a>
          </div>
        </div>
      )}
    </form>
  )
}

export function RoleForm({ userId, role }: { userId: string; role: string }) {
  const [state, action] = useActionState(changeRole, null)
  return (
    <form action={action}>
      <input type="hidden" name="user" value={userId} />
      <div className="inline">
        <div>
          <label htmlFor={`role-${userId}`} className="sr">
            الصلاحية
          </label>
          <select id={`role-${userId}`} name="role" defaultValue={role}>
            {Object.entries(ROLE_LABEL).map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
        </div>
        <Submit pending="…" className="btn stone">
          تحديث
        </Submit>
      </div>
      <Status state={state} />
    </form>
  )
}

export function RemoveForm({ userId, self }: { userId: string; self: boolean }) {
  const [state, action] = useActionState(removeMember, null)
  const [armed, setArmed] = useState(false)
  return (
    <form action={action}>
      <input type="hidden" name="user" value={userId} />
      {armed ? (
        <div className="bar">
          <Submit pending="…" className="btn danger">
            {self ? 'تأكيد المغادرة' : 'تأكيد الإزالة'}
          </Submit>
          <button type="button" className="btn stone" onClick={() => setArmed(false)}>
            إلغاء
          </button>
        </div>
      ) : (
        <button type="button" className="btn danger" onClick={() => setArmed(true)}>
          {self ? 'مغادرة الجهة' : 'إزالة'}
        </button>
      )}
      <Status state={state} />
    </form>
  )
}
