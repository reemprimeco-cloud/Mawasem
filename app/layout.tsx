import type { Metadata, Viewport } from 'next'
import localFont from 'next/font/local'
import { connection } from 'next/server'
import './globals.css'
import { PullToRefresh, ServiceWorker } from '@/components/pwa'

// Mada (SIL OFL), brand font, self-hosted: no third-party font request.
const mada = localFont({
  src: './fonts/Mada-VariableFont_wght.ttf',
  weight: '200 900',
  variable: '--font-mada',
  display: 'swap',
})

export const metadata: Metadata = {
  title: { default: 'مواسم', template: '%s · مواسم' },
  description: 'أجندة المواسم والمناسبات وجدول التجهيز لأصحاب الأعمال في الكويت',
  manifest: '/site.webmanifest',
  icons: {
    icon: [
      { url: '/icons/favicon.ico', sizes: '48x48' },
      { url: '/icons/favicon.svg', type: 'image/svg+xml' },
    ],
    apple: { url: '/icons/apple-touch-icon-180.png', sizes: '180x180' },
  },
  appleWebApp: { capable: true, title: 'مواسم', statusBarStyle: 'default' },
  robots: { index: false, follow: false },
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#1f2a36',
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // Every page is rendered per request: CSP nonces and sessions require it.
  await connection()
  return (
    <html lang="ar" dir="rtl" className={mada.variable}>
      <body>
        {children}
        <ServiceWorker />
        <PullToRefresh />
      </body>
    </html>
  )
}
