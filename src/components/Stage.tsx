import { useEffect, useRef, useState } from 'react'
import { LINES, STATION_BY_ID, STATIONS, type Pt } from '../data/journey'
import { EDGE_OWNER, EDGES, edgeKey, findEdge, LABEL_MODE, labelOffset, POINTS, STEPS } from '../data/story'
import { MAP_H, MAP_W, pathD, project, TRACKS } from '../data/tracks'
import { gsap, useGSAP } from '../lib/gsap'
import { dist, polyline } from '../lib/route'

const INK = '#1d223b'
const PRINT_TRACK = '#d3d6da'
const PRINT_STOP = '#c3c6cc'
const PRINT_INTERCHANGE = '#a9adb5'
const LIGHT = '#fff8df'
const LAST = STEPS.length - 1

const SPLASH = [
  { angle: -150, dist: 42, r: 3.5 },
  { angle: -110, dist: 52, r: 3 },
  { angle: -70, dist: 48, r: 4 },
  { angle: -30, dist: 38, r: 3 },
  { angle: -165, dist: 30, r: 2.5 },
  { angle: -15, dist: 26, r: 2.5 },
]

function usePortrait() {
  const query = '(orientation: portrait) and (max-width: 767px)'
  const [portrait, setPortrait] = useState(() => window.matchMedia(query).matches)
  useEffect(() => {
    const mq = window.matchMedia(query)
    const on = () => setPortrait(mq.matches)
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [])
  return portrait
}

/** Colour a stop's ring takes when its LED switches on. */
function stopColor(id: string) {
  if (id === 'team') return LINES.D.color
  const s = STATION_BY_ID[id]
  return s.lines.length > 1 ? INK : LINES[s.lines[0]].color
}

/** Glow colour behind a lit stop. */
function glowColor(id: string) {
  if (id === 'team') return LINES.D.color
  const s = STATION_BY_ID[id]
  return LINES[s.lines[s.lines.length - 1]].color
}

/** Trains look the same both ways round: keep the angle within ±90° so they never spin. */
function axisAngle(a: number, prev: number) {
  if (a > 90) a -= 180
  if (a <= -90) a += 180
  while (a - prev > 90) a -= 180
  while (a - prev < -90) a += 180
  return a
}

/** A fluorescent tube starting up: off, stutter, on. */
function flicker(tl: gsap.core.Timeline, targets: gsap.TweenTarget, vars: { off: gsap.TweenVars; on: gsap.TweenVars }, at: string | number) {
  const beats = [0.06, 0.05, 0.12, 0.04, 0.09, 0.05, 0.2]
  let t = 0
  beats.forEach((b, i) => {
    tl.set(targets, i % 2 === 0 ? vars.on : vars.off, typeof at === 'number' ? at + t : `${at}+=${t}`)
    t += b
  })
  tl.set(targets, vars.on, typeof at === 'number' ? at + t : `${at}+=${t}`)
}

export function Stage() {
  const portrait = usePortrait()
  const scope = useRef<HTMLElement>(null)
  const mapRef = useRef<SVGSVGElement>(null)
  const dropRef = useRef<SVGRectElement>(null)
  const trainRef = useRef<SVGGElement>(null)
  const controls = useRef({ next: () => {}, back: () => {} })
  const [hint, setHint] = useState<'keys' | 'touch' | null>(null)
  const [announce, setAnnounce] = useState('')

  const P = (id: string): Pt => project(POINTS[id], portrait)
  const [fx, fy] = P(STEPS[0].stop)
  const viewBox = portrait ? `0 0 ${MAP_H} ${MAP_W}` : `0 0 ${MAP_W} ${MAP_H}`
  const [tx, ty] = P('team')

  useGSAP(
    () => {
      const q = gsap.utils.selector(scope)
      const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
      const touch = window.matchMedia('(pointer: coarse)').matches
      const wall = scope.current!

      // ---------- lit track: crisp line + light bleeding into the acrylic ----------
      const fill: Record<string, number> = {}
      for (const e of EDGES) fill[edgeKey(e.a, e.b)] = 0
      const paint = (k: string) => {
        const e = EDGES.find((x) => edgeKey(x.a, x.b) === k)!
        const f = fill[k]
        const len = dist(P(e.a), P(e.b))
        for (const el of q(`[data-edge="${k}"]`) as unknown as SVGPathElement[]) {
          if (e.dashed) {
            el.style.opacity = String(f * Number(el.dataset.max ?? 1))
            continue
          }
          el.style.strokeDasharray = `${len} ${len + 60}`
          el.style.strokeDashoffset = String(len * (1 - f))
          el.style.opacity = f > 0.001 ? (el.dataset.max ?? '1') : '0'
        }
      }
      const tweenEdge = (k: string, to: number, duration: number) => {
        const o = { f: fill[k] }
        return gsap.to(o, { f: to, duration: reduce ? 0 : duration, ease: 'power2.inOut', onUpdate: () => { fill[k] = o.f; paint(k) } })
      }
      Object.keys(fill).forEach(paint)

      // ---------- station LEDs ----------
      const setStop = (id: string, on: boolean) => {
        const ring = q(`[data-ring="${id}"]`)
        const led = q(`[data-led="${id}"]`)
        const label = q(`[data-label="${id}"]`)
        const [x, y] = P(id)
        const printed = id === 'team' || STATION_BY_ID[id]?.lines.length === 1 ? PRINT_STOP : PRINT_INTERCHANGE
        gsap.to(ring, { attr: { stroke: on ? stopColor(id) : printed }, duration: reduce ? 0 : 0.25 })
        if (on && !reduce) {
          // LEDs don't fade in: they stutter on.
          gsap.timeline()
            .set(led, { autoAlpha: 0.9 }).set(led, { autoAlpha: 0.15 }, 0.05).set(led, { autoAlpha: 0.9 }, 0.1)
            .fromTo(ring, { scale: 1.5 }, { scale: 1, svgOrigin: `${x} ${y}`, duration: 0.6, ease: 'back.out(3)' }, 0)
        } else {
          gsap.to(led, { autoAlpha: on ? 0.9 : 0, duration: reduce ? 0 : 0.3 })
        }
        gsap.to(label, { autoAlpha: on ? 1 : 0, y: on ? 0 : 6, duration: reduce ? 0 : 0.4, ease: 'power2.out' })
        if (on) {
          const s = STATION_BY_ID[id]
          setAnnounce(s ? `${s.name}, ${s.role}, ${s.dates}` : 'Next stop: your team')
        }
      }

      // ---------- the train ----------
      const tr = { x: fx, y: fy, angle: 0, target: 0 }
      const render = () => {
        tr.angle += (tr.target - tr.angle) * 0.18
        trainRef.current?.setAttribute('transform', `translate(${tr.x} ${tr.y}) rotate(${tr.angle})`)
      }
      gsap.ticker.add(render)

      /** On a phone the panel is taller than the screen: keep the next stop in view. */
      const follow = (id: string, duration: number) => {
        if (!portrait || !mapRef.current) return
        const svg = mapRef.current
        const pt = svg.createSVGPoint()
        ;[pt.x, pt.y] = P(id)
        const screen = pt.matrixTransform(svg.getScreenCTM()!)
        gsap.to(window, { scrollTo: { y: window.scrollY + screen.y - window.innerHeight * 0.45, autoKill: true }, duration: reduce ? 0 : duration, ease: 'power2.inOut' })
      }

      let intro: gsap.core.Timeline | null = null
      let step = 0
      let target = 0
      let moving = false
      let introDone = false

      /** Ride one step forward (dir 1) or back (dir -1), lighting or dimming the track as we go. */
      const ride = (dir: 1 | -1) => {
        const owner = dir === 1 ? step + 1 : step
        const s = STEPS[owner]
        const ids = dir === 1 ? s.route : [...s.route].reverse()
        const line = polyline(ids.map(P))
        const pairs = ids.slice(1).map((v, j) => {
          const hit = findEdge(ids[j], v)!
          const k = edgeKey(hit.edge.a, hit.edge.b)
          return { k, mine: EDGE_OWNER[k] === owner }
        })
        const duration = gsap.utils.clamp(0.9, 2.4, line.total / 300)

        moving = true
        if (dir === -1) {
          setStop(s.stop, false)
          for (const k of s.extras ?? []) tweenEdge(k, 0, 0.4)
        }
        follow(ids[ids.length - 1], duration)
        const p = { d: 0 }
        gsap.to(p, {
          d: line.total,
          duration: reduce ? 0 : duration,
          ease: 'power2.inOut',
          onUpdate() {
            const at = line.at(p.d)
            tr.x = at.x
            tr.y = at.y
            tr.target = axisAngle(at.angle, tr.target)
            pairs.forEach(({ k, mine }, j) => {
              if (!mine) return
              const len = line.cum[j + 1] - line.cum[j] || 1
              const local = gsap.utils.clamp(0, 1, (p.d - line.cum[j]) / len)
              fill[k] = dir === 1 ? local : 1 - local
              paint(k)
            })
          },
          onComplete() {
            step += dir
            moving = false
            if (dir === 1) {
              setStop(STEPS[step].stop, true)
              for (const k of STEPS[step].extras ?? []) tweenEdge(k, 1, 0.7)
            }
            go()
          },
        })
      }

      const go = () => {
        if (moving || !introDone) return
        if (target > step) ride(1)
        else if (target < step) ride(-1)
      }
      controls.current = {
        next: () => {
          if (!introDone) return intro?.progress(1)
          target = Math.min(LAST, target + 1)
          setHint((h) => (h === 'touch' ? h : null))
          go()
        },
        back: () => {
          if (!introDone) return intro?.progress(1)
          target = Math.max(0, target - 1)
          go()
        },
      }

      // ---------- lights ----------
      const darkness = q('[data-dark]')
      const lightsOn = (tl: gsap.core.Timeline, at: string) => {
        flicker(tl, darkness, { on: { autoAlpha: 0 }, off: { autoAlpha: 0.85 } }, at)
        flicker(tl, wall, { on: { '--spill': 1 }, off: { '--spill': 0.1 } }, at)
      }

      // ---------- the drop of light ----------
      const drop = dropRef.current!
      const d = { w: 5, h: 5, rx: 0, off: 0, alpha: 1 }
      const renderDrop = () => {
        drop.setAttribute('x', String(fx - d.w / 2))
        drop.setAttribute('y', String(fy + d.off - d.h / 2))
        drop.setAttribute('width', String(d.w))
        drop.setAttribute('height', String(d.h))
        drop.setAttribute('rx', String(d.rx))
        drop.style.opacity = String(d.alpha)
      }

      const arriveFirst = () => {
        setStop(STEPS[0].stop, true)
        for (const k of STEPS[0].extras ?? []) tweenEdge(k, 1, 0.5)
        gsap.to(trainRef.current, { autoAlpha: 1, duration: reduce ? 0 : 0.3, delay: reduce ? 0 : 0.4 })
        introDone = true
        setHint(touch ? 'touch' : 'keys')
        go()
      }

      gsap.set(q('[data-label]'), { autoAlpha: 0, y: 6 })
      gsap.set(q('[data-led]'), { autoAlpha: 0 })
      gsap.set(trainRef.current, { autoAlpha: 0 })
      render()

      if (reduce) {
        gsap.set(darkness, { autoAlpha: 0 })
        gsap.set(wall, { '--spill': 1 })
        d.alpha = 0
        renderDrop()
        arriveFirst()
      } else {
        gsap.set(darkness, { autoAlpha: 0.85 })
        gsap.set(wall, { '--spill': 0 })
        gsap.set(q('[data-ripple]'), { attr: { r: 6 }, autoAlpha: 0 })
        gsap.set(q('[data-splash]'), { attr: { cx: fx, cy: fy, r: 0 } })
        gsap.set(drop, { attr: { fill: LIGHT } })
        renderDrop()

        const tl = (intro = gsap.timeline({ delay: 0.5, onUpdate: renderDrop }))
        // 1 · lights off. One pixel of light blinks on the dark panel.
        tl.to(d, { alpha: 0, duration: 0.01, repeat: 3, yoyo: true, repeatDelay: 0.24 })
          .to({}, { duration: 0.15 })
          // 2 · it lifts and turns to liquid light
          .to(d, { w: 14, h: 14, rx: 7, off: -120, duration: 0.42, ease: 'power2.out' })
          // 3 · falls, stretching
          .to(d, { off: 0, w: 10, h: 19, rx: 5, duration: 0.34, ease: 'power2.in' })
          // 4 · hits the first stop: squash, ripples, splash
          .addLabel('hit')
          .to(d, { w: 26, h: 7, rx: 3.5, duration: 0.08, ease: 'power1.out' }, 'hit')
          .to(d, { w: 14, h: 14, rx: 7, duration: 0.55, ease: 'elastic.out(1, 0.4)' }, 'hit+=0.08')
        q('[data-ripple]').forEach((el, i) => {
          tl.fromTo(el, { autoAlpha: 0.7 }, { attr: { r: 46 + i * 22 }, autoAlpha: 0, duration: 1, ease: 'power2.out' }, `hit+=${i * 0.12}`)
        })
        q('[data-splash]').forEach((el, i) => {
          const s = SPLASH[i]
          const rad = (s.angle * Math.PI) / 180
          tl.to(el, { attr: { r: s.r, cx: fx + Math.cos(rad) * s.dist, cy: fy + Math.sin(rad) * s.dist }, duration: 0.34, ease: 'power2.out' }, 'hit')
            .to(el, { attr: { cx: fx + Math.cos(rad) * s.dist * 0.4, cy: fy + 4 }, duration: 0.36, ease: 'power2.in' }, 'hit+=0.34')
            .to(el, { attr: { cx: fx, cy: fy, r: 1 }, duration: 0.26, ease: 'power2.inOut' }, 'hit+=0.7')
        })
        // 5 · blooms in the Education colour, and the bloom switches the lightbox on
        tl.addLabel('bloom', 'hit+=0.95')
          .to(drop, { attr: { fill: LINES.E.color }, duration: 0.3 }, 'bloom')
          .to(d, { w: 86, h: 86, rx: 43, duration: 0.5, ease: 'expo.out' }, 'bloom')
          .to(d, { w: 20, h: 20, rx: 10, duration: 0.55, ease: 'power3.inOut' }, 'bloom+=0.5')
        lightsOn(tl, 'bloom+=0.35')
        tl.add(arriveFirst, 'bloom+=0.85').to(d, { alpha: 0, duration: 0.2 }, 'bloom+=0.95')
      }

      // ---------- glass catches the room as you move ----------
      const frame = q('[data-frame]')[0]
      const glare = q('[data-glare]')[0]
      let onMove: ((e: PointerEvent) => void) | null = null
      if (!reduce && !touch && frame && glare) {
        const rx = gsap.quickTo(frame, 'rotationX', { duration: 0.8, ease: 'power3.out' })
        const ry = gsap.quickTo(frame, 'rotationY', { duration: 0.8, ease: 'power3.out' })
        const gx = gsap.quickTo(glare, 'xPercent', { duration: 1.1, ease: 'power3.out' })
        const gy = gsap.quickTo(glare, 'yPercent', { duration: 1.1, ease: 'power3.out' })
        onMove = (e) => {
          const nx = e.clientX / window.innerWidth - 0.5
          const ny = e.clientY / window.innerHeight - 0.5
          ry(nx * 4)
          rx(-ny * 3)
          gx(nx * -12)
          gy(ny * -8)
        }
        window.addEventListener('pointermove', onMove)
      }

      // ---------- input ----------
      const onKey = (e: KeyboardEvent) => {
        const fwd = e.key === 'ArrowRight' || (portrait && e.key === 'ArrowDown')
        const bwd = e.key === 'ArrowLeft' || (portrait && e.key === 'ArrowUp')
        if (!introDone) {
          intro?.progress(1)
          return
        }
        if (fwd || bwd) e.preventDefault()
        if (fwd) controls.current.next()
        if (bwd) controls.current.back()
      }
      window.addEventListener('keydown', onKey)

      return () => {
        gsap.ticker.remove(render)
        window.removeEventListener('keydown', onKey)
        if (onMove) window.removeEventListener('pointermove', onMove)
      }
    },
    { scope, dependencies: [portrait], revertOnUpdate: true },
  )

  const frameWidth = portrait ? 'min(94vw, 520px)' : 'min(92vw, calc((100dvh - 190px) * 2.48), 1400px)'

  return (
    <main
      ref={scope}
      className={`wall relative flex w-full select-none flex-col items-center ${portrait ? 'min-h-dvh px-3 pb-36 pt-6' : 'h-dvh justify-center overflow-hidden'}`}
      onClick={() => controls.current.next()}
    >
      <Grain />

      <div style={{ perspective: 1400 }}>
        <div data-frame className="frame" style={{ width: frameWidth }}>
          <span className="screw left-[3px] top-[3px]" />
          <span className="screw right-[3px] top-[3px]" />
          <span className="screw bottom-[3px] left-[3px]" />
          <span className="screw bottom-[3px] right-[3px]" />

          <div className="acrylic">
            {/* Printed header band */}
            <div className="flex items-center justify-between gap-4 bg-ink px-4 py-3 text-white md:px-6">
              <div className="flex items-baseline gap-3">
                <span className="text-[15px] font-black tracking-[0.02em] md:text-[18px]">Celine Rayner</span>
                <span className="hidden font-mono text-[11px] uppercase tracking-[0.12em] text-[#b4b5be] sm:inline">Career map · Tel Aviv</span>
              </div>
              <div className="flex gap-1.5">
                {(['E', 'C', 'D'] as const).map((l) => (
                  <span key={l} className="inline-flex size-6 items-center justify-center rounded-full text-[12px] font-black" style={{ background: LINES[l].badgeBg, color: LINES[l].badgeFg }}>
                    {l}
                  </span>
                ))}
              </div>
            </div>

            {/* The printed map, lit from behind */}
            <div className="relative">
              <svg ref={mapRef} viewBox={viewBox} className="block h-auto w-full" role="img" aria-label="Celine Rayner's career as a subway map">
                <defs>
                  <filter id="bleed" filterUnits="userSpaceOnUse" x="-200" y="-200" width="2000" height="2000">
                    <feGaussianBlur stdDeviation="7" />
                  </filter>
                  <filter id="led" filterUnits="userSpaceOnUse" x="-200" y="-200" width="2000" height="2000">
                    <feGaussianBlur stdDeviation="5" />
                  </filter>
                </defs>

                <g fill="none" stroke={PRINT_TRACK} strokeWidth={10} strokeLinecap="round" strokeLinejoin="round">
                  {TRACKS.map((t, i) => (
                    <path key={i} d={pathD(t.pts, portrait)} strokeDasharray={t.dashed ? '2 16' : undefined} />
                  ))}
                </g>

                {/* Light bleeding through the acrylic, under the crisp lines */}
                <g fill="none" strokeWidth={18} strokeLinecap="round" filter="url(#bleed)">
                  {EDGES.map((e) => (
                    <path key={edgeKey(e.a, e.b)} data-edge={edgeKey(e.a, e.b)} data-max="0.55" d={pathD([POINTS[e.a], POINTS[e.b]], portrait)} stroke={LINES[e.line].color} strokeDasharray={e.dashed ? '2 16' : undefined} style={{ opacity: 0 }} />
                  ))}
                </g>
                <g fill="none" strokeWidth={10} strokeLinecap="round">
                  {EDGES.map((e) => (
                    <path key={edgeKey(e.a, e.b)} data-edge={edgeKey(e.a, e.b)} d={pathD([POINTS[e.a], POINTS[e.b]], portrait)} stroke={LINES[e.line].color} strokeDasharray={e.dashed ? '2 16' : undefined} style={{ opacity: 0 }} />
                  ))}
                </g>

                {[...STATIONS.map((s) => s.id), 'team'].map((id) => {
                  const [x, y] = P(id)
                  const inter = id !== 'team' && STATION_BY_ID[id].lines.length > 1
                  return (
                    <g key={id}>
                      <circle data-led={id} cx={x} cy={y} r={inter ? 22 : 17} fill={glowColor(id)} filter="url(#led)" />
                      <circle
                        data-ring={id}
                        cx={x}
                        cy={y}
                        r={inter ? 14 : id === 'team' ? 14 : 10}
                        fill="#fff"
                        stroke={inter ? PRINT_INTERCHANGE : PRINT_STOP}
                        strokeWidth={id === 'team' ? 4 : 5}
                        strokeDasharray={id === 'team' ? '5 5' : undefined}
                      />
                    </g>
                  )
                })}

                <g ref={trainRef} pointerEvents="none" aria-hidden="true">
                  <ellipse rx="30" ry="16" fill="#ffffff" opacity="0.9" filter="url(#led)" />
                  <rect x="-19" y="-9" width="38" height="18" rx="9" fill="#3252ff" stroke={INK} strokeWidth={2.5} />
                  <rect x="-11" y="-3.5" width="6" height="7" rx="1" fill="#fff" />
                  <rect x="-3" y="-3.5" width="6" height="7" rx="1" fill="#fff" />
                  <rect x="5" y="-3.5" width="6" height="7" rx="1" fill="#fff" />
                </g>

                {STATIONS.map((s) => (
                  <Label key={s.id} id={s.id} name={s.name} sub={s.short} portrait={portrait} />
                ))}
                <TeamLabel x={tx} y={ty} portrait={portrait} />
              </svg>

              {/* Above the darkness: the drop of light */}
              <svg viewBox={viewBox} className="pointer-events-none absolute inset-0 z-30 block h-full w-full" aria-hidden="true">
                <defs>
                  <filter id="goo" filterUnits="userSpaceOnUse" x="-500" y="-500" width="2500" height="2500">
                    <feGaussianBlur in="SourceGraphic" stdDeviation="3.5" result="blur" />
                    <feColorMatrix in="blur" mode="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 22 -10" result="goo" />
                    <feComposite in="SourceGraphic" in2="goo" operator="atop" />
                  </filter>
                  <filter id="halo" filterUnits="userSpaceOnUse" x="-500" y="-500" width="2500" height="2500">
                    <feGaussianBlur in="SourceGraphic" stdDeviation="6" result="soft" />
                    <feMerge>
                      <feMergeNode in="soft" />
                      <feMergeNode in="SourceGraphic" />
                    </feMerge>
                  </filter>
                </defs>
                {[0, 1, 2].map((i) => (
                  <circle key={i} data-ripple cx={fx} cy={fy} r={6} fill="none" stroke={LIGHT} strokeWidth={1.5} />
                ))}
                <g filter="url(#halo)">
                  <g filter="url(#goo)">
                    {SPLASH.map((_, i) => (
                      <circle key={i} data-splash cx={fx} cy={fy} r={0} fill={LIGHT} />
                    ))}
                    <rect ref={dropRef} fill={LIGHT} />
                  </g>
                </g>
              </svg>
            </div>

            {/* Lights off */}
            <div data-dark className="pointer-events-none absolute inset-0 z-20 bg-[#121418]" />
            {/* The glass in front */}
            <div data-glare className="glare z-40" />
          </div>
        </div>
      </div>

      <p aria-live="polite" className="sr-only">
        {announce}
      </p>

      {hint === 'keys' && (
        <div className="pointer-events-none absolute bottom-6 left-1/2 flex -translate-x-1/2 items-center gap-2 font-mono text-[12px] text-[#9aa0a8]">
          <kbd className="rounded-md border border-[#3a3e46] bg-[#24272d] px-2 py-1 text-[#e6e8ec] shadow-[0_2px_0_#0d0e10]">←</kbd>
          <kbd className="rounded-md border border-[#3a3e46] bg-[#24272d] px-2 py-1 text-[#e6e8ec] shadow-[0_2px_0_#0d0e10]">→</kbd>
          <span>to ride</span>
        </div>
      )}
      {hint === 'touch' && (
        <div className="fixed inset-x-0 bottom-0 z-50 flex justify-center gap-3 bg-gradient-to-t from-[#141518] to-transparent px-4 pb-6 pt-10">
          <button type="button" onClick={(e) => { e.stopPropagation(); controls.current.back() }} className="h-12 min-w-24 rounded-full border border-[#3a3e46] bg-[#24272d] px-5 font-bold text-[#e6e8ec] shadow-[0_3px_0_#0d0e10] active:translate-y-0.5 active:shadow-none">
            ← Back
          </button>
          <button type="button" onClick={(e) => { e.stopPropagation(); controls.current.next() }} className="h-12 min-w-32 rounded-full bg-[#e6e8ec] px-6 font-bold text-ink shadow-[0_3px_0_#8f949c] active:translate-y-0.5 active:shadow-none">
            Ride →
          </button>
        </div>
      )}
    </main>
  )
}

/** A stop's printed name and years. Outside Stage so re-renders never remount it (GSAP owns its visibility). */
function Label({ id, name, sub, portrait }: { id: string; name: string; sub: string; portrait: boolean }) {
  const [x, y] = project(POINTS[id], portrait)
  const o = labelOffset(portrait ? LABEL_MODE[id].port : LABEL_MODE[id].land)
  const big = portrait ? 'text-[19px]' : 'text-[14px]'
  const small = portrait ? 'text-[15px]' : 'text-[12px]'
  return (
    <g data-label={id} pointerEvents="none">
      <text x={x + o.dx} y={y + o.dy} textAnchor={o.anchor} className={`fill-ink font-sans font-bold ${big}`}>
        {name}
      </text>
      <text x={x + o.dx} y={y + o.dy + (portrait ? 20 : 16)} textAnchor={o.anchor} className={`fill-muted font-mono ${small}`}>
        {sub}
      </text>
    </g>
  )
}

function TeamLabel({ x, y, portrait }: { x: number; y: number; portrait: boolean }) {
  const o = labelOffset(portrait ? LABEL_MODE.team.port : LABEL_MODE.team.land)
  return (
    <g data-label="team">
      <a href="mailto:celinerayner@gmail.com" onClick={(e) => e.stopPropagation()}>
        <text x={x + o.dx} y={y + o.dy} textAnchor={o.anchor} className={`fill-brand-strong font-sans font-black underline ${portrait ? 'text-[19px]' : 'text-[14px]'}`}>
          Your team?
        </text>
        <text x={x + o.dx} y={y + o.dy + (portrait ? 20 : 16)} textAnchor={o.anchor} className={`fill-muted font-mono ${portrait ? 'text-[15px]' : 'text-[12px]'}`}>
          get in touch
        </text>
      </a>
    </g>
  )
}

/** Film grain over everything, so flat colour reads as a photographed surface. */
function Grain() {
  return (
    <svg className="pointer-events-none fixed inset-0 z-[60] h-full w-full opacity-[0.07] mix-blend-overlay" aria-hidden="true">
      <filter id="grain">
        <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="3" stitchTiles="stitch" />
        <feColorMatrix type="saturate" values="0" />
      </filter>
      <rect width="100%" height="100%" filter="url(#grain)" />
    </svg>
  )
}
