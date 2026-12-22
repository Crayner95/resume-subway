import { Environment, Lightformer, RoundedBox, Text } from '@react-three/drei'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Bloom, EffectComposer, N8AO, SMAA, TiltShift2, Vignette } from '@react-three/postprocessing'
import { easing } from 'maath'
import { Suspense, useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import lato700 from '@fontsource/lato/files/lato-latin-700-normal.woff?url'
import lato900 from '@fontsource/lato/files/lato-latin-900-normal.woff?url'
import { LINES, STATION_BY_ID, STATIONS } from '../data/journey'
import { EDGES, edgeKey } from '../data/story'
import { TRACKS } from '../data/tracks'
import { GAP, PORTAL_TRACK, POSTER, posterLayout, sim, stationToWorld, toWorld, W } from './sim'
import { CityPortal } from './CityPortal'
import { Cityscape } from './Cityscape'
import { GuilinCave } from './GuilinCave'
import { StationScene } from './StationScene'

const DARK = new THREE.Color('#0b0c0f')

/** One place to tune how bright the lit room is. */
const LIT = {
  background: new THREE.Color('#3b3a52'), // dusk haze: the far city fades into it
  ambient: 0.5, // hemisphere fill (blue sky above, warm street bounce below)
  sun: 1.5, // low, warm last light of the day
  sunColor: '#ffb27a',
  env: 0.45, // reflections on glass and the train
  exposure: 0.95,
}
const MODEL_WHITE = '#e4e2dc'
const CONCRETE = '#a8a49b'
const INK = '#1d223b'

type Seg = { ax: number; az: number; bx: number; bz: number; len: number; angle: number; mx: number; mz: number }
const seg = (a: [number, number], b: [number, number]): Seg => {
  const [ax, az] = a
  const [bx, bz] = b
  return { ax, az, bx, bz, len: Math.hypot(bx - ax, bz - az), angle: Math.atan2(bz - az, bx - ax), mx: (ax + bx) / 2, mz: (az + bz) / 2 }
}

/** Grey track pieces, split into straight segments, in world units. */
const TRACK_SEGS = [...TRACKS, PORTAL_TRACK].flatMap((t) =>
  t.pts.slice(1).map((p, i) => ({ ...seg(toWorld(t.pts[i]), toWorld(p)), dashed: !!t.dashed })),
)

/** Signs sit behind the track (north) so they never hide the train; a few stops need another spot. */
const SIGN_OFFSET: Record<string, [number, number]> = {
  google: [1.35, -0.2],
}



// ---------------------------------------------------------------------------

/** prologue: the opening station is on screen (until the cut to the city). */
export function Scene({ portrait, mobile, prologue }: { portrait: boolean; mobile: boolean; prologue: boolean }) {
  return (
    <Canvas
      shadows={{ type: THREE.PCFShadowMap }}
      dpr={[1, mobile ? 1.5 : 2]}
      gl={{ antialias: false, powerPreference: 'high-performance', toneMappingExposure: LIT.exposure }}
      camera={{ fov: portrait ? 42 : 32, near: 0.1, far: 160, position: portrait ? [0, 46, 39] : [0, 22, 19.75] }}
      style={{ position: 'fixed', inset: 0 }}
    >
      <World portrait={portrait} station={prologue} />
      {mobile ? (
        <EffectComposer multisampling={0}>
          <Bloom mipmapBlur luminanceThreshold={1} luminanceSmoothing={0.2} intensity={0.9} />
          <TiltShift2 blur={prologue ? 0 : portrait ? 0.06 : 0.09} samples={24} />
          <Vignette offset={0.2} darkness={0.75} />
          <SMAA />
        </EffectComposer>
      ) : (
        <EffectComposer multisampling={0}>
          <N8AO aoRadius={0.5} intensity={2.2} distanceFalloff={0.8} halfRes />
          <Bloom mipmapBlur luminanceThreshold={1} luminanceSmoothing={0.2} intensity={0.9} />
          <TiltShift2 blur={prologue ? 0 : portrait ? 0.06 : 0.09} samples={24} />
          <Vignette offset={0.2} darkness={0.75} />
          <SMAA />
        </EffectComposer>
      )}
    </Canvas>
  )
}

function World({ portrait, station }: { portrait: boolean; station: boolean }) {
  const hemi = useRef<THREE.HemisphereLight>(null)
  const sun = useRef<THREE.DirectionalLight>(null)
  const { scene } = useThree()

  useLayoutEffect(() => {
    scene.background = DARK.clone()
    scene.fog = new THREE.Fog(DARK.clone(), 11, 34)
  }, [scene])

  useFrame(() => {
    const l = sim.lights
    ;(scene.background as THREE.Color).lerpColors(DARK, LIT.background, l)
    scene.fog?.color.lerpColors(DARK, LIT.background, l)
    // Push the fog back for the wide opening shot so the whole model stays crisp.
    const fog = scene.fog as THREE.Fog
    fog.near = 7 + sim.overview * 30
    fog.far = 30 + sim.overview * 45
    scene.environmentIntensity = 0.03 + l * LIT.env
    if (hemi.current) hemi.current.intensity = 0.03 + l * LIT.ambient
    if (sun.current) sun.current.intensity = l * LIT.sun
  })

  return (
    <>
      <hemisphereLight ref={hemi} args={['#7d88c4', '#4a3a30', 0]} />
      <directionalLight
        ref={sun}
        color={LIT.sunColor}
        position={[-15, 7.5, 5]}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.025}
        shadow-camera-left={-22}
        shadow-camera-right={22}
        shadow-camera-top={14}
        shadow-camera-bottom={-14}
      />
      <Environment resolution={256} frames={1}>
        {/* Dusk sky overhead, a warm horizon to the west: what glass towers reflect. */}
        <Lightformer form="rect" intensity={1.2} color="#8a95d0" position={[0, 8, 0]} rotation-x={Math.PI / 2} scale={[20, 10, 1]} />
        <Lightformer form="rect" intensity={3} color="#ff9a5e" position={[-12, 1.5, 0]} rotation-y={Math.PI / 2} scale={[30, 2.5, 1]} />
        <Lightformer form="rect" intensity={0.8} color="#c47a8a" position={[0, 1.5, -12]} scale={[30, 2, 1]} />
        <Lightformer form="rect" intensity={0.6} color="#4d5a99" position={[12, 2, 0]} rotation-y={-Math.PI / 2} scale={[30, 3, 1]} />
      </Environment>

      {/* Only while you're in the opening station: its lights would otherwise cost every frame in the city.
          It's removed at the cut, under the white light, so the shader rebuild that causes isn't seen. */}
      {station && <StationScene portrait={portrait} />}
      <Base />
      <GuilinCave />
      <CityPortal />
      <Cityscape />
      <Tracks />
      <LitTrack />
      <Suspense fallback={null}>
        {STATIONS.map((s) => (
          <Station key={s.id} id={s.id} />
        ))}
        <Station id="team" />
      </Suspense>
      <Train />
      <Drop />
      <CameraRig portrait={portrait} />
    </>
  )
}

