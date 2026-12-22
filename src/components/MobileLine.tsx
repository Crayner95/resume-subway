import { useRef } from 'react'
import { LINES, STATION_BY_ID, type LineId } from '../data/journey'
import { gsap, MOTION_OK, useGSAP } from '../lib/gsap'

/** Column x (px) for each line in the vertical map. */
const COL: Record<LineId, number> = { E: 20, C: 46, D: 72 }

/** Per line: [above the dot, below the dot] — s solid, d dashed, - none. */
type Segs = Record<LineId, string>

type Row =
  | { kind: 'station'; id: string; segs: Segs }
  | { kind: 'note'; text: string; tone: 'brand' | 'muted'; dot?: LineId; segs: Segs }

/** Newest at the top: scrolling down goes back in time. */
const ROWS: Row[] = [
  { kind: 'note', text: 'NEXT STOP: YOUR TEAM?', tone: 'brand', dot: 'D', segs: { E: '--', C: '--', D: '-d' } },
  { kind: 'station', id: 'knock', segs: { E: 'dd', C: '--', D: 'ds' } },
  { kind: 'station', id: 'cyber', segs: { E: 'dd', C: '--', D: 'ss' } },
  { kind: 'station', id: 'gis', segs: { E: 'dd', C: '--', D: 'ss' } },
  { kind: 'station', id: 'switch', segs: { E: 'dd', C: '-s', D: 'ss' } },
  { kind: 'station', id: 'google', segs: { E: 'ds', C: 'ss', D: 's-' } },
  { kind: 'station', id: 'moveo', segs: { E: 'ss', C: 'ss', D: '--' } },
  { kind: 'station', id: 'itc', segs: { E: 'ss', C: 's-', D: '--' } },
  { kind: 'station', id: 'marangoni', segs: { E: 'sd', C: '--', D: '--' } },
  { kind: 'note', text: 'MIND THE GAP · 2017–19', tone: 'muted', segs: { E: 'dd', C: '--', D: '--' } },
  { kind: 'station', id: 'reichman', segs: { E: 'd-', C: '--', D: '--' } },
]

function paint(l: LineId, t: string) {
  const c = LINES[l].color
  if (t === 's') return c
  if (t === 'd') return `repeating-linear-gradient(${c} 0 5px, transparent 5px 12px)`
  return 'transparent'
}

function Tracks({ segs }: { segs: Segs }) {
  return (
    <>
      {(Object.keys(COL) as LineId[]).map((l) => (
        <span key={l}>
          <span data-track className="absolute top-0 h-[30px] w-2" style={{ left: COL[l] - 4, background: paint(l, segs[l][0]) }} />
          <span data-track className="absolute bottom-0 top-[30px] w-2" style={{ left: COL[l] - 4, background: paint(l, segs[l][1]) }} />
        </span>
      ))}
    </>
  )
}

export function MobileLine({ ready, selected, onSelect }: { ready: boolean; selected: string | null; onSelect: (id: string | null) => void }) {
  const ref = useRef<HTMLDivElement>(null)

  // Draw each row's track as it scrolls into view.
  useGSAP(
    () => {
      if (!ready) return
      const mm = gsap.matchMedia()
      mm.add(MOTION_OK, () => {
        gsap.utils.toArray<HTMLElement>('[data-row]', ref.current).forEach((row) => {
          const tracks = row.querySelectorAll('[data-track]')
          const dot = row.querySelector('[data-dot]')
          const text = row.querySelector('[data-text]')
          gsap.set(tracks, { scaleY: 0, transformOrigin: 'top center' })
          gsap.set(dot, { scale: 0 })
          gsap.set(text, { autoAlpha: 0, x: -10 })
          gsap
            .timeline({ scrollTrigger: { trigger: row, start: 'top 88%', once: true } })
            .to(tracks, { scaleY: 1, duration: 0.45, ease: 'none' })
            .to(dot, { scale: 1, duration: 0.4, ease: 'back.out(3)' }, 0.12)
            .to(text, { autoAlpha: 1, x: 0, duration: 0.45, ease: 'power3.out' }, 0.15)
        })
      })
    },
    { scope: ref, dependencies: [ready] },
  )

  return (
    <div ref={ref} className="pt-2">
      {ROWS.map((row, i) =>
        row.kind === 'note' ? (
          <div key={i} data-row className="grid grid-cols-[100px_minmax(0,1fr)]">
            <div className="relative min-h-[60px]">
              <Tracks segs={row.segs} />
              {row.dot && (
                <span
                  data-dot
                  className="absolute top-[18px] box-border size-6 rounded-full border-[5px] border-dashed bg-white"
                  style={{ left: COL[row.dot] - 12, borderColor: LINES[row.dot].color }}
                />
              )}
            </div>
            <div data-text className={`py-5 pr-4 font-mono text-[12px] font-bold ${row.tone === 'brand' ? 'text-brand-strong' : 'text-muted'}`}>
              {row.text}
            </div>
          </div>
        ) : (
          <StationRow key={row.id} id={row.id} segs={row.segs} open={selected === row.id} onToggle={() => onSelect(selected === row.id ? null : row.id)} />
        ),
      )}
    </div>
  )
}

function StationRow({ id, segs, open, onToggle }: { id: string; segs: Segs; open: boolean; onToggle: () => void }) {
  const ref = useRef<HTMLDivElement>(null)
  const s = STATION_BY_ID[id]
  const inter = s.lines.length > 1
  const xs = s.lines.map((l) => COL[l])
  const minX = Math.min(...xs)
  const maxX = Math.max(...xs)
  const color = LINES[s.lines[0]].color

  // Open and close the details smoothly instead of jumping.
  useGSAP(
    () => {
      const el = ref.current?.querySelector('[data-details]')
      if (!el) return
      const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
      gsap.to(el, { height: open ? 'auto' : 0, autoAlpha: open ? 1 : 0, duration: reduce ? 0 : 0.45, ease: 'power3.inOut' })
    },
    { scope: ref, dependencies: [open] },
  )

  return (
    <div ref={ref} data-row className="grid grid-cols-[100px_minmax(0,1fr)]">
      <div className="relative min-h-[60px]">
        <Tracks segs={segs} />
        <span
          data-dot
          className="absolute top-[17px] box-border h-[26px] rounded-full border-[5px] transition-colors duration-300"
          style={{
            left: minX - 13,
            width: maxX - minX + 26,
            borderColor: inter ? '#1d223b' : color,
            background: open ? (inter ? '#f4c427' : color) : '#fff',
          }}
        />
      </div>
      <div data-text>
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={open}
          className="flex min-h-[60px] w-full cursor-pointer flex-col gap-0.5 border-0 bg-transparent py-3.5 pr-4 text-left font-sans text-ink focus-visible:outline-2 focus-visible:outline-brand-strong"
        >
          <span className="flex items-baseline justify-between gap-2">
            <span className={`text-[17px] font-bold transition-colors ${open ? 'text-brand-strong' : ''}`}>{s.name}</span>
            <span className="whitespace-nowrap font-mono text-[12px] text-muted">{s.short}</span>
          </span>
          <span className="text-[14px] text-ink-70">{s.role}</span>
        </button>
        <div data-details className="h-0 overflow-hidden opacity-0">
          <div className="mb-4 mr-4 flex flex-col gap-2 rounded-xl border border-line bg-white px-4 py-3.5">
            <div className="font-mono text-[12px] text-muted">
              {s.where} · {s.dates} · ride time {s.ride}
            </div>
            {s.notes.map((n) => (
              <p key={n} className="m-0 text-[15px] leading-relaxed text-ink-80">
                {n}
              </p>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
