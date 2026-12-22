import { RoundedBox } from '@react-three/drei'
import { MetroTrain, TRAIN_LEN, TRAIN_TOP } from './MetroTrain'
import { useFrame } from '@react-three/fiber'
import { useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { POSTER, posterLayout, sim, STATION, stationToWorld, TUNNEL_END } from './sim'

/**
 * The opening scene: a tiled metro platform, a train pulling in on the left,
 * and a backlit poster across the tracks with the intro on it.
 * Built in its own local space (you look down -z at the far wall), placed far behind the model.
 */

const LEN = 70
const WALL_Z = -6.95
const WALL_H = 7
const TUBE_START = LEN / 2
const LAMPS = Math.floor((TUNNEL_END - TUBE_START - 16) / 9)

function tileTexture() {
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 128
  const g = c.getContext('2d')!
  g.fillStyle = '#b7b1a4'
  g.fillRect(0, 0, 256, 128)
  for (let y = 0; y < 2; y++)
    for (let x = 0; x < 2; x++) {
      const grad = g.createLinearGradient(0, y * 64, 0, y * 64 + 64)
      grad.addColorStop(0, '#f1ede4')
      grad.addColorStop(1, '#ded8cc')
      g.fillStyle = grad
      g.fillRect(x * 128 + 3, y * 64 + 3, 122, 58)
    }
  const t = new THREE.CanvasTexture(c)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  return t
}

export function StationScene({ portrait }: { portrait: boolean }) {
  const p = POSTER[posterLayout(portrait)]
  const lamps = useRef<(THREE.PointLight | null)[]>([])
  const trough = useRef<THREE.MeshStandardMaterial>(null)
  const face = useRef<THREE.MeshBasicMaterial>(null)
  const posterLight = useRef<THREE.PointLight>(null)
  const train = useRef<THREE.Group>(null)
  const corner = useMemo(() => new THREE.Vector3(), [])
  const sleepers = useRef<THREE.InstancedMesh>(null)
  const passing = useRef<THREE.InstancedMesh>(null)
  const endGlow = useRef<THREE.MeshBasicMaterial>(null)
  const glowHalo = useRef<THREE.Mesh>(null)
  const warm = useMemo(() => new THREE.Color('#ffe7bd'), [])

  const wallTex = useMemo(() => {
    const t = tileTexture()
    t.repeat.set(LEN / 0.6, WALL_H / 0.3)
    return t
  }, [])
  const archTex = useMemo(() => {
    const t = tileTexture()
    t.repeat.set(LEN / 0.6, 40)
    return t
  }, [])
  const lavender = useMemo(() => new THREE.Color('#f3f1fa'), [])

  useLayoutEffect(() => {
    const m = new THREE.Matrix4()
    for (let i = 0; i < LEN / 0.7; i++) {
      m.makeTranslation(-LEN / 2 + i * 0.7, 0.22, 0)
      m.scale(new THREE.Vector3(0.22, 0.08, 2.4))
      sleepers.current!.setMatrixAt(i, m)
    }
    sleepers.current!.instanceMatrix.needsUpdate = true
    // Lamps along the dark tunnel, to streak past.
    for (let i = 0; i < LAMPS; i++) {
      m.makeTranslation(TUBE_START + 8 + i * 9, 3.7, -2.6)
      m.scale(new THREE.Vector3(0.9, 0.12, 0.12))
      passing.current!.setMatrixAt(i, m)
    }
    passing.current!.instanceMatrix.needsUpdate = true
  }, [])

  useFrame(({ camera, size }) => {
    // Out of the station, everything here goes dark (it sits behind the city camera anyway).
    const here = sim.station > 0 ? 1 : 0
    const l = sim.stationLights * here
    lamps.current.forEach((lamp) => lamp && (lamp.intensity = l * 9))
    if (trough.current) trough.current.emissiveIntensity = 0.1 + l * 0.9
    const on = sim.posterOn
    face.current?.color.copy(lavender).multiplyScalar(0.1 + on * 0.8)
    if (posterLight.current) posterLight.current.intensity = on * 3 * here
    if (train.current) train.current.position.x = sim.trainX
    // The light at the end of the tunnel brightens as the train closes in.
    const near = THREE.MathUtils.clamp(1 - (TUNNEL_END - sim.trainX) / 300, 0, 1)
    endGlow.current?.color.copy(warm).multiplyScalar(0.4 + near ** 1.5 * 7)
    if (glowHalo.current) glowHalo.current.scale.setScalar(1 + near * near * 3)
    // Where the poster's face lands on screen, so the printed page can sit exactly on it.
    const r = sim.posterRect
    r.visible = sim.station > 0.5
    if (!r.visible) return
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
    for (const [dx, dy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      corner.set(...stationToWorld(p.x + (dx * p.w) / 2, p.y + (dy * p.h) / 2, WALL_Z + 0.18)).project(camera)
      const sx = ((corner.x + 1) / 2) * size.width
      const sy = ((1 - corner.y) / 2) * size.height
      x0 = Math.min(x0, sx); x1 = Math.max(x1, sx); y0 = Math.min(y0, sy); y1 = Math.max(y1, sy)
    }
    Object.assign(r, { x: x0, y: y0, w: x1 - x0, h: y1 - y0 })

    // The train's box on screen (it stands in front of the poster). Sampled along its length:
    // up close (phones) its far end can be behind the camera, so only what's in view counts, and
    // anything running off the left edge stretches the box to the edge.
    const t = sim.trainRect
    x0 = Infinity; y0 = Infinity; x1 = -Infinity; y1 = -Infinity
    let offLeft = false
    for (let i = 0; i <= 16; i++) {
      const cx = sim.trainX + 0.05 - (TRAIN_LEN * i) / 16
      for (const cy of [0.36, TRAIN_TOP])
        // The far side sits in from its edge: the body's corners are rounded.
        for (const cz of [-1.0, 1.32]) {
          corner.set(...stationToWorld(cx, cy, cz)).project(camera)
          if (corner.z > 1 || corner.x < -1.2) {
            offLeft = true
            continue
          }
          const sx = ((corner.x + 1) / 2) * size.width
          const sy = ((1 - corner.y) / 2) * size.height
          x0 = Math.min(x0, sx); x1 = Math.max(x1, sx); y0 = Math.min(y0, sy); y1 = Math.max(y1, sy)
        }
    }
    if (offLeft) x0 = -100
    Object.assign(t, { x0, y0, x1, y1, on: x1 > 0 && y1 > y0 })
  })

  return (
    <group position={[STATION.x, 0, STATION.z]} rotation-y={Math.PI}>
      {/* Far wall, tiled, with a light trough along the top */}
      <mesh position={[0, WALL_H / 2, WALL_Z]}>
        <planeGeometry args={[LEN, WALL_H]} />
        <meshStandardMaterial map={wallTex} roughness={0.35} />
      </mesh>
      <mesh position={[0, WALL_H - 0.35, WALL_Z + 0.12]}>
        <boxGeometry args={[LEN, 0.16, 0.24]} />
        <meshStandardMaterial ref={trough} color="#ffffff" emissive="#fff4dc" emissiveIntensity={0.2} toneMapped={false} />
      </mesh>
      <mesh position={[0, WALL_H - 0.8, WALL_Z + 0.01]}>
        <planeGeometry args={[LEN, 0.22]} />
        <meshStandardMaterial color="#1c1c1c" roughness={0.6} />
      </mesh>
      {/* Vaulted ceiling */}
      <mesh position={[0, WALL_H, 0.5]} rotation-z={Math.PI / 2}>
        <cylinderGeometry args={[7.45, 7.45, LEN, 48, 1, true, 0, Math.PI]} />
        <meshStandardMaterial map={archTex} side={THREE.BackSide} roughness={0.4} color="#d8d3c8" />
      </mesh>

      {/* Track bed, sleepers and rails */}
      <mesh position={[0, 0.1, -2.5]}>
        <boxGeometry args={[LEN, 0.2, 9]} />
        <meshStandardMaterial color="#34312d" roughness={1} />
      </mesh>
      <instancedMesh ref={sleepers} args={[undefined, undefined, Math.ceil(LEN / 0.7)]}>
        <boxGeometry />
        <meshStandardMaterial color="#5a5148" roughness={0.9} />
      </instancedMesh>
      {[-0.72, 0.72].map((z) => (
        <mesh key={z} position={[0, 0.3, z]}>
          <boxGeometry args={[LEN, 0.12, 0.08]} />
          <meshStandardMaterial color="#c3c6cc" metalness={0.9} roughness={0.25} />
        </mesh>
      ))}

      {/* Platform, with its yellow safety line */}
      <mesh position={[0, 0.55, 5]}>
        <boxGeometry args={[LEN, 1.1, 6]} />
        <meshStandardMaterial color="#8b8780" roughness={0.85} />
      </mesh>
      <mesh position={[0, 1.105, 2.35]}>
        <boxGeometry args={[LEN, 0.01, 0.32]} />
        <meshStandardMaterial color="#f4c427" roughness={0.6} />
      </mesh>

      {/* The dark tunnel out of the station */}
      <mesh position={[(TUBE_START + TUNNEL_END) / 2, 2, 0]} rotation-z={Math.PI / 2}>
        <cylinderGeometry args={[3.4, 3.4, TUNNEL_END - TUBE_START, 32, 1, true]} />
        <meshStandardMaterial color="#1d1e22" roughness={0.95} side={THREE.BackSide} />
      </mesh>
      <mesh position={[(TUBE_START + TUNNEL_END) / 2, 0.1, 0]}>
        <boxGeometry args={[TUNNEL_END - TUBE_START, 0.2, 3]} />
        <meshStandardMaterial color="#2a2825" roughness={1} />
      </mesh>
      {[-0.72, 0.72].map((z) => (
        <mesh key={z} position={[(TUBE_START + TUNNEL_END) / 2, 0.3, z]}>
          <boxGeometry args={[TUNNEL_END - TUBE_START, 0.12, 0.08]} />
          <meshStandardMaterial color="#9da1a8" metalness={0.9} roughness={0.3} />
        </mesh>
      ))}
      <instancedMesh ref={passing} args={[undefined, undefined, LAMPS]}>
        <boxGeometry />
        <meshBasicMaterial color={[2.2, 1.9, 1.4]} toneMapped={false} />
      </instancedMesh>
      {/* The light at the end of the tunnel */}
      <mesh position={[TUNNEL_END - 0.5, 2, 0]} rotation-y={-Math.PI / 2}>
        <circleGeometry args={[3.4, 48]} />
        <meshBasicMaterial ref={endGlow} color="#ffe7bd" toneMapped={false} fog={false} />
      </mesh>
      <mesh ref={glowHalo} position={[TUNNEL_END - 1, 2, 0]} rotation-y={-Math.PI / 2}>
        <circleGeometry args={[3.4, 48]} />
        <meshBasicMaterial color="#ffe2a8" transparent opacity={0.35} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} fog={false} />
      </mesh>

      {/* Lights along the station */}
      {[-16, -5, 6, 17].map((x, i) => (
        <pointLight key={x} ref={(l) => { lamps.current[i] = l }} position={[x, 6, -1]} color="#fff1dc" intensity={0} distance={30} decay={1.4} />
      ))}

      {/* The poster: a dark aluminium lightbox, backlit */}
      <group position={[p.x, p.y, WALL_Z + 0.09]}>
        <RoundedBox args={[p.w + 0.36, p.h + 0.36, 0.16]} radius={0.06} smoothness={3}>
          <meshStandardMaterial color="#2a2c31" metalness={0.7} roughness={0.35} />
        </RoundedBox>
        <mesh position={[0, 0, 0.085]}>
          <planeGeometry args={[p.w, p.h]} />
          <meshBasicMaterial ref={face} color="#f3f1fa" toneMapped={false} />
        </mesh>
        <pointLight ref={posterLight} position={[0, 0, 1.2]} color="#ece6ff" intensity={0} distance={9} decay={1.6} />
      </group>

      {/* The train, pulling in from the left */}
      <group ref={train} position={[sim.trainX, 0, 0]}>
        <MetroTrain />
      </group>
    </group>
  )
}
