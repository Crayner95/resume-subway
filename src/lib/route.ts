import { EDGES, NODES, type Pt } from '../data/journey'

const dist = (a: Pt, b: Pt) => Math.hypot(b[0] - a[0], b[1] - a[1])

const adjacency: Record<string, string[]> = {}
for (const [a, b] of EDGES) {
  ;(adjacency[a] ??= []).push(b)
  ;(adjacency[b] ??= []).push(a)
}

/** Shortest route along the track between two nodes (Dijkstra; the network is tiny). */
export function shortestRoute(from: string, to: string): { ids: string[]; length: number } {
  const d: Record<string, number> = {}
  const prev: Record<string, string | undefined> = {}
  const open = new Set(Object.keys(NODES))
  for (const k of open) d[k] = Infinity
  d[from] = 0

  while (open.size) {
    let u = ''
    let best = Infinity
    for (const k of open) if (d[k] < best) { best = d[k]; u = k }
    if (!u || u === to) break
    open.delete(u)
    for (const v of adjacency[u] ?? []) {
      const alt = d[u] + dist(NODES[u], NODES[v])
      if (alt < d[v]) { d[v] = alt; prev[v] = u }
    }
  }

  const ids = [to]
  let cur = to
  while (cur !== from) {
    const p = prev[cur]
    if (!p) return { ids: [from], length: 0 }
    ids.unshift(p)
    cur = p
  }
  return { ids, length: d[to] }
}

export type Polyline = {
  total: number
  cum: number[]
  at: (s: number) => { x: number; y: number; angle: number; seg: number }
}

/** Arc-length sampler over a list of points. `seg` is the index of the point the train is heading to. */
export function polyline(pts: Pt[]): Polyline {
  const cum = [0]
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + dist(pts[i - 1], pts[i]))
  const total = cum[cum.length - 1]

  const at = (s: number) => {
    if (pts.length < 2) return { x: pts[0][0], y: pts[0][1], angle: 0, seg: 0 }
    let i = 1
    while (i < cum.length - 1 && cum[i] < s) i++
    const a = pts[i - 1]
    const b = pts[i]
    const len = cum[i] - cum[i - 1] || 1
    const t = Math.min(1, Math.max(0, (s - cum[i - 1]) / len))
    return {
      x: a[0] + (b[0] - a[0]) * t,
      y: a[1] + (b[1] - a[1]) * t,
      angle: (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI,
      seg: i,
    }
  }
  return { total, cum, at }
}

export { dist }
