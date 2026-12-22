import { useFrame } from '@react-three/fiber'
import { useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { GAP, sim } from './sim'

/**
 * The gap: drop through the hole and you're in Guilin. A karst cave lit the way Reed Flute Cave
 * is, in jewel colours, opening onto the Li River at dawn: ink-wash peaks in the mist, their
 * reflections in still water, a bamboo raft drifting past. Red lanterns, osmanthus petals.
 *
 * The cave's colour light is baked into vertex colours (no extra real lights, which would cost
 * every frame of the city above). One warm lantern light, the room's old bulb, lights the train.
 */

const { x: X, z: Z, floor: F, ceiling: C, roomW: RW, roomD: RD, holeW: HW, holeD: HD, ramp: RAMP } = GAP
const RAMP_LEN = Math.hypot(RAMP.x1 - RAMP.x0, RAMP.y1 - RAMP.y0)
const RAMP_ANGLE = Math.atan2(RAMP.y1 - RAMP.y0, RAMP.x1 - RAMP.x0)
const H = C - F
/** The cave mouth, in the back wall. */
const MOUTH_Z = Z - RD / 2
const WATER_Y = F - 0.05
/** Everything beyond the mouth must stay below the model's base board. */
const VISTA_TOP = C - 0.06

// --- Helpers ---------------------------------------------------------------------------------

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

/** Smooth value noise, enough to make rock lumpy. */
function noise3(x: number, y: number, z: number) {
  const h = (i: number, j: number, k: number) => {
    const s = Math.sin(i * 127.1 + j * 311.7 + k * 74.7) * 43758.5453
    return s - Math.floor(s)
  }
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z)
  const xf = x - xi, yf = y - yi, zf = z - zi
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), w = zf * zf * (3 - 2 * zf)
  const l = (a: number, b: number, t: number) => a + (b - a) * t
  return l(
    l(l(h(xi, yi, zi), h(xi + 1, yi, zi), u), l(h(xi, yi + 1, zi), h(xi + 1, yi + 1, zi), u), v),
    l(l(h(xi, yi, zi + 1), h(xi + 1, yi, zi + 1), u), l(h(xi, yi + 1, zi + 1), h(xi + 1, yi + 1, zi + 1), u), v),
    w,
  )
}
const rocky = (x: number, y: number, z: number) => noise3(x * 2.1, y * 2.1, z * 2.1) * 0.65 + noise3(x * 6, y * 6, z * 6) * 0.35 - 0.5

/** Push every vertex out along its normal by rock noise. */
function displace(g: THREE.BufferGeometry, amount: number, keep?: (p: THREE.Vector3) => number) {
  g.computeVertexNormals()
  const pos = g.attributes.position
  const nor = g.attributes.normal
  const p = new THREE.Vector3()
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i)
    const k = keep ? keep(p) : 1
    const d = rocky(p.x, p.y, p.z) * amount * k
    pos.setXYZ(i, p.x + nor.getX(i) * d, p.y + nor.getY(i) * d, p.z + nor.getZ(i) * d)
  }
  g.computeVertexNormals()
  return g
}

/** Reed Flute style: coloured lights washing the rock from below, plus daylight from the mouth. */
const CAVE_LIGHTS: { p: [number, number, number]; c: string; i: number; r: number }[] = [
  { p: [X - 2.7, F + 0.15, Z - 1.3], c: '#d63c8e', i: 1.5, r: 2.4 },
  { p: [X + 2.7, F + 0.15, Z - 1.0], c: '#22b3c6', i: 1.5, r: 2.4 },
  { p: [X - 2.4, F + 0.1, Z + 1.6], c: '#4cc46a', i: 1.2, r: 2 },
  { p: [X + 2.4, F + 0.1, Z + 1.7], c: '#f0a23a', i: 1.3, r: 2 },
  { p: [X - 1.2, F + 1.4, Z - 0.6], c: '#ff5a2a', i: 0.7, r: 1.6 },
  { p: [X, F + 0.9, MOUTH_Z - 0.6], c: '#f1e3cf', i: 1.6, r: 3.2 },
  // Warm work lights at the tunnel up to the next stop.
  { p: [X + RW / 2 - 0.5, F + 1.9, Z + 0.2], c: '#ffbf7a', i: 1.1, r: 1.4 },
]
const ROCK = new THREE.Color('#8b8377')

