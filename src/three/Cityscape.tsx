import { useFrame } from '@react-three/fiber'
import { useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { STATIONS, type LineId } from '../data/journey'
import { TRACKS } from '../data/tracks'
import { GAP, PORTAL, PORTAL_TRACK, sim, toWorld, W } from './sim'

/**
 * The city at dusk. One street grid drives everything: the ground, the buildings, parks, street
 * lights and traffic. Buildings are a single instanced mesh whose shader draws real window grids
 * (any height, crisp up close) and lights them up around each station as the ride reaches it.
 */

// --- Grid ------------------------------------------------------------------------------------

/** Block pitch (street centre to street centre), street width, and lots per block side. */
const P = 2.76
const S = 0.42
const LOTS = 3
const LOT = (P - S) / LOTS
/** How far the city runs (it fades into the haze long before the edge). */
const RX = 46
const RZ = 30
/** Street furniture and traffic only where the camera can see them. */
const NEAR_X = 30
const NEAR_Z = 19

const STOP_IDS = [...STATIONS.map((s) => s.id), 'team']
/** One wake value per stop, plus one for the far city (overall progress). */
const WAKES = STOP_IDS.length + 1
const FAR = STOP_IDS.length

function mulberry(seed: number) {
  let a = seed
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

type Seg = { ax: number; az: number; bx: number; bz: number; line: LineId }
const SEGS: Seg[] = [...TRACKS, PORTAL_TRACK].flatMap((t) =>
  t.pts.slice(1).map((p, i) => {
    const [ax, az] = toWorld(t.pts[i])
    const [bx, bz] = toWorld(p)
    return { ax, az, bx, bz, line: t.line }
  }),
)
function segDist(px: number, pz: number, s: Seg) {
  const dx = s.bx - s.ax
  const dz = s.bz - s.az
  const t = Math.max(0, Math.min(1, ((px - s.ax) * dx + (pz - s.az) * dz) / (dx * dx + dz * dz || 1)))
  return Math.hypot(px - (s.ax + dx * t), pz - (s.az + dz * t))
}
function nearestTrack(x: number, z: number) {
  let best = Infinity
  let line: LineId = 'E'
  for (const s of SEGS) {
    const d = segDist(x, z, s)
    if (d < best) {
      best = d
      line = s.line
    }
  }
  return { dist: best, line }
}
const STOPS = STOP_IDS.map((id) => W(id))
function nearestStop(x: number, z: number) {
  let best = Infinity
  let idx = 0
  STOPS.forEach(([sx, sz], i) => {
    const d = Math.hypot(x - sx, z - sz)
    if (d < best) {
      best = d
      idx = i
    }
  })
  return { dist: best, idx }
}
/** The tunnel portal's footprint, west of the first stop. */
const inPortal = (x: number, z: number) => x > PORTAL.back - 0.45 && x < PORTAL.mouth + 0.7 && Math.abs(z - PORTAL.z) < PORTAL.halfW + 0.4
const inHole = (x: number, z: number, pad = 0) => Math.abs(x - GAP.x) < GAP.holeW / 2 + pad && Math.abs(z - GAP.z) < GAP.holeD / 2 + pad

// --- Districts -------------------------------------------------------------------------------

/** 0 campus (Education), 1 glass towers (Code), 2 creative quarter (Design). */
const KIND: Record<LineId, number> = { E: 0, C: 1, D: 2 }
const FACADES = [
  ['#b49a7f', '#a4826a', '#c3b49c', '#9d8f80', '#b8a48d'],
  ['#4a5668', '#536176', '#5d6a7c', '#46505f', '#62728a'],
  ['#a8705c', '#55857f', '#b39a66', '#8a80a8', '#c9c2b6', '#6a8296'],
]

type Building = { x: number; z: number; w: number; d: number; h: number; kind: number; wake: number; color: string; seed: number }
type Park = { x: number; z: number }

function plan() {
  const rnd = mulberry(11)
  const buildings: Building[] = []
  const parks: Park[] = []
  for (let bx = Math.floor(-RX / P); bx <= Math.ceil(RX / P); bx++)
    for (let bz = Math.floor(-RZ / P); bz <= Math.ceil(RZ / P); bz++)
      for (let i = 0; i < LOTS; i++)
        for (let j = 0; j < LOTS; j++) {
          const x = bx * P + S / 2 + (i + 0.5) * LOT
          const z = bz * P + S / 2 + (j + 0.5) * LOT
          if (Math.abs(x) > RX || Math.abs(z) > RZ) continue
          const track = nearestTrack(x, z)
          const stop = nearestStop(x, z)
          if (track.dist < 0.62 || stop.dist < 1.35 || inHole(x, z, 0.5) || inPortal(x, z)) continue
          const kind = KIND[track.line]
          const near = Math.hypot(x, z) < 24
          // Parks: campus greens, and the odd square elsewhere.
          if (rnd() < (kind === 0 ? 0.2 : kind === 2 ? 0.09 : 0.04)) {
            if (near) parks.push({ x, z })
            continue
          }
          const away = Math.min(1, track.dist / 5)
          const r = rnd()
          let h: number
          if (kind === 0) h = rnd() < 0.1 ? 0.9 + r * 0.6 : 0.22 + r * 0.5
          else if (kind === 1) h = (0.5 + r ** 1.8 * 2.2) * (0.5 + away * 0.5)
          else h = 0.35 + r * 1.05
          h *= 0.75 + away * 0.45
          const margin = kind === 1 ? 0.06 + rnd() * 0.08 : 0.09 + rnd() * 0.14
          const pal = FACADES[kind]
          buildings.push({
            x: x + (rnd() - 0.5) * 0.04,
            z: z + (rnd() - 0.5) * 0.04,
            w: LOT - margin - rnd() * 0.06,
            d: LOT - margin - rnd() * 0.06,
            h,
            kind,
            wake: stop.dist < 7.5 ? stop.idx : FAR,
            color: pal[Math.floor(rnd() * pal.length)],
            seed: rnd(),
          })
        }
  return { buildings, parks }
}

// --- Building shader -------------------------------------------------------------------------

function buildingMaterial(wakes: { value: number[] }, lights: { value: number }) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.82, metalness: 0 })
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uWake = wakes
    sh.uniforms.uLights = lights
    sh.vertexShader = sh.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        attribute float aSeed; attribute float aKind; attribute float aWake;
        uniform float uWake[${WAKES}];
        varying vec3 vCityP; varying vec3 vCityN; varying float vCityH; varying float vSeed; varying float vKind; varying float vWake;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vec3 cSc = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
        vCityP = position * cSc; vCityN = normal; vCityH = cSc.y; vSeed = aSeed; vKind = aKind;
        float cw = 0.0;
        for (int i = 0; i < ${WAKES}; i++) { if (float(i) == aWake) cw = uWake[i]; }
        vWake = cw;`,
      )
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uLights;
        varying vec3 vCityP; varying vec3 vCityN; varying float vCityH; varying float vSeed; varying float vKind; varying float vWake;
        float cityHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float cWall = 1.0 - step(0.5, abs(vCityN.y));
        float cFaceX = step(0.5, abs(vCityN.x));
        vec2 cfc = vec2(mix(vCityP.x, vCityP.z, cFaceX), vCityP.y + vCityH * 0.5);
        float cGlassK = step(0.5, vKind) * step(vKind, 1.5);
        float fH = mix(0.075, 0.052, cGlassK);
        float cWd = mix(0.085, 0.048, cGlassK);
        vec2 cc = cfc / vec2(cWd, fH);
        vec2 cid = floor(cc);
        vec2 cf = fract(cc);
        vec2 mg = mix(vec2(0.24, 0.27), vec2(0.07, 0.13), cGlassK);
        float cWin = step(mg.x, cf.x) * step(cf.x, 1.0 - mg.x) * step(mg.y, cf.y) * step(cf.y, 1.0 - mg.y);
        cWin *= step(0.07, cfc.y) * step(cfc.y, vCityH - 0.045) * cWall;
        float cFace = vCityN.x * 3.0 + vCityN.z * 7.0;
        float cR = cityHash(vec3(cid + 0.5, vSeed * 91.7 + cFace));
        float cLitFrac = 0.03 + 0.42 * vWake;
        float cLit = cWin * step(cR, cLitFrac);
        // Far away a window is smaller than a pixel: fade the grid into its average so it doesn't shimmer.
        float cCov = (1.0 - 2.0 * mg.x) * (1.0 - 2.0 * mg.y) * cWall * step(0.07, cfc.y);
        float cAA = clamp(1.6 - max(fwidth(cc.x), fwidth(cc.y)) * 2.2, 0.0, 1.0);
        cWin = mix(cCov, cWin, cAA);
        cLit = mix(cCov * cLitFrac, cLit, cAA);
        // Glass towers: dark curtain wall with thin mullions; masonry: windows set into the facade.
        vec3 cGlass = mix(vec3(0.035, 0.04, 0.05), vec3(0.07, 0.09, 0.12), cGlassK);
        diffuseColor.rgb = mix(diffuseColor.rgb, cGlass, cWin);
        // Roofs a touch darker, with a lighter parapet line.
        float cRoof = 1.0 - cWall;
        diffuseColor.rgb *= mix(1.0, 0.72, cRoof);
        float cParapet = cWall * step(vCityH - 0.022, cfc.y);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.25, cParapet);`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        roughnessFactor = mix(roughnessFactor, 0.35, cGlassK);
        roughnessFactor = mix(roughnessFactor, 0.08, cWin);`,
      )
      .replace(
        '#include <metalnessmap_fragment>',
        `#include <metalnessmap_fragment>
        metalnessFactor = mix(metalnessFactor, 0.55, max(cGlassK, cWin * 0.6));`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        float cTone = cityHash(vec3(cid.yx + 3.1, vSeed * 13.0));
        vec3 cWarm = mix(vec3(1.0, 0.66, 0.36), vec3(1.0, 0.86, 0.66), cTone);
        vec3 cCool = mix(vec3(0.72, 0.84, 1.0), vec3(0.98, 0.95, 0.88), cTone);
        // Lit rooms aren't flat: brighter toward the ceiling.
        float cRoom = 0.75 + 0.35 * cf.y;
        totalEmissiveRadiance += cLit * mix(cWarm, cCool, cGlassK) * (0.35 + 0.65 * cTone) * cRoom * uLights;
        // A lit crown on the glass towers.
        float cCrown = cGlassK * cWall * step(vCityH - 0.03, cfc.y) * step(cfc.y, vCityH - 0.014);
        totalEmissiveRadiance += cCrown * vec3(0.55, 0.78, 1.0) * (0.35 + 1.3 * vWake) * uLights;`,
      )
  }
  m.customProgramCacheKey = () => 'city-buildings-v1'
  return m
}

