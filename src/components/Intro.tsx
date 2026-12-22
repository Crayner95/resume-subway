import { useRef } from 'react'
import { LINES } from '../data/journey'
import { gsap, useGSAP } from '../lib/gsap'

type Props = {
  /** The page starts showing: start the page's own entrances. */
  onReveal: () => void
  /** The intro is gone: unmount it. */
  onDone: () => void
}

const INK = '#1d223b'
const DROPLETS = [
  { color: LINES.E.color, angle: -150, dist: 70, size: 12 },
  { color: LINES.C.color, angle: -105, dist: 85, size: 10 },
  { color: LINES.D.color, angle: -60, dist: 78, size: 13 },
  { color: LINES.E.color, angle: -20, dist: 60, size: 9 },
  { color: LINES.C.color, angle: -170, dist: 52, size: 8 },
  { color: LINES.D.color, angle: -128, dist: 40, size: 9 },
]

/**
 * One pixel blinks, becomes a drop, falls, splashes in the three line colours,
 * then swells to fill the screen and shrinks back into the header.
 */
export function Intro({ onReveal, onDone }: Props) {
  const root = useRef<HTMLDivElement>(null)

  useGSAP(
    () => {
      const html = document.documentElement
      window.scrollTo(0, 0)
      html.style.overflow = 'hidden'
      const finish = () => {
        html.style.overflow = ''
        onDone()
      }

      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        onReveal()
        finish()
        return
      }

      const q = gsap.utils.selector(root)
      const stage = q('[data-stage]')
      const drop = q('[data-drop]')
      const droplets = q('[data-droplet]')
      const ripples = q('[data-ripple]')

      const cover = () => (Math.hypot(window.innerWidth, window.innerHeight) / 26) * 1.15
      const headerH = () => document.querySelector('header')?.getBoundingClientRect().height ?? 160

      gsap.set(drop, { width: 6, height: 6, borderRadius: 0, backgroundColor: INK })
      gsap.set(droplets, { scale: 0 })
      gsap.set(ripples, { scale: 0, autoAlpha: 0 })

      const tl = gsap.timeline({ delay: 0.35, onComplete: finish })

      // 1 · the lonely pixel blinks like a cursor
      tl.to(drop, { autoAlpha: 0, duration: 0.01, repeat: 3, yoyo: true, repeatDelay: 0.22 })
        .to({}, { duration: 0.2 })

      // 2 · it lifts and becomes liquid
        .set(stage, { filter: 'url(#goo)' })
        .to(drop, { width: 26, height: 26, borderRadius: '50%', backgroundColor: LINES.D.color, y: -150, duration: 0.42, ease: 'power2.out' })

      // 3 · falls, stretching
        .to(drop, { y: 0, scaleY: 1.45, scaleX: 0.72, duration: 0.36, ease: 'power2.in' })

      // 4 · impact: squash, ripples, splash in line colours
        .addLabel('hit')
        .to(drop, { scaleX: 1.7, scaleY: 0.45, duration: 0.09, ease: 'power1.out' }, 'hit')
        .to(drop, { scaleX: 1, scaleY: 1, duration: 0.7, ease: 'elastic.out(1, 0.35)' }, 'hit+=0.09')
        .to(ripples, { scale: (i) => 7 + i * 4, autoAlpha: 0, duration: 1.1, ease: 'power2.out', stagger: 0.12, startAt: { autoAlpha: 0.6 } }, 'hit')

      DROPLETS.forEach((d, i) => {
        const rad = (d.angle * Math.PI) / 180
        const el = droplets[i]
        tl.to(el, { scale: 1, x: Math.cos(rad) * d.dist, y: Math.sin(rad) * d.dist, duration: 0.38, ease: 'power2.out' }, 'hit')
          .to(el, { y: 8, x: Math.cos(rad) * d.dist * 0.35, duration: 0.42, ease: 'power2.in' }, 'hit+=0.38')
          .to(el, { x: 0, y: 0, scale: 0.4, duration: 0.3, ease: 'power2.inOut' }, 'hit+=0.8')
      })

      // 5 · it swells until it fills the screen (goo off: too heavy at full size)
      tl.addLabel('grow', 'hit+=1.05')
        .set(stage, { filter: 'none' }, 'grow')
        .set(droplets, { autoAlpha: 0 }, 'grow')
        .to(drop, { backgroundColor: INK, scale: 1.25, duration: 0.25, ease: 'power2.out' }, 'grow')
        .to(drop, { scale: cover, duration: 0.75, ease: 'expo.in' }, 'grow+=0.2')

      // 6 · the ink settles into the header and the page appears below it
        .set(root.current, { backgroundColor: INK })
        .set(drop, { autoAlpha: 0 })
        .add(onReveal)
        .to(root.current, {
          clipPath: () => `inset(0px 0px ${window.innerHeight - headerH()}px 0px)`,
          duration: 0.8,
          ease: 'expo.inOut',
        })

      // Click or press a key to skip.
      const skip = () => tl.progress(1)
      root.current?.addEventListener('click', skip)
      window.addEventListener('keydown', skip, { once: true })
      return () => {
        root.current?.removeEventListener('click', skip)
        window.removeEventListener('keydown', skip)
        html.style.overflow = ''
      }
    },
    { scope: root },
  )

  return (
    <div
      ref={root}
      className="fixed inset-0 z-50 cursor-pointer overflow-hidden bg-canvas"
      style={{ clipPath: 'inset(0px 0px 0px 0px)' }}
      aria-hidden="true"
    >
      <svg width="0" height="0" className="absolute">
        <filter id="goo">
          <feGaussianBlur in="SourceGraphic" stdDeviation="5" result="blur" />
          <feColorMatrix in="blur" mode="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 22 -10" result="goo" />
          <feComposite in="SourceGraphic" in2="goo" operator="atop" />
        </filter>
      </svg>

      {[0, 1, 2].map((i) => (
        <span key={i} data-ripple className="absolute inset-0 m-auto size-[26px] rounded-full border-2" style={{ borderColor: i === 1 ? LINES.D.color : INK }} />
      ))}

      <div data-stage className="absolute inset-0">
        {DROPLETS.map((d, i) => (
          <span key={i} data-droplet className="absolute inset-0 m-auto rounded-full" style={{ width: d.size, height: d.size, background: d.color }} />
        ))}
        <span data-drop className="absolute inset-0 m-auto block" />
      </div>
    </div>
  )
}
