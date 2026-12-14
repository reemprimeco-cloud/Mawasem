import { daysBetween, fmt } from '@/lib/plan'

export type Holiday = {
  id: string
  name_ar: string
  kind: string
  start_date: string
  end_date: string
  approx: boolean
  occasion_id: string | null
  note: string | null
}

export const HOLIDAY_KIND: Record<string, string> = {
  official: 'عطلة رسمية',
  school: 'عطلة مدارس',
}

/** «يوم واحد» / «يومان» / «٣ أيام» / «١٢ يوم» (Arabic count agreement). */
export function daysLabel(n: number): string {
  if (n === 1) return 'يوم واحد'
  if (n === 2) return 'يومان'
  return n <= 10 ? `${n} أيام` : `${n} يوم`
}

/** «الخميس ٧ يناير» or «من الأحد ٢٤ يناير إلى الخميس ٤ فبراير». */
export function rangeLabel(start: Date, end: Date): string {
  const f = (d: Date) => fmt(d, { weekday: 'long', day: 'numeric', month: 'long' })
  return start.getTime() === end.getTime() ? f(start) : `من ${f(start)} إلى ${f(end)}`
}

export function spanDays(start: Date, end: Date): number {
  return daysBetween(start, end) + 1
}
