import { useRef } from 'react'
import { gsap, MOTION_OK, useGSAP } from '../lib/gsap'

const GLYPHS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'

/** Split-flap text: each letter shuffles through glyphs before it settles, left to right. */
export function FlapText({ text, ready = true, delay = 0, className = '' }: { text: string; ready?: boolean; delay?: number; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null)

  useGSAP(
    () => {
      if (!ready) return
      const mm = gsap.matchMedia()
      mm.add(MOTION_OK, () => {
        const cells = gsap.utils.toArray<HTMLSpanElement>('[data-ch]', ref.current)
        cells.forEach((cell, i) => {
          const final = cell.dataset.ch ?? ''
          if (final.trim() === '') return
          const flips = 6 + Math.floor(Math.random() * 6)
          const p = { n: 0 }
          let last = -1
          gsap.to(p, {
            n: flips,
            duration: flips * 0.06,
            delay: delay + i * 0.035,
            ease: 'none',
            onUpdate() {
              const step = Math.floor(p.n)
              if (step === last) return
              last = step
              cell.textContent = step >= flips ? final : GLYPHS[Math.floor(Math.random() * GLYPHS.length)]
            },
            onComplete() {
              cell.textContent = final
            },
          })
        })
        return () => cells.forEach((c) => (c.textContent = c.dataset.ch ?? ''))
      })
    },
    { scope: ref, dependencies: [text, ready], revertOnUpdate: true },
  )

  return (
    <span ref={ref} className={className}>
      <span className="sr-only">{text}</span>
      {[...text].map((c, i) => (
        <span key={i} data-ch={c} aria-hidden="true" className="inline-block whitespace-pre">
          {c}
        </span>
      ))}
    </span>
  )
}