// --- Ground ----------------------------------------------------------------------------------

/** One block of street, drawn once and tiled: asphalt, lane markings, crosswalks, kerbs, pavement. */
function streetTile() {
  const N = 1024
  const k = N / P
  const c = document.createElement('canvas')
  c.width = c.height = N
  const g = c.getContext('2d')!
  g.fillStyle = '#25272c'
  g.fillRect(0, 0, N, N)
  // Asphalt grain.
  const rnd = mulberry(3)
  for (let i = 0; i < 26000; i++) {
    const v = 30 + rnd() * 22
    g.fillStyle = `rgb(${v},${v + 1},${v + 4})`
    g.fillRect(rnd() * N, rnd() * N, 1.5, 1.5)
  }
  const half = (S / 2) * k
  // Pavement and kerb around the block.
  g.fillStyle = '#4a4b4f'
  g.fillRect(half, half, N - 2 * half, N - 2 * half)
  g.fillStyle = '#5c5d61'
  g.fillRect(half, half, N - 2 * half, 3)
  g.fillRect(half, N - half - 3, N - 2 * half, 3)
  g.fillRect(half, half, 3, N - 2 * half)
  g.fillRect(N - half - 3, half, 3, N - 2 * half)
  // Paving joints.
  g.strokeStyle = 'rgba(0,0,0,0.18)'
  g.lineWidth = 1
  for (let p = half; p < N - half; p += 0.09 * k) {
    g.beginPath(); g.moveTo(p, half); g.lineTo(p, half + 0.11 * k); g.stroke()
    g.beginPath(); g.moveTo(p, N - half); g.lineTo(p, N - half - 0.11 * k); g.stroke()
    g.beginPath(); g.moveTo(half, p); g.lineTo(half + 0.11 * k, p); g.stroke()
    g.beginPath(); g.moveTo(N - half, p); g.lineTo(N - half - 0.11 * k, p); g.stroke()
  }
  // The lot area inside the pavement: darker courtyards.
  const inner = half + 0.11 * k
  g.fillStyle = '#3a3b3f'
  g.fillRect(inner, inner, N - 2 * inner, N - 2 * inner)
  // Dashed centre lines (the street centre is the tile edge, so draw both halves).
  g.fillStyle = '#8a8270'
  const dash = 0.09 * k
  for (let p = half + 0.18 * k; p < N - half - 0.18 * k; p += dash * 2) {
    for (const e of [0, N]) {
      g.fillRect(p, e - 2, dash, 4)
      g.fillRect(e - 2, p, 4, dash)
    }
  }
  // Zebra crossings just beyond each intersection, on both streets.
  g.fillStyle = '#8f8c85'
  const stripe = 0.022 * k
  const len = 0.15 * k
  for (const e of [0, N])
    for (const at of [half + 6, N - half - 6 - len])
      for (let s = -half + 8; s < half - 8; s += stripe * 2) {
        g.fillRect(at, e + s, len, stripe) // across the street running along x
        g.fillRect(e + s, at, stripe, len) // across the street running along z
      }
  const t = new THREE.CanvasTexture(c)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 16
  return t
}