/** Light the geometry once, into vertex colours. */
function bake(g: THREE.BufferGeometry, base = ROCK, ambient = 0.07) {
  const pos = g.attributes.position
  const nor = g.attributes.normal
  const out = new Float32Array(pos.count * 3)
  const lights = CAVE_LIGHTS.map((l) => ({ p: new THREE.Vector3(...l.p), c: new THREE.Color(l.c), i: l.i, r: l.r }))
  const p = new THREE.Vector3()
  const n = new THREE.Vector3()
  const L = new THREE.Vector3()
  const acc = new THREE.Color()
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i)
    n.fromBufferAttribute(nor, i)
    acc.setRGB(ambient, ambient * 0.95, ambient * 1.05)
    for (const l of lights) {
      L.subVectors(l.p, p)
      const d = L.length()
      const lambert = Math.max(0, n.dot(L.normalize())) * 0.8 + 0.2
      const fall = l.i / (1 + (d / l.r) ** 2 * 3)
      acc.r += l.c.r * lambert * fall
      acc.g += l.c.g * lambert * fall
      acc.b += l.c.b * lambert * fall
    }
    // A little grime variation in the stone itself.
    const grime = 0.8 + rocky(p.x * 1.7, p.y * 1.7, p.z * 1.7) * 0.5
    out[i * 3] = base.r * acc.r * grime
    out[i * 3 + 1] = base.g * acc.g * grime
    out[i * 3 + 2] = base.b * acc.b * grime
  }
  g.setAttribute('color', new THREE.BufferAttribute(out, 3))
  return g
}

const flat = (g: THREE.BufferGeometry) => {
  const n = g.index ? g.toNonIndexed() : g
  n.deleteAttribute('uv')
  return n
}

// --- The cave --------------------------------------------------------------------------------