// ---------------------------------------------------------------------------
// The model: base board and a white architectural city

/** A slab with a rectangular hole cut through it, made of four boxes. */
function slabWithHole(w: number, d: number) {
  const { x: hx, z: hz, holeW: hw, holeD: hd } = GAP
  const L = hx - hw / 2
  const R = hx + hw / 2
  const B = hz - hd / 2
  const F = hz + hd / 2
  return [
    { x: (-w / 2 + L) / 2, z: 0, w: L + w / 2, d },
    { x: (R + w / 2) / 2, z: 0, w: w / 2 - R, d },
    { x: hx, z: (F + d / 2) / 2, w: hw, d: d / 2 - F },
    { x: hx, z: (-d / 2 + B) / 2, w: hw, d: B + d / 2 },
  ]
}

function Base() {
  return (
    <group>
      {slabWithHole(40, 22).map((p, i) => (
        <mesh key={`t${i}`} receiveShadow castShadow position={[p.x, -0.2, p.z]}>
          <boxGeometry args={[p.w, 0.4, p.d]} />
          <meshStandardMaterial color="#c9c6bf" roughness={0.95} />
        </mesh>
      ))}
      {slabWithHole(40.4, 22.4).map((p, i) => (
        <mesh key={`b${i}`} castShadow position={[p.x, -0.75, p.z]}>
          <boxGeometry args={[p.w, 0.7, p.d]} />
          <meshStandardMaterial color="#2a2c31" roughness={0.6} />
        </mesh>
      ))}
      <GapRim />
    </group>
  )
}

