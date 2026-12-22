import { useEffect, useRef, useState } from 'react'
import { IconArrowLeft, IconArrowRight, IconChevronLeft, IconChevronRight, IconRotate } from '@tabler/icons-react'
import { GapPrompt } from './components/GapPrompt'
import { RotatePrompt } from './components/RotatePrompt'
import { Prologue } from './components/Prologue'
import { StationCard } from './components/StationCard'
import { createController, type Controller, type GapState } from './three/controller'
import { Scene } from './three/Scene'

function useMedia(query: string) {
  const [match, setMatch] = useState(() => window.matchMedia(query).matches)
  useEffect(() => {
    const mq = window.matchMedia(query)
    const on = () => setMatch(mq.matches)
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [query])
  return match
}

/**
 * Phones only ride in landscape. Held upright, they get a prompt to turn sideways, and the ride
 * doesn't start until they do. Turned upright mid-ride, the prompt covers it and the ride waits.
 */
export default function App() {
  const phoneUpright = useMedia('(orientation: portrait) and (max-width: 767px)')
  const [started, setStarted] = useState(!phoneUpright)
  // Once turned sideways the ride starts, and stays mounted from then on.
  if (!phoneUpright && !started) setStarted(true)
  return (
    <>
      {started && <Ride />}
      {phoneUpright && <RotatePrompt />}
    </>
  )
}

function Ride() {
  const portrait = useMedia('(orientation: portrait) and (max-width: 767px)')
  const touch = useMedia('(pointer: coarse)')
  const ctl = useRef<Controller | null>(null)
  const [ready, setReady] = useState(false)
  const [announce, setAnnounce] = useState('')
  const [station, setStation] = useState<string | null>(null)
  const [gap, setGap] = useState<GapState>('none')
  const [reduce] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  /** Bumped on restart so the prologue plays again from scratch. */
  const [run, setRun] = useState(0)
  /** The opening station stays up until its light has faded, not just until the ride is ready. */
  const [intro, setIntro] = useState(!reduce)
  /** Still on the platform or in the tunnel (the prologue overlay outlives this by the fade). */
  const [onPlatform, setOnPlatform] = useState(!reduce)

  useEffect(() => {
    const c = createController({ onAnnounce: setAnnounce, onStation: setStation, onGap: setGap, onReady: () => setReady(true), reduce })
    if (import.meta.env.DEV) Object.assign(window, { __ctl: c })
    ctl.current = c
    c.start()

    // → and ← ride the line (they also skip the intro). Over the gap: ↓ jumps in. In it: → climbs on to the next stop. R starts over.
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      if (e.key === 'ArrowRight') {
        e.preventDefault()
        c.next()
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault()
        c.back()
      } else if (e.key === 'ArrowDown') {
        e.preventDefault()
        c.hop()
      } else if (e.key === 'r' || e.key === 'R') {
        setReady(false)
        setRun((n) => n + 1)
        setIntro(!reduce)
        setOnPlatform(!reduce)
        c.restart()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      c.dispose()
    }
  }, [reduce])

  const next = () => {
    ctl.current?.next()
  }
  const restart = () => {
    setReady(false)
    setRun((n) => n + 1)
        setIntro(!reduce)
        setOnPlatform(!reduce)
    ctl.current?.restart()
  }

  return (
    <main className="fixed inset-0 select-none bg-[#0b0c0f]">
      <Scene portrait={portrait} mobile={touch} prologue={onPlatform} />

      <StationCard id={station} />

      {intro && (
        <Prologue
          key={run}
          touch={touch}
          onReveal={() => {}}
          onHandoff={() => {
            setOnPlatform(false)
            ctl.current?.arriveFromTunnel()
          }}
          onSkip={() => {
            setOnPlatform(false)
            ctl.current?.skipIntro()
          }}
          onDone={() => setIntro(false)}
        />
      )}

      <h1 className="sr-only">Celine Rayner, UX/UI designer: career as a subway ride</h1>
      <p aria-live="polite" className="sr-only">
        {announce}
      </p>

      {ready && (
        <GapPrompt
          state={gap}
          touch={touch}
          onJump={() => ctl.current?.hop()}
          onRideOn={() => ctl.current?.rideOn()}
        />
      )}

      {ready && !touch && (
        <aside
          aria-label="Keyboard controls"
          className="pointer-events-none fixed bottom-6 right-6 z-10 flex flex-col gap-3 rounded-2xl border border-white/15 bg-[#14161b]/45 p-4 text-[14px] text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.12),0_20px_40px_-16px_rgb(0_0_0/0.6)] backdrop-blur-xl backdrop-saturate-150"
        >
          <span className="font-mono text-[11px] uppercase tracking-[0.12em] text-[#cdd0d6]">Controls</span>
          <div className="flex items-center gap-3">
            <span className="flex gap-1.5">
              <kbd className="inline-flex h-8 min-w-8 items-center justify-center rounded-lg border border-white/25 bg-white/15 px-2 font-mono text-[14px] font-bold text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.25),0_2px_0_rgb(0_0_0/0.35)]" aria-label="Left arrow"><IconArrowLeft size={16} stroke={2.5} aria-hidden /></kbd>
              <kbd className="inline-flex h-8 min-w-8 items-center justify-center rounded-lg border border-white/25 bg-white/15 px-2 font-mono text-[14px] font-bold text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.25),0_2px_0_rgb(0_0_0/0.35)]" aria-label="Right arrow"><IconArrowRight size={16} stroke={2.5} aria-hidden /></kbd>
            </span>
            <span className="font-bold">Ride back / forward</span>
          </div>
          <div className="flex items-center gap-3">
            <span className="flex w-[70px]">
              <kbd className="inline-flex h-8 min-w-8 items-center justify-center rounded-lg border border-white/25 bg-white/15 px-2 font-mono text-[14px] font-bold text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.25),0_2px_0_rgb(0_0_0/0.35)]">R</kbd>
            </span>
            <span className="font-bold">Restart</span>
          </div>
        </aside>
      )}
      {ready && touch && (
        // Phones and tablets: restart, then back / forward chevrons. Dark glass, bottom right, clear of the card.
        <nav
          aria-label="Ride controls"
          className="fixed bottom-[max(16px,env(safe-area-inset-bottom))] right-[max(16px,env(safe-area-inset-right))] z-10 flex items-center gap-2"
        >
          <button type="button" onClick={restart} aria-label="Restart from the beginning" className="inline-flex size-12 items-center justify-center rounded-full border border-white/15 bg-[#14161b]/75 text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.1),0_10px_24px_-10px_rgb(0_0_0/0.7)] backdrop-blur-xl active:scale-95 active:bg-[#14161b] mr-2 text-[#cdd0d6]">
            <IconRotate size={20} stroke={2} aria-hidden />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              ctl.current?.back()
            }}
            aria-label="Ride back"
            className="inline-flex size-12 items-center justify-center rounded-full border border-white/15 bg-[#14161b]/75 text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.1),0_10px_24px_-10px_rgb(0_0_0/0.7)] backdrop-blur-xl active:scale-95 active:bg-[#14161b]"
          >
            <IconChevronLeft size={24} stroke={2.25} aria-hidden />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              next()
            }}
            aria-label="Ride forward"
            className="inline-flex size-12 items-center justify-center rounded-full border border-white/15 bg-[#14161b]/75 text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.1),0_10px_24px_-10px_rgb(0_0_0/0.7)] backdrop-blur-xl active:scale-95 active:bg-[#14161b]"
          >
            <IconChevronRight size={24} stroke={2.25} aria-hidden />
          </button>
        </nav>
      )}
    </main>
  )
}