function Ground() {
  const geo = useMemo(() => {
    const shape = new THREE.Shape()
    shape.moveTo(-RX - 30, -RZ - 30)
    shape.lineTo(RX + 30, -RZ - 30)
    shape.lineTo(RX + 30, RZ + 30)
    shape.lineTo(-RX - 30, RZ + 30)
    const hole = new THREE.Path()
    // ShapeGeometry is in x/y; after rotating flat, y becomes -z.
    const L = GAP.x - GAP.holeW / 2
    const R = GAP.x + GAP.holeW / 2
    const B = -(GAP.z + GAP.holeD / 2)
    const T = -(GAP.z - GAP.holeD / 2)
    hole.moveTo(L, B)
    hole.lineTo(L, T)
    hole.lineTo(R, T)
    hole.lineTo(R, B)
    shape.holes.push(hole)
    const g = new THREE.ShapeGeometry(shape)
    g.rotateX(-Math.PI / 2)
    const pos = g.attributes.position
    const uv = new Float32Array(pos.count * 2)
    for (let i = 0; i < pos.count; i++) {
      uv[i * 2] = pos.getX(i) / P
      uv[i * 2 + 1] = pos.getZ(i) / P
    }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
    return g
  }, [])
  const tex = useMemo(() => streetTile(), [])
  return (
    <mesh geometry={geo} position-y={0.004} receiveShadow>
      <meshStandardMaterial map={tex} roughness={0.78} metalness={0.05} />
    </mesh>
  )
}