/** Hazard rim and floor lettering round the hole. Pulses while the hop-in is on offer. */
function GapRim() {
  const mat = useRef<THREE.MeshStandardMaterial>(null)
  useFrame(({ clock }) => {
    if (!mat.current) return
    const pulse = 0.5 + 0.5 * Math.sin(clock.elapsedTime * 3)
    mat.current.emissiveIntensity = 0.25 + sim.gapHint * pulse * 2.2
  })
  const { x, z, holeW: w, holeD: d } = GAP
  const t = 0.06
  const pieces = [
    { px: x, pz: z - d / 2 - t / 2, sx: w + t * 2, sz: t },
    { px: x, pz: z + d / 2 + t / 2, sx: w + t * 2, sz: t },
    { px: x - w / 2 - t / 2, pz: z, sx: t, sz: d },
    { px: x + w / 2 + t / 2, pz: z, sx: t, sz: d },
  ]
  return (
    <group>
      {pieces.map((p, i) => (
        <mesh key={i} position={[p.px, 0.006, p.pz]}>
          <boxGeometry args={[p.sx, 0.012, p.sz]} />
          <meshStandardMaterial ref={i === 0 ? mat : undefined} color={LINES.E.color} emissive={LINES.E.color} emissiveIntensity={0.25} toneMapped={false} />
        </mesh>
      ))}
      <Suspense fallback={null}>
        <Text font={lato900} fontSize={0.13} letterSpacing={0.12} position={[x, 0.014, z + d / 2 + 0.28]} rotation-x={-Math.PI / 2} color={LINES.E.color} anchorX="center" anchorY="middle">
          MIND THE GAP
        </Text>
      </Suspense>
    </group>
  )
}

// ---------------------------------------------------------------------------
// The secret room under the board


// ---------------------------------------------------------------------------
// Track: concrete bed, sleepers, steel rails. Dashed pieces are "under construction": sleepers only.

function Tracks() {
  const sleepers = useRef<THREE.InstancedMesh>(null)
  const rails = useRef<THREE.InstancedMesh>(null)

  const { sleeperMats, railMats } = useMemo(() => {
    const sleeperMats: THREE.Matrix4[] = []
    const railMats: THREE.Matrix4[] = []
    const up = new THREE.Vector3(0, 1, 0)
    for (const s of TRACK_SEGS) {
      const q = new THREE.Quaternion().setFromAxisAngle(up, -s.angle)
      const dirX = Math.cos(s.angle)
      const dirZ = Math.sin(s.angle)
      const gap = s.dashed ? 0.42 : 0.17
      for (let d = gap / 2; d < s.len; d += gap) {
        const px = s.ax + dirX * d
        const pz = s.az + dirZ * d
        if (Math.abs(px - GAP.x) < GAP.holeW / 2 + 0.05 && Math.abs(pz - GAP.z) < GAP.holeD / 2 + 0.2) continue
        sleeperMats.push(new THREE.Matrix4().compose(new THREE.Vector3(s.ax + dirX * d, 0.045, s.az + dirZ * d), q, new THREE.Vector3(0.06, 0.025, 0.3)))
      }
      if (s.dashed) continue
      for (const side of [-0.075, 0.075]) {
        const nx = -dirZ * side
        const nz = dirX * side
        railMats.push(new THREE.Matrix4().compose(new THREE.Vector3(s.mx + nx, 0.072, s.mz + nz), q, new THREE.Vector3(s.len + 0.06, 0.03, 0.022)))
      }
    }
    return { sleeperMats, railMats }
  }, [])

  useLayoutEffect(() => {
    sleeperMats.forEach((m, i) => sleepers.current!.setMatrixAt(i, m))
    railMats.forEach((m, i) => rails.current!.setMatrixAt(i, m))
    sleepers.current!.instanceMatrix.needsUpdate = true
    rails.current!.instanceMatrix.needsUpdate = true
  }, [sleeperMats, railMats])

  return (
    <group>
      {TRACK_SEGS.filter((s) => !s.dashed).map((s, i) => (
        <mesh key={i} position={[s.mx, 0.016, s.mz]} rotation-y={-s.angle} receiveShadow>
          <boxGeometry args={[s.len + 0.34, 0.032, 0.34]} />
          <meshStandardMaterial color={CONCRETE} roughness={1} />
        </mesh>
      ))}
      <instancedMesh ref={sleepers} args={[undefined, undefined, sleeperMats.length]} castShadow receiveShadow>
        <boxGeometry />
        <meshStandardMaterial color="#6b625a" roughness={0.9} />
      </instancedMesh>
      <instancedMesh ref={rails} args={[undefined, undefined, railMats.length]} castShadow>
        <boxGeometry />
        <meshStandardMaterial color="#b9bcc2" metalness={0.9} roughness={0.28} />
      </instancedMesh>
    </group>
  )
}

