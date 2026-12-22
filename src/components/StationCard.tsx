import { IconArrowUpRight, IconTrophy } from '@tabler/icons-react'
import { useRef, useState } from 'react'
import { LINES, STATION_BY_ID } from '../data/journey'
import { gsap, useGSAP } from '../lib/gsap'

/** Placeholder lines marked TODO: Celine to fill in what she studied and did in Guilin. */
const GAP_NOTES = [
  'Studied in Guilin, China, among the karst mountains of the Li River.',
  'TODO: what you studied there.',
  'TODO: what Guilin taught you.',
]

/** The story for the stop the train is standing at. Slides in on arrival, away on departure. */
export function StationCard({ id }: { id: string | null }) {
  const ref = useRef<HTMLElement>(null)
  // Keep showing the last stop while the card slides away.
  const [shown, setShown] = useState(id)
  if (id && id !== shown) setShown(id)
  const s = shown ? STATION_BY_ID[shown] : null

  useGSAP(
    () => {
      const el = ref.current!
      const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
      const mobile = window.matchMedia('(max-width: 767px)').matches
      if (!id) {
        gsap.to(el, { autoAlpha: 0, x: mobile ? 0 : -24, y: mobile ? 24 : 0, duration: reduce ? 0 : 0.35, ease: 'power2.in' })
        return
      }
      const tl = gsap.timeline({ delay: reduce ? 0 : 0.35 })
      tl.fromTo(el, { autoAlpha: 0, x: mobile ? 0 : -32, y: mobile ? 32 : 0 }, { autoAlpha: 1, x: 0, y: 0, duration: reduce ? 0 : 0.6, ease: 'power3.out' })
      if (!reduce) {
        tl.fromTo('[data-band]', { scaleX: 0 }, { scaleX: 1, transformOrigin: 'left center', duration: 0.6, ease: 'power3.inOut' }, 0.1)
          .fromTo('[data-in]', { autoAlpha: 0, y: 12 }, { autoAlpha: 1, y: 0, duration: 0.5, stagger: 0.06, ease: 'power3.out' }, 0.15)
      }
    },
    { scope: ref, dependencies: [id] },
  )

  const isTeam = shown === 'team'
  const isGap = shown === 'gap'
  const colors = s ? s.lines.map((l) => LINES[l].color) : isGap ? [LINES.E.color] : [LINES.D.color]
  // One stripe per line, side by side.
  const band = colors.length > 1
    ? `linear-gradient(90deg, ${colors.map((c, i) => `${c} ${(i / colors.length) * 100}% ${((i + 1) / colors.length) * 100}%`).join(', ')})`
    : colors[0]

  return (
    <aside
      ref={ref}
      aria-label="Station details"
      className="invisible fixed inset-x-3 bottom-[100px] z-10 max-h-[46dvh] overflow-y-auto rounded-2xl border border-[#2c2f36] bg-[#14161b]/88 text-[#e6e8ec] opacity-0 shadow-[0_30px_60px_-20px_rgb(0_0_0/0.7)] backdrop-blur-md md:inset-x-auto md:bottom-auto md:left-12 md:top-1/2 md:max-h-[80dvh] md:w-[380px] md:-translate-y-1/2 short:inset-y-0 short:left-0 short:max-h-none short:w-[340px] short:translate-y-0 short:rounded-none short:rounded-r-2xl short:border-y-0 short:border-l-0 short:pl-[env(safe-area-inset-left)]"
    >
      <div data-band className="h-2" style={{ background: band }} />
      <div className="flex flex-col gap-4 px-6 pb-6 pt-5 short:min-h-[calc(100%-8px)] short:justify-center short:gap-3 short:px-5 short:py-5">
        {s && (
          <>
            <div data-in className="flex items-center gap-2">
              {s.lines.map((l) => (
                <span
                  key={l}
                  className="inline-flex size-6 items-center justify-center rounded-full text-[12px] font-black"
                  style={{ background: LINES[l].badgeBg, color: LINES[l].badgeFg }}
                  aria-label={`${LINES[l].name} line`}
                >
                  {l}
                </span>
              ))}
              <span className="ml-1 font-mono text-[12px] uppercase tracking-[0.08em] text-[#b4b5be]">{s.kind}</span>
            </div>
            <div className="flex flex-col gap-1">
              <h2 data-in className="m-0 text-[28px] font-black leading-tight short:text-[22px] tracking-[-0.01em] text-white">
                {s.name}
              </h2>
              <p data-in className="m-0 text-[17px] text-[#cdd0d6] short:text-[15px]">
                {s.role}
              </p>
            </div>
            <dl data-in className="m-0 grid grid-cols-2 gap-4 border-y border-[#2c2f36] py-3 short:py-2">
              <div>
                <dt className="text-[12px] text-[#9aa0a8]">{s.where}</dt>
                <dd className="m-0 mt-1 font-mono text-[14px] text-white">{s.dates}</dd>
              </div>
              <div>
                <dt className="text-[12px] text-[#9aa0a8]">Ride time</dt>
                <dd className="m-0 mt-1 font-mono text-[14px] text-white">{s.ride}</dd>
              </div>
            </dl>
            <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
              {s.notes.map((n) => (
                <li data-in key={n} className="text-[15px] leading-relaxed text-[#dde0e6] short:text-[14px] short:leading-normal">
                  {n}
                </li>
              ))}
            </ul>
            {s.highlight && (
              <div data-in className="flex gap-3 rounded-xl border border-[#f4c427]/40 bg-[#f4c427]/[0.07] p-4">
                <IconTrophy size={22} stroke={2} aria-hidden className="shrink-0 text-[#f4c427]" />
                <div className="flex flex-col gap-1">
                  <span className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#f4c427]">{s.highlight.label}</span>
                  <span className="text-[17px] font-black text-white">{s.highlight.title}</span>
                  <p className="m-0 text-[14px] leading-relaxed text-[#cdd0d6]">{s.highlight.body}</p>
                  {s.highlight.link && (
                    <a
                      href={s.highlight.link.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-1 inline-flex items-center gap-1 self-start text-[14px] font-bold text-[#f4c427] underline decoration-[#f4c427]/40 underline-offset-4 hover:decoration-[#f4c427]"
                    >
                      {s.highlight.link.text}
                      <IconArrowUpRight size={16} stroke={2.5} aria-hidden />
                      <span className="sr-only">(opens in a new tab)</span>
                    </a>
                  )}
                </div>
              </div>
            )}
            {s.skills && (
              <div data-in className="flex flex-col gap-3 border-t border-[#2c2f36] pt-4">
                <span className="font-mono text-[12px] uppercase tracking-[0.08em] text-[#b4b5be]">Skills picked up</span>
                {s.skills.map((g) => (
                  <div key={g.group} className="flex flex-col gap-1.5">
                    <span className="text-[12px] text-[#9aa0a8]">{g.group}</span>
                    <ul className="m-0 flex list-none flex-wrap gap-1.5 p-0">
                      {g.items.map((it) => (
                        <li
                          key={it}
                          className="rounded-full border px-2.5 py-1 font-mono text-[12px] text-[#e6e8ec]"
                          style={{ borderColor: `${LINES.C.color}66`, background: `${LINES.C.color}1f` }}
                        >
                          {it}
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
        {isGap && (
          <>
            <span data-in className="font-mono text-[12px] uppercase tracking-[0.08em] text-[#f4c427]">
              Secret stop · not on the map
            </span>
            <div className="flex flex-col gap-1">
              <h2 data-in className="m-0 text-[28px] font-black leading-tight short:text-[22px] text-white">
                Mind the gap
              </h2>
              <p data-in className="m-0 text-[17px] text-[#cdd0d6] short:text-[15px]">
                Guilin, China
              </p>
            </div>
            <dl data-in className="m-0 grid grid-cols-2 gap-4 border-y border-[#2c2f36] py-3 short:py-2">
              <div>
                <dt className="text-[12px] text-[#9aa0a8]">Between Reichman and London</dt>
                <dd className="m-0 mt-1 font-mono text-[14px] text-white">2017 – 2019</dd>
              </div>
              <div>
                <dt className="text-[12px] text-[#9aa0a8]">Ride time</dt>
                <dd className="m-0 mt-1 font-mono text-[14px] text-white">2 yrs</dd>
              </div>
            </dl>
            <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
              {GAP_NOTES.map((n) => (
                <li data-in key={n} className="text-[15px] leading-relaxed text-[#dde0e6] short:text-[14px] short:leading-normal">
                  {n}
                </li>
              ))}
            </ul>
          </>
        )}
        {isTeam && (
          <>
            <span data-in className="font-mono text-[12px] uppercase tracking-[0.08em] text-[#b4b5be]">
              Next stop
            </span>
            <h2 data-in className="m-0 text-[28px] font-black leading-tight short:text-[22px] text-white">
              Your team?
            </h2>
            <p data-in className="m-0 text-[15px] leading-relaxed text-[#dde0e6] short:text-[14px] short:leading-normal">
              I'm looking for a product design role where business, code and design meet. Let's talk.
            </p>
            <a
              data-in
              href="mailto:celinerayner@gmail.com"
              className="inline-flex h-12 items-center justify-center rounded-full bg-white px-6 font-bold text-ink no-underline"
            >
              Get in touch
            </a>
          </>
        )}
      </div>
    </aside>
  )
}
