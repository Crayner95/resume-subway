import { STATIONS, type Pt } from '../data/journey'
import type { Track } from '../data/tracks'
import { EDGES, edgeKey, POINTS } from '../data/story'

/** Map units (the old 1240 × 500 SVG) to world units. */
export const SCALE = 1 / 40
export const toWorld = ([x, y]: Pt): [number, number] => [(x - 620) * SCALE, (y - 250) * SCALE]
export const W = (id: string) => toWorld(POINTS[id])

/**
 * Everything that moves lives here. GSAP writes these numbers; the 3D scene reads them every frame.
 * No React state, so animation never re-renders the tree.
 */
export const sim = {
  /** 0 = lights off, 1 = lit studio. */
  lights: 0,
  /** 0 = camera close on the first stop, 1 = normal follow distance. */
  camZoom: 0,
  /** 1 = the wide opening shot of the whole model. */
  overview: 1,
  /** 1 = camera panned down, so the model scrolls up into view as the prologue page reels away. */
  reel: 0,
  /** 1 = the camera is in the opening station; 0 = over the model. */
  station: 0,
  /** Camera push toward the poster as the ride starts. */
  stationPush: 0,
  stationLights: 0,
  posterOn: 0,
  /** Where the arriving train's nose is, along the platform. */
  trainX: -50,
  /** 0 = standing on the platform, 1 = riding along behind the train's cab. */
  rideCam: 0,
  /** The train's headlight beam, 0..1. */
  headlight: 0,
  /** The platform train's doors: 0 shut, 1 open. */
  doors: 0,
  /** 1 = camera riding just behind the city train (coming out of the tunnel portal). */
  chase: 0,
  /** The poster's face on screen, in CSS px (the printed page is pinned here). */
  posterRect: { x: 0, y: 0, w: 0, h: 0, visible: false },
  /** The train's silhouette on screen, in CSS px, so the poster's page can be cut away behind it. */
  trainRect: { x0: 0, y0: 0, x1: 0, y1: 0, on: false },
  /** Set to jump the camera instead of gliding (scene cuts). */
  snap: false,
  /** Where (in CSS px) the drop starts, high above the first stop: the prologue's dot flies here. */
  pixelScreen: { x: 0, y: 0 },
  /** 0 = following the train, 1 = close on the stop it's standing at. */
  focus: 0,
  /** The Mind-the-gap detour: 0 = up top, 1 = down in the secret room. `gapLook` settles the camera once inside. */
  gap: 0,
  gapLook: 0,
  /** In the cave: turn the view from the river toward the train as it climbs away. */
  gapFollow: 0,
  /** 1 while the hop-in is on offer: the hole's rim pulses. */
  gapHint: 0,
  /** pitch: nose up (radians), for climbing out of the cave. */
  train: { x: 0, y: 0, z: 0, angle: 0, shown: 0, pitch: 0 },
  fill: Object.fromEntries(EDGES.map((e) => [edgeKey(e.a, e.b), 0])) as Record<string, number>,
  stop: Object.fromEntries([...STATIONS.map((s) => s.id), 'team'].map((id) => [id, 0])) as Record<string, number>,
  drop: { y: 0.9, size: 0.05, sx: 1, sy: 1, cube: 1, alpha: 0, warm: 0 },
  splash: Array.from({ length: 6 }, () => ({ x: 0, y: 0, z: 0, s: 0 })),
  ripples: Array.from({ length: 3 }, () => ({ s: 0, a: 0 })),
}

export type Sim = typeof sim

/** Where the tunnel out of the opening station ends, in station space (x along the track). */
export const TUNNEL_END = 380

/** The opening station sits far behind the model, facing away from it. */
export const STATION = { x: 0, z: 70 }
/** Station space (looking down -z at the poster wall) to world space. */
export const stationToWorld = (x: number, y: number, z: number): [number, number, number] => [STATION.x - x, y, STATION.z - z]

/** The poster across the tracks, in station space. px is its printed size in CSS pixels. */
export const POSTER = {
  land: { x: 2.2, y: 3.45, w: 7.8, h: 4.42, px: [1080, 612] as const, cam: [0.6, 3.2, 7.4], look: [1, 3.1, -6.95], trainStop: 0.4 },
  port: { x: 0.6, y: 3.8, w: 4.4, h: 6.36, px: [540, 780] as const, cam: [0.6, 3.8, 7.6], look: [0.6, 3.8, -6.95], trainStop: -0.35 },
  /** Short landscape screens (phones turned sideways): a bigger poster, seen from nearer the platform edge. */
  short: { x: 1.9, y: 3.65, w: 9.2, h: 5.21, px: [760, 430] as const, cam: [0.6, 2.7, 5.4], look: [1.7, 3.15, -6.95], trainStop: -0.7 },
}
export type PosterLayout = keyof typeof POSTER
/** Screens this short (phones held sideways) get the compact layouts. */
export const SHORT_QUERY = '(max-height: 500px)'
export const posterLayout = (portrait: boolean): PosterLayout =>
  portrait ? 'port' : window.matchMedia(SHORT_QUERY).matches ? 'short' : 'land'


/**
 * Where the line comes up into the city: a tunnel portal just west of the first stop.
 * mouth is its opening (facing east), back its far end; the train starts inside, at `start`.
 */
export const PORTAL = (() => {
  const [, z] = toWorld([60, 420])
  return { mouth: -14.5, back: -16.3, z, start: -15.45, halfW: 0.75, height: 0.75 }
})()
/** The stretch of track inside the portal, in map units (it runs on into the first stop's line). */
export const PORTAL_TRACK: Track = { line: 'E', pts: [[620 + PORTAL.back * 40 - 4, 420], [60, 420]] }

/** The hole in the board, in the middle of the 2017–19 gap. */
export const GAP_MAP: Pt = [245, 420]
export const GAP = (() => {
  const [x, z] = toWorld(GAP_MAP)
  const floor = -3.25
  const roomW = 6
  // The ramp that climbs from the cave floor into a tunnel in the east wall, toward the next stop.
  const ramp = { x0: x + 1.25, x1: x + roomW / 2 + 0.15, y0: floor, y1: floor + 1.25 }
  return { x, z, holeW: 1.3, holeD: 0.9, floor, ceiling: -1.1, roomW, roomD: 4.8, ramp }
})()

// Dev only: lets a headless test read the show's state.
if (import.meta.env.DEV) Object.assign(window, { __sim: sim })