/** The colour that fills in behind the train: a lit strip in the track bed. */
function LitTrack() {
  return (
    <group>
      {EDGES.map((e) => (
        <LitEdge key={edgeKey(e.a, e.b)} k={edgeKey(e.a, e.b)} a={W(e.a)} b={W(e.b)} color={LINES[e.line].color} />
      ))}
    </group>
  )
}

function LitEdge({ k, a, b, color }: { k: string; a: [number, number]; b: [number, number]; color: string }) {
  const ref = useRef<THREE.Mesh>(null)
  const s = useMemo(() => seg(a, b), [a, b])
  const c = useMemo(() => new THREE.Color(color), [color])
  const ext = 0.17 // reach into the joint so corners stay continuous

  useFrame(() => {
    const f = sim.fill[k]
    const m = ref.current!
    m.visible = f > 0.002
    const L = (s.len + ext * 2) * f
    m.scale.x = Math.max(L, 0.0001)
    m.position.set(s.ax - Math.cos(s.angle) * ext + Math.cos(s.angle) * (L / 2), 0.034, s.az - Math.sin(s.angle) * ext + Math.sin(s.angle) * (L / 2))
  })

  return (
    <mesh ref={ref} rotation-y={-s.angle} visible={false}>
      <boxGeometry args={[1, 0.012, 0.36]} />
      <meshStandardMaterial color={c} emissive={c} emissiveIntensity={1.6} toneMapped={false} roughness={0.4} />
    </mesh>
  )
}

// ---------------------------------------------------------------------------
// Stations: a plinth with a light ring, and a sign that lights up on arrival

function Station({ id }: { id: string }) {
  const [x, z] = W(id)
  const s = STATION_BY_ID[id]
  const inter = !!s && s.lines.length > 1
  const color = id === 'team' ? LINES.D.color : LINES[s.lines[s.lines.length - 1]].color
  const name = s ? (s.signName ?? s.name) : 'Your team?'
  const sub = s ? s.short : 'next stop · get in touch'
  const [ox, oz] = SIGN_OFFSET[id] ?? [0, -0.85]

  const ring = useRef<THREE.MeshStandardMaterial>(null)
  const board = useRef<THREE.MeshStandardMaterial>(null)
  const title = useRef<THREE.Mesh>(null)
  const years = useRef<THREE.Mesh>(null)
  const ringColor = useMemo(() => new THREE.Color(color), [color])
  const off = useMemo(() => new THREE.Color('#4a4e5a'), [])
  const on = useMemo(() => new THREE.Color('#ffffff'), [])
  const subOff = useMemo(() => new THREE.Color('#3d4150'), [])
  const subOn = useMemo(() => new THREE.Color('#dde0e6'), [])

  useFrame(() => {
    const v = sim.stop[id] ?? 0
    if (ring.current) ring.current.emissiveIntensity = v * 3.2
    // Keep the board dark when lit: a bright board would wash out the white text.
    if (board.current) board.current.emissiveIntensity = v * 0.08
    const mat = title.current?.material as THREE.MeshBasicMaterial | undefined
    mat?.color.lerpColors(off, on, v)
    const sub = years.current?.material as THREE.MeshBasicMaterial | undefined
    sub?.color.lerpColors(subOff, subOn, v)
  })

  return (
    <group>
      <mesh position={[x, 0.03, z]} receiveShadow castShadow>
        <cylinderGeometry args={[inter ? 0.46 : 0.36, inter ? 0.48 : 0.38, 0.06, 48]} />
        <meshStandardMaterial color={inter ? '#ffffff' : MODEL_WHITE} roughness={0.6} />
      </mesh>
      <mesh position={[x, 0.065, z]} rotation-x={-Math.PI / 2}>
        <torusGeometry args={[inter ? 0.42 : 0.32, 0.03, 12, 64]} />
        <meshStandardMaterial ref={ring} color={id === 'team' ? '#9aa0ff' : '#9a9da5'} emissive={ringColor} emissiveIntensity={0} toneMapped={false} />
      </mesh>

      <group position={[x + ox, 0, z + oz]}>
        <mesh position={[0, 0.3, 0]} castShadow>
          <cylinderGeometry args={[0.018, 0.018, 0.56, 12]} />
          <meshStandardMaterial color="#8d929a" metalness={0.8} roughness={0.35} />
        </mesh>
        <mesh position={[0, 0.66, 0]} castShadow>
          <boxGeometry args={[1.6, 0.46, 0.045]} />
          <meshStandardMaterial ref={board} color={INK} emissive={ringColor} emissiveIntensity={0} roughness={0.5} />
        </mesh>
        <mesh position={[-0.8 + 0.04, 0.66, 0.024]}>
          <boxGeometry args={[0.05, 0.46, 0.002]} />
          <meshStandardMaterial color={ringColor} emissive={ringColor} emissiveIntensity={0.6} toneMapped={false} />
        </mesh>
        <Text ref={title} font={lato900} fontSize={0.13} position={[-0.7, 0.73, 0.026]} anchorX="left" anchorY="middle" maxWidth={1.4} color="#4a4e5a">
          {name}
        </Text>
        <Text ref={years} font={lato700} fontSize={0.105} letterSpacing={0.02} position={[-0.7, 0.575, 0.026]} anchorX="left" anchorY="middle" color="#3d4150">
          {sub}
        </Text>
      </group>
    </group>
  )
}