function caveGeometry() {
  const parts: THREE.BufferGeometry[] = []
  const rnd = mulberry(17)

  // Side walls.
  {
    const g = new THREE.PlaneGeometry(RD + 0.4, H + 0.4, 40, 16)
    g.rotateY(Math.PI / 2)
    g.translate(X - RW / 2, (C + F) / 2, Z)
    parts.push(displace(g, 0.42))
  }
  // East wall, with the tunnel portal the ramp climbs into.
  {
    const s = new THREE.Shape()
    const w = RD / 2 + 0.2
    s.moveTo(-w, -0.5)
    s.lineTo(w, -0.5)
    s.lineTo(w, H + 0.2)
    s.lineTo(-w, H + 0.2)
    const portal = new THREE.Path()
    const pw = 0.34
    const base = RAMP.y1 - F - 0.12
    const ph = 0.6
    portal.moveTo(-pw, base)
    portal.lineTo(pw, base)
    portal.lineTo(pw, base + ph - pw)
    portal.absarc(0, base + ph - pw, pw, 0, Math.PI, false)
    portal.lineTo(-pw, base)
    s.holes.push(portal)
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.3, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.06, bevelSegments: 2, curveSegments: 16 })
    g.rotateY(Math.PI / 2)
    g.translate(X + RW / 2, F, Z)
    parts.push(displace(flat(g), 0.1, (p) => (Math.abs(p.z - Z) < 0.55 && p.y > RAMP.y1 - 0.2 && p.y < RAMP.y1 + 0.75 ? 0.15 : 1)))
  }
  // Front wall (behind the camera, but seen in the dive).
  {
    const g = new THREE.PlaneGeometry(RW + 0.4, H + 0.4, 30, 12)
    g.rotateY(Math.PI)
    g.translate(X, (C + F) / 2, Z + RD / 2)
    parts.push(displace(g, 0.3))
  }
  // Ceiling, around the hole the train drops through (kept smooth near the hole).
  {
    const g = new THREE.PlaneGeometry(RW + 0.4, RD + 0.4, 40, 32)
    g.rotateX(Math.PI / 2)
    g.translate(X, C, Z)
    const pos = g.attributes.position
    const keep: number[] = []
    for (let i = 0; i < pos.count; i++) {
      const dx = Math.abs(pos.getX(i) - X) - HW / 2
      const dz = Math.abs(pos.getZ(i) - Z) - HD / 2
      keep.push(dx < 0 && dz < 0 ? -1 : Math.min(1, Math.max(dx, dz) / 0.5))
    }
    // Drop the triangles that sit inside the hole.
    const idx = g.index!
    const tris: number[] = []
    for (let t = 0; t < idx.count; t += 3) {
      const a = idx.getX(t), b = idx.getX(t + 1), c = idx.getX(t + 2)
      if (keep[a] < 0 && keep[b] < 0 && keep[c] < 0) continue
      if ([a, b, c].some((v) => keep[v] < 0) && [a, b, c].every((v) => keep[v] <= 0.05)) continue
      tris.push(a, b, c)
    }
    g.setIndex(tris)
    let i = 0
    parts.push(displace(g, 0.5, () => Math.max(0, keep[i++ % keep.length])))
  }
  // The back wall, with the mouth of the cave cut through it.
  {
    const s = new THREE.Shape()
    const w = RW / 2 + 0.2
    s.moveTo(-w, -0.5)
    s.lineTo(w, -0.5)
    s.lineTo(w, H + 0.2)
    s.lineTo(-w, H + 0.2)
    const mouth = new THREE.Path()
    const mw = 2.05
    const mh = 1.38
    const steps = 56
    mouth.moveTo(-mw, -0.3)
    for (let k = 0; k <= steps; k++) {
      const a = Math.PI - (k / steps) * Math.PI
      // An organic edge: slow lumps, not per-point jitter (which reads as notches).
      const jag = 1 + Math.sin(k * 0.45 + 1.3) * 0.045 + Math.sin(k * 0.17) * 0.05
      const px = Math.cos(a) * mw * jag
      const py = 0.2 + Math.pow(Math.sin(a), 0.7) * (mh - 0.2) * jag
      mouth.lineTo(px, py)
    }
    mouth.lineTo(mw, -0.3)
    s.holes.push(mouth)
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.12, bevelEnabled: true, bevelThickness: 0.1, bevelSize: 0.1, bevelSegments: 3, curveSegments: 12 })
    g.translate(X, F, MOUTH_Z - 0.12)
    parts.push(displace(flat(g), 0.12))
  }
  // The rock ledge the track runs along, at the front; water behind it.
  {
    const g = new THREE.BoxGeometry(RW + 0.4, 0.5, RD / 2 + 0.6, 40, 2, 14)
    g.translate(X, F - 0.25, Z + RD / 4 - 0.35)
    parts.push(displace(g, 0.1, (p) => (p.y > F - 0.02 && Math.abs(p.z - Z) < 0.3 ? 0 : 1)))
  }
  // Stalactites and stalagmites.
  const profile = (len: number, r0: number) => {
    const pts: THREE.Vector2[] = []
    for (let k = 0; k <= 8; k++) {
      const t = k / 8
      pts.push(new THREE.Vector2(r0 * Math.pow(1 - t, 1.6) * (1 + Math.sin(t * 9) * 0.08) + 0.004, t * len))
    }
    return pts
  }
  for (let k = 0; k < 46; k++) {
    const px = X + (rnd() - 0.5) * (RW - 0.4)
    const pz = Z + (rnd() - 0.5) * (RD - 0.4)
    if (Math.abs(px - X) < HW / 2 + 0.35 && Math.abs(pz - Z) < HD / 2 + 0.35) continue
    const len = 0.15 + rnd() ** 1.5 * 0.65
    if (px > RAMP.x0 - 0.6 && Math.abs(pz - Z) < 0.55) continue
    const g = new THREE.LatheGeometry(profile(len, 0.05 + rnd() * 0.07), 9)
    g.rotateX(Math.PI)
    g.translate(px, C + 0.05, pz)
    parts.push(displace(g, 0.03))
  }
  for (let k = 0; k < 30; k++) {
    const side = rnd() < 0.5 ? -1 : 1
    const px = X + side * (RW / 2 - 0.25 - rnd() * 0.9)
    const pz = Z + (rnd() - 0.5) * (RD - 0.3)
    const len = 0.2 + rnd() ** 1.4 * 1.1
    // Keep the ramp's path clear.
    if (px > RAMP.x0 - 0.6 && Math.abs(pz - Z) < 0.55) continue
    const g = new THREE.LatheGeometry(profile(len, 0.07 + rnd() * 0.1), 10)
    g.translate(px, pz > Z - 0.3 ? F - 0.02 : WATER_Y - 0.05, pz)
    parts.push(displace(g, 0.04))
  }
  const merged = mergeGeometries(parts.map(flat))!
  return bake(merged)
}

