import { RoundedBox } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { useMemo, useRef, type ReactNode } from 'react'
import * as THREE from 'three'
import { sim } from './sim'

/**
 * The full-size metro train that pulls into the opening station: two stainless cars with a
 * charcoal window band, Education-yellow doors and cab, lit interiors, and doors that slide
 * open when it stops. Front of the lead car at x = 0, running back along -x; the platform side is +z.
 */

const CAR = 13
const GANG = 0.45
const CARS = 2
export const TRAIN_LEN = CARS * CAR + (CARS - 1) * GANG
/** Top of the body, for the train's on-screen box (the roof units peek over the poster: fine). */
export const TRAIN_TOP = 3.3

const Y0 = 0.85
const Y1 = 3.3
const HALF = 1.3
const SIDE = HALF + 0.004
const FLOOR = 1.02
const DOOR_TOP = 2.98
const DOOR_W = 1.5
/** Door centres, from each car's front. */
const DOORS = [-2.7, -6.5, -10.3]
const BAND = [1.8, 3.0]
const WIN = [1.92, 2.86]

const YELLOW = '#efbe2a'
const STEEL = '#d9dde2'
const CHARCOAL = '#202329'

function canvas(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  draw(c.getContext('2d')!)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  return t
}

/** Inside the car: warm ceiling light, blue seats, yellow grab poles, the far windows dark. */
function drawInterior(g: CanvasRenderingContext2D, w: number, h: number, seed: number) {
  const sky = g.createLinearGradient(0, 0, 0, h)
  sky.addColorStop(0, '#fff2da')
  sky.addColorStop(0.18, '#f1e7d4')
  sky.addColorStop(1, '#bdb5a6')
  g.fillStyle = sky
  g.fillRect(0, 0, w, h)
  // Ceiling light strip.
  g.fillStyle = '#fffaf0'
  g.fillRect(0, h * 0.04, w, h * 0.05)
  // Far-side windows: the dark tunnel.
  g.fillStyle = '#16181d'
  for (let x = (seed * 37) % 90 - 90; x < w; x += 150) g.fillRect(x, h * 0.2, 118, h * 0.34)
  // Seat backs and seats.
  for (let x = (seed * 53) % 70 - 70; x < w; x += 70) {
    g.fillStyle = '#3d4f9e'
    g.fillRect(x + 4, h * 0.58, 58, h * 0.26)
    g.fillStyle = '#2f3d7c'
    g.fillRect(x + 4, h * 0.82, 58, h * 0.06)
  }
  // Grab poles and hanging handles.
  for (let x = (seed * 29) % 140 + 30; x < w; x += 140) {
    g.fillStyle = '#e2b934'
    g.fillRect(x, 0, 5, h)
  }
  g.strokeStyle = '#8c8579'
  g.lineWidth = 2
  for (let x = 12 + (seed % 3) * 9; x < w; x += 36) {
    g.beginPath()
    g.moveTo(x, h * 0.1)
    g.lineTo(x, h * 0.2)
    g.stroke()
    g.beginPath()
    g.arc(x, h * 0.23, 6, 0, Math.PI * 2)
    g.stroke()
  }
  // Floor in shadow.
  const floor = g.createLinearGradient(0, h * 0.86, 0, h)
  floor.addColorStop(0, '#6f6a61')
  floor.addColorStop(1, '#4a4640')
  g.fillStyle = floor
  g.fillRect(0, h * 0.88, w, h * 0.12)
}

/** A sheen across the glass. */
function drawGlare(g: CanvasRenderingContext2D, w: number, h: number) {
  const s = g.createLinearGradient(0, 0, w, h)
  s.addColorStop(0.25, 'rgba(255,255,255,0)')
  s.addColorStop(0.38, 'rgba(255,255,255,0.13)')
  s.addColorStop(0.46, 'rgba(255,255,255,0)')
  g.fillStyle = s
  g.fillRect(0, 0, w, h)
}

/** A side window: interior behind tinted glass, rounded rubber surround. */
function windowTexture(width: number, seed: number) {
  const W = Math.round(width * 150)
  const H = 150
  return canvas(W, H, (g) => {
    drawInterior(g, W, H, seed)
    g.fillStyle = 'rgba(20,26,40,0.28)'
    g.fillRect(0, 0, W, H)
    drawGlare(g, W, H)
    g.strokeStyle = '#111317'
    g.lineWidth = 8
    g.beginPath()
    g.roundRect(4, 4, W - 8, H - 8, 16)
    g.stroke()
  })
}