// --- The city --------------------------------------------------------------------------------

export function Cityscape() {
  const { buildings, parks } = useMemo(() => plan(), [])
  const wakes = useMemo(() => ({ value: new Array(WAKES).fill(0) as number[] }), [])
  const lights = useMemo(() => ({ value: 0 }), [])
  const mat = useMemo(() => buildingMaterial(wakes, lights), [wakes, lights])
  const ref = useRef<THREE.InstancedMesh>(null)

  useLayoutEffect(() => {
    const mesh = ref.current!
    const m = new THREE.Matrix4()
    const q = new THREE.Quaternion()
    const col = new THREE.Color()
    const seed = new Float32Array(buildings.length)
    const kind = new Float32Array(buildings.length)
    const wake = new Float32Array(buildings.length)
    buildings.forEach((b, i) => {
      m.compose(new THREE.Vector3(b.x, b.h / 2, b.z), q, new THREE.Vector3(b.w, b.h, b.d))
      mesh.setMatrixAt(i, m)
      mesh.setColorAt(i, col.set(b.color))
      seed[i] = b.seed
      kind[i] = b.kind
      wake[i] = b.wake
    })
    mesh.geometry.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 1))
    mesh.geometry.setAttribute('aKind', new THREE.InstancedBufferAttribute(kind, 1))
    mesh.geometry.setAttribute('aWake', new THREE.InstancedBufferAttribute(wake, 1))
    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    mesh.computeBoundingSphere()
  }, [buildings])

  useFrame((_, dt) => {
    // Each neighbourhood wakes as the ride reaches its stop; the far city follows overall progress.
    const k = 1 - Math.exp(-dt * 0.9)
    let sum = 0
    STOP_IDS.forEach((id, i) => {
      const t = sim.stop[id] ?? 0
      wakes.value[i] += (t - wakes.value[i]) * k
      sum += wakes.value[i]
    })
    wakes.value[FAR] = 0.15 + (sum / STOP_IDS.length) * 0.85
    lights.value = sim.lights
  })

  return (
    <group>
      <Ground />
      <instancedMesh ref={ref} args={[undefined, mat, buildings.length]} castShadow receiveShadow>
        <boxGeometry />
      </instancedMesh>
      <Rooftops buildings={buildings} />
      <Parks parks={parks} />
      <StreetLights />
      <Traffic />
      <Beacons buildings={buildings} />
      <Sky />
    </group>
  )
}