// --- The Li River beyond the mouth -----------------------------------------------------------

/** A Guilin karst peak: steep sides, a rounded top. */
function peakGeometry() {
  const pts: THREE.Vector2[] = []
  for (let k = 0; k <= 14; k++) {
    const t = k / 14
    pts.push(new THREE.Vector2(0.5 * Math.pow(1 - Math.pow(t, 2.2), 0.42) * (1 - t * 0.25) + 0.002, t))
  }
  return new THREE.LatheGeometry(pts, 20)
}

const INK = ['#34413f', '#5c6d6b', '#8d9b98', '#b9c0b9']
const MIST = '#efe2d1'

function useVista() {
  return useMemo(() => {
    const rnd = mulberry(29)
    const peaks: { x: number; z: number; w: number; h: number; layer: number }[] = []
    const depths = [2.6, 4.4, 6.6, 9.4]
    depths.forEach((d, layer) => {
      const n = 8 + layer * 3
      for (let k = 0; k < n; k++) {
        const x = X + (k / (n - 1) - 0.5) * (7 + layer * 4) + (rnd() - 0.5) * 0.9
        const room = VISTA_TOP - WATER_Y
        const h = Math.min(room * 0.92, (0.5 + rnd() * 0.75) * (1 - layer * 0.1) * 1.6)
        peaks.push({ x, z: MOUTH_Z - d - rnd() * 0.8, w: (0.32 + rnd() * 0.32) * (1 + layer * 0.15), h, layer })
      }
    })
    return { peaks, depths }
  }, [])
}

