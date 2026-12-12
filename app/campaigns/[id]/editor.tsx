'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  CATEGORIES,
  CATEGORY_LABEL,
  activeHints,
  campaignState,
  groupBySupplier,
  quoteMessage,
  steps,
  waLink,
  type Category,
  type Done,
  type HintRule,
} from '@/lib/campaign'
import { IconBack, IconClose, IconPlus } from '@/components/icons'
import { daysBetween, fmt, isoDate, parseDate, saleDateOf, todayInKuwait } from '@/lib/plan'
import {
  addHintItem,
  deleteCampaign,
  deleteItem,
  deleteSupplier,
  dismissHint,
  saveItem,
  saveSupplier,
  setCampaignType,
  setStepDone,
  updateCampaign,
  type ItemRow,
} from '../actions'

type Occasion = { id: string; name: string; date: string; prepDays: number }
type CampaignType = { id: string; name: string }
type Campaign = {
  id: string
  occasionId: string | null
  title: string | null
  type: string | null
  saleDate: string
  bufferDays: number
  leadDays: number
  done: Done
}
type Item = {
  key: string
  name: string
  qty: string
  unit: string
  spec: string
  category: Category
  supplierId: string | null
}
type Supplier = { key: string; id?: string; name: string; phone: string }
type Result = { ok: true } | { ok: false; error: string }

const BUFFERS = [3, 4, 5]
let keySeq = 0
const newKey = () => `k${++keySeq}`
const asCategory = (c: string): Category => ((CATEGORIES as readonly string[]).includes(c) ? (c as Category) : 'other')
const blankItem = (key = newKey()): Item => ({ key, name: '', qty: '', unit: 'حبة', spec: '', category: 'print', supplierId: null })
// Rows from the server are keyed by their id so server and browser render the same ids.
const fromRow = (r: ItemRow): Item => ({
  key: r.id,
  name: r.name,
  qty: r.qty == null ? '' : String(Number(r.qty)),
  unit: r.unit ?? '',
  spec: r.spec ?? '',
  category: asCategory(r.category),
  supplierId: r.supplier_id,
})