// ---------------------------------------------------------------------------
// The train: a glossy two-tone metro car with headlights

function Train() {
  const ref = useRef<THREE.Group>(null)
  useFrame((_, dt) => {
    const g = ref.current!
    g.position.x = sim.train.x
    g.position.z = sim.train.z
    g.position.y = sim.train.y
    // ease rotation like a bogie taking a curve
    const target = (-sim.train.angle * Math.PI) / 180
    g.rotation.y = THREE.MathUtils.damp(g.rotation.y, target, 9, dt)
    g.rotation.z = sim.train.pitch
    const s = sim.train.shown
    g.scale.setScalar(Math.max(s, 0.0001))
    g.visible = s > 0.01
  })

  const glass = (
    <meshPhysicalMaterial color="#111521" roughness={0.05} metalness={0.2} clearcoat={1} clearcoatRoughness={0.05} />
  )
  const yellow = LINES.E.color
  return (
    <group ref={ref} visible={false}>
      <group position={[0, 0.2, 0]}>
        {/* stainless body */}
        <RoundedBox args={[1.15, 0.27, 0.3]} radius={0.09} smoothness={5} castShadow>
          <meshPhysicalMaterial color="#c9cdd3" metalness={0.55} roughness={0.3} clearcoat={0.6} clearcoatRoughness={0.15} />
        </RoundedBox>
        {/* charcoal window band with lit windows */}
        <RoundedBox args={[1.06, 0.1, 0.305]} radius={0.03} position={[0, 0.04, 0]}>
          {glass}
        </RoundedBox>
        {[-1, 1].map((k) =>
          [-0.38, -0.19, 0.19, 0.38].map((x) => (
            <mesh key={`${k}${x}`} position={[x, 0.042, k * 0.1535]} rotation-y={k < 0 ? Math.PI : 0}>
              <planeGeometry args={[0.11, 0.05]} />
              <meshBasicMaterial color={[0.82, 0.74, 0.58]} toneMapped={false} />
            </mesh>
          )),
        )}
        {/* yellow sliding doors, three a side */}
        {[-1, 1].map((k) =>
          [-0.285, 0, 0.285].map((x) => (
            <mesh key={`d${k}${x}`} position={[x, -0.012, k * 0.154]} rotation-y={k < 0 ? Math.PI : 0}>
              <planeGeometry args={[0.07, 0.19]} />
              <meshStandardMaterial color="#d9a925" roughness={0.45} />
            </mesh>
          )),
        )}
        {/* yellow waist line */}
        <mesh position={[0, -0.045, 0]}>
          <boxGeometry args={[1.07, 0.018, 0.304]} />
          <meshStandardMaterial color={yellow} roughness={0.4} />
        </mesh>
        {/* cab fronts: yellow below, black windscreen, headlights */}
        {[-1, 1].map((k) => (
          <group key={k} position={[k * 0.576, 0, 0]} rotation-y={k > 0 ? Math.PI / 2 : -Math.PI / 2}>
            <mesh position={[0, -0.05, 0]}>
              <planeGeometry args={[0.22, 0.1]} />
              <meshStandardMaterial color={yellow} roughness={0.4} emissive={yellow} emissiveIntensity={0.15} />
            </mesh>
            <mesh position={[0, 0.045, 0.001]}>
              <planeGeometry args={[0.2, 0.08]} />
              {glass}
            </mesh>
            {[-0.075, 0.075].map((z) => (
              <mesh key={z} position={[z, -0.03, 0.004]}>
                <circleGeometry args={[0.018, 16]} />
                <meshBasicMaterial color={[4, 3.8, 3.2]} toneMapped={false} />
              </mesh>
            ))}
          </group>
        ))}
        {/* roof units */}
        {[-0.3, 0.3].map((x) => (
          <mesh key={x} position={[x, 0.14, 0]}>
            <boxGeometry args={[0.26, 0.03, 0.17]} />
            <meshStandardMaterial color="#8e9299" metalness={0.5} roughness={0.45} />
          </mesh>
        ))}
      </group>
      {/* bogies */}
      {[-0.36, 0.36].map((x) => (
        <mesh key={x} position={[x, 0.08, 0]} castShadow>
          <boxGeometry args={[0.26, 0.05, 0.2]} />
          <meshStandardMaterial color="#2b2e35" roughness={0.6} metalness={0.5} />
        </mesh>
      ))}
    </group>
  )
}