/** AC units and water tanks on the low and mid-rise roofs. */
function Rooftops({ buildings }: { buildings: Building[] }) {
  const boxes = useRef<THREE.InstancedMesh>(null)
  const tanks = useRef<THREE.InstancedMesh>(null)
  const { boxMats, tankMats } = useMemo(() => {
    const rnd = mulberry(5)
    const boxMats: THREE.Matrix4[] = []
    const tankMats: THREE.Matrix4[] = []
    const q = new THREE.Quaternion()
    for (const b of buildings) {
      if (Math.hypot(b.x, b.z) > 26 || b.kind === 1 || rnd() < 0.35) continue
      const n = 1 + Math.floor(rnd() * 3)
      for (let i = 0; i < n; i++) {
        const s = 0.05 + rnd() * 0.06
        boxMats.push(new THREE.Matrix4().compose(
          new THREE.Vector3(b.x + (rnd() - 0.5) * (b.w - 0.15), b.h + s * 0.35, b.z + (rnd() - 0.5) * (b.d - 0.15)), q, new THREE.Vector3(s, s * 0.7, s * 0.8)))
      }
      if (b.kind === 0 && rnd() < 0.35) {
        tankMats.push(new THREE.Matrix4().compose(
          new THREE.Vector3(b.x + (rnd() - 0.5) * (b.w - 0.2), b.h + 0.07, b.z + (rnd() - 0.5) * (b.d - 0.2)), q, new THREE.Vector3(0.05, 0.07, 0.05)))
      }
    }
    return { boxMats, tankMats }
  }, [buildings])
  useLayoutEffect(() => {
    boxMats.forEach((m, i) => boxes.current!.setMatrixAt(i, m))
    tankMats.forEach((m, i) => tanks.current!.setMatrixAt(i, m))
    boxes.current!.instanceMatrix.needsUpdate = true
    tanks.current!.instanceMatrix.needsUpdate = true
    boxes.current!.computeBoundingSphere()
    tanks.current!.computeBoundingSphere()
  }, [boxMats, tankMats])
  return (
    <>
      <instancedMesh ref={boxes} args={[undefined, undefined, boxMats.length]} castShadow receiveShadow>
        <boxGeometry />
        <meshStandardMaterial color="#8d8f94" roughness={0.55} metalness={0.4} />
      </instancedMesh>
      <instancedMesh ref={tanks} args={[undefined, undefined, tankMats.length]} castShadow>
        <cylinderGeometry args={[1, 1, 2, 14]} />
        <meshStandardMaterial color="#6e5a48" roughness={0.8} />
      </instancedMesh>
    </>
  )
}

