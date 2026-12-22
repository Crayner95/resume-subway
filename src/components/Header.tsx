import { useRef } from 'react'
import { gsap, MOTION_OK, SplitText, useGSAP } from '../lib/gsap'

export function Header({ ready }: { ready: boolean }) {
  const ref = useRef<HTMLElement>(null)

  useGSAP(
    () => {
      if (!ready) return
      const mm = gsap.matchMedia()
      mm.add(MOTION_OK, () => {
        const split = SplitText.create('[data-split]', { type: 'chars', mask: 'chars' })
        const tl = gsap.timeline({ delay: 0.7, defaults: { ease: 'power3.out' } })
        tl.from('[data-kicker]', { autoAlpha: 0, y: 8, duration: 0.4 })
          .from(split.chars, { yPercent: 110, duration: 0.7, stagger: 0.025 }, '-=0.2')
          .from('[data-rise]', { autoAlpha: 0, y: 12, duration: 0.5, stagger: 0.08 }, '-=0.4')
        return () => split.revert()
      })
    },
    { scope: ref, dependencies: [ready] },
  )

  return (
    <header ref={ref} className="bg-ink text-white">
      <div className="mx-auto flex max-w-[1280px] flex-wrap items-end justify-between gap-6 px-5 py-7 md:px-10 md:py-9">
        <div className="flex flex-col gap-2">
          <p data-kicker className="font-mono text-[12px] uppercase tracking-[.08em] text-[#cdced3] md:text-[13px]">
            You are here · Tel Aviv
          </p>
          <h1 data-split className="m-0 text-[40px] font-black leading-none tracking-[-0.03em] md:text-[56px]">
            Celine Rayner
          </h1>
          <p data-rise className="m-0 max-w-[560px] text-[16px] leading-snug text-[#e6e6e9] md:text-[18px]">
            UX/UI designer. Took the Education line, changed at Code, now riding Design.
          </p>
        </div>
        <div data-rise className="hidden flex-wrap gap-3 md:flex">
          <a href="mailto:celinerayner@gmail.com" className="inline-flex h-12 items-center rounded-full bg-white px-6 font-bold text-ink no-underline transition-transform hover:-translate-y-0.5">
            Get in touch
          </a>
          <a href="#" className="inline-flex h-12 items-center rounded-full border border-muted px-6 font-bold text-white no-underline transition-colors hover:bg-white/10">
            Express route (PDF)
          </a>
        </div>
      </div>
    </header>
  )
}
