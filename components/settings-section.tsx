import { NotifyToggle } from '@/components/pwa'

// Device settings at the foot of the main pages. For now: season reminders.
export default function SettingsSection() {
  return (
    <div className="wrap">
      <section className="settings" aria-labelledby="settings-h">
        <h2 id="settings-h">الإعدادات</h2>
        <NotifyToggle />
      </section>
    </div>
  )
}
