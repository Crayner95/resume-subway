import { LINES } from '../data/journey'
import { LineBadge } from './LineBadge'

export function LineStatus({ className = '' }: { className?: string }) {
  return (
    <section className={`flex min-w-0 flex-col gap-4 rounded-2xl border border-line bg-white px-6 py-6 md:px-7 ${className}`}>
      <h2 className="m-0 text-[20px] font-bold">Line status</h2>
      {Object.values(LINES).map((l) => (
        <div key={l.id} className="flex items-start gap-3">
          <LineBadge id={l.id} />
          <div>
            <div className="text-[15px] font-bold">
              {l.name} · <span className={l.tone === 'ok' ? 'text-ok' : 'text-warn'}>{l.status}</span>
            </div>
            <div className="text-[14px] leading-snug text-muted">{l.note}</div>
          </div>
        </div>
      ))}
      <p className="m-0 border-t border-subtle pt-3 text-[14px] leading-normal text-ink-70">
        Announcements in English, Spanish, Mandarin, German and Hebrew.
      </p>
    </section>
  )
}
