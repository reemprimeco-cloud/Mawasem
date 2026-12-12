'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { campaignState, quoteMessage, steps, waLink, type Done } from '@/lib/campaign'
import { daysBetween, fmt, isoDate, parseDate, saleDateOf, todayInKuwait } from '@/lib/plan'
import { deleteCampaign, deleteItem, saveItem, setStepDone, updateCampaign, type SaveResult } from '../actions'

type Occasion = { id: string; name: string; date: string; prepDays: number }
type Campaign = {
  id: string
  occasionId: string
  saleDate: string
  bufferDays: number
  leadDays: number
  supplierName: string
  supplierPhone: string
  done: Done
}
type Item = { key: string; id?: string; name: string; qty: string; unit: string; spec: string }

const BUFFERS = [3, 4, 5]
let keySeq = 0
const newKey = () => `k${++keySeq}`
const blankItem = (): Item => ({ key: newKey(), name: '', qty: '', unit: 'حبة', spec: '' })

export default function CampaignEditor(props: {
  campaign: Campaign
  items: Omit<Item, 'key'>[]
  occasions: Occasion[]
  signature: string
  canEdit: boolean
}) {
  const { canEdit, occasions, signature } = props
  const router = useRouter()
  const [c, setC] = useState<Campaign>(props.campaign)
  const [items, setItems] = useState<Item[]>(() => {
    const list = props.items.map((i) => ({ ...i, key: newKey() }))
    return list.length ? list : canEdit ? [blankItem()] : []
  })
  const [saving, setSaving] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle')
  const [errorText, setErrorText] = useState('')
  const [msgDraft, setMsgDraft] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [armDelete, setArmDelete] = useState(false)
  const [leadText, setLeadText] = useState(String(props.campaign.leadDays))

  const today = useMemo(() => todayInKuwait(), [])
  const occ = occasions.find((o) => o.id === c.occasionId)
  const list = steps(c.saleDate, c.bufferDays, c.leadDays)
  const state = campaignState(list, c.done, today)
  const generated = quoteMessage({
    supplier: c.supplierName,
    occasion: occ?.name ?? '',
    items,
    deliver: list[3]!.d,
    signature,
  })
  // The message follows the data until the user edits it by hand.
  const message = msgDraft ?? generated

  // ------------------------------------------------------------ saving
  const pending = useRef(0)
  async function track(p: Promise<SaveResult>): Promise<SaveResult> {
    pending.current++
    setSaving('saving')
    const r = await p.catch((): SaveResult => ({ ok: false, error: 'تعذر الحفظ. تأكد من الاتصال.' }))
    pending.current--
    if (!r.ok) {
      setSaving('error')
      setErrorText(r.error)
    } else if (pending.current === 0) setSaving('saved')
    return r
  }

  function patch(p: Partial<Campaign>, server: Parameters<typeof updateCampaign>[1]) {
    setC((x) => ({ ...x, ...p }))
    if (canEdit) void track(updateCampaign(c.id, server))
  }

  // Items save in order per row, so a fast typist never creates the row twice.
  const chains = useRef(new Map<string, Promise<unknown>>())
  const latest = useRef(new Map<string, Item>())
  const ids = useRef(new Map<string, string>())
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>())

  useEffect(() => {
    for (const i of items) if (i.id) ids.current.set(i.key, i.id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  useEffect(() => () => timers.current.forEach(clearTimeout), [])

  function queueSave(key: string, position: number) {
    const run = async () => {
      const row = latest.current.get(key)
      if (!row || !row.name.trim()) return
      const r = await track(
        saveItem(c.id, {
          id: ids.current.get(key),
          name: row.name,
          qty: row.qty,
          unit: row.unit,
          spec: row.spec,
          position,
        }),
      )
      if (r.ok && r.id) ids.current.set(key, r.id)
    }
    const next = (chains.current.get(key) ?? Promise.resolve()).then(run)
    chains.current.set(key, next)
  }

  function editItem(k: number, field: keyof Omit<Item, 'key' | 'id'>, value: string) {
    setItems((xs) => {
      const copy = xs.slice()
      const row = { ...copy[k]!, [field]: value }
      copy[k] = row
      latest.current.set(row.key, row)
      const t = timers.current.get(row.key)
      if (t) clearTimeout(t)
      timers.current.set(row.key, setTimeout(() => queueSave(row.key, k), 600))
      return copy
    })
  }

  function removeItem(k: number) {
    const row = items[k]
    if (!row) return
    setItems((xs) => xs.filter((_, i) => i !== k))
    const t = timers.current.get(row.key)
    if (t) clearTimeout(t)
    latest.current.delete(row.key)
    const after = (chains.current.get(row.key) ?? Promise.resolve()).then(async () => {
      const id = ids.current.get(row.key)
      if (id) await track(deleteItem(c.id, id))
    })
    chains.current.set(row.key, after)
  }

  function addItem() {
    const row = blankItem()
    setItems((xs) => [...xs, row])
    requestAnimationFrame(() => document.getElementById(`i-n-${row.key}`)?.focus())
  }

  async function toggleDone(k: string, v: boolean) {
    setC((x) => ({ ...x, done: { ...x.done, [k]: v } }))
    const r = await track(setStepDone(c.id, k, v))
    if (!r.ok) setC((x) => ({ ...x, done: { ...x.done, [k]: !v } }))
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(message)
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    } catch {
      ;(document.getElementById('msg') as HTMLTextAreaElement | null)?.select()
    }
  }

  async function remove() {
    if (!armDelete) {
      setArmDelete(true)
      return
    }
    const r = await track(deleteCampaign(c.id))
    if (r.ok) {
      router.replace('/campaigns')
      router.refresh()
    }
  }

  // ------------------------------------------------------------ view
  const ro = !canEdit
  return (
    <>
      <Link className="back" href="/campaigns">
        → حملاتي
      </Link>
      <h2 className="ctitle">{occ?.name ?? 'حملة'}</h2>
      <div className={`status${state.bad ? ' bad' : ''}`} role="status">
        {state.t}
      </div>
      <p className={`saving${saving === 'error' ? ' bad' : ''}`} aria-live="polite">
        {ro
          ? 'صلاحيتك مشاهدة فقط.'
          : saving === 'saving'
            ? 'جاري الحفظ…'
            : saving === 'saved'
              ? 'تم الحفظ'
              : saving === 'error'
                ? errorText
                : ''}
      </p>

      <section className="sec">
        <h3>التفاصيل</h3>
        <div className="grid">
          <div>
            <label htmlFor="f-occ">المناسبة</label>
            <select
              id="f-occ"
              disabled={ro}
              value={c.occasionId}
              onChange={(e) => {
                const o = occasions.find((x) => x.id === e.target.value)
                if (!o) return
                // Same as the prototype: picking an occasion resets the sale date.
                const sale = isoDate(saleDateOf(parseDate(o.date), o.prepDays))
                patch({ occasionId: o.id, saleDate: sale }, { occasion_id: o.id, sale_date: sale })
              }}
            >
              {occasions.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name} — {fmt(parseDate(o.date), { day: 'numeric', month: 'short', year: 'numeric' })}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="f-sale">بداية البيع</label>
            <input
              id="f-sale"
              type="date"
              disabled={ro}
              value={c.saleDate}
              onChange={(e) => {
                if (/^\d{4}-\d{2}-\d{2}$/.test(e.target.value)) patch({ saleDate: e.target.value }, { sale_date: e.target.value })
              }}
            />
          </div>
          <div>
            <span className="label" id="buf-l">
              التسليم قبل البيع بـ
            </span>
            <div className="seg" role="group" aria-labelledby="buf-l">
              {BUFFERS.map((n) => (
                <button
                  key={n}
                  type="button"
                  disabled={ro}
                  aria-pressed={c.bufferDays === n}
                  onClick={() => patch({ bufferDays: n }, { buffer_days: n })}
                >
                  {n} أيام
                </button>
              ))}
            </div>
          </div>
          <div>
            <label htmlFor="f-lead">مدة التنفيذ عند المورد (أيام عمل)</label>
            <input
              id="f-lead"
              type="number"
              inputMode="numeric"
              min={1}
              max={120}
              disabled={ro}
              value={leadText}
              onChange={(e) => {
                setLeadText(e.target.value)
                const n = parseInt(e.target.value, 10)
                if (n >= 1 && n <= 120) patch({ leadDays: n }, { lead_days: n })
              }}
            />
          </div>
          <div>
            <label htmlFor="f-sup">المورد / المطبعة</label>
            <input
              id="f-sup"
              disabled={ro}
              maxLength={120}
              placeholder="اسم المورد"
              value={c.supplierName}
              onChange={(e) => setC((x) => ({ ...x, supplierName: e.target.value }))}
              onBlur={(e) => canEdit && void track(updateCampaign(c.id, { supplier_name: e.target.value }))}
            />
          </div>
          <div>
            <label htmlFor="f-ph">واتساب المورد</label>
            <input
              id="f-ph"
              type="tel"
              inputMode="tel"
              dir="ltr"
              disabled={ro}
              maxLength={24}
              placeholder="+965 ..."
              value={c.supplierPhone}
              onChange={(e) => setC((x) => ({ ...x, supplierPhone: e.target.value }))}
              onBlur={(e) => canEdit && void track(updateCampaign(c.id, { supplier_phone: e.target.value }))}
            />
          </div>
        </div>
      </section>

      <section className="sec">
        <h3>
          الجدول بالعكس
          <span>
            {fmt(list[0]!.d, { day: 'numeric', month: 'short' })} ← {fmt(list[4]!.d, { day: 'numeric', month: 'short' })}
          </span>
        </h3>
        <ol className="steps">
          {list.map((s) => {
            const n = daysBetween(today, s.d)
            const isDone = Boolean(c.done[s.k])
            const late = n < 0 && !isDone
            return (
              <li key={s.k} className={`step${isDone ? ' done' : ''}`}>
                <input
                  type="checkbox"
                  disabled={ro}
                  checked={isDone}
                  aria-label={s.n}
                  onChange={(e) => void toggleDone(s.k, e.target.checked)}
                />
                <div className={`d n${late ? ' late' : ''}`}>
                  {fmt(s.d, { day: 'numeric', month: 'short' })}
                  <small>{fmt(s.d, { weekday: 'long' })}</small>
                </div>
                <div>
                  <b>{s.n}</b>
                  <p className={`n${late ? ' late' : ''}`}>
                    {isDone ? 'تم' : n < 0 ? `متأخر ${-n} يوم` : n === 0 ? 'اليوم' : `بعد ${n} يوم`} · {s.p}
                  </p>
                </div>
              </li>
            )
          })}
        </ol>
      </section>

      <section className="sec">
        <h3>
          المنتجات والكميات<span>{items.filter((i) => i.name.trim()).length}</span>
        </h3>
        {items.length === 0 && <p className="note">لا توجد منتجات.</p>}
        {items.map((i, k) => (
          <div className="prow" key={i.key}>
            <div>
              <label htmlFor={`i-n-${i.key}`}>المنتج</label>
              <input
                id={`i-n-${i.key}`}
                disabled={ro}
                maxLength={200}
                placeholder="مثلاً: علب هدايا"
                value={i.name}
                onChange={(e) => editItem(k, 'name', e.target.value)}
              />
            </div>
            <div>
              <label htmlFor={`i-q-${i.key}`}>الكمية</label>
              <input
                id={`i-q-${i.key}`}
                inputMode="decimal"
                className="n"
                disabled={ro}
                maxLength={20}
                value={i.qty}
                onChange={(e) => editItem(k, 'qty', e.target.value)}
              />
            </div>
            <div className="pu">
              <label htmlFor={`i-u-${i.key}`}>الوحدة</label>
              <input
                id={`i-u-${i.key}`}
                disabled={ro}
                maxLength={40}
                value={i.unit}
                onChange={(e) => editItem(k, 'unit', e.target.value)}
              />
            </div>
            <div className="ps">
              <label htmlFor={`i-s-${i.key}`}>المواصفات</label>
              <input
                id={`i-s-${i.key}`}
                disabled={ro}
                maxLength={1000}
                placeholder="مقاس، خامة، ألوان"
                value={i.spec}
                onChange={(e) => editItem(k, 'spec', e.target.value)}
              />
            </div>
            {canEdit ? (
              <button className="x" type="button" aria-label={`حذف ${i.name || 'المنتج'}`} onClick={() => removeItem(k)}>
                ×
              </button>
            ) : (
              <span />
            )}
          </div>
        ))}
        {canEdit && (
          <div className="bar">
            <button className="btn" type="button" onClick={addItem}>
              + منتج
            </button>
          </div>
        )}
        {canEdit && <p className="note">المنتج يُحفظ لما تكتب اسمه.</p>}
      </section>

      <section className="sec">
        <h3>رسالة طلب عرض السعر</h3>
        <textarea id="msg" aria-label="نص الرسالة" value={message} onChange={(e) => setMsgDraft(e.target.value)} />
        <div className="bar">
          <button className="btn solid" type="button" onClick={copy}>
            {copied ? 'تم النسخ' : 'نسخ الرسالة'}
          </button>
          <a className="btn" href={waLink(c.supplierPhone, message)} target="_blank" rel="noopener noreferrer">
            فتح في واتساب
          </a>
          {msgDraft !== null && (
            <button className="btn stone" type="button" onClick={() => setMsgDraft(null)}>
              إرجاع النص التلقائي
            </button>
          )}
        </div>
        <p className="note">
          تقدر تعدل النص قبل النسخ. الرسالة تتحدث تلقائياً لما تغير المنتجات أو التواريخ، إلا إذا عدلتها بيدك.
        </p>
      </section>

      {canEdit && (
        <section className="sec">
          <h3>الحملة</h3>
          <div className="bar">
            <button className="btn plum" type="button" onClick={remove} onBlur={() => setArmDelete(false)}>
              {armDelete ? 'اضغط مرة ثانية للتأكيد' : 'حذف الحملة'}
            </button>
          </div>
        </section>
      )}
    </>
  )
}