function Vista() {
  const { peaks, depths } = useVista()
  const geo = useMemo(() => peakGeometry(), [])
  const up = useRef<THREE.InstancedMesh>(null)
  const down = useRef<THREE.InstancedMesh>(null)

  useLayoutEffect(() => {
    const m = new THREE.Matrix4()
    const q = new THREE.Quaternion()
    const col = new THREE.Color()
    const mist = new THREE.Color(MIST)
    const e = new THREE.Euler()
    peaks.forEach((p, i) => {
      q.setFromEuler(e.set(Math.sin(i * 12.9) * 0.07, i * 1.7, Math.cos(i * 7.3) * 0.07))
      m.compose(new THREE.Vector3(p.x, WATER_Y, p.z), q, new THREE.Vector3(p.w, p.h, p.w * (0.7 + Math.abs(Math.sin(i * 3.1)) * 0.4)))
      up.current!.setMatrixAt(i, m)
      up.current!.setColorAt(i, col.set(INK[p.layer]))
      // The reflection: flipped under the water, paler.
      m.compose(new THREE.Vector3(p.x, WATER_Y, p.z), q, new THREE.Vector3(p.w, -p.h * 0.75, p.w * (0.7 + Math.abs(Math.sin(i * 3.1)) * 0.4)))
      down.current!.setMatrixAt(i, m)
      down.current!.setColorAt(i, col.set(INK[p.layer]).lerp(mist, 0.6))
    })
    for (const r of [up, down]) {
      r.current!.instanceMatrix.needsUpdate = true
      if (r.current!.instanceColor) r.current!.instanceColor.needsUpdate = true
      r.current!.computeBoundingSphere()
    }
  }, [peaks])

  // Ink-wash shading: each peak darker at the top edge, dissolving into mist at its foot.
  const peakMat = useMemo(() => {
    const m = new THREE.MeshBasicMaterial({ fog: false })
    m.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying float vT;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvT = position.y;')
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vT;')
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          diffuseColor.rgb = mix(vec3(${new THREE.Color(MIST).toArray().map((v) => v.toFixed(3)).join(',')}), diffuseColor.rgb, smoothstep(0.02, 0.75, abs(vT)));
          diffuseColor.rgb *= 0.9 + 0.14 * abs(vT);`,
        )
    }
    return m
  }, [])

  const skyMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        fog: false,
        depthWrite: false,
        vertexShader: `varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
        fragmentShader: /* glsl */ `varying vec3 vW;
          void main(){
            vec3 d = normalize(vW - cameraPosition);
            float y = d.y;
            vec3 low = vec3(${new THREE.Color(MIST).toArray().map((v) => v.toFixed(3)).join(',')});
            vec3 mid = vec3(0.87, 0.85, 0.82);
            vec3 high = vec3(0.62, 0.70, 0.76);
            vec3 c = mix(low, mid, smoothstep(-0.02, 0.08, y));
            c = mix(c, high, smoothstep(0.08, 0.3, y));
            // the sun, low and soft, just behind the mist
            c += vec3(0.25, 0.16, 0.06) * pow(max(0.0, dot(d, normalize(vec3(0.35, 0.06, -1.0)))), 40.0);
            gl_FragColor = vec4(c, 1.0);
            #include <colorspace_fragment>
          }`,
      }),
    [],
  )

  const mistTex = useMemo(() => {
    const c = document.createElement('canvas')
    c.width = 4
    c.height = 128
    const g = c.getContext('2d')!
    const grad = g.createLinearGradient(0, 0, 0, 128)
    grad.addColorStop(0, 'rgba(255,255,255,0)')
    grad.addColorStop(0.55, 'rgba(255,255,255,0.85)')
    grad.addColorStop(1, 'rgba(255,255,255,0)')
    g.fillStyle = grad
    g.fillRect(0, 0, 4, 128)
    return new THREE.CanvasTexture(c)
  }, [])

  const waterMat = useMemo(() => {
    const m = new THREE.MeshStandardMaterial({ color: '#3f4b4a', roughness: 0.1, metalness: 0.25, transparent: true, opacity: 0.85, fog: false })
    m.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying float vWz;')
        .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWz = (modelMatrix * vec4(transformed, 1.0)).z;')
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vWz;')
        .replace(
          '#include <dithering_fragment>',
          `#include <dithering_fragment>
          float far = smoothstep(${(MOUTH_Z - 0.5).toFixed(2)}, ${(MOUTH_Z - 7).toFixed(2)}, vWz);
          gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(${new THREE.Color(MIST).toArray().map((v) => v.toFixed(3)).join(',')}), far * 0.92);
          gl_FragColor.a = mix(gl_FragColor.a, 1.0, far);`,
        )
    }
    return m
  }, [])

  const vistaDepth = 11
  return (
    <group>
      {/* The sky, closed in under the model's board so you never see past it. */}
      <mesh position={[X, (WATER_Y - 0.4 + VISTA_TOP) / 2, MOUTH_Z - vistaDepth / 2]} material={skyMat}>
        <boxGeometry args={[26, VISTA_TOP - WATER_Y + 0.4, vistaDepth + 0.4]} />
      </mesh>
      <instancedMesh ref={up} args={[geo, peakMat, peaks.length]} />
      <instancedMesh ref={down} args={[geo, peakMat, peaks.length]} />
      {/* Mist lying along the water between the ranges. */}
      {depths.map((d, i) => (
        <mesh key={d} position={[X, WATER_Y + 0.12 + i * 0.04, MOUTH_Z - d + 0.35]}>
          <planeGeometry args={[24 + i * 6, 0.7 + i * 0.15]} />
          <meshBasicMaterial color={MIST} alphaMap={mistTex} transparent opacity={0.6} depthWrite={false} fog={false} />
        </mesh>
      ))}
      {/* Still water, running from the cave out to the hills; the reflections show through. */}
      <mesh position={[X, WATER_Y, MOUTH_Z - vistaDepth / 2 + RD / 2]} rotation-x={-Math.PI / 2} renderOrder={2}>
        <planeGeometry args={[26, vistaDepth + RD]} />
        <primitive object={waterMat} attach="material" />
      </mesh>
      <Raft />
    </group>
  )
}