/** One door leaf: yellow, with a tall window and a rubber edge. `side` −1 left leaf, 1 right. */
function leafTexture(side: number) {
  const W = 120
  const H = 312
  return canvas(W, H, (g) => {
    g.fillStyle = YELLOW
    g.fillRect(0, 0, W, H)
    // Brushed shading and a darker frame.
    const sh = g.createLinearGradient(0, 0, W, 0)
    sh.addColorStop(0, 'rgba(0,0,0,0.12)')
    sh.addColorStop(0.5, 'rgba(255,255,255,0.06)')
    sh.addColorStop(1, 'rgba(0,0,0,0.12)')
    g.fillStyle = sh
    g.fillRect(0, 0, W, H)
    g.strokeStyle = '#a77d12'
    g.lineWidth = 4
    g.strokeRect(2, 2, W - 4, H - 4)
    // Window, interior behind it.
    g.save()
    g.beginPath()
    g.roundRect(22, 34, W - 44, 150, 12)
    g.clip()
    g.translate(22, 34)
    drawInterior(g, W - 44, 150, side > 0 ? 4 : 7)
    g.fillStyle = 'rgba(20,26,40,0.25)'
    g.fillRect(0, 0, W - 44, 150)
    drawGlare(g, W - 44, 150)
    g.restore()
    g.strokeStyle = '#121418'
    g.lineWidth = 6
    g.beginPath()
    g.roundRect(22, 34, W - 44, 150, 12)
    g.stroke()
    // Rubber nosing where the leaves meet.
    g.fillStyle = '#121418'
    g.fillRect(side < 0 ? W - 7 : 0, 0, 7, H)
    // Handhold line and a door-release button.
    g.fillStyle = 'rgba(0,0,0,0.25)'
    g.fillRect(side < 0 ? W - 22 : 16, 200, 6, 70)
  })
}

/** The doorway with the doors open: the lit vestibule, a pole in the middle. */
function doorwayTexture() {
  const W = 300
  const H = 312
  return canvas(W, H, (g) => {
    drawInterior(g, W, H, 11)
    g.fillStyle = '#e2b934'
    g.fillRect(W / 2 - 3, 0, 6, H)
    g.fillStyle = 'rgba(0,0,0,0.18)'
    g.fillRect(0, 0, 14, H)
    g.fillRect(W - 14, 0, 14, H)
  })
}

/** Orange LED destination board. */
function boardTexture(text: string, w = 512, h = 64) {
  return canvas(w, h, (g) => {
    g.fillStyle = '#0b0c0e'
    g.fillRect(0, 0, w, h)
    // Line roundel.
    g.fillStyle = YELLOW
    g.beginPath()
    g.arc(h / 2 + 6, h / 2, h * 0.36, 0, Math.PI * 2)
    g.fill()
    g.fillStyle = '#1d223b'
    g.font = `900 ${Math.round(h * 0.46)}px Lato, system-ui, sans-serif`
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillText('E', h / 2 + 6, h / 2 + 2)
    g.fillStyle = '#ffa733'
    g.shadowColor = '#ff8a00'
    g.shadowBlur = 8
    g.font = `700 ${Math.round(h * 0.5)}px "Roboto Mono", ui-monospace, monospace`
    g.textAlign = 'left'
    g.fillText(text, h + 18, h / 2 + 2)
  })
}

/** Horizontal fluting along the lower body. */
function flutesTexture() {
  const t = canvas(8, 64, (g) => {
    for (let y = 0; y < 64; y += 8) {
      g.fillStyle = '#d7dbe0'
      g.fillRect(0, y, 8, 4)
      g.fillStyle = '#9fa4ab'
      g.fillRect(0, y + 4, 8, 4)
    }
  })
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  return t
}

/** The gaps between doors (and car ends), in car-local x: where windows go. */
function windowSpans(cab: boolean) {
  const edges = [-0.45, ...DOORS.flatMap((d) => [d + DOOR_W / 2 + 0.12, d - DOOR_W / 2 - 0.12]), -CAR + 0.45]
  const spans: { x: number; w: number; cab: boolean }[] = []
  for (let i = 0; i < edges.length; i += 2) {
    const a = edges[i]
    const b = edges[i + 1]
    spans.push({ x: (a + b) / 2, w: a - b, cab: cab && i === 0 })
  }
  return spans
}

