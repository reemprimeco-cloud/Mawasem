// Schedule math ported from legacy-mvp/index.html (plan(), saleOf, subW, back).
// Dates are plain calendar days stored as UTC midnight, so the server's time zone
// never shifts them. "Today" is the current date in Asia/Kuwait.
// Kuwait weekend = Friday + Saturday; lead days are working days.

const DAY = 86_400_000

export function parseDate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(Date.UTC(y!, m! - 1, d!))
}

export function isoDate(d: Date): string {
  return d.toISOString().slice(0, 10)
}

export function addDays(d: Date, n: number): Date {
  return new Date(d.getTime() + n * DAY)
}

export function isWeekend(d: Date): boolean {
  const w = d.getUTCDay()
  return w === 5 || w === 6
}

// Move back to the nearest working day.
export function backToWorkday(d: Date): Date {
  let x = d
  while (isWeekend(x)) x = addDays(x, -1)
  return x
}

// Subtract n working days.
export function subWorkdays(d: Date, n: number): Date {
  let x = backToWorkday(d)
  let left = n
  while (left > 0) {
    x = addDays(x, -1)
    if (!isWeekend(x)) left--
  }
  return x
}

export function todayInKuwait(now = new Date()): Date {
  return parseDate(now.toLocaleDateString('en-CA', { timeZone: 'Asia/Kuwait' }))
}

export function daysBetween(from: Date, to: Date): number {
  return Math.round((to.getTime() - from.getTime()) / DAY)
}

export type StepKey = 'design' | 'quote' | 'order' | 'deliver' | 'sale'

export function planSteps(saleDate: Date, bufferDays: number, leadDays: number) {
  const deliver = backToWorkday(addDays(saleDate, -bufferDays))
  const order = subWorkdays(deliver, leadDays)
  const quote = subWorkdays(order, 2)
  const design = subWorkdays(quote, 5)
  return { design, quote, order, deliver, sale: saleDate } satisfies Record<StepKey, Date>
}

export function saleDateOf(occasionDate: Date, prepDays: number): Date {
  return addDays(occasionDate, -prepDays)
}

const LOCALE = 'ar-KW-u-nu-latn'
export function fmt(d: Date, opts: Intl.DateTimeFormatOptions): string {
  return d.toLocaleDateString(LOCALE, { timeZone: 'UTC', ...opts })
}