/** A bamboo raft with a fisherman, his lantern and two cormorants, drifting across. */
function Raft() {
  const ref = useRef<THREE.Group>(null)
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    const g = ref.current
    if (!g) return
    const span = 7
    g.position.x = X - span / 2 + ((t * 0.12) % span)
    g.position.y = WATER_Y + 0.01 + Math.sin(t * 1.3) * 0.006
    g.rotation.z = Math.sin(t * 0.9) * 0.02
  })
  const ink = <meshBasicMaterial color="#1f2526" fog={false} />
  return (
    <group ref={ref} position={[X, WATER_Y, MOUTH_Z - 1.05]} scale={0.9}>
      {[-0.05, -0.03, -0.01, 0.01, 0.03, 0.05].map((z) => (
        <mesh key={z} position={[0, 0.01, z]} rotation-z={Math.PI / 2}>
          <cylinderGeometry args={[0.011, 0.011, 0.62, 6]} />
          {ink}
        </mesh>
      ))}
      {/* The fisherman: coat, conical straw hat, pole. */}
      <mesh position={[0.08, 0.08, 0]}>
        <cylinderGeometry args={[0.022, 0.034, 0.13, 8]} />
        {ink}
      </mesh>
      <mesh position={[0.08, 0.165, 0]}>
        <coneGeometry args={[0.06, 0.035, 14]} />
        {ink}
      </mesh>
      <mesh position={[-0.05, 0.12, 0]} rotation-z={0.9}>
        <cylinderGeometry args={[0.003, 0.003, 0.42, 4]} />
        {ink}
      </mesh>
      {/* Cormorants. */}
      {[-0.16, -0.24].map((x) => (
        <mesh key={x} position={[x, 0.045, 0]} scale={[0.03, 0.04, 0.02]}>
          <sphereGeometry args={[1, 8, 6]} />
          {ink}
        </mesh>
      ))}
      {/* The lantern at the bow. */}
      <mesh position={[0.3, 0.09, 0]}>
        <sphereGeometry args={[0.018, 10, 8]} />
        <meshBasicMaterial color={[3, 1.6, 0.6]} toneMapped={false} fog={false} />
      </mesh>
    </group>
  )
}

// --- The way on: a ramp up into a tunnel ------------------------------------------------------

function Ramp() {
  const mx = (RAMP.x0 + RAMP.x1) / 2
  const my = (RAMP.y0 + RAMP.y1) / 2
  const dir = new THREE.Vector2(Math.cos(RAMP_ANGLE), Math.sin(RAMP_ANGLE))
  return (
    <group>
      <group position={[mx, my, Z]} rotation-z={RAMP_ANGLE}>
        <mesh position={[0, 0.016, 0]} castShadow receiveShadow>
          <boxGeometry args={[RAMP_LEN + 0.3, 0.06, 0.34]} />
          <meshStandardMaterial color="#4a4540" roughness={1} fog={false} />
        </mesh>
        {[-0.075, 0.075].map((o) => (
          <mesh key={o} position={[0, 0.06, o]}>
            <boxGeometry args={[RAMP_LEN + 0.3, 0.03, 0.022]} />
            <meshStandardMaterial color="#8d9096" metalness={0.9} roughness={0.35} fog={false} />
          </mesh>
        ))}
      </group>
      {/* Steel trestle under the ramp. */}
      {[0.3, 0.55, 0.8].map((t) => {
        const x = RAMP.x0 + (RAMP.x1 - RAMP.x0) * t
        const h = (RAMP.y1 - RAMP.y0) * t
        return [-0.14, 0.14].map((o) => (
          <mesh key={`${t}${o}`} position={[x, F + h / 2, Z + o]} castShadow>
            <boxGeometry args={[0.035, h, 0.035]} />
            <meshStandardMaterial color="#3b3a3c" metalness={0.6} roughness={0.5} fog={false} />
          </mesh>
        ))
      })}
      {/* The tunnel beyond the portal: dark, with a line of lamps climbing away. */}
      <mesh position={[RAMP.x1 + 1.2, RAMP.y1 + 0.6, Z]} rotation-z={RAMP_ANGLE}>
        <boxGeometry args={[2.8, 0.9, 0.9]} />
        <meshBasicMaterial color="#060607" side={THREE.BackSide} fog={false} />
      </mesh>
      {[0.25, 0.75, 1.25, 1.75].map((d, i) => (
        <mesh key={d} position={[RAMP.x1 + dir.x * d, RAMP.y1 + dir.y * d + 0.42, Z - 0.3]}>
          <sphereGeometry args={[0.022, 10, 8]} />
          <meshBasicMaterial color={[2.4 - i * 0.45, 1.5 - i * 0.3, 0.6 - i * 0.12]} toneMapped={false} fog={false} />
        </mesh>
      ))}
      {/* A work lamp over the portal. */}
      <mesh position={[X + RW / 2 - 0.12, RAMP.y1 + 0.66, Z]}>
        <sphereGeometry args={[0.04, 12, 10]} />
        <meshBasicMaterial color={[3, 1.9, 0.9]} toneMapped={false} fog={false} />
      </mesh>
    </group>
  )
}

