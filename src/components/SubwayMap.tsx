import { useRef } from 'react'
import { HOME_STATION, INTRO_ROUTE, LINES, NODES, STATIONS, type Pt, type Station } from '../data/journey'
import { gsap, MOTION_OK, useGSAP } from '../lib/gsap'
import { dist, polyline, shortestRoute } from '../lib/route'

type Props = {
  ready: boolean
  selected: string
  onSelect: (id: string) => void
}

type TrainState = {
  x: number
  y: number
  angle: number
  target: number
  /** Node the train is standing at, or null while moving. */
  node: string | null
  /** Track segment the train is on while moving. */
  seg: [string, string] | null
}

/** Trains look the same both ways round, so keep the angle within ±90° and never spin them. */
function axisAngle(a: number, prev: number) {
  if (a > 90) a -= 180
  if (a <= -90) a += 180
  while (a - prev > 90) a -= 180
  while (a - prev < -90) a += 180
  return a
}

export function SubwayMap({ ready, selected, onSelect }: Props) {
  const root = useRef<SVGSVGElement>(null)
  const trainEl = useRef<SVGGElement>(null)
  const rideTween = useRef<gsap.core.Tween | null>(null)
  const tookOver = useRef(false)
  const start = NODES[INTRO_ROUTE[0]]
  const st = useRef<TrainState>({ x: start[0], y: start[1], angle: 0, target: 0, node: INTRO_ROUTE[0], seg: null })

  /** Ride the train along a list of nodes, optionally starting from a point between two nodes. */
  function ride(ids: string[], from?: Pt, fromSeg?: [string, string], duration?: number) {
    const t = st.current
    const pts: Pt[] = [...(from ? [from] : []), ...ids.map((id) => NODES[id])]
    const labels: (string | null)[] = [...(from ? [null] : []), ...ids]
    const line = polyline(pts)
    const last = ids[ids.length - 1]
    rideTween.current?.kill()
    if (line.total < 1) {
      Object.assign(t, { node: last, seg: null })
      return
    }
    const p = { d: 0 }
    rideTween.current = gsap.to(p, {
      d: line.total,
      duration: duration ?? gsap.utils.clamp(0.7, 2.6, line.total / 380),
      ease: 'power2.inOut',
      onUpdate() {
        const at = line.at(p.d)
        t.x = at.x
        t.y = at.y
        t.target = axisAngle(at.angle, t.target)
        const a = labels[at.seg - 1]
        const b = labels[at.seg]
        t.node = null
        t.seg = a === null ? fromSeg! : [a!, b!]
      },
      onComplete() {
        Object.assign(t, { node: last, seg: null })
      },
    })
  }

  useGSAP(
    () => {
      if (!ready) return
      // Render loop: position comes from the ride tween, rotation eases toward it so corners feel like real track.
      const render = () => {
        const t = st.current
        t.angle += (t.target - t.angle) * 0.18
        trainEl.current?.setAttribute('transform', `translate(${t.x} ${t.y}) rotate(${t.angle})`)
      }
      gsap.ticker.add(render)

      const mm = gsap.matchMedia()

      mm.add(MOTION_OK, () => {
        const q = gsap.utils.selector(root)
        // Park everything first: from() alone is not reliable for this.
        gsap.set(q('[data-draw]'), { drawSVG: '0%' })
        gsap.set(q('[data-fade]'), { autoAlpha: 0 })
        gsap.set(q('[data-dot]'), { scale: 0, transformOrigin: '50% 50%' })
        gsap.set(q('[data-label]'), { autoAlpha: 0, y: 6 })
        gsap.set(trainEl.current, { autoAlpha: 0 })

        const pop = (id: string) => [q(`[data-station="${id}"] [data-dot]`), q(`[data-station="${id}"] [data-label]`)] as const
        const tl = gsap.timeline({ delay: 0.15, defaults: { ease: 'power1.inOut' } })

        tl.to(q('[data-draw="e1"]'), { drawSVG: '100%', duration: 0.45 }, 'e1')
        tl.to(q('[data-fade="gap"]'), { autoAlpha: 1, duration: 0.3 }, 'e1+=0.4')
        tl.to(q('[data-draw="e2"]'), { drawSVG: '100%', duration: 1.0 }, 'e2')
        tl.to(q('[data-draw="c"]'), { drawSVG: '100%', duration: 0.7 }, 'c')
        tl.to(q('[data-draw="d"]'), { drawSVG: '100%', duration: 0.9 }, 'd')
        tl.to(q('[data-draw="branch"]'), { drawSVG: '100%', duration: 0.4 }, 'branch')
        tl.to(q('[data-fade="future"]'), { autoAlpha: 1, duration: 0.5, stagger: 0.1 }, 'branch+=0.2')

        const popAt: [string, string][] = [
          ['reichman', 'e1+=0.2'], ['marangoni', 'e2+=0.06'], ['itc', 'e2+=0.4'], ['google', 'e2+=0.95'],
          ['moveo', 'c+=0.45'], ['switch', 'd+=0.18'], ['gis', 'd+=0.6'], ['cyber', 'd+=0.85'], ['knock', 'branch+=0.35'],
        ]
        for (const [id, at] of popAt) {
          const [dot, label] = pop(id)
          tl.to(dot, { scale: 1, duration: 0.45, ease: 'back.out(3)' }, at)
          tl.to(label, { autoAlpha: 1, y: 0, duration: 0.4, ease: 'power2.out' }, `${at}+=0.05`)
        }

        tl.to(trainEl.current, { autoAlpha: 1, duration: 0.3 }, '+=0.1')
        tl.add(() => {
          if (!tookOver.current) ride(INTRO_ROUTE, undefined, undefined, 3.8)
        })
      })

      mm.add('(prefers-reduced-motion: reduce)', () => {
        const home = NODES[HOME_STATION]
        Object.assign(st.current, { x: home[0], y: home[1], node: HOME_STATION, seg: null })
      })

      return () => {
        gsap.ticker.remove(render)
        rideTween.current?.kill()
      }
    },
    { scope: root, dependencies: [ready] },
  )

  const rideTo = (target: string) => {
    const t = st.current
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const n = NODES[target]
      Object.assign(t, { x: n[0], y: n[1], node: target, seg: null })
      return
    }
    if (t.node) {
      ride(shortestRoute(t.node, target).ids)
    } else if (t.seg) {
      // Mid-ride: carry on from where the train actually is, whichever way round is shorter.
      const [a, b] = t.seg
      const here: Pt = [t.x, t.y]
      const ra = shortestRoute(a, target)
      const rb = shortestRoute(b, target)
      const viaA = dist(here, NODES[a]) + ra.length <= dist(here, NODES[b]) + rb.length
      ride((viaA ? ra : rb).ids, here, t.seg)
    }
  }

  const choose = (id: string) => {
    tookOver.current = true
    onSelect(id)
    rideTo(id)
  }

  // "You are here" pulse follows the selection.
  useGSAP(
    () => {
      const mm = gsap.matchMedia()
      mm.add(MOTION_OK, () => {
        gsap.fromTo('[data-pulse]', { attr: { r: 14 }, autoAlpha: 0.55 }, { attr: { r: 34 }, autoAlpha: 0, duration: 1.6, ease: 'power2.out', repeat: -1 })
      })
    },
    { scope: root, dependencies: [selected], revertOnUpdate: true },
  )

  const sel = NODES[selected]

  return (
    <svg ref={root} viewBox="0 0 1240 500" className="block w-full h-auto select-none" role="group" aria-label="Career map">
      <g fill="none" strokeWidth={10} strokeLinecap="round" strokeLinejoin="round">
        <path data-draw="e1" d="M60 420 H200" stroke={LINES.E.color} />
        <path data-fade="gap" d="M200 420 H290" stroke={LINES.E.color} strokeDasharray="2 16" />
        <path data-draw="e2" d="M290 420 H800" stroke={LINES.E.color} />
        <path data-fade="future" d="M800 420 H1140" stroke={LINES.E.color} strokeDasharray="2 16" />
        <path data-draw="c" d="M520 420 L640 300 H800" stroke={LINES.C.color} />
        <path data-draw="d" d="M800 420 V220 L880 140 H1080" stroke={LINES.D.color} />
        <path data-draw="branch" d="M980 140 L1040 200 H1080" stroke={LINES.D.color} />
        <path data-fade="future" d="M1080 140 L1180 170 M1080 200 L1180 170" stroke={LINES.D.color} strokeDasharray="2 16" />
      </g>

      <g data-fade="future">
        <rect x="1140" y="410" width="28" height="20" rx="4" fill="#fff" stroke={LINES.E.color} strokeWidth={4} />
        <text x="1154" y="458" textAnchor="middle" className="fill-ink-70 font-sans text-[13px] font-bold">Always learning</text>
        <circle cx="1180" cy="170" r="16" fill="#fff" stroke={LINES.D.color} strokeWidth={4} strokeDasharray="5 5" />
        <text x="1180" y="118" textAnchor="middle" className="fill-brand-strong font-sans text-[14px] font-black">Your team?</text>
        <text x="1180" y="134" textAnchor="middle" className="fill-muted font-mono text-[11px]">next stop</text>
      </g>
      <text data-fade="gap" x="245" y="398" textAnchor="middle" className="fill-muted font-mono text-[12px] font-bold">MIND THE GAP · 2017–19</text>

      <circle data-pulse cx={sel[0]} cy={sel[1]} r="14" fill="none" stroke="#1d223b" strokeWidth={2} pointerEvents="none" />

      {STATIONS.map((s) => (
        <StationMark key={s.id} station={s} active={s.id === selected} onChoose={choose} />
      ))}

      <g ref={trainEl} transform={`translate(${start[0]} ${start[1]})`} pointerEvents="none" aria-hidden="true">
        <rect x="-19" y="-9" width="38" height="18" rx="9" fill="#3252ff" stroke="#1d223b" strokeWidth={2.5} />
        <rect x="-11" y="-3.5" width="6" height="7" rx="1" fill="#fff" />
        <rect x="-3" y="-3.5" width="6" height="7" rx="1" fill="#fff" />
        <rect x="5" y="-3.5" width="6" height="7" rx="1" fill="#fff" />
      </g>
    </svg>
  )
}

