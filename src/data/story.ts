import { LINES, NODES, type LineId, type Pt } from './journey'

/** Extra track points the ride needs on top of the stations. */
export const POINTS: Record<string, Pt> = {
  ...NODES,
  origin: [60, 420],
  g1: [200, 420],
  g2: [290, 420],
  e1: [680, 420],
  team: [1180, 170],
}

/** Each piece of track the train can colour, drawn from `a` to `b`. */
export type Edge = { a: string; b: string; line: LineId; dashed?: boolean }

export const EDGES: Edge[] = [
  { a: 'origin', b: 'reichman', line: 'E' },
  { a: 'reichman', b: 'g1', line: 'E' },
  { a: 'g1', b: 'g2', line: 'E', dashed: true },
  { a: 'g2', b: 'marangoni', line: 'E' },
  { a: 'marangoni', b: 'itc', line: 'E' },
  { a: 'itc', b: 'e1', line: 'E' },
  { a: 'e1', b: 'google', line: 'E' },
  { a: 'itc', b: 'c1', line: 'C' },
  { a: 'c1', b: 'moveo', line: 'C' },
  { a: 'moveo', b: 'google', line: 'C' },
  { a: 'google', b: 'd1', line: 'D' },
  { a: 'd1', b: 'd2', line: 'D' },
  { a: 'd2', b: 'gis', line: 'D' },
  { a: 'gis', b: 'fork', line: 'D' },
  { a: 'fork', b: 'cyber', line: 'D' },
  { a: 'fork', b: 'k1', line: 'D' },
  { a: 'k1', b: 'knock', line: 'D' },
  { a: 'knock', b: 'team', line: 'D', dashed: true },
]

export const edgeKey = (a: string, b: string) => `${a}|${b}`
export const EDGE_BY_KEY: Record<string, Edge> = Object.fromEntries(EDGES.map((e) => [edgeKey(e.a, e.b), e]))

/** Find the edge between two points, and whether we cross it in its drawing direction. */
export function findEdge(u: string, v: string): { edge: Edge; forward: boolean } | null {
  const f = EDGE_BY_KEY[edgeKey(u, v)]
  if (f) return { edge: f, forward: true }
  const r = EDGE_BY_KEY[edgeKey(v, u)]
  if (r) return { edge: r, forward: false }
  return null
}

export type Step = {
  stop: string
  /** The ride from the previous stop, in order. */
  route: string[]
  /** Track that fills in on arrival without the train riding it. */
  extras?: string[]
}

/** One press of → moves one step. Step 0 is where the drop lands. */
export const STEPS: Step[] = [
  { stop: 'reichman', route: ['reichman'], extras: [edgeKey('origin', 'reichman')] },
  { stop: 'marangoni', route: ['reichman', 'g1', 'g2', 'marangoni'] },
  { stop: 'itc', route: ['marangoni', 'itc'] },
  { stop: 'moveo', route: ['itc', 'c1', 'moveo'] },
  // The turning point: Code arrives from Moveo, and the Education line lights up to meet it.
  { stop: 'google', route: ['moveo', 'google'], extras: [edgeKey('itc', 'e1'), edgeKey('e1', 'google')] },
  { stop: 'gis', route: ['google', 'd1', 'd2', 'gis'] },
  { stop: 'cyber', route: ['gis', 'fork', 'cyber'] },
  { stop: 'knock', route: ['cyber', 'fork', 'k1', 'knock'] },
  { stop: 'team', route: ['knock', 'team'] },
]

/** The step that first colours each edge, so riding back only erases what that step drew. */
export const EDGE_OWNER: Record<string, number> = (() => {
  const owner: Record<string, number> = {}
  STEPS.forEach((s, i) => {
    for (let j = 1; j < s.route.length; j++) {
      const hit = findEdge(s.route[j - 1], s.route[j])
      if (hit) owner[edgeKey(hit.edge.a, hit.edge.b)] ??= i
    }
    for (const k of s.extras ?? []) owner[k] ??= i
  })
  return owner
})()

type Mode = 'above' | 'below' | 'right' | 'left' | 'aboveRight' | 'belowRight'

/** Where each stop's name sits, on a wide screen and on an upright phone. */
export const LABEL_MODE: Record<string, { land: Mode; port: Mode }> = {
  reichman: { land: 'below', port: 'right' },
  marangoni: { land: 'below', port: 'right' },
  itc: { land: 'below', port: 'right' },
  moveo: { land: 'above', port: 'right' },
  google: { land: 'right', port: 'aboveRight' },
  gis: { land: 'below', port: 'right' },
  cyber: { land: 'above', port: 'right' },
  knock: { land: 'below', port: 'left' },
  team: { land: 'above', port: 'below' },
}

export function labelOffset(mode: Mode): { dx: number; dy: number; anchor: 'start' | 'middle' | 'end' } {
  switch (mode) {
    case 'above': return { dx: 0, dy: -40, anchor: 'middle' }
    case 'below': return { dx: 0, dy: 34, anchor: 'middle' }
    case 'right': return { dx: 26, dy: -2, anchor: 'start' }
    case 'left': return { dx: -26, dy: -2, anchor: 'end' }
    case 'aboveRight': return { dx: 14, dy: -24, anchor: 'start' }
    case 'belowRight': return { dx: 16, dy: 34, anchor: 'start' }
  }
}

export const lineColor = (l: LineId) => LINES[l].color