// ---------------------------------------------------------------------------
// The drop of light, its splash and ripples

function Drop() {
  const [fx, fz] = W('reichman')
  const drop = useRef<THREE.Mesh>(null)
  const cube = useRef<THREE.Mesh>(null)
  const mat = useRef<THREE.MeshStandardMaterial>(null)
  const splash = useRef<(THREE.Mesh | null)[]>([])
  const ripples = useRef<(THREE.Mesh | null)[]>([])
  const white = useMemo(() => new THREE.Color('#fff6dc'), [])
  const yellow = useMemo(() => new THREE.Color(LINES.E.color), [])

  useFrame(() => {
    const d = sim.drop
    const visible = d.alpha > 0.01
    if (cube.current) {
      cube.current.visible = visible && d.cube > 0.5
      cube.current.position.set(fx, d.y, fz)
      cube.current.scale.setScalar(d.size)
    }
    if (drop.current) {
      drop.current.visible = visible && d.cube <= 0.5
      drop.current.position.set(fx, d.y, fz)
      drop.current.scale.set(d.size * d.sx, d.size * d.sy, d.size * d.sx)
    }
    if (mat.current) {
      mat.current.emissive.lerpColors(white, yellow, d.warm)
      mat.current.color.copy(mat.current.emissive)
      mat.current.opacity = d.alpha
    }
    sim.splash.forEach((s, i) => {
      const m = splash.current[i]
      if (!m) return
      m.visible = s.s > 0.01
      m.position.set(s.x, s.y, s.z)
      m.scale.setScalar(0.05 * s.s)
    })
    sim.ripples.forEach((r, i) => {
      const m = ripples.current[i]
      if (!m) return
      m.visible = r.a > 0.01
      m.scale.setScalar(r.s)
      ;(m.material as THREE.MeshBasicMaterial).opacity = r.a
    })
  })

  return (
    <group>
      <mesh ref={cube} visible={false}>
        <boxGeometry />
        <meshBasicMaterial color="#fff6dc" toneMapped={false} />
      </mesh>
      <mesh ref={drop} visible={false}>
        <sphereGeometry args={[1, 32, 32]} />
        <meshStandardMaterial ref={mat} emissiveIntensity={4} toneMapped={false} transparent />
      </mesh>
      {sim.splash.map((_, i) => (
        <mesh key={i} ref={(m) => { splash.current[i] = m }} visible={false}>
          <sphereGeometry args={[1, 16, 16]} />
          <meshBasicMaterial color={[4, 3.8, 3.3]} toneMapped={false} />
        </mesh>
      ))}
      {sim.ripples.map((_, i) => (
        <mesh key={i} ref={(m) => { ripples.current[i] = m }} position={[fx, 0.1, fz]} rotation-x={-Math.PI / 2} visible={false}>
          <ringGeometry args={[0.96, 1, 96]} />
          <meshBasicMaterial color={[3, 2.8, 2.4]} toneMapped={false} transparent depthWrite={false} />
        </mesh>
      ))}
    </group>
  )
}

