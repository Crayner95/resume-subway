import { IconAlertTriangle, IconArrowDown, IconArrowLeft, IconArrowRight } from '@tabler/icons-react'
import { useRef } from 'react'
import { gsap, useGSAP } from '../lib/gsap'
import type { GapState } from '../three/controller'

const GLASS =
  'border border-white/15 bg-[#14161b]/45 shadow-[inset_0_1px_0_rgb(255_255_255/0.12),0_24px_48px_-18px_rgb(0_0_0/0.7)] backdrop-blur-xl backdrop-saturate-150'
const KEY =
  'inline-flex size-7 items-center justify-center rounded-md border border-current/30 bg-current/10'
/** Platform-edge hazard stripes. */
const HAZARD = 'repeating-linear-gradient(-45deg, #f4c427 0 10px, #1d223b 10px 20px)'

type Props = {
  state: GapState
  touch: boolean
  onJump: () => void
  onRideOn: () => void
}

/** The question asked while the train hovers over the gap. */
export function GapPrompt({ state, touch, onJump, onRideOn }: Props) {
  const ref = useRef<HTMLDivElement>(null)

  useGSAP(
    () => {
      if (state === 'none' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
      gsap.fromTo(ref.current, { autoAlpha: 0, y: 24, scale: 0.96 }, { autoAlpha: 1, y: 0, scale: 1, duration: 0.5, ease: 'back.out(1.6)' })
    },
    { dependencies: [state] },
  )

  if (state === 'none') return null
  const place = `fixed left-1/2 z-10 -translate-x-1/2 ${touch ? 'bottom-[100px]' : 'bottom-8'}`

  // Inside the gap there's nothing to ask: → (the regular controls) rides on, up the ramp.
  if (state === 'inside') return null

  return (
    <div ref={ref} role="dialog" aria-label="Mind the gap" className={`${place} w-[min(92vw,400px)] overflow-hidden rounded-2xl text-white ${GLASS}`}>
      <div aria-hidden className="h-2" style={{ background: HAZARD }} />
      <div className="flex flex-col gap-4 p-5">
        <div className="flex items-start gap-3">
          <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl bg-[#f4c427]/15 text-[#f4c427] ring-1 ring-[#f4c427]/40">
            <IconAlertTriangle size={22} stroke={2} aria-hidden />
          </span>
          <div className="flex flex-col gap-0.5">
            <span className="font-mono text-[12px] font-bold uppercase tracking-[0.14em] text-[#f4c427]">Mind the gap</span>
            <p className="m-0 text-[17px] font-bold leading-snug">I got up to a thing or two 👀 Want to check it out?</p>
          </div>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={onJump}
            className="flex h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-[#f4c427] font-bold text-ink transition-transform hover:-translate-y-0.5 active:translate-y-0"
          >
            {touch ? <IconArrowDown size={18} stroke={2.5} aria-hidden /> : (
              <kbd className={`${KEY} text-ink`} aria-label="Down arrow">
                <IconArrowDown size={16} stroke={2.5} aria-hidden />
              </kbd>
            )}
            Jump in
          </button>
          <button
            type="button"
            onClick={onRideOn}
            className="flex h-12 flex-1 items-center justify-center gap-2 rounded-xl border border-white/20 bg-white/10 font-bold text-white transition-transform hover:-translate-y-0.5 hover:bg-white/15 active:translate-y-0"
          >
            Ride on
            {touch ? <IconArrowRight size={18} stroke={2.5} aria-hidden /> : (
              <span className="flex gap-1">
                <kbd className={KEY} aria-label="Left arrow">
                  <IconArrowLeft size={16} stroke={2.5} aria-hidden />
                </kbd>
                <kbd className={KEY} aria-label="Right arrow">
                  <IconArrowRight size={16} stroke={2.5} aria-hidden />
                </kbd>
              </span>
            )}
          </button>
        </div>
      </div>
    </div>
  )
}
