import { useRef } from 'react'
import { LINES, STATION_BY_ID } from '../data/journey'
import { gsap, MOTION_OK, useGSAP } from '../lib/gsap'
import { LineBadge } from './LineBadge'

export function StationPanel({ id }: { id: string }) {
  const ref = useRef<HTMLElement>(null)
  const s = STATION_BY_ID[id]
  const colors = s.lines.map((l) => LINES[l].color)
  const band = colors.length > 1 ? `linear-gradient(90deg, ${colors[0]} 50%, ${colors[1]} 50%)` : colors[0]

  useGSAP(
    () => {
      const mm = gsap.matchMedia()
      mm.add(MOTION_OK, () => {
        gsap.fromTo('[data-band]', { scaleX: 0 }, { scaleX: 1, duration: 0.6, ease: 'power3.inOut', transformOrigin: 'left center' })
        gsap.fromTo('[data-in]', { autoAlpha: 0, y: 14 }, { autoAlpha: 1, y: 0, duration: 0.5, stagger: 0.05, ease: 'power3.out', delay: 0.1 })
      })
    },
    { scope: ref, dependencies: [id], revertOnUpdate: true },
  )

  return (
    <section ref={ref} aria-live="polite" className="flex min-w-0 flex-[999_1_520px] flex-col overflow-hidden rounded-2xl border border-line bg-white">
      <div data-band className="h-2.5" style={{ background: band }} />
      <div className="flex flex-col gap-4 px-7 pb-7 pt-6">
        <div data-in className="flex flex-wrap items-center gap-2">
          {s.lines.map((l) => (
            <LineBadge key={l} id={l} size={30} />
          ))}
          <span className="ml-1 font-mono text-[13px] uppercase tracking-[.06em] text-muted">
            {s.kind} · {s.where}
          </span>
        </div>
        <div className="flex flex-col gap-1">
          <h2 data-in className="m-0 text-[34px] font-black tracking-[-0.02em]">{s.name}</h2>
          <p data-in className="m-0 text-[18px] text-ink-70">{s.role}</p>
        </div>
        <div data-in className="flex flex-wrap gap-8 border-y border-subtle py-3">
          <div>
            <div className="text-[12px] text-muted">Service</div>
            <div className="mt-1 font-mono text-[15px]">{s.dates}</div>
          </div>
          <div>
            <div className="text-[12px] text-muted">Ride time</div>
            <div className="mt-1 font-mono text-[15px]">{s.ride}</div>
          </div>
        </div>
        {s.notes.map((n) => (
          <p data-in key={n} className="m-0 text-[16px] leading-relaxed text-ink-80">
            {n}
          </p>
        ))}
      </div>
    </section>
  )
}