export default function CampaignEditor(props: {
  campaign: Campaign
  items: ItemRow[]
  suppliers: { id: string; name: string; phone: string }[]
  occasions: Occasion[]
  types: CampaignType[]
  hintRules: HintRule[]
  dismissed: string[]
  signature: string
  canEdit: boolean
}) {
  const { canEdit, occasions, types, hintRules, signature } = props
  const router = useRouter()
  const ids = useRef(new Map<string, string>()) // client key -> item id

  const [c, setC] = useState<Campaign>(props.campaign)
  const [items, setItems] = useState<Item[]>(() => {
    const list = props.items.map((r) => {
      const it = fromRow(r)
      ids.current.set(it.key, r.id)
      return it
    })
    return list.length ? list : canEdit ? [blankItem('first')] : []
  })
  const [suppliers, setSuppliers] = useState<Supplier[]>(() => props.suppliers.map((s) => ({ ...s, key: s.id })))
  const [dismissed, setDismissed] = useState(() => new Set(props.dismissed))
  const [saving, setSaving] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle')
  const [errorText, setErrorText] = useState('')
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const [copied, setCopied] = useState<string | null>(null)
  const [armDelete, setArmDelete] = useState(false)
  const [leadText, setLeadText] = useState(String(props.campaign.leadDays))
  const [titleText, setTitleText] = useState(props.campaign.title ?? '')
  const [busyHint, setBusyHint] = useState<string | null>(null)

  const today = useMemo(() => todayInKuwait(), [])
  const occ = occasions.find((o) => o.id === c.occasionId)
  // A personal occasion has its own title; its sale_date is the event day.
  const personal = c.title !== null
  const eventName = personal ? c.title || 'مناسبتي' : (occ?.name ?? '')
  const list = steps(c.saleDate, c.bufferDays, c.leadDays, personal)
  const state = campaignState(list, c.done, today)
  const named = items.filter((i) => i.name.trim())
  const savedSuppliers = suppliers.filter((s): s is Supplier & { id: string } => Boolean(s.id) && Boolean(s.name.trim()))
  const hints = activeHints(
    hintRules,
    c.type,
    named.map((i) => i.category),
    dismissed,
  )
  const groups = groupBySupplier(
    items.map((i) => ({ ...i, supplierId: i.supplierId ?? '' })),
    savedSuppliers.map((s) => ({ id: s.id, name: s.name, phone: s.phone })),
  )

  // ------------------------------------------------------------ saving
  const pending = useRef(0)
  async function track<T extends Result>(p: Promise<T>): Promise<T> {
    pending.current++
    setSaving('saving')
    const r = await p.catch(() => ({ ok: false, error: 'تعذر الحفظ. تأكد من الاتصال.' }) as T)
    pending.current--
    if (!r.ok) {
      setSaving('error')
      setErrorText(r.error)
    } else if (pending.current === 0) setSaving('saved')
    return r
  }

  // Writes for one row run in order, so a fast typist never creates the row twice.
  const chains = useRef(new Map<string, Promise<unknown>>())
  function serial(key: string, fn: () => Promise<unknown>) {
    const next = (chains.current.get(key) ?? Promise.resolve()).then(fn)
    chains.current.set(key, next)
  }

  function patch(p: Partial<Campaign>, server: Parameters<typeof updateCampaign>[1]) {
    setC((x) => ({ ...x, ...p }))
    if (canEdit) void track(updateCampaign(c.id, server))
  }

  // ------------------------------------------------------------ items
  const latest = useRef(new Map<string, { row: Item; position: number }>())
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>())
  useEffect(() => () => timers.current.forEach(clearTimeout), [])

  function queueSave(key: string) {
    serial(key, async () => {
      const cur = latest.current.get(key)
      if (!cur || !cur.row.name.trim()) return
      const { row, position } = cur
      const r = await track(
        saveItem(c.id, {
          id: ids.current.get(key),
          name: row.name,
          qty: row.qty,
          unit: row.unit,
          spec: row.spec,
          position,
          category: row.category,
          supplierId: row.supplierId,
        }),
      )
      if (r.ok && r.id) ids.current.set(key, r.id)
    })
  }

  function editItem<F extends keyof Omit<Item, 'key'>>(k: number, field: F, value: Item[F], delay = 600) {
    setItems((xs) => {
      const copy = xs.slice()
      const row = { ...copy[k]!, [field]: value }
      copy[k] = row
      latest.current.set(row.key, { row, position: k })
      const t = timers.current.get(row.key)
      if (t) clearTimeout(t)
      timers.current.set(
        row.key,
        setTimeout(() => queueSave(row.key), delay),
      )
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
    serial(row.key, async () => {
      const id = ids.current.get(row.key)
      if (id) await track(deleteItem(c.id, id))
      ids.current.delete(row.key)
    })
  }

  function addItem() {
    const row = blankItem()
    setItems((xs) => [...xs, row])
    requestAnimationFrame(() => document.getElementById(`i-n-${row.key}`)?.focus())
  }

  // Server-created rows (type checklist, hint) replace the empty placeholder rows.
  function appendRows(rows: ItemRow[]) {
    if (!rows.length) return
    const added = rows.map((r) => {
      const it = fromRow(r)
      ids.current.set(it.key, r.id)
      return it
    })
    setItems((xs) => [...xs.filter((i) => i.name.trim() || ids.current.has(i.key)), ...added])
  }

  // ------------------------------------------------------------ type + hints
  async function changeType(type: string | null) {
    setC((x) => ({ ...x, type }))
    const r = await track(setCampaignType(c.id, type))
    if (r.ok) appendRows(r.items)
  }

  async function acceptHint(rule: HintRule) {
    setBusyHint(rule.id)
    const r = await track(addHintItem(c.id, rule.id, items.length))
    setBusyHint(null)
    if (r.ok) appendRows(r.items)
  }

  function skipHint(rule: HintRule) {
    setDismissed((s) => new Set(s).add(rule.id))
    void track(dismissHint(c.id, rule.id))
  }

  // ------------------------------------------------------------ suppliers
  function editSupplier(k: number, field: 'name' | 'phone', value: string) {
    setSuppliers((xs) => xs.map((s, i) => (i === k ? { ...s, [field]: value } : s)))
  }

  // Supplier ids live in a ref too: a queued save must see the id the
  // previous save just got, before React has re-rendered.
  const supIds = useRef(new Map<string, string>())
  const supRef = useRef(suppliers)
  useEffect(() => {
    supRef.current = suppliers
  }, [suppliers])

  function commitSupplier(k: number) {
    const s = suppliers[k]
    if (!s || !s.name.trim() || !canEdit) return
    const key = s.key
    serial(key, async () => {
      // Read the newest values at run time; the row may have changed while queued.
      const cur = supRef.current.find((x) => x.key === key)
      if (!cur || !cur.name.trim()) return
      const known = supIds.current.get(key) ?? cur.id
      const r = await track(
        saveSupplier(c.id, { id: known, name: cur.name, phone: cur.phone, position: supRef.current.indexOf(cur) }),
      )
      if (r.ok && r.id && !known) {
        supIds.current.set(key, r.id)
        setSuppliers((xs) => xs.map((x) => (x.key === key ? { ...x, id: r.id } : x)))
      }
    })
  }

  function removeSupplier(k: number) {
    const s = suppliers[k]
    if (!s) return
    setSuppliers((xs) => xs.filter((_, i) => i !== k))
    serial(s.key, async () => {
      const id = supIds.current.get(s.key) ?? s.id
      if (!id) return
      const r = await track(deleteSupplier(c.id, id))
      // The database un-assigns the items; mirror it here.
      if (r.ok) setItems((xs) => xs.map((i) => (i.supplierId === id ? { ...i, supplierId: null } : i)))
    })
  }

  function addSupplier() {
    const s: Supplier = { key: newKey(), name: '', phone: '' }
    setSuppliers((xs) => [...xs, s])
    requestAnimationFrame(() => document.getElementById(`s-n-${s.key}`)?.focus())
  }

  // ------------------------------------------------------------ misc
  async function toggleDone(k: string, v: boolean) {
    setC((x) => ({ ...x, done: { ...x.done, [k]: v } }))
    const r = await track(setStepDone(c.id, k, v))
    if (!r.ok) setC((x) => ({ ...x, done: { ...x.done, [k]: !v } }))
  }

  async function copy(key: string, text: string) {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(key)
      setTimeout(() => setCopied(null), 1800)
    } catch {
      ;(document.getElementById(`msg-${key}`) as HTMLTextAreaElement | null)?.select()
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
  const showSupplierPick = savedSuppliers.length >= 2
  return (
    <div className="ed">
      <div className="ed-head">
      <Link className="back" href="/campaigns">
        <IconBack />
        حملاتي
      </Link>
      <h2 className="ctitle">{eventName || 'حملة'}</h2>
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
      </div>

      <section className="sec">
        <h3>التفاصيل</h3>
        <div className="grid">
          {personal ? (
          <div>
            <label htmlFor="f-title">اسم المناسبة</label>
            <input
              id="f-title"
              dir="auto"
              disabled={ro}
              maxLength={120}
              value={titleText}
              onChange={(e) => setTitleText(e.target.value)}
              onBlur={() => {
                const t = titleText.trim()
                if (!t) return setTitleText(c.title ?? '')
                if (t !== c.title) patch({ title: t }, { title: t })
              }}
            />
          </div>
          ) : (
          <div>
            <label htmlFor="f-occ">المناسبة</label>
            <select
              id="f-occ"
              disabled={ro}
              value={c.occasionId ?? ''}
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
          )}
          <div>
            <label htmlFor="f-type">نوع الحملة</label>
            <select
              id="f-type"
              disabled={ro}
              value={c.type ?? ''}
              onChange={(e) => void changeType(e.target.value || null)}
            >
              <option value="">— اختر —</option>
              {types.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="f-sale">{personal ? 'تاريخ المناسبة' : 'بداية البيع'}</label>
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
            <span className="label" id="buf-l">
              {personal ? 'التسليم قبل المناسبة بـ' : 'التسليم قبل البيع بـ'}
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
        </div>
        {canEdit && !c.type && <p className="note">اختر نوع الحملة: إذا الحملة فاضية نعبي لك قائمة جاهزة تعدل عليها.</p>}
      </section>

      <section className="sec ed-side">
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
          الموردون<span>{savedSuppliers.length}</span>
        </h3>
        {suppliers.length === 0 && <p className="note">ما في مورد بعد. الرسالة تطلع بدون اسم.</p>}
        {suppliers.map((s, k) => (
          <div className="srow" key={s.key}>
            <div>
              <label htmlFor={`s-n-${s.key}`}>اسم المورد</label>
              <input
                id={`s-n-${s.key}`}
                dir="auto"
                disabled={ro}
                maxLength={120}
                placeholder="مطبعة، ضيافة، فاليه…"
                value={s.name}
                onChange={(e) => editSupplier(k, 'name', e.target.value)}
                onBlur={() => commitSupplier(k)}
              />
            </div>
            <div>
              <label htmlFor={`s-p-${s.key}`}>واتساب</label>
              <input
                id={`s-p-${s.key}`}
                type="tel"
                inputMode="tel"
                dir="ltr"
                disabled={ro}
                maxLength={24}
                placeholder="+965 ..."
                value={s.phone}
                onChange={(e) => editSupplier(k, 'phone', e.target.value)}
                onBlur={() => commitSupplier(k)}
              />
            </div>
            {canEdit ? (
              <button className="x" type="button" aria-label={`حذف ${s.name || 'المورد'}`} onClick={() => removeSupplier(k)}>
                <IconClose />
              </button>
            ) : (
              <span />
            )}
          </div>
        ))}
        {canEdit && (
          <div className="bar">
            <button className="btn" type="button" onClick={addSupplier}>
              <IconPlus />
              مورد
            </button>
          </div>
        )}
        {canEdit && savedSuppliers.length >= 2 && <p className="note">اختر المورد لكل منتج تحت، وتطلع رسالة لكل مورد.</p>}
      </section>

      <section className="sec">
        <h3>
          المنتجات والكميات<span>{named.length}</span>
        </h3>

        {canEdit && hints.length > 0 && (
          <ul className="hints" aria-label="اقتراحات">
            {hints.map((h) => (
              <li key={h.id} className="hint">
                <p>{h.question}</p>
                <div>
                  <button
                    className="btn"
                    type="button"
                    disabled={busyHint === h.id}
                    onClick={() => void acceptHint(h)}
                  >
                    أضف{h.suggested.name ? `: ${h.suggested.name}` : ''}
                  </button>
                  <button className="btn stone" type="button" onClick={() => skipHint(h)}>
                    ما أحتاج
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}

        {items.length === 0 && <p className="note">لا توجد منتجات.</p>}
        {items.map((i, k) => (
          <div className={`prow${showSupplierPick ? '' : ' one'}`} key={i.key}>
            <div className="pn">
              <label htmlFor={`i-n-${i.key}`}>المنتج</label>
              <input
                id={`i-n-${i.key}`}
                dir="auto"
                disabled={ro}
                maxLength={200}
                placeholder="مثلاً: علب هدايا"
                value={i.name}
                onChange={(e) => editItem(k, 'name', e.target.value)}
              />
            </div>
            <div className="pq">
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
                dir="auto"
                disabled={ro}
                maxLength={40}
                value={i.unit}
                onChange={(e) => editItem(k, 'unit', e.target.value)}
              />
            </div>
            <div className="pc">
              <label htmlFor={`i-c-${i.key}`}>الفئة</label>
              <select
                id={`i-c-${i.key}`}
                disabled={ro}
                value={i.category}
                onChange={(e) => editItem(k, 'category', asCategory(e.target.value), 0)}
              >
                {CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {CATEGORY_LABEL[cat]}
                  </option>
                ))}
              </select>
            </div>
            {canEdit ? (
              <button className="x" type="button" aria-label={`حذف ${i.name || 'المنتج'}`} onClick={() => removeItem(k)}>
                <IconClose />
              </button>
            ) : (
              <span className="x" />
            )}
            <div className="ps">
              <label htmlFor={`i-s-${i.key}`}>المواصفات</label>
              <input
                id={`i-s-${i.key}`}
                dir="auto"
                disabled={ro}
                maxLength={1000}
                placeholder="مقاس، خامة، ألوان"
                value={i.spec}
                onChange={(e) => editItem(k, 'spec', e.target.value)}
              />
            </div>
            {showSupplierPick && (
              <div className="pv">
                <label htmlFor={`i-v-${i.key}`}>المورد</label>
                <select
                  id={`i-v-${i.key}`}
                  disabled={ro}
                  value={i.supplierId ?? ''}
                  onChange={(e) => editItem(k, 'supplierId', e.target.value || null, 0)}
                >
                  <option value="">— بدون —</option>
                  {savedSuppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        ))}
        {canEdit && (
          <div className="bar">
            <button className="btn" type="button" onClick={addItem}>
              <IconPlus />
              منتج
            </button>
          </div>
        )}
        {canEdit && <p className="note">المنتج يُحفظ لما تكتب اسمه.</p>}
      </section>

      <section className="sec">
        <h3>
          {groups.length > 1 ? 'رسائل طلب عرض السعر' : 'رسالة طلب عرض السعر'}
          {groups.length > 1 && <span>{groups.length}</span>}
        </h3>
        {groups.map((g) => {
          const generated = quoteMessage({
            supplier: g.supplier?.name ?? '',
            occasion: eventName,
            items: g.items,
            deliver: list[3]!.d,
            signature,
          })
          // A message follows the data until the user edits it by hand.
          const draft = drafts[g.key]
          const message = draft ?? generated
          return (
            <div className="msg" key={g.key}>
              {groups.length > 1 && (
                <h4>{g.supplier ? g.supplier.name : 'منتجات بدون مورد'}</h4>
              )}
              {!g.supplier && groups.length > 1 && (
                <p className="note">اختر لها مورد من القائمة فوق، أو أرسل هذي الرسالة لأي مورد تختاره.</p>
              )}
              <textarea
                id={`msg-${g.key}`}
                aria-label={`نص الرسالة${g.supplier ? ' إلى ' + g.supplier.name : ''}`}
                value={message}
                onChange={(e) => setDrafts((d) => ({ ...d, [g.key]: e.target.value }))}
              />
              <div className="bar">
                <button className="btn solid" type="button" onClick={() => void copy(g.key, message)}>
                  {copied === g.key ? 'تم النسخ' : 'نسخ الرسالة'}
                </button>
                <a className="btn" href={waLink(g.supplier?.phone ?? '', message)} target="_blank" rel="noopener noreferrer">
                  فتح في واتساب
                </a>
                {draft !== undefined && (
                  <button
                    className="btn stone"
                    type="button"
                    onClick={() =>
                      setDrafts((d) => {
                        const { [g.key]: _, ...rest } = d
                        return rest
                      })
                    }
                  >
                    إرجاع النص التلقائي
                  </button>
                )}
              </div>
            </div>
          )
        })}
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
    </div>
  )
}