export function MetroTrain() {
  const spot = useRef<THREE.SpotLight>(null)
  const aim = useMemo(() => new THREE.Object3D(), [])
  const leaves = useRef<(THREE.Mesh | null)[]>([])
  const lamps = useRef<(THREE.MeshBasicMaterial | null)[]>([])

  const tex = useMemo(() => {
    const flutes = flutesTexture()
    flutes.repeat.set(CAR * 3, 3)
    return {
      leafL: leafTexture(-1),
      leafR: leafTexture(1),
      doorway: doorwayTexture(),
      side: boardTexture('Reichman', 384, 56),
      front: boardTexture('REICHMAN', 512, 64),
      flutes,
      windows: [0, 1].map((car) => windowSpans(car === 0).map((s, i) => windowTexture(s.w, car * 7 + i * 3 + 1))),
    }
  }, [])

  useFrame(({ clock }) => {
    if (spot.current) spot.current.intensity = sim.station > 0 ? sim.headlight * 120 : 0
    // Leaves slide apart along the body.
    const o = sim.doors * (DOOR_W / 2 - 0.04)
    leaves.current.forEach((m, i) => {
      if (!m) return
      const side = i % 2 ? 1 : -1
      m.position.x = Number(m.userData.cx) + side * (DOOR_W / 4 + o)
    })
    // Door lamps glow amber while the doors move or stand open; blink as they close.
    const moving = sim.doors > 0.02 && sim.doors < 0.98
    const lit = sim.doors > 0.02 ? (moving ? (Math.sin(clock.elapsedTime * 18) > 0 ? 1 : 0.2) : 1) : 0.08
    lamps.current.forEach((m) => m?.color.setRGB(2.4 * lit + 0.12, 1.3 * lit + 0.06, 0.2 * lit))
  })

  const glass = <meshStandardMaterial color="#0e1117" roughness={0.06} metalness={0.5} envMapIntensity={1.4} />

  return (
    <group>
      {Array.from({ length: CARS }, (_, car) => {
        const x0 = -car * (CAR + GANG)
        const cab = car === 0
        return (
          <group key={car} position={[x0, 0, 0]}>
            {/* Stainless body */}
            <RoundedBox args={[CAR, Y1 - Y0, HALF * 2]} radius={0.3} smoothness={4} position={[-CAR / 2, (Y0 + Y1) / 2, 0]}>
              <meshStandardMaterial color={STEEL} metalness={0.35} roughness={0.36} envMapIntensity={1.2} />
            </RoundedBox>
            {/* Fluted lower panels */}
            <mesh position={[-CAR / 2, 1.28, SIDE - 0.002]}>
              <planeGeometry args={[CAR - 0.5, 0.62]} />
              <meshStandardMaterial map={tex.flutes} metalness={0.55} roughness={0.35} />
            </mesh>
            {/* Charcoal window band, and a yellow waist line under it */}
            <mesh position={[-CAR / 2, (BAND[0] + BAND[1]) / 2, SIDE]}>
              <planeGeometry args={[CAR - 0.4, BAND[1] - BAND[0]]} />
              <meshStandardMaterial color={CHARCOAL} roughness={0.35} metalness={0.3} />
            </mesh>
            <mesh position={[-CAR / 2, 1.68, SIDE]}>
              <planeGeometry args={[CAR - 0.4, 0.07]} />
              <meshStandardMaterial color={YELLOW} roughness={0.4} emissive={YELLOW} emissiveIntensity={0.12} />
            </mesh>
            {/* Windows: lit interiors */}
            {windowSpans(cab).map((s, i) => (
              <mesh key={i} position={[s.x, (WIN[0] + WIN[1]) / 2, SIDE + 0.002]}>
                <planeGeometry args={[s.w, WIN[1] - WIN[0]]} />
                <meshBasicMaterial map={tex.windows[car][i]} color={s.cab ? [0.32, 0.31, 0.3] : [0.92, 0.9, 0.86]} />
              </mesh>
            ))}
            {/* Doors: the lit doorway behind, two sliding leaves, an amber lamp above */}
            {DOORS.map((d, di) => (
              <group key={d}>
                <mesh position={[d, (FLOOR + DOOR_TOP) / 2, SIDE + 0.003]}>
                  <planeGeometry args={[DOOR_W - 0.06, DOOR_TOP - FLOOR]} />
                  <meshBasicMaterial map={tex.doorway} color={[0.9, 0.88, 0.84]} />
                </mesh>
                {[-1, 1].map((side) => (
                  <mesh
                    key={side}
                    ref={(m) => { leaves.current[car * 6 + di * 2 + (side > 0 ? 1 : 0)] = m }}
                    userData={{ cx: d }}
                    position={[d + side * (DOOR_W / 4), (FLOOR + DOOR_TOP) / 2, SIDE + 0.012]}
                  >
                    <planeGeometry args={[DOOR_W / 2, DOOR_TOP - FLOOR]} />
                    <meshStandardMaterial map={side < 0 ? tex.leafL : tex.leafR} roughness={0.38} metalness={0.15} />
                  </mesh>
                ))}
                {/* Door surround */}
                <mesh position={[d, DOOR_TOP + 0.03, SIDE + 0.006]}>
                  <planeGeometry args={[DOOR_W + 0.1, 0.06]} />
                  <meshStandardMaterial color="#121418" roughness={0.6} />
                </mesh>
                <mesh position={[d, DOOR_TOP + 0.13, SIDE + 0.006]}>
                  <boxGeometry args={[0.16, 0.07, 0.03]} />
                  <meshBasicMaterial ref={(m) => { lamps.current[car * 3 + di] = m }} toneMapped={false} />
                </mesh>
              </group>
            ))}
            {/* Side destination board, by the first door */}
            <mesh position={[DOORS[0] - DOOR_W / 2 - 0.75, BAND[1] + 0.13, SIDE + 0.004]}>
              <planeGeometry args={[1.1, 0.16]} />
              <meshBasicMaterial map={tex.side} toneMapped={false} />
            </mesh>
            {/* Roof: air-con units and a rain strip */}
            {[-3.3, -CAR + 3.3].map((x) => (
              <RoundedBox key={x} args={[3.2, 0.3, 1.7]} radius={0.08} smoothness={3} position={[x, Y1 + 0.13, 0]}>
                <meshStandardMaterial color="#8e9299" metalness={0.5} roughness={0.45} />
              </RoundedBox>
            ))}
            <mesh position={[-CAR / 2, Y1 - 0.16, SIDE - 0.01]}>
              <boxGeometry args={[CAR - 0.5, 0.04, 0.03]} />
              <meshStandardMaterial color="#7d828a" metalness={0.7} roughness={0.3} />
            </mesh>
            {/* Underframe: skirt, bogies and wheels */}
            <mesh position={[-CAR / 2, 0.72, 0]}>
              <boxGeometry args={[CAR - 1.2, 0.3, HALF * 2 - 0.3]} />
              <meshStandardMaterial color="#1b1d22" roughness={0.8} />
            </mesh>
            {[-2.4, -CAR + 2.4].map((bx) => (
              <group key={bx} position={[bx, 0, 0]}>
                <mesh position={[0, 0.74, 0.98]}>
                  <boxGeometry args={[2.5, 0.26, 0.12]} />
                  <meshStandardMaterial color="#2a2d33" metalness={0.5} roughness={0.55} />
                </mesh>
                {[-0.85, 0.85].map((wx) => (
                  <group key={wx} position={[wx, 0.72, 0.9]}>
                    <mesh rotation-x={Math.PI / 2}>
                      <cylinderGeometry args={[0.36, 0.36, 0.1, 28]} />
                      <meshStandardMaterial color="#3a3d43" metalness={0.8} roughness={0.35} />
                    </mesh>
                    <mesh rotation-x={Math.PI / 2} position={[0, 0, 0.06]}>
                      <cylinderGeometry args={[0.12, 0.12, 0.04, 16]} />
                      <meshStandardMaterial color="#8a8e95" metalness={0.8} roughness={0.3} />
                    </mesh>
                  </group>
                ))}
                {/* Brake box between the wheels */}
                <mesh position={[0, 0.62, 1.02]}>
                  <boxGeometry args={[0.5, 0.18, 0.06]} />
                  <meshStandardMaterial color="#43464d" roughness={0.6} />
                </mesh>
              </group>
            ))}
            {/* Gangway bellows to the next car */}
            {car < CARS - 1 && (
              <mesh position={[-CAR - GANG / 2, 2.05, 0]}>
                <boxGeometry args={[GANG + 0.1, 2.2, 2.1]} />
                <meshStandardMaterial color="#141519" roughness={0.9} />
              </mesh>
            )}
            {cab && <Cab tex={tex.front} glass={glass} />}
          </group>
        )
      })}
      {/* Keeps the car's flank readable in the dim station */}
      <pointLight position={[-4, 4.2, 3.2]} color="#fff1dc" intensity={6} distance={12} decay={1.4} />
      <pointLight position={[1.5, 1.4, 0]} color="#fff4d6" intensity={4} distance={8} decay={1.8} />
      {/* The headlight beam, lit once the train sets off into the dark */}
      <primitive object={aim} position={[18, 1.2, 0]} />
      <spotLight ref={spot} target={aim} position={[0.4, 1.3, 0]} color="#fff1d0" intensity={0} angle={0.55} penumbra={0.75} distance={60} decay={1.1} />
    </group>
  )
}