function StationMark({ station: s, active, onChoose }: { station: Station; active: boolean; onChoose: (id: string) => void }) {
  const [x, y] = NODES[s.id]
  const inter = s.lines.length > 1
  const color = LINES[s.lines[s.lines.length - 1]].color
  const r = inter ? 14 : 10
  const fill = active ? (inter ? '#f4c427' : color) : '#fff'
  const label =
    s.label === 'above'
      ? { x, y: y - 40, anchor: 'middle' as const }
      : s.label === 'right'
        ? { x: x + 28, y: y - 4, anchor: 'start' as const }
        : { x, y: y + 34, anchor: 'middle' as const }

  return (
    <g
      data-station={s.id}
      role="button"
      tabIndex={0}
      aria-label={`${s.name}, ${s.dates}`}
      aria-pressed={active}
      className="group cursor-pointer outline-none"
      onClick={() => onChoose(s.id)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          onChoose(s.id)
        }
      }}
    >
      <circle cx={x} cy={y} r={24} fill="transparent" />
      <circle cx={x} cy={y} r={r + 9} fill="none" stroke="#3252ff" strokeWidth={2} className="opacity-0 group-focus-visible:opacity-100" />
      <g data-dot>
        <circle
          cx={x}
          cy={y}
          r={r}
          fill={fill}
          stroke={inter ? '#1d223b' : color}
          strokeWidth={5}
          className="transition-[fill] duration-300 group-hover:fill-subtle"
          style={active ? { fill } : undefined}
        />
      </g>
      <g data-label>
        <text x={label.x} y={label.y} textAnchor={label.anchor} className={`font-sans text-[14px] font-bold ${active ? 'fill-brand-strong' : 'fill-ink'}`}>
          {s.name}
        </text>
        <text x={label.x} y={label.y + 16} textAnchor={label.anchor} className="fill-muted font-mono text-[12px]">
          {s.short}
        </text>
      </g>
    </g>
  )
}