// ---------------------------------------------------------------------------
// Camera: close on the first stop for the intro, then a smooth follow of the train

function CameraRig({ portrait }: { portrait: boolean }) {
  const look = useRef(new THREE.Vector3(...[W('reichman')[0], 0, W('reichman')[1]]))
  const goal = useMemo(() => new THREE.Vector3(), [])
  const target = useMemo(() => new THREE.Vector3(), [])
  const near = useMemo(() => new THREE.Vector3(0.4, 1.6, 2.6), [])
  const far = useMemo(() => (portrait ? new THREE.Vector3(0, 8.5, 9.5) : new THREE.Vector3(1.2, 5.2, 7.4)), [portrait])
  // Close on a stop: lower and nearer, so the sign and platform fill the frame.
  const close = useMemo(() => (portrait ? new THREE.Vector3(0.3, 3.4, 4.6) : new THREE.Vector3(0.9, 2.3, 3.4)), [portrait])
  // Aim beside the stop so it sits clear of the story card (card left on desktop, bottom on phones).
  const aimShift = useMemo(() => (portrait ? new THREE.Vector3(0, 0, 0.9) : new THREE.Vector3(-1.25, 0, 0)), [portrait])
  const offset = useMemo(() => new THREE.Vector3(), [])
  // The dive: hover over the hole, drop down the shaft, then step back into the room.
  const overHole = useMemo(() => new THREE.Vector3(GAP.x + 0.05, 3.2, GAP.z + 0.25), [])
  const inShaft = useMemo(() => new THREE.Vector3(GAP.x + 0.05, GAP.ceiling - 0.4, GAP.z + 0.2), [])
  // In Guilin: low on the ledge, looking past the train, out of the cave mouth to the river.
  const inRoom = useMemo(() => new THREE.Vector3(GAP.x + (portrait ? 0.35 : 0.95), GAP.floor + 0.72, GAP.z + GAP.roomD / 2 - 0.3), [portrait])
  const trainAt = useMemo(() => new THREE.Vector3(), [])
  const roomLook = useMemo(() => new THREE.Vector3(GAP.x - (portrait ? 0 : 0.25), GAP.floor + 0.72, GAP.z - 1.6), [portrait])
  const dive = useMemo(() => new THREE.Vector3(), [])
  // The opening station: looking across the tracks at the poster.
  const st = POSTER[posterLayout(portrait)]
  const stCam = useMemo(() => new THREE.Vector3(...stationToWorld(st.cam[0], st.cam[1], st.cam[2])), [st])
  const stLook = useMemo(() => new THREE.Vector3(...stationToWorld(st.look[0], st.look[1], st.look[2])), [st])
  const stPush = useMemo(() => new THREE.Vector3(...stationToWorld(st.x, st.y, -4.2)), [st])
  const stGoal = useMemo(() => new THREE.Vector3(), [])
  const rideGoal = useMemo(() => new THREE.Vector3(), [])
  const rideLook = useMemo(() => new THREE.Vector3(), [])
  const stLook2 = useMemo(() => new THREE.Vector3(), [])
  // The opening shot: high and wide over the middle of the model, every line in view.
  const overLook = useMemo(() => new THREE.Vector3(0, 0, 0.75), [])
  const overPos = useMemo(() => (portrait ? new THREE.Vector3(0, 46, 39) : new THREE.Vector3(0, 22, 19.75)), [portrait])
  const reelPos = useMemo(() => new THREE.Vector3(), [])
  const reelLook = useMemo(() => new THREE.Vector3(), [])
  const pixel = useMemo(() => new THREE.Vector3(), [])
  // Out of the tunnel: riding just behind and above the train, as in the tunnel before.
  const chaseGoal = useMemo(() => new THREE.Vector3(), [])
  const chaseLook = useMemo(() => new THREE.Vector3(), [])

  useFrame(({ camera, pointer, size }, dt) => {
    // Don't follow the train's bob over the gap: the whole view would wobble.
    target.set(sim.train.x, 0.15 + (sim.gap > 0 ? sim.train.y : 0), sim.train.z)
    offset.lerpVectors(near, far, sim.camZoom)
    offset.lerp(close, sim.focus)
    target.addScaledVector(aimShift, sim.focus)
    offset.x += pointer.x * 0.5 * sim.camZoom * (1 - sim.gap)
    offset.y += pointer.y * 0.25 * sim.camZoom * (1 - sim.gap)
    goal.copy(target).add(offset)
    const g = sim.gap
    if (g > 0) {
      const c = THREE.MathUtils.clamp
      goal.lerp(overHole, c(g * 2, 0, 1))
      dive.copy(inShaft).lerp(inRoom, sim.gapLook)
      goal.lerp(dive, c(g * 2 - 1, 0, 1))
      target.lerp(roomLook, sim.gapLook)
      if (sim.gapFollow > 0) target.lerp(trainAt.set(sim.train.x, sim.train.y + 0.2, sim.train.z), sim.gapFollow)
    }
    if (sim.chase > 0) {
      const { x, z } = sim.train
      chaseGoal.set(x - 0.68, 0.43, z + 0.05)
      chaseLook.set(x + 1.8, 0.17, z)
      goal.lerp(chaseGoal, sim.chase)
      target.lerp(chaseLook, sim.chase)
    }
    if (sim.overview > 0) {
      // While the prologue page reels away, the view pans up the model with it.
      reelPos.copy(overPos).setZ(overPos.z + sim.reel * 14)
      reelLook.copy(overLook).setZ(overLook.z + sim.reel * 14)
      goal.lerp(reelPos, sim.overview)
      target.lerp(reelLook, sim.overview)
    }
    if (sim.station > 0) {
      stGoal.copy(stCam).lerp(stPush, sim.stationPush)
      // Riding along: just behind and above the cab, looking down the tunnel.
      if (sim.rideCam > 0) {
        const tx = sim.trainX
        rideGoal.set(...stationToWorld(tx - 5.5, 3.3, 2.1))
        rideLook.set(...stationToWorld(tx + 30, 1.9, 0))
        stGoal.lerp(rideGoal, sim.rideCam)
        stLook2.copy(stLook).lerp(rideLook, sim.rideCam)
      } else stLook2.copy(stLook)
      goal.lerp(stGoal, sim.station)
      target.lerp(stLook2, sim.station)
    }
    if (sim.snap) {
      // A cut, not a glide.
      camera.position.copy(goal)
      look.current.copy(target)
      // maath keeps each damped vector's velocity on the object itself. After a cut that velocity
      // (e.g. from the speeding tunnel ride) would survive at rest and fling the camera backwards
      // the next time it moves, so drop it.
      for (const v of [camera.position, look.current] as (THREE.Vector3 & { __damp?: object })[]) delete v.__damp
      sim.snap = false
    }
    // Track tightly while diving so the camera never clips the board.
    // Ride along without lag once aboard.
    const tight = (g > 0 && g < 1) || sim.rideCam > 0
    // Close behind the train inside the portal: no lag, or the camera would drop back through its walls.
    const chasing = sim.chase > 0.35
    const aboard = sim.station > 0.5 && sim.rideCam > 0.95
    easing.damp3(camera.position, goal, aboard || chasing ? 0.015 : tight ? 0.12 : 0.32, dt)
    easing.damp3(look.current, target, aboard || chasing ? 0.015 : tight ? 0.12 : 0.24, dt)
    camera.lookAt(look.current)
    if (import.meta.env.DEV) Object.assign(window, { __cam: camera.position, __look: look.current, __goal: goal, __target: target, __ptr: pointer })
    // Tell the prologue where the drop will appear on screen.
    const [px, pz] = W('reichman')
    pixel.set(px, 7, pz).project(camera)
    sim.pixelScreen.x = ((pixel.x + 1) / 2) * size.width
    sim.pixelScreen.y = ((1 - pixel.y) / 2) * size.height
  })
  return null
}
