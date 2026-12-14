'use client'

import { useState } from 'react'

export type Bar = { n: number; nText: string; label: string; title: string }
export type Range = { key: 'week' | 'month' | 'year'; tab: string; caption: string; total: string; bars: Bar[] }

// One chart, three ranges: a week and a month by day, a year by month.
export default function SignupsChart({ ranges }: { ranges: Range[] }) {
  const [key, setKey] = useState<Range['key']>('week')
  const r = ranges.find((x) => x.key === key) ?? ranges[0]!
  const max = Math.max(1, ...r.bars.map((b) => b.n))

  return (
    <section className="sec adm-sign">
      <h3>
        التسجيلات<span>{r.caption}</span>
      </h3>
      <div className="seg" role="group" aria-label="مدة التسجيلات">
        {ranges.map((x) => (
          <button key={x.key} type="button" aria-pressed={x.key === key} onClick={() => setKey(x.key)}>
            {x.tab}
          </button>
        ))}
      </div>
      <p className="adm-sum">
        <span>إجمالي المسجلين</span>
        <b className="n">{r.total}</b>
      </p>
      <ol className={`adm-bars ${r.key}`} aria-label={`عدد المسجلين، ${r.caption}`}>
        {r.bars.map((b, i) => {
          // The bar is an SVG rect, not an inline style: the page's CSP has no 'unsafe-inline'
          // for styles, so a style="" attribute in server HTML is blocked in production.
          const pct = b.n ? Math.max(1, Math.round((b.n / max) * 100)) : 0
          return (
          <li key={i} title={`${b.title}: ${b.nText}`}>
            <span className="n">{b.n ? b.nText : ''}</span>
            <svg className="bar-fill" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" focusable="false">
              <rect x="0" y={100 - pct} width="100" height={pct} />
            </svg>
            <span className="w">{b.label}</span>
            <span className="sr">
              {b.title}: {b.nText}
            </span>
          </li>
          )
        })}
      </ol>
    </section>
  )
}
