import Link from 'next/link'

export default function NotFound() {
  return (
    <main>
      <div className="wrap narrow">
        <h2 className="ctitle">الصفحة غير موجودة</h2>
        <div className="bar">
          <Link className="btn" href="/">
            الرئيسية
          </Link>
        </div>
      </div>
    </main>
  )
}
