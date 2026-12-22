import { useRef, useState } from 'react'
import { gsap, useGSAP } from '../lib/gsap'
import { POSTER, posterLayout, sim, TUNNEL_END } from '../three/sim'
import { PosterContent } from './Poster'

type Props = {
  touch: boolean
  /** The station is gone: switch the model's lights on. */
  onReveal: () => void
  /** The dot is above the first stop: hand over to the 3D drop. */
  onHandoff: () => void
  onSkip: () => void
  /** The light has faded and the ride has begun: the station can go. */
  onDone: () => void
}

/** The train pulls in this long after you arrive. */
const TRAIN_AT = 2

/**
 * Directs the opening station (drawn in 3D by StationScene). The tunnel and poster are there
 * from the start; a few seconds in, a train pulls in. The poster's printed page is real HTML,
 * pinned over the lightbox. Start the ride: you step aboard, the train picks up speed into a
 * dark tunnel toward a light, and out of that light you arrive at the first stop.
 */
export function Prologue({ onHandoff, onDone, onSkip }: Props) {
  const root = useRef<HTMLDivElement>(null)
  const [portrait] = useState(() => window.matchMedia('(orientation: portrait) and (max-width: 767px)').matches)
  const [layout] = useState(() => posterLayout(portrait))
  const p = POSTER[layout]
  const goRef = useRef<() => void>(() => {})

  useGSAP(
    (_, contextSafe) => {
      const q = <T extends Element>(s: string) => root.current!.querySelector<T>(s)!
      const black = q<HTMLElement>('[data-black]')
      const flash = q<HTMLElement>('[data-flash]')
      const page = q<HTMLElement>('[data-page]')
      let gone = false
      // Hand-offs run outside this component's GSAP context. Otherwise the city's animations they
      // start get recorded here, and reverted (camera stuck, lights off) when this unmounts.
      const outside = (fn: () => void) => () => queueMicrotask(fn)
      let handed = false
      const handoff = outside(() => {
        handed = true
        onHandoff()
      })
      const done = outside(onDone)
      const skip = outside(onSkip)
      let ride: gsap.core.Timeline | null = null

      // Keep the printed page sitting exactly on the lightbox's face.
      const pin = () => {
        const r = sim.posterRect
        if (!r.visible || r.w < 1) {
          page.style.visibility = 'hidden'
          return
        }
        page.style.visibility = 'visible'
        const k = r.w / p.px[0]
        page.style.transform = `translate(${r.x}px, ${r.y}px) scale(${k})`
        // Cut the page away wherever the train stands in front of it.
        const t = sim.trainRect
        const [W, H] = p.px
        // Clamped to the page: far-off coordinates (the train's tail is way off screen) make the
        // browser's clip imprecise, leaving a faint ghost of the page over the train.
        const cx = (v: number) => Math.min(W + 2, Math.max(-2, v))
        const cy = (v: number) => Math.min(H + 2, Math.max(-2, v))
        const lx0 = cx((t.x0 - r.x) / k), lx1 = cx((t.x1 - r.x) / k)
        const ly0 = cy((t.y0 - r.y) / k), ly1 = cy((t.y1 - r.y) / k)
        page.style.clipPath =
          t.on && lx1 > 0 && lx0 < W && ly1 > 0 && ly0 < H
            ? `path(evenodd, 'M-1 -1H${W + 1}V${H + 1}H-1Z M${lx0.toFixed(1)} ${ly0.toFixed(1)}H${lx1.toFixed(1)}V${ly1.toFixed(1)}H${lx0.toFixed(1)}Z')`
            : 'none'
      }
      gsap.ticker.add(pin)

      const intro = gsap.timeline()
      intro.to(black, { autoAlpha: 0, duration: 0.8, ease: 'power1.out' }, 0.1)
        .to(sim, { trainX: p.trainStop, duration: 3.6, ease: 'power3.out' }, TRAIN_AT)
        // Doors slide open once it has stopped.
        .to(sim, { doors: 1, duration: 0.9, ease: 'power2.inOut' }, TRAIN_AT + 3.9)

      const go = contextSafe!(() => {
        if (gone) return
        gone = true
        gsap.killTweensOf(sim, 'trainX,doors')
        const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
        if (reduce) {
          handoff()
          done()
          return
        }
        ride = gsap.timeline()
          // Step aboard: the poster's page fades, the headlight comes on, the camera moves behind the cab.
          .to(page, { autoAlpha: 0, duration: 0.4 }, 0)
          .to(sim, { headlight: 1, duration: 0.5 }, 0.1)
          .to(sim, { rideCam: 1, duration: 1, ease: 'power2.inOut' }, 0)
          // Doors close (the lamps blink), then the train picks up speed into the dark, toward the light.
          .to(sim, { doors: 0, duration: sim.doors > 0 ? 0.55 : 0, ease: 'power2.inOut' }, 0)
          .to(sim, { trainX: TUNNEL_END - 14, duration: 3.2, ease: 'power2.in' }, 0.5)
          .to(sim, { stationLights: 0.25, duration: 1.2 }, 1.4)
          // The light at the end swells to fill the view; out of it, the train rolls out of the
          // portal into the city, the light fading like eyes adjusting.
          .to(flash, { autoAlpha: 1, duration: 0.45, ease: 'power2.in' }, 3.05)
          .add(handoff, 3.5)
          .to(flash, { autoAlpha: 0, duration: 1.3, ease: 'power1.out' }, 3.55)
          .add(done)
      })
      goRef.current = go

      // → starts the ride (or, mid-ride, jumps to the end of it). ← skips the station entirely.
      const key = contextSafe!((e: KeyboardEvent) => {
        // Once in the city, keys belong to the ride (even while the light is still fading).
        if (handed || e.metaKey || e.ctrlKey || e.altKey) return
        if (e.key === 'ArrowRight') {
          e.preventDefault()
          e.stopImmediatePropagation()
          if (!gone) go()
          else ride?.progress(1)
        } else if (e.key === 'ArrowLeft' && !gone) {
          e.preventDefault()
          e.stopImmediatePropagation()
          gone = true
          skip()
          done()
        }
      })
      window.addEventListener('keydown', key, true)
      return () => {
        window.removeEventListener('keydown', key, true)
        gsap.ticker.remove(pin)
      }
    },
    { scope: root },
  )

  return (
    <div ref={root} className="pointer-events-none fixed inset-0 z-20">
      {/* The printed page, pinned over the lightbox. */}
      <div
        data-page
        className="pointer-events-auto invisible absolute left-0 top-0 origin-top-left"
        style={{ width: p.px[0], height: p.px[1] }}
      >
        <PosterContent layout={layout} onStart={() => goRef.current()} />
      </div>
      <div data-black className="absolute inset-0 bg-[#08090b]" />
      {/* The light at the end of the tunnel, filling the view. */}
      <div data-flash className="invisible absolute inset-0 opacity-0" style={{ background: 'radial-gradient(circle at 50% 50%, #fffaf0, #ffe7bd 60%, #f6d79a)' }} />
    </div>
  )
}