/** Lawns with trees. */
function Parks({ parks }: { parks: Park[] }) {
  const lawns = useRef<THREE.InstancedMesh>(null)
  const crowns = useRef<THREE.InstancedMesh>(null)
  const trunks = useRef<THREE.InstancedMesh>(null)
  const trees = useMemo(() => {
    const rnd = mulberry(9)
    const out: { x: number; z: number; s: number; c: string }[] = []
    const greens = ['#2f4d33', '#3a5a36', '#27412c', '#47603a', '#355236']
    for (const p of parks) {
      const n = 3 + Math.floor(rnd() * 4)
      for (let i = 0; i < n; i++) {
        out.push({ x: p.x + (rnd() - 0.5) * (LOT - 0.22), z: p.z + (rnd() - 0.5) * (LOT - 0.22), s: 0.07 + rnd() * 0.06, c: greens[Math.floor(rnd() * greens.length)] })
      }
    }
    return out
  }, [parks])
  useLayoutEffect(() => {
    const m = new THREE.Matrix4()
    const q = new THREE.Quaternion()
    const col = new THREE.Color()
    parks.forEach((p, i) => {
      m.compose(new THREE.Vector3(p.x, 0.012, p.z), q, new THREE.Vector3(LOT - 0.08, 0.012, LOT - 0.08))
      lawns.current!.setMatrixAt(i, m)
    })
    trees.forEach((t, i) => {
      m.compose(new THREE.Vector3(t.x, 0.06 + t.s * 1.4, t.z), q, new THREE.Vector3(t.s, t.s * 1.25, t.s))
      crowns.current!.setMatrixAt(i, m)
      crowns.current!.setColorAt(i, col.set(t.c))
      m.compose(new THREE.Vector3(t.x, 0.05, t.z), q, new THREE.Vector3(0.012, 0.05, 0.012))
      trunks.current!.setMatrixAt(i, m)
    })
    for (const r of [lawns, crowns, trunks]) {
      r.current!.instanceMatrix.needsUpdate = true
      r.current!.computeBoundingSphere()
    }
    if (crowns.current!.instanceColor) crowns.current!.instanceColor.needsUpdate = true
  }, [parks, trees])
  return (
    <>
      <instancedMesh ref={lawns} args={[undefined, undefined, parks.length]} receiveShadow>
        <boxGeometry />
        <meshStandardMaterial color="#2c3f2c" roughness={1} />
      </instancedMesh>
      <instancedMesh ref={crowns} args={[undefined, undefined, trees.length]} castShadow receiveShadow>
        <icosahedronGeometry args={[1, 2]} />
        <meshStandardMaterial roughness={0.9} />
      </instancedMesh>
      <instancedMesh ref={trunks} args={[undefined, undefined, trees.length]} castShadow>
        <cylinderGeometry args={[1, 1, 2, 6]} />
        <meshStandardMaterial color="#3b2e24" roughness={1} />
      </instancedMesh>
    </>
  )
}

/** Sodium lamps along the pavements. */
function StreetLights() {
  const heads = useRef<THREE.InstancedMesh>(null)
  const poles = useRef<THREE.InstancedMesh>(null)
  const mat = useRef<THREE.MeshBasicMaterial>(null)
  const spots = useMemo(() => {
    const out: [number, number][] = []
    const edge = S / 2 + 0.05
    for (let bx = Math.floor(-NEAR_X / P); bx <= Math.ceil(NEAR_X / P); bx++)
      for (let bz = Math.floor(-NEAR_Z / P); bz <= Math.ceil(NEAR_Z / P); bz++) {
        const x0 = bx * P
        const z0 = bz * P
        for (let t = 0.6; t < P - 0.3; t += 1.5) {
          out.push([x0 + t, z0 + edge], [x0 + edge, z0 + t])
        }
      }
    return out.filter(([x, z]) => nearestTrack(x, z).dist > 0.3 && nearestStop(x, z).dist > 1 && !inHole(x, z, 0.3))
  }, [])
  useLayoutEffect(() => {
    const m = new THREE.Matrix4()
    const q = new THREE.Quaternion()
    spots.forEach(([x, z], i) => {
      m.compose(new THREE.Vector3(x, 0.13, z), q, new THREE.Vector3(0.016, 0.01, 0.016))
      heads.current!.setMatrixAt(i, m)
      m.compose(new THREE.Vector3(x, 0.065, z), q, new THREE.Vector3(0.006, 0.065, 0.006))
      poles.current!.setMatrixAt(i, m)
    })
    for (const r of [heads, poles]) {
      r.current!.instanceMatrix.needsUpdate = true
      r.current!.computeBoundingSphere()
    }
  }, [spots])
  const warm = useMemo(() => new THREE.Color(1.7, 1.15, 0.55), [])
  useFrame(() => mat.current?.color.copy(warm).multiplyScalar(sim.lights))
  return (
    <>
      <instancedMesh ref={heads} args={[undefined, undefined, spots.length]}>
        <sphereGeometry args={[1, 8, 6]} />
        <meshBasicMaterial ref={mat} toneMapped={false} />
      </instancedMesh>
      <instancedMesh ref={poles} args={[undefined, undefined, spots.length]}>
        <cylinderGeometry args={[1, 1, 2, 5]} />
        <meshStandardMaterial color="#2a2c30" roughness={0.6} metalness={0.5} />
      </instancedMesh>
    </>
  )
}