// --- Inside the cave -------------------------------------------------------------------------

function Lantern({ p, s = 1 }: { p: [number, number, number]; s?: number }) {
  return (
    <group position={p} scale={s}>
      <mesh position={[0, (C - p[1]) / s / 2, 0]}>
        <cylinderGeometry args={[0.004, 0.004, (C - p[1]) / s, 4]} />
        <meshBasicMaterial color="#111" fog={false} />
      </mesh>
      <mesh scale={[0.17, 0.2, 0.17]}>
        <sphereGeometry args={[1, 24, 16]} />
        <meshStandardMaterial color="#b8241a" emissive="#ff3a1c" emissiveIntensity={1.7} roughness={0.6} toneMapped={false} fog={false} />
      </mesh>
      {[0.2, -0.2].map((y) => (
        <mesh key={y} position={[0, y, 0]}>
          <cylinderGeometry args={[0.075, 0.075, 0.035, 18]} />
          <meshStandardMaterial color="#c8962e" metalness={0.8} roughness={0.35} fog={false} />
        </mesh>
      ))}
      <mesh position={[0, -0.33, 0]}>
        <cylinderGeometry args={[0.012, 0.022, 0.2, 8]} />
        <meshStandardMaterial color="#e0a83a" emissive="#c86a1a" emissiveIntensity={0.6} fog={false} />
      </mesh>
    </group>
  )
}

/** The station name, on a red lacquer plaque above the cave mouth. */
function Plaque() {
  const tex = useMemo(() => {
    const c = document.createElement('canvas')
    c.width = 1024
    c.height = 300
    const g = c.getContext('2d')!
    const bg = g.createLinearGradient(0, 0, 0, 300)
    bg.addColorStop(0, '#8f1d16')
    bg.addColorStop(1, '#6a120d')
    g.fillStyle = bg
    g.fillRect(0, 0, 1024, 300)
    g.strokeStyle = '#d4a548'
    g.lineWidth = 10
    g.strokeRect(14, 14, 996, 272)
    g.lineWidth = 3
    g.strokeRect(32, 32, 960, 236)
    g.fillStyle = '#e8bf5a'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.font = '700 150px "Kaiti SC", "STKaiti", "KaiTi", "Songti SC", "Noto Serif SC", "Noto Sans SC", "Microsoft YaHei", serif'
    g.fillText('桂林', 512, 128)
    g.font = '700 34px "Lato", "Helvetica Neue", Arial, sans-serif'
    g.fillText('G U I L I N   ·   2 0 1 7 – 2 0 1 9', 512, 234)
    const t = new THREE.CanvasTexture(c)
    t.colorSpace = THREE.SRGBColorSpace
    t.anisotropy = 8
    return t
  }, [])
  return (
    <group position={[X, F + 1.66, MOUTH_Z + 0.16]}>
      <mesh position={[0, 0, -0.02]}>
        <boxGeometry args={[1.42, 0.44, 0.04]} />
        <meshStandardMaterial color="#3a0d09" roughness={0.5} fog={false} />
      </mesh>
      <mesh>
        <planeGeometry args={[1.36, 0.4]} />
        <meshStandardMaterial map={tex} roughness={0.35} metalness={0.1} emissive="#ffffff" emissiveMap={tex} emissiveIntensity={0.28} fog={false} />
      </mesh>
    </group>
  )
}

