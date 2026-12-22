import { IconArrowRight } from '@tabler/icons-react'
import type { PosterLayout } from '../three/sim'

/** What's printed on the poster. Real HTML, so it stays crisp and the button works. */
export function PosterContent({ layout, onStart }: { layout: PosterLayout; onStart: (el: HTMLElement) => void }) {
  /** Sized per layout so the type reads at the size the poster ends up on screen. */
  const t = {
    land: { kicker: 'text-[14px]', h2: 'text-[58px]', body: 'text-[22px]', col: 'gap-4 py-10 pl-4 pr-12', grid: 'grid-cols-[42%_58%]', button: 'h-14 pl-7 pr-6 text-[18px]' },
    port: { kicker: 'text-[14px]', h2: 'text-[42px]', body: 'text-[20px]', col: 'gap-3 px-8 pb-8', grid: 'grid-rows-[42%_58%]', button: 'h-14 pl-7 pr-6 text-[18px]' },
    short: { kicker: 'text-[11px]', h2: 'text-[42px]', body: 'text-[18px]', col: 'gap-2.5 py-6 pl-3 pr-8', grid: 'grid-cols-[38%_62%]', button: 'h-11 pl-6 pr-5 text-[15px]' },
  }[layout]
  const kicker = `font-mono ${t.kicker} uppercase tracking-[0.2em] text-charcoal/70`
  return (
    <div className={`relative grid size-full overflow-hidden bg-lavender font-serif text-charcoal ${t.grid}`}>
      <div aria-hidden className="pointer-events-none absolute inset-0" style={{ background: 'radial-gradient(ellipse 70% 80% at 55% 45%, rgb(255 255 255 / 0.55), transparent 75%)' }} />
      <div data-poster-in className="relative">
        <img
          src="/celine.webp"
          alt="Illustrated portrait of Celine, smiling, in a purple blazer"
          className="absolute inset-0 size-full object-cover object-[50%_18%] mix-blend-multiply"
        />
      </div>
      <div className={`relative flex flex-col justify-center ${t.col}`}>
        <span data-poster-in className={kicker}>
          Now boarding · Platform 1
        </span>
        <h2 data-poster-in className={`m-0 font-semibold leading-[1.1] tracking-tight ${t.h2}`}>
          Hi! I'm Celine.
        </h2>
        <p data-poster-in className={`m-0 leading-[1.5] text-charcoal/85 ${t.body}`}>
          I'm in a perpetual pursuit of finding art in everything I do. From being a{' '}
          <em className="font-semibold" style={{ color: '#6D5ACF' }}>content writer</em>, to building systems as a{' '}
          <em className="font-semibold" style={{ color: '#CF5A90' }}>developer</em>, to{' '}
          <em className="font-semibold" style={{ color: '#3B8F7A' }}>designing interfaces</em> that make people feel good
          <sup aria-hidden className="ml-[-1px] text-[0.8em] leading-none" style={{ color: '#C4960E' }}>✻</sup>.
        </p>
        <p data-poster-in className={`m-0 font-semibold italic ${t.body}`}>
          Here's a peek into my journey… :)
        </p>
        <button
          data-poster-in
          data-start
          type="button"
          onClick={(e) => onStart(e.currentTarget)}
          className={`mt-1 inline-flex ${t.button} cursor-pointer items-center gap-2 self-start rounded-full bg-charcoal font-sans font-bold text-white shadow-[0_8px_20px_-8px_rgb(28_28_28/0.6)] outline-none focus-visible:ring-4 focus-visible:ring-[#6D5ACF]/40`}
        >
          Start the ride
          <IconArrowRight size={18} stroke={2.5} aria-hidden />
        </button>
      </div>
      {/* Glass reflection */}
      <div aria-hidden className="pointer-events-none absolute inset-0" style={{ background: 'linear-gradient(115deg, transparent 30%, rgb(255 255 255 / 0.2) 42%, rgb(255 255 255 / 0.04) 50%, transparent 58%)' }} />
    </div>
  )
}