/** Cars on the streets: dark bodies, white headlights, red tail lights. */
function Traffic() {
  const bodies = useRef<THREE.InstancedMesh>(null)
  const fronts = useRef<THREE.InstancedMesh>(null)
  const backs = useRef<THREE.InstancedMesh>(null)
  const frontMat = useRef<THREE.MeshBasicMaterial>(null)
  const backMat = useRef<THREE.MeshBasicMaterial>(null)
  const cars = useMemo(() => {
    const rnd = mulberry(21)
    const palette = ['#1c1f26', '#2b2f38', '#5a5f68', '#7d1f22', '#d6d6d2', '#1f3a5a', '#3b3f45']
    return Array.from({ length: 130 }, () => {
      const alongX = rnd() < 0.5
      const span = alongX ? NEAR_X : NEAR_Z
      const lines = Math.floor((alongX ? NEAR_Z : NEAR_X) / P)
      const street = Math.round((rnd() * 2 - 1) * lines) * P
      const dir = rnd() < 0.5 ? 1 : -1
      return { alongX, street, dir, lane: dir * 0.075, t: (rnd() * 2 - 1) * span, span, speed: 0.35 + rnd() * 0.55, color: palette[Math.floor(rnd() * palette.length)] }
    })
  }, [])
  useLayoutEffect(() => {
    const col = new THREE.Color()
    cars.forEach((c, i) => bodies.current!.setColorAt(i, col.set(c.color)))
    if (bodies.current!.instanceColor) bodies.current!.instanceColor.needsUpdate = true
  }, [cars])
  const m = useMemo(() => new THREE.Matrix4(), [])
  const q = useMemo(() => new THREE.Quaternion(), [])
  const up = useMemo(() => new THREE.Vector3(0, 1, 0), [])
  const p = useMemo(() => new THREE.Vector3(), [])
  const sc = useMemo(() => new THREE.Vector3(), [])
  const head = useMemo(() => new THREE.Color(1.9, 1.85, 1.7), [])
  const tail = useMemo(() => new THREE.Color(1.5, 0.1, 0.07), [])
  useFrame((_, dt) => {
    const step = Math.min(dt, 0.1)
    cars.forEach((c, i) => {
      c.t += c.dir * c.speed * step
      if (c.t > c.span) c.t = -c.span
      if (c.t < -c.span) c.t = c.span
      const x = c.alongX ? c.t : c.street + c.lane
      const z = c.alongX ? c.street - c.lane : c.t
      // Out of sight under stations, the gap and track crossings' platforms.
      const hidden = inHole(x, z, 0.25) || nearestStop(x, z).dist < 0.9
      q.setFromAxisAngle(up, c.alongX ? (c.dir > 0 ? 0 : Math.PI) : c.dir > 0 ? -Math.PI / 2 : Math.PI / 2)
      const s = hidden ? 0 : 1
      m.compose(p.set(x, 0.028, z), q, sc.set(0.12 * s, 0.045 * s, 0.06 * s))
      bodies.current!.setMatrixAt(i, m)
      const fx = c.alongX ? c.dir * 0.062 : 0
      const fz = c.alongX ? 0 : c.dir * 0.062
      m.compose(p.set(x + fx, 0.03, z + fz), q, sc.set(0.006 * s, 0.012 * s, 0.05 * s))
      fronts.current!.setMatrixAt(i, m)
      m.compose(p.set(x - fx, 0.032, z - fz), q, sc.set(0.006 * s, 0.01 * s, 0.05 * s))
      backs.current!.setMatrixAt(i, m)
    })
    for (const r of [bodies, fronts, backs]) r.current!.instanceMatrix.needsUpdate = true
    frontMat.current?.color.copy(head).multiplyScalar(sim.lights)
    backMat.current?.color.copy(tail).multiplyScalar(sim.lights)
  })
  return (
    <>
      <instancedMesh ref={bodies} args={[undefined, undefined, cars.length]} castShadow frustumCulled={false}>
        <boxGeometry />
        <meshStandardMaterial roughness={0.25} metalness={0.6} />
      </instancedMesh>
      <instancedMesh ref={fronts} args={[undefined, undefined, cars.length]} frustumCulled={false}>
        <boxGeometry />
        <meshBasicMaterial ref={frontMat} toneMapped={false} />
      </instancedMesh>
      <instancedMesh ref={backs} args={[undefined, undefined, cars.length]} frustumCulled={false}>
        <boxGeometry />
        <meshBasicMaterial ref={backMat} toneMapped={false} />
      </instancedMesh>
    </>
  )
}

