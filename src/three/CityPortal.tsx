import { useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { LINES } from '../data/journey'
import { PORTAL } from './sim'

/**
 * Where the line comes up from the tunnel: a cut-and-cover portal just west of the first stop.
 * A concrete headwall with an arched mouth facing east, a planted roof, a lamp-lit tunnel
 * receding inside. The opening ride ends here: the train rolls out of it into the city.
 */

const IW = 0.27
const IH = 0.36
const TOP = 0.82
const MASS = 0.75
const WALL = 0.1

function roundel() {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const g = c.getContext('2d')!
  g.fillStyle = LINES.E.color
  g.beginPath()
  g.arc(64, 64, 60, 0, Math.PI * 2)
  g.fill()
  g.fillStyle = '#1d223b'
  g.font = '900 74px Lato, system-ui, sans-serif'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillText('E', 64, 68)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

export function CityPortal() {
  const { mouth, back, z, halfW } = PORTAL
  const len = mouth - back
  const lamps = useRef<THREE.InstancedMesh>(null)
  const n = Math.floor((len - 0.15) / 0.28)

  const headwall = useMemo(() => {
    // The face, outline and arch in one path (u across the track, v up).
    const s = new THREE.Shape()
    s.moveTo(-halfW, 0)
    s.lineTo(-IW, 0)
    s.lineTo(-IW, IH)
    s.absarc(0, IH, IW, Math.PI, 0, true)
    s.lineTo(IW, 0)
    s.lineTo(halfW, 0)
    s.lineTo(halfW, TOP)
    s.lineTo(-halfW, TOP)
    s.closePath()
    return new THREE.ExtrudeGeometry(s, { depth: WALL, bevelEnabled: false, curveSegments: 24 })
  }, [halfW])
  const badge = useMemo(() => roundel(), [])

  useLayoutEffect(() => {
    const m = new THREE.Matrix4()
    for (let i = 0; i < n; i++) {
      m.makeTranslation(back + 0.15 + i * 0.28, IH + IW - 0.025, z)
      m.scale(new THREE.Vector3(0.12, 0.012, 0.035))
      lamps.current!.setMatrixAt(i, m)
    }
    lamps.current!.instanceMatrix.needsUpdate = true
  }, [n, back, z])

  const concrete = <meshStandardMaterial color="#9a958c" roughness={0.92} />
  const inside = <meshStandardMaterial color="#232428" roughness={1} side={THREE.DoubleSide} />
  const side = halfW - IW - 0.03

  return (
    <group>
      {/* Headwall: its front face is the mouth */}
      <mesh geometry={headwall} position={[mouth - WALL, 0, z]} rotation-y={Math.PI / 2} castShadow receiveShadow>
        <meshStandardMaterial color="#aaa59c" roughness={0.85} />
      </mesh>
      {/* The covered box behind it */}
      {[-1, 1].map((k) => (
        <mesh key={k} position={[(back + mouth - WALL) / 2, MASS / 2, z + k * (IW + 0.03 + side / 2)]} castShadow receiveShadow>
          <boxGeometry args={[len - WALL, MASS, side]} />
          {concrete}
        </mesh>
      ))}
      <mesh position={[(back + mouth - WALL) / 2, (IH + IW + 0.02 + MASS) / 2, z]} castShadow receiveShadow>
        <boxGeometry args={[len - WALL, MASS - IH - IW - 0.02, IW * 2 + 0.06]} />
        {concrete}
      </mesh>
      <mesh position={[back - 0.04, MASS / 2, z]} castShadow>
        <boxGeometry args={[0.08, MASS, halfW * 2]} />
        {concrete}
      </mesh>

      {/* Inside: dark walls and vault, a row of lamps receding into the dark */}
      {[-1, 1].map((k) => (
        <mesh key={k} position={[(back + mouth) / 2, IH / 2, z + k * IW]}>
          <planeGeometry args={[len, IH]} />
          {inside}
        </mesh>
      ))}
      <mesh position={[(back + mouth) / 2, IH, z]} rotation-z={Math.PI / 2}>
        <cylinderGeometry args={[IW, IW, len, 24, 1, true, 0, Math.PI]} />
        {inside}
      </mesh>
      <mesh position={[back + 0.01, (IH + IW) / 2, z]} rotation-y={Math.PI / 2}>
        <planeGeometry args={[IW * 2, IH + IW]} />
        <meshBasicMaterial color="#060608" />
      </mesh>
      <instancedMesh ref={lamps} args={[undefined, undefined, n]}>
        <boxGeometry />
        <meshBasicMaterial color={[2.2, 1.85, 1.3]} toneMapped={false} />
      </instancedMesh>

      {/* Dressing on the face: arch trim, the line's yellow band and roundel, wall lamps */}
      <mesh position={[mouth + 0.003, IH, z]} rotation-y={Math.PI / 2}>
        <ringGeometry args={[IW, IW + 0.045, 32, 1, 0, Math.PI]} />
        <meshStandardMaterial color="#6f6b64" roughness={0.8} />
      </mesh>
      {[-1, 1].map((k) => (
        <mesh key={k} position={[mouth + 0.003, IH / 2, z + k * (IW + 0.0225)]} rotation-y={Math.PI / 2}>
          <planeGeometry args={[0.045, IH]} />
          <meshStandardMaterial color="#6f6b64" roughness={0.8} />
        </mesh>
      ))}
      <mesh position={[mouth + 0.004, TOP - 0.09, z]} rotation-y={Math.PI / 2}>
        <planeGeometry args={[halfW * 2, 0.05]} />
        <meshStandardMaterial color={LINES.E.color} emissive={LINES.E.color} emissiveIntensity={0.35} roughness={0.5} />
      </mesh>
      <mesh position={[mouth + 0.005, 0.5, z + 0.5]} rotation-y={Math.PI / 2}>
        <circleGeometry args={[0.085, 32]} />
        <meshBasicMaterial map={badge} />
      </mesh>
      {[-1, 1].map((k) => (
        <mesh key={k} position={[mouth + 0.02, 0.5, z + k * 0.37]}>
          <boxGeometry args={[0.03, 0.05, 0.06]} />
          <meshBasicMaterial color={[2.4, 1.9, 1.2]} toneMapped={false} />
        </mesh>
      ))}

      {/* Signal at the mouth: green, the way out is clear */}
      <group position={[mouth + 0.32, 0, z - 0.32]}>
        <mesh position={[0, 0.17, 0]}>
          <cylinderGeometry args={[0.012, 0.012, 0.34, 8]} />
          <meshStandardMaterial color="#3a3c42" metalness={0.6} roughness={0.5} />
        </mesh>
        <mesh position={[0, 0.37, 0]}>
          <boxGeometry args={[0.035, 0.1, 0.05]} />
          <meshStandardMaterial color="#17181c" roughness={0.6} />
        </mesh>
        <mesh position={[0.019, 0.395, 0]}>
          <sphereGeometry args={[0.012, 12, 12]} />
          <meshBasicMaterial color={[0.2, 2.6, 0.9]} toneMapped={false} />
        </mesh>
        <mesh position={[0.019, 0.355, 0]}>
          <sphereGeometry args={[0.012, 12, 12]} />
          <meshBasicMaterial color={[0.25, 0.04, 0.03]} />
        </mesh>
      </group>

      {/* Planted roof */}
      <mesh position={[(back + mouth - WALL) / 2, MASS + 0.012, z]} receiveShadow>
        <boxGeometry args={[len - WALL - 0.08, 0.024, halfW * 2 - 0.08]} />
        <meshStandardMaterial color="#3d5236" roughness={1} />
      </mesh>
      {[
        [0.35, -0.42, 0.09], [0.7, 0.4, 0.07], [1.05, -0.15, 0.06], [1.4, 0.45, 0.1], [0.55, 0.1, 0.05], [1.25, -0.48, 0.07],
      ].map(([dx, dz, r], i) => (
        <mesh key={i} position={[back + dx, MASS + 0.02 + r * 0.8, z + dz]} castShadow>
          <sphereGeometry args={[r, 12, 10]} />
          <meshStandardMaterial color={i % 2 ? '#2f4a2c' : '#3a5a33'} roughness={0.95} />
        </mesh>
      ))}
    </group>
  )
}