/** The driving cab's face: yellow warning front, charcoal mask, windscreen, destination board, lamps. */
function Cab({ tex, glass }: { tex: THREE.Texture; glass: ReactNode }) {
  const F = 0.006
  return (
    <group>
      <mesh position={[F, 1.32, 0]} rotation-y={Math.PI / 2}>
        <planeGeometry args={[2.1, 0.9]} />
        <meshStandardMaterial color={YELLOW} roughness={0.4} emissive={YELLOW} emissiveIntensity={0.1} />
      </mesh>
      <mesh position={[F, 2.45, 0]} rotation-y={Math.PI / 2}>
        <planeGeometry args={[2.1, 1.36]} />
        <meshStandardMaterial color={CHARCOAL} roughness={0.35} metalness={0.3} />
      </mesh>
      {/* Windscreen, split by the emergency door's frame */}
      <mesh position={[F + 0.002, 2.35, 0]} rotation-y={Math.PI / 2}>
        <planeGeometry args={[1.86, 0.88]} />
        {glass}
      </mesh>
      <mesh position={[F + 0.004, 2.35, 0]} rotation-y={Math.PI / 2}>
        <planeGeometry args={[0.05, 0.9]} />
        <meshStandardMaterial color="#121418" />
      </mesh>
      {/* Destination board */}
      <mesh position={[F + 0.004, 2.98, 0]} rotation-y={Math.PI / 2}>
        <planeGeometry args={[1.4, 0.18]} />
        <meshBasicMaterial map={tex} toneMapped={false} />
      </mesh>
      {/* Headlights (white) and marker lights (dim red), in charcoal pods */}
      {[-0.72, 0.72].map((z) => (
        <group key={z} position={[F + 0.004, 1.42, z]}>
          <mesh rotation-y={Math.PI / 2}>
            <planeGeometry args={[0.52, 0.2]} />
            <meshStandardMaterial color="#15171b" roughness={0.3} />
          </mesh>
          <mesh position={[0.005, 0, z > 0 ? -0.1 : 0.1]} rotation-y={Math.PI / 2}>
            <planeGeometry args={[0.22, 0.1]} />
            <meshBasicMaterial color={[9, 8.4, 7]} toneMapped={false} />
          </mesh>
          <mesh position={[0.005, 0, z > 0 ? 0.14 : -0.14]} rotation-y={Math.PI / 2}>
            <planeGeometry args={[0.1, 0.07]} />
            <meshBasicMaterial color={[0.5, 0.04, 0.03]} />
          </mesh>
        </group>
      ))}
      {/* Anticlimber and coupler */}
      <mesh position={[0.06, 0.92, 0]}>
        <boxGeometry args={[0.12, 0.16, 2.0]} />
        <meshStandardMaterial color="#2a2d33" metalness={0.6} roughness={0.45} />
      </mesh>
      <mesh position={[0.2, 0.86, 0]}>
        <boxGeometry args={[0.3, 0.14, 0.24]} />
        <meshStandardMaterial color="#1a1c20" metalness={0.6} roughness={0.5} />
      </mesh>
    </group>
  )
}
