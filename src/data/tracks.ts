import type { LineId, Pt } from './journey'

export type Track = { line: LineId; pts: Pt[]; dashed?: boolean }

/** Every piece of track on the map, in landscape coordinates (viewBox 1240 × 500). */
export const TRACKS: Track[] = [
  { line: 'E', pts: [[60, 420], [200, 420]] },
  { line: 'E', pts: [[200, 420], [290, 420]], dashed: true },
  // Education rises to meet Code at the certificate, where Design begins.
  { line: 'E', pts: [[290, 420], [680, 420], [800, 300]] },
  { line: 'C', pts: [[520, 420], [640, 300], [800, 300]] },
  { line: 'D', pts: [[800, 300], [800, 220], [880, 140], [1080, 140]] },
  { line: 'D', pts: [[980, 140], [1040, 200], [1080, 200]] },
  { line: 'D', pts: [[1080, 140], [1180, 170]], dashed: true },
  { line: 'D', pts: [[1080, 200], [1180, 170]], dashed: true },
]

export const MAP_W = 1240
export const MAP_H = 500

/** Phones get the map turned so time runs top to bottom. */
export function project(p: Pt, portrait: boolean): Pt {
  return portrait ? [MAP_H - p[1], p[0]] : p
}

export function pathD(pts: Pt[], portrait: boolean) {
  return pts
    .map((p, i) => {
      const [x, y] = project(p, portrait)
      return `${i ? 'L' : 'M'}${x} ${y}`
    })
    .join(' ')
}
