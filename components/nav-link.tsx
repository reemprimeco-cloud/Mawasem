'use client'

import Link, { useLinkStatus } from 'next/link'

// Marks the tapped tab right away (before the next page arrives) and runs a
// thin progress line under the header, so a tap always answers at once.
function Pending() {
  const { pending } = useLinkStatus()
  return pending ? <span className="nav-pending" aria-hidden="true" /> : null
}

export default function NavLink({ href, active, children }: { href: string; active: boolean; children: React.ReactNode }) {
  return (
    <Link href={href} aria-current={active ? 'page' : undefined}>
      {children}
      <Pending />
    </Link>
  )
}