/** Red aviation lights on the tallest towers, blinking slowly. */
function Beacons({ buildings }: { buildings: Building[] }) {
  const ref = useRef<THREE.InstancedMesh>(null)
  const mat = useRef<THREE.MeshBasicMaterial>(null)
  const tops = useMemo(() => buildings.filter((b) => b.h > 2.1 && Math.hypot(b.x, b.z) < 26), [buildings])
  useLayoutEffect(() => {
    const m = new THREE.Matrix4()
    const q = new THREE.Quaternion()
    tops.forEach((b, i) => {
      m.compose(new THREE.Vector3(b.x, b.h + 0.03, b.z), q, new THREE.Vector3(0.022, 0.022, 0.022))
      ref.current!.setMatrixAt(i, m)
    })
    ref.current!.instanceMatrix.needsUpdate = true
    ref.current!.computeBoundingSphere()
  }, [tops])
  const red = useMemo(() => new THREE.Color(4, 0.25, 0.15), [])
  useFrame(({ clock }) => {
    const blink = Math.pow(Math.max(0, Math.sin(clock.elapsedTime * 2.2)), 6)
    mat.current?.color.copy(red).multiplyScalar((0.08 + blink) * sim.lights)
  })
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, Math.max(1, tops.length)]}>
      <sphereGeometry args={[1, 10, 8]} />
      <meshBasicMaterial ref={mat} toneMapped={false} />
    </instancedMesh>
  )
}

/** A dusk sky: deep blue overhead, a last warm glow on the horizon. */
function Sky() {
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        uniforms: { uLights: { value: 0 } },
        vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
        fragmentShader: `uniform float uLights; varying vec3 vDir;
          void main(){
            float y = vDir.y;
            vec3 horizon = vec3(0.78, 0.47, 0.36);
            vec3 band = vec3(0.30, 0.27, 0.40);
            vec3 zenith = vec3(0.05, 0.07, 0.14);
            vec3 c = mix(horizon, band, smoothstep(-0.02, 0.12, y));
            c = mix(c, zenith, smoothstep(0.12, 0.6, y));
            // warmer toward the sunset side
            c += vec3(0.18, 0.07, 0.0) * smoothstep(0.3, 1.0, -vDir.x) * (1.0 - smoothstep(0.0, 0.35, y));
            gl_FragColor = vec4(c * (0.04 + 0.96 * uLights), 1.0);
            #include <colorspace_fragment>
          }`,
      }),
    [],
  )
  useFrame(() => {
    mat.uniforms.uLights.value = sim.lights
  })
  return (
    <mesh material={mat} renderOrder={-1} frustumCulled={false}>
      <sphereGeometry args={[140, 32, 16]} />
    </mesh>
  )
}
