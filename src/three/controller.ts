import { STATION_BY_ID } from '../data/journey'
import { EDGE_OWNER, edgeKey, findEdge, POINTS, STEPS } from '../data/story'
import { gsap } from '../lib/gsap'
import { polyline } from '../lib/route'
import { GAP, GAP_MAP, PORTAL, SCALE, sim, toWorld, W } from './sim'

const LAST = STEPS.length - 1

/** Trains look the same both ways round: keep the angle within ±90° so they never spin. */
function axisAngle(a: number, prev: number) {
  if (a > 90) a -= 180
  if (a <= -90) a += 180
  while (a - prev > 90) a -= 180
  while (a - prev < -90) a += 180
  return a
}

export type GapState = 'hover' | 'inside' | 'none'

type Hooks = {
  onAnnounce: (text: string) => void
  /** The stop the train is standing at (its card shows), or null while riding. */
  onStation: (id: string | null) => void
  onReady: () => void
  /** 'hover': the train waits over the hole, asking. 'inside': down in the secret room. */
  onGap: (state: GapState) => void
  reduce: boolean
}

/** Runs the intro and the rides by writing into `sim`. */
export function createController({ onAnnounce, onStation, onReady, onGap, reduce }: Hooks) {
  const ctx = gsap.context(() => {})
  let step = 0
  let target = 0
  let moving = false
  let introDone = false
  let intro: gsap.core.Timeline | null = null
  let inGap = false
  /** From the jump until the train is back up over the hole. */
  let gapBusy = false
  /** Set while the train hangs over the hole waiting for an answer; dir is the way it was heading. */
  let hovering: { dir: 1 | -1 } | null = null
  let bob: gsap.core.Tween | null = null
  const setGap = (state: GapState) => {
    sim.gapHint = state === 'hover' ? 1 : 0
    onGap(state)
  }

  /** The stretch with the gap (Reichman ↔ Marangoni): fill each owned edge from how far west→east the train is. */
  const GAP_STEP = 1
  const gapEdges = STEPS[GAP_STEP].route.slice(1).map((b, j) => {
    const a = STEPS[GAP_STEP].route[j]
    const hit = findEdge(a, b)!
    return { k: edgeKey(hit.edge.a, hit.edge.b), ax: POINTS[a][0], bx: POINTS[b][0], mine: EDGE_OWNER[edgeKey(hit.edge.a, hit.edge.b)] === GAP_STEP }
  })
  const fillByX = (mx: number) => {
    for (const e of gapEdges) if (e.mine) sim.fill[e.k] = gsap.utils.clamp(0, 1, (mx - e.ax) / (e.bx - e.ax || 1))
  }
  const steer = (line: ReturnType<typeof polyline>, d: number) => {
    const at = line.at(d)
    const [x, z] = toWorld([at.x, at.y])
    Object.assign(sim.train, { x, z, angle: axisAngle(at.angle, sim.train.angle) })
    return at
  }

  const [fx, fz] = W(STEPS[0].stop)
  Object.assign(sim.train, { x: fx, z: fz, angle: 0, shown: 0 })

  const fillEdge = (k: string, to: number, duration: number) =>
    ctx.add(() => gsap.to(sim.fill, { [k]: to, duration: reduce ? 0 : duration, ease: 'power2.inOut' }))

  const setStop = (id: string, on: boolean) =>
    ctx.add(() => {
      if (on && !reduce) {
        // Station lights don't fade in: they stutter on.
        gsap.timeline()
          .set(sim.stop, { [id]: 1 }).set(sim.stop, { [id]: 0.15 }, 0.06).set(sim.stop, { [id]: 1 }, 0.12)
          .set(sim.stop, { [id]: 0.4 }, 0.2).set(sim.stop, { [id]: 1 }, 0.26)
      } else {
        gsap.to(sim.stop, { [id]: on ? 1 : 0, duration: reduce ? 0 : 0.3 })
      }
      if (on) {
        const s = STATION_BY_ID[id]
        onAnnounce(s ? `${s.name}. ${s.role}, ${s.dates}.` : 'Next stop: your team.')
      }
    })

  /** Arrive: lean in on the stop and show its story. */
  const focusOn = (id: string) =>
    ctx.add(() => {
      gsap.to(sim, { focus: 1, duration: reduce ? 0 : 1.3, ease: 'power3.inOut', overwrite: 'auto' })
      onStation(id)
    })
  /**
   * Depart: put the story away. The camera stays close (sim.focus stays 1) and simply follows
   * the train: pulling back first read as a jolt backwards before every ride.
   */
  const focusOff = () => onStation(null)

  const ride = (dir: 1 | -1) =>
    ctx.add(() => {
      const owner = dir === 1 ? step + 1 : step
      const s = STEPS[owner]
      const ids = dir === 1 ? s.route : [...s.route].reverse()
      const line = polyline(ids.map((id) => POINTS[id]))
      const pairs = ids.slice(1).map((v, j) => {
        const hit = findEdge(ids[j], v)!
        const k = edgeKey(hit.edge.a, hit.edge.b)
        return { k, mine: EDGE_OWNER[k] === owner }
      })
      // The Reichman ↔ Marangoni ride stops halfway, hanging over the gap.
      const gapSeg = ids.findIndex((id, j) => j > 0 && ((ids[j - 1] === 'g1' && id === 'g2') || (ids[j - 1] === 'g2' && id === 'g1')))
      const end = gapSeg > 0 ? line.cum[gapSeg - 1] + Math.hypot(GAP_MAP[0] - POINTS[ids[gapSeg - 1]][0], GAP_MAP[1] - POINTS[ids[gapSeg - 1]][1]) : line.total
      moving = true
      focusOff()
      if (dir === -1) {
        setStop(s.stop, false)
        for (const k of s.extras ?? []) fillEdge(k, 0, 0.4)
      }
      const p = { d: 0 }
      gsap.to(p, {
        d: end,
        // Ease out of the station and glide to a stop over the gap (no lurch at the start).
        duration: reduce ? 0 : gapSeg > 0 ? 2.1 : gsap.utils.clamp(1.4, 3.2, end / 200),
        ease: gapSeg > 0 ? 'sine.inOut' : 'power2.inOut',
        onUpdate() {
          const at = steer(line, p.d)
          if (at.seg === gapSeg) {
            // Lift off over the gap, peaking above the hole.
            const len = line.cum[gapSeg] - line.cum[gapSeg - 1] || 1
            const local = gsap.utils.clamp(0, 1, (p.d - line.cum[gapSeg - 1]) / len)
            sim.train.y = Math.sin(Math.min(local, 0.5) * Math.PI) * 0.55
          } else sim.train.y = 0
          pairs.forEach(({ k, mine }, j) => {
            if (!mine) return
            const len = line.cum[j + 1] - line.cum[j] || 1
            const local = gsap.utils.clamp(0, 1, (p.d - line.cum[j]) / len)
            sim.fill[k] = dir === 1 ? local : 1 - local
          })
        },
        onComplete() {
          if (gapSeg > 0) return hover(dir)
          step += dir
          moving = false
          if (dir === 1) {
            setStop(STEPS[step].stop, true)
            for (const k of STEPS[step].extras ?? []) fillEdge(k, 1, 0.8)
          }
          // Riding through several queued stops: only stop to look at the last one.
          if (target === step) focusOn(STEPS[step].stop)
          go()
        },
      })
    })

  /** Hang over the hole, bobbing, and ask: jump in or ride on? */
  const hover = (dir: 1 | -1) =>
    ctx.add(() => {
      hovering = { dir }
      moving = false
      sim.train.y = 0.55
      if (!reduce) bob = gsap.to(sim.train, { y: 0.66, duration: 0.8, ease: 'sine.inOut', yoyo: true, repeat: -1 })
      setGap('hover')
      onAnnounce('Mind the gap. Jump in, or ride on?')
    })

  /** From the hover, carry on to Marangoni (1) or back to Reichman (-1). */
  const rideOn = (toward: 1 | -1) =>
    ctx.add(() => {
      if (!hovering || moving) return
      hovering = null
      bob?.kill()
      moving = true
      setGap('none')
      const line = polyline(toward === 1 ? [GAP_MAP, POINTS.g2, POINTS.marangoni] : [GAP_MAP, POINTS.g1, POINTS.reichman])
      const y0 = sim.train.y
      const p = { d: 0 }
      gsap.to(p, {
        d: line.total,
        duration: reduce ? 0 : 1.6,
        ease: 'power2.inOut',
        onUpdate() {
          const at = steer(line, p.d)
          sim.train.y = at.seg === 1 ? y0 * Math.cos(gsap.utils.clamp(0, 1, p.d / (line.cum[1] || 1)) * Math.PI * 0.5) : 0
          fillByX(at.x)
        },
        onComplete() {
          step = toward === 1 ? GAP_STEP : GAP_STEP - 1
          target = step
          moving = false
          if (toward === 1) {
            setStop(STEPS[step].stop, true)
            for (const k of STEPS[step].extras ?? []) fillEdge(k, 1, 0.8)
          }
          focusOn(STEPS[step].stop)
        },
      })
    })

  /** Jump: drop through the board into the secret room. */
  const hop = () =>
    ctx.add(() => {
      if (!hovering || moving) return
      gapBusy = true
      moving = true
      bob?.kill()
      setGap('none')
      const t = reduce ? 0 : 1
      gsap
        .timeline()
        .to(sim.train, { y: 0.85, duration: 0.25 * t, ease: 'power2.out' })
        .to(sim.train, { y: GAP.floor, duration: 0.85 * t, ease: 'power2.in' })
        .to(sim.train, { y: GAP.floor + 0.08, duration: 0.12 * t, ease: 'power1.out', yoyo: true, repeat: 1 })
        .to(sim, { gap: 1, duration: 1.3 * t, ease: 'power2.inOut' }, '<-0.9')
        .to(sim, { gapLook: 1, duration: 1.2 * t, ease: 'power2.inOut' }, '>-0.2')
        .add(() => {
          inGap = true
          moving = false
          onStation('gap')
          onAnnounce('Mind the gap. A secret stop, 2017 to 2019.')
          setGap('inside')
        }, '<0.3')
    })

  /**
   * Out of the cave the other way: up the ramp into the tunnel, then (camera rising back through
   * the gap) the train climbs out of the ground on the far side and rolls into the next stop.
   */
  const climbOn = () =>
    ctx.add(() => {
      if (!inGap || moving) return
      moving = true
      onStation(null)
      setGap('none')
      const t = reduce ? 0 : 1
      const R = GAP.ramp
      const toMap = (wx: number) => wx / SCALE + 620
      const [mx] = W(STEPS[GAP_STEP].stop)
      // 1. In the cave: along the ledge and up the ramp, nose rising with it.
      const cave = { x: sim.train.x }
      const onRamp = () => {
        const u = gsap.utils.clamp(0, 1, (cave.x - R.x0) / (R.x1 - R.x0))
        sim.train.x = cave.x
        sim.train.y = R.y0 + u * (R.y1 - R.y0)
        // Ease the pitch in over the first bit of the ramp, like bogies taking the change in grade.
        const into = gsap.utils.clamp(0, 1, (cave.x - R.x0 + 0.35) / 0.7)
        sim.train.pitch = Math.atan2(R.y1 - R.y0, R.x1 - R.x0) * into
      }
      // 2. On the surface: climbing out of the ground just past the gap, levelling off onto the line.
      const out = { u: 0 }
      const emerge = () => {
        const u = out.u
        sim.train.x = GAP.x - 0.25 + 1.3 * u
        sim.train.y = -1.05 * (1 - u) ** 2
        sim.train.pitch = Math.atan((2 * 1.05 * (1 - u)) / 1.3)
        fillByX(toMap(sim.train.x))
      }
      const roll = { x: 0 }
      sim.train.angle = 0
      gsap
        .timeline()
        .to(sim, { gapFollow: 1, duration: 0.9 * t, ease: 'power2.inOut' }, 0)
        .to(cave, { x: R.x1 + 0.7, duration: 2.6 * t, ease: 'power1.in', onUpdate: onRamp }, 0.1)
        // Gone into the tunnel: the camera rises back up through the gap.
        .add(() => {
          sim.train.shown = 0
          Object.assign(sim.train, { x: GAP.x - 0.25, y: -1.05, pitch: 0 })
        }, 2.7 * t)
        .to(sim, { gapLook: 0, gapFollow: 0, duration: 0.7 * t, ease: 'power2.inOut' }, 2.4 * t)
        .to(sim, { gap: 0, duration: 1.3 * t, ease: 'power2.inOut' }, 2.6 * t)
        // Up and out on the far side of the gap.
        .add(() => {
          sim.train.shown = 1
          emerge()
        }, 3.5 * t)
        .to(out, { u: 1, duration: 1.1 * t, ease: 'power1.out', onUpdate: emerge }, 3.5 * t)
        .add(() => {
          roll.x = sim.train.x
          sim.train.pitch = 0
          sim.train.y = 0
        })
        .to(roll, {
          x: mx,
          duration: 1.3 * t,
          ease: 'power2.out',
          onUpdate() {
            sim.train.x = roll.x
            fillByX(toMap(roll.x))
          },
        })
        .add(() => {
          inGap = false
          gapBusy = false
          hovering = null
          moving = false
          step = GAP_STEP
          target = step
          fillByX(toMap(mx) + 1)
          setStop(STEPS[step].stop, true)
          for (const k of STEPS[step].extras ?? []) fillEdge(k, 1, 0.8)
          focusOn(STEPS[step].stop)
        })
    })

  const go = () => {
    if (moving || !introDone || inGap || hovering) return
    if (target > step) ride(1)
    else if (target < step) ride(-1)
  }

  const arriveFirst = (focusDelay = 0.9) => {
    setStop(STEPS[0].stop, true)
    for (const k of STEPS[0].extras ?? []) fillEdge(k, 1, 0.6)
    ctx.add(() => gsap.to(sim.train, { shown: 1, duration: reduce ? 0 : 0.6, delay: reduce ? 0 : 0.5, ease: 'back.out(2)' }))
    introDone = true
    onReady()
    ctx.add(() => gsap.delayedCall(reduce ? 0 : focusDelay, () => { if (target === step) focusOn(STEPS[0].stop) }))
    go()
  }

  /** Fluorescent start-up: stutter, then on. */
  const flickerOn = (tl: gsap.core.Timeline, at: string) => {
    const beats: [number, number][] = [[0, 0.7], [0.06, 0.1], [0.11, 0.8], [0.23, 0.2], [0.27, 0.9], [0.36, 0.35]]
    for (const [t, v] of beats) tl.set(sim, { lights: v }, `${at}+=${t}`)
    tl.to(sim, { lights: 1, duration: 0.5, ease: 'power2.out' }, `${at}+=0.42`)
  }

  /** Set the stage: dark model, wide shot, nothing lit. The prologue then calls lightsOn and dropFromSky. */
  const start = () =>
    ctx.add(() => {
      if (reduce) {
        Object.assign(sim, { lights: 1, camZoom: 1, overview: 0, reel: 0, station: 0, snap: true })
        sim.drop.alpha = 0
        arriveFirst()
        return
      }
      Object.assign(sim, { lights: 0, camZoom: 0.35, focus: 0, overview: 1, reel: 0, station: 1, stationPush: 0, stationLights: 1, posterOn: 1, trainX: -50, rideCam: 0, headlight: 0, doors: 0, chase: 0, snap: true })
      Object.assign(sim.drop, { y: 7, size: 0.12, sx: 1, sy: 1, cube: 1, alpha: 0, warm: 0 })
      sim.splash.forEach((s) => Object.assign(s, { x: fx, y: 0.1, z: fz, s: 0 }))
      sim.ripples.forEach((r) => Object.assign(r, { s: 0, a: 0 }))
    })

  /** The room lights stutter on as the prologue page reels away. */
  const lightsOn = () =>
    ctx.add(() => {
      const tl = gsap.timeline()
      tl.addLabel('on', 0)
      flickerOn(tl, 'on')
    })

  /** The prologue's dot has arrived above the first stop: it becomes the drop and falls. */
  const dropFromSky = () =>
    ctx.add(() => {
      const d = sim.drop
      Object.assign(d, { y: 7, size: 0.12, sx: 1, sy: 1, cube: 1, alpha: 1, warm: 0 })
      const tl = (intro = gsap.timeline())
      tl.set(d, { cube: 0 }, 0.12)
        .addLabel('fall', 0.15)
        .to(d, { y: 0.14, sx: 0.72, sy: 1.6, size: 0.09, duration: 1.3, ease: 'power2.in' }, 'fall')
        .to(sim, { overview: 0, duration: 1.9, ease: 'power2.inOut' }, 'fall-=0.15')
        // hits the stop: squash, ripples, splash
        .addLabel('hit', 'fall+=1.3')
        .to(d, { sx: 1.7, sy: 0.4, duration: 0.08, ease: 'power1.out' }, 'hit')
        .to(d, { sx: 1, sy: 1, duration: 0.6, ease: 'elastic.out(1, 0.4)' }, 'hit+=0.08')
      sim.ripples.forEach((r, i) => {
        tl.fromTo(r, { s: 0.1, a: 0.9 }, { s: 1.6 + i * 0.7, a: 0, duration: 1.1, ease: 'power2.out' }, `hit+=${i * 0.12}`)
      })
      sim.splash.forEach((s, i) => {
        const ang = (i / sim.splash.length) * Math.PI * 2 + 0.4
        const r = 0.45 + (i % 3) * 0.12
        tl.to(s, { s: 1, x: fx + Math.cos(ang) * r, z: fz + Math.sin(ang) * r, duration: 0.5, ease: 'power2.out' }, 'hit')
          .to(s, { y: 0.55 + (i % 2) * 0.2, duration: 0.25, ease: 'power2.out' }, 'hit')
          .to(s, { y: 0.1, duration: 0.25, ease: 'power2.in' }, 'hit+=0.25')
          .to(s, { x: fx, z: fz, s: 0, duration: 0.3, ease: 'power2.inOut' }, 'hit+=0.62')
      })
      // blooms in the Education colour
      tl.addLabel('bloom', 'hit+=0.95')
        .to(d, { warm: 1, duration: 0.3 }, 'bloom')
        .to(d, { size: 0.42, duration: 0.5, ease: 'expo.out' }, 'bloom')
        .to(d, { size: 0.18, duration: 0.55, ease: 'power3.inOut' }, 'bloom+=0.5')
        .to(sim, { camZoom: 1, duration: 2, ease: 'power2.inOut' }, 'bloom+=0.4')
        .add(arriveFirst, 'bloom+=0.6')
        .to(d, { alpha: 0, duration: 0.25 }, 'bloom+=0.95')
    })

  /**
   * Out of the tunnel's light and into the city: the camera is just behind the train inside the
   * portal; the train rolls out, slowing into the first stop, while the camera eases back and
   * settles close on it. The track lights up behind the train as it goes.
   */
  const arriveFromTunnel = () => {
    if (introDone) return
    ctx.add(() => {
      Object.assign(sim, { lights: 1, overview: 0, reel: 0, camZoom: 1, focus: 1, station: 0, rideCam: 0, headlight: 0, snap: true })
      sim.drop.alpha = 0
      if (reduce) {
        sim.train.shown = 1
        arriveFirst(0)
        return
      }
      Object.assign(sim.train, { x: PORTAL.start, z: fz, y: 0, pitch: 0, angle: 0, shown: 1 })
      sim.chase = 1
      const lead = STEPS[0].extras ?? []
      const [ox] = W('origin')
      intro = gsap.timeline({
        onComplete: () => {
          intro = null
          arriveFirst(0)
        },
      })
        .to(sim.train, {
          x: fx,
          duration: 3.4,
          ease: 'power3.out',
          onUpdate: () => {
            for (const k of lead) sim.fill[k] = gsap.utils.clamp(0, 1, (sim.train.x - ox) / (fx - ox))
          },
        }, 0)
        // Ride out of the mouth with the train, then ease back and settle on the stop.
        .to(sim, { chase: 0, duration: 2.6, ease: 'power2.inOut' }, 0.55)
    })
  }

  /** Jump straight to the first stop, from anywhere in the prologue or the drop. */
  const skipIntro = () => {
    if (introDone) return
    // Mid-arrival: finish it, cutting the camera straight to the stop.
    if (intro) {
      sim.snap = true
      return void intro.progress(1)
    }
    ctx.add(() => {
      gsap.killTweensOf(sim)
      Object.assign(sim, { lights: 1, camZoom: 1, overview: 0, reel: 0, station: 0, rideCam: 0, headlight: 0, chase: 0, snap: true })
      Object.assign(sim.train, { x: fx, z: fz, shown: 1 })
      sim.drop.alpha = 0
    })
    arriveFirst()
  }

  return {
    start,
    lightsOn,
    dropFromSky,
    skipIntro,
    arriveFromTunnel,
    hop,
    climbOn,
    /** Dev only: the state flags, for headless tests. */
    debug: () => ({ step, target, moving, introDone, inGap, gapBusy, hovering }),
    /** Carry on the way the train was heading. */
    rideOn() {
      if (hovering) rideOn(hovering.dir)
    },
    next() {
      if (!introDone) return skipIntro()
      // In the cave, → climbs on toward the next stop.
      if (inGap) return climbOn()
      if (gapBusy) return
      if (hovering) return rideOn(1)
      target = Math.min(LAST, target + 1)
      go()
    },
    back() {
      if (!introDone) return skipIntro()
      // In the cave there's only one way out: on, up the ramp.
      if (inGap) return
      if (gapBusy) return
      if (hovering) return rideOn(-1)
      target = Math.max(0, target - 1)
      go()
    },
    /** Back to darkness and the first pixel, as if the page had just loaded. */
    restart() {
      ctx.revert()
      step = 0
      target = 0
      moving = false
      introDone = false
      intro = null
      inGap = false
      gapBusy = false
      hovering = null
      bob = null
      setGap('none')
      Object.assign(sim, { gap: 0, gapLook: 0, gapFollow: 0, chase: 0 })
      sim.train.y = 0
      sim.train.pitch = 0
      for (const k of Object.keys(sim.fill)) sim.fill[k] = 0
      for (const k of Object.keys(sim.stop)) sim.stop[k] = 0
      Object.assign(sim.train, { x: fx, z: fz, angle: 0, shown: 0 })
      sim.drop.alpha = 0
      sim.focus = 0
      onStation(null)
      start()
    },
    dispose() {
      ctx.revert()
    },
  }
}

export type Controller = ReturnType<typeof createController>