/** Osmanthus petals: tiny golden flecks drifting down through the cave. */
function Petals() {
  const N = 140
  const ref = useRef<THREE.Points>(null)
  const { pos, seed } = useMemo(() => {
    const rnd = mulberry(41)
    const pos = new Float32Array(N * 3)
    const seed = new Float32Array(N)
    for (let i = 0; i < N; i++) {
      pos[i * 3] = X + (rnd() - 0.5) * (RW - 0.6)
      pos[i * 3 + 1] = F + rnd() * H
      pos[i * 3 + 2] = Z + (rnd() - 0.5) * (RD - 0.4)
      seed[i] = rnd() * 100
    }
    return { pos, seed }
  }, [])
  const dot = useMemo(() => {
    const c = document.createElement('canvas')
    c.width = c.height = 32
    const g = c.getContext('2d')!
    const r = g.createRadialGradient(16, 16, 0, 16, 16, 16)
    r.addColorStop(0, 'rgba(255,255,255,1)')
    r.addColorStop(0.4, 'rgba(255,255,255,0.8)')
    r.addColorStop(1, 'rgba(255,255,255,0)')
    g.fillStyle = r
    g.fillRect(0, 0, 32, 32)
    return new THREE.CanvasTexture(c)
  }, [])
  useFrame(({ clock }, dt) => {
    const pts = ref.current
    if (!pts || sim.gap < 0.01) return
    const a = pts.geometry.attributes.position as THREE.BufferAttribute
    const t = clock.elapsedTime
    for (let i = 0; i < N; i++) {
      let y = a.getY(i) - dt * (0.05 + (seed[i] % 1) * 0.05)
      if (y < F) y = C - 0.05
      a.setY(i, y)
      a.setX(i, a.getX(i) + Math.sin(t * 0.7 + seed[i]) * dt * 0.04)
    }
    a.needsUpdate = true
  })
  return (
    <points ref={ref} frustumCulled={false}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[pos, 3]} />
      </bufferGeometry>
      <pointsMaterial size={0.035} map={dot} color={[2.2, 1.6, 0.5]} transparent depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} fog={false} />
    </points>
  )
}

export function GuilinCave() {
  const cave = useMemo(() => caveGeometry(), [])
  const lamp = useRef<THREE.PointLight>(null)
  useFrame(({ clock }) => {
    // A lantern's light: warm, with a slow flame breath.
    const breath = 0.92 + Math.sin(clock.elapsedTime * 2.3) * 0.05 + Math.sin(clock.elapsedTime * 5.1) * 0.03
    if (lamp.current) lamp.current.intensity = Math.min(1, sim.gap * 1.4) * 7 * breath
  })
  return (
    <group>
      <mesh geometry={cave} receiveShadow>
        <meshBasicMaterial vertexColors fog={false} />
      </mesh>
      {/* The track across the ledge. */}
      <mesh position={[X, F + 0.016, Z]} receiveShadow>
        <boxGeometry args={[RW, 0.032, 0.34]} />
        <meshStandardMaterial color="#4a4540" roughness={1} fog={false} />
      </mesh>
      {[-0.075, 0.075].map((o) => (
        <mesh key={o} position={[X, F + 0.05, Z + o]}>
          <boxGeometry args={[RW, 0.03, 0.022]} />
          <meshStandardMaterial color="#8d9096" metalness={0.9} roughness={0.35} fog={false} />
        </mesh>
      ))}
      <Ramp />
      <Vista />
      <Plaque />
      <Lantern p={[X - 1.75, F + 1.32, Z - 0.75]} />
      <Lantern p={[X + 1.55, F + 1.45, Z - 1.35]} s={0.85} />
      <Lantern p={[X - 1.35, F + 1.6, Z - 1.9]} s={0.7} />
      <pointLight ref={lamp} position={[X - 1.2, F + 1.1, Z - 0.2]} color="#ff9a5a" intensity={0} distance={7} decay={1.5} castShadow shadow-mapSize={[512, 512]} />
      <Petals />
    </group>
  )
}
