import { useMemo } from 'react'
import * as THREE from 'three'
import { CENTRE_TABLE, chairPlaces } from './hallLayout'

const PARCHMENT = '#e6d6b2'
const PAGES = '#efe4c9'
const CANDLE = '#efe5cc'
const INK = '#141018'
const LEATHERS = ['#5a1f1c', '#2e3f30', '#2a3350', '#4a2f1a', '#3e2440']

interface CentreTableProps {
  wood: THREE.Material
  gold: THREE.Material
}

/** The round reading table in the middle of the hall, its six chairs, and what's on it. */
export function CentreTable({ wood, gold }: CentreTableProps) {
  const chairs = useMemo(() => chairPlaces(), [])
  const top = CENTRE_TABLE.height
  return (
    <group>
      <Table wood={wood} gold={gold} />
      {chairs.map((chair, index) => (
        <group key={index} position={chair.position} rotation={[0, chair.rotationY, 0]}>
          <Chair wood={wood} />
        </group>
      ))}
      <group position={[0, top, 0]}>
        <WritingSet position={[0.55, 0, 0.35]} />
        <BookStack position={[-0.65, 0, 0.15]} count={3} />
        <BookStack position={[0.15, 0, -0.75]} count={2} />
        <OpenBook position={[-0.15, 0, 0.75]} />
        <Candle position={[0, 0, 0]} gold={gold} />
        <Candle position={[-0.35, 0, -0.45]} gold={gold} />
        <Candle position={[0.6, 0, -0.25]} gold={gold} />
        <Globe position={[0.85, 0, 0.6]} gold={gold} />
        <Hourglass position={[-0.8, 0, -0.45]} gold={gold} />
      </group>
    </group>
  )
}

/** A round walnut top with a gold edge, on a carved central pedestal with four feet. */
function Table({ wood, gold }: CentreTableProps) {
  const { radius, height } = CENTRE_TABLE
  return (
    <group>
      <mesh position={[0, height - 0.035, 0]} material={wood}>
        <cylinderGeometry args={[radius, radius, 0.07, 64]} />
      </mesh>
      <mesh position={[0, height - 0.05, 0]} material={gold}>
        <cylinderGeometry args={[radius + 0.01, radius + 0.01, 0.015, 64]} />
      </mesh>
      {/* The pedestal: a wide collar under the top, a waisted column, and a heavy base. */}
      <mesh position={[0, height - 0.12, 0]} material={wood}>
        <cylinderGeometry args={[0.32, 0.22, 0.1, 24]} />
      </mesh>
      <mesh position={[0, 0.4, 0]} material={wood}>
        <cylinderGeometry args={[0.16, 0.24, 0.6, 24]} />
      </mesh>
      <mesh position={[0, 0.12, 0]} material={wood}>
        <cylinderGeometry args={[0.3, 0.42, 0.14, 24]} />
      </mesh>
      {[0, 1, 2, 3].map((foot) => (
        <mesh
          key={foot}
          position={[Math.cos((foot * Math.PI) / 2) * 0.55, 0.05, Math.sin((foot * Math.PI) / 2) * 0.55]}
          rotation={[0, (-foot * Math.PI) / 2, 0]}
          material={wood}
        >
          <boxGeometry args={[0.5, 0.1, 0.12]} />
        </mesh>
      ))}
    </group>
  )
}

/**
 * A walnut chair, between plain and grand: a back up to shoulder height with a
 * gently arched top rail, small round finials, and three slats. Its front faces +z.
 */
function Chair({ wood }: { wood: THREE.Material }) {
  const seat = 0.46
  const backTop = 1.12
  const legs: [number, number][] = [
    [-0.2, 0.18],
    [0.2, 0.18],
    [-0.2, -0.18],
    [0.2, -0.18],
  ]
  const rail = useMemo(() => {
    // The top rail rises a little in the middle, like a shallow arch.
    const shape = new THREE.Shape()
    shape.moveTo(-0.24, 0)
    shape.lineTo(0.24, 0)
    shape.lineTo(0.24, 0.06)
    shape.quadraticCurveTo(0, 0.13, -0.24, 0.06)
    shape.lineTo(-0.24, 0)
    return new THREE.ExtrudeGeometry(shape, { depth: 0.04, bevelEnabled: false })
  }, [])
  return (
    <group>
      <mesh position={[0, seat, 0]} material={wood}>
        <boxGeometry args={[0.48, 0.05, 0.44]} />
      </mesh>
      {legs.map(([x, z]) => (
        <mesh key={`${x},${z}`} position={[x, seat / 2, z]} material={wood}>
          <boxGeometry args={[0.045, seat, 0.045]} />
        </mesh>
      ))}
      {/* The back: two posts rising from the back legs, slats, and an arched rail. */}
      {[-0.2, 0.2].map((x) => (
        <group key={x}>
          <mesh position={[x, (seat + backTop) / 2, -0.19]} material={wood}>
            <boxGeometry args={[0.045, backTop - seat, 0.045]} />
          </mesh>
          <mesh position={[x, backTop + 0.03, -0.19]} material={wood}>
            <sphereGeometry args={[0.032, 12, 8]} />
          </mesh>
        </group>
      ))}
      {[-0.1, 0, 0.1].map((x) => (
        <mesh key={x} position={[x, seat + 0.3, -0.19]} material={wood}>
          <boxGeometry args={[0.035, 0.46, 0.02]} />
        </mesh>
      ))}
      <mesh geometry={rail} position={[0, backTop - 0.1, -0.21]} material={wood} />
    </group>
  )
}

/** A sheet of parchment with an inkpot and a quill beside it. */
function WritingSet({ position }: { position: [number, number, number] }) {
  return (
    <group position={position} rotation={[0, 0.4, 0]}>
      <mesh position={[0, 0.002, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[0.32, 0.42]} />
        <meshStandardMaterial color={PARCHMENT} roughness={0.95} side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[0.24, 0.035, -0.12]}>
        <cylinderGeometry args={[0.035, 0.04, 0.07, 16]} />
        <meshStandardMaterial color={INK} roughness={0.2} metalness={0.1} />
      </mesh>
      {/* The quill: a thin white feather leaning out of the inkpot. */}
      <mesh position={[0.2, 0.15, -0.05]} rotation={[0.5, 0, -0.35]}>
        <coneGeometry args={[0.018, 0.32, 8]} />
        <meshStandardMaterial color="#f2efe6" roughness={0.8} />
      </mesh>
    </group>
  )
}

/** A few closed books lying in a small stack, each a little turned. */
function BookStack({ position, count }: { position: [number, number, number]; count: number }) {
  return (
    <group position={position}>
      {Array.from({ length: count }, (_, index) => (
        <mesh key={index} position={[0, 0.03 + index * 0.06, 0]} rotation={[0, index * 0.35 - 0.3, 0]}>
          <boxGeometry args={[0.3 - index * 0.03, 0.055, 0.22 - index * 0.02]} />
          <meshStandardMaterial color={LEATHERS[(index * 2 + count) % LEATHERS.length]} roughness={0.7} />
        </mesh>
      ))}
    </group>
  )
}

/** A book lying open: two page blocks tilted up a little from the spine, on its covers. */
function OpenBook({ position }: { position: [number, number, number] }) {
  return (
    <group position={position} rotation={[0, -0.25, 0]}>
      <mesh position={[0, 0.006, 0]}>
        <boxGeometry args={[0.5, 0.012, 0.34]} />
        <meshStandardMaterial color={LEATHERS[0]} roughness={0.7} />
      </mesh>
      {[-1, 1].map((side) => (
        <mesh key={side} position={[side * 0.12, 0.025, 0]} rotation={[0, 0, side * -0.08]}>
          <boxGeometry args={[0.23, 0.025, 0.31]} />
          <meshStandardMaterial color={PAGES} roughness={0.9} />
        </mesh>
      ))}
    </group>
  )
}

/** An unlit candle in a brass holder. */
function Candle({ position, gold }: { position: [number, number, number]; gold: THREE.Material }) {
  return (
    <group position={position}>
      <mesh position={[0, 0.01, 0]} material={gold}>
        <cylinderGeometry args={[0.07, 0.08, 0.02, 20]} />
      </mesh>
      <mesh position={[0, 0.06, 0]} material={gold}>
        <cylinderGeometry args={[0.015, 0.02, 0.08, 12]} />
      </mesh>
      <mesh position={[0, 0.105, 0]} material={gold}>
        <cylinderGeometry args={[0.04, 0.03, 0.02, 16]} />
      </mesh>
      <mesh position={[0, 0.2, 0]}>
        <cylinderGeometry args={[0.024, 0.026, 0.18, 12]} />
        <meshStandardMaterial color={CANDLE} roughness={0.6} />
      </mesh>
    </group>
  )
}

/** An old globe on a brass stand, tilted on its axis, with a brass ring round it. */
function Globe({ position, gold }: { position: [number, number, number]; gold: THREE.Material }) {
  return (
    <group position={position}>
      <mesh position={[0, 0.015, 0]} material={gold}>
        <cylinderGeometry args={[0.09, 0.11, 0.03, 20]} />
      </mesh>
      <mesh position={[0, 0.08, 0]} material={gold}>
        <cylinderGeometry args={[0.012, 0.012, 0.12, 8]} />
      </mesh>
      <group position={[0, 0.27, 0]} rotation={[0, 0, 0.41]}>
        <mesh>
          <sphereGeometry args={[0.14, 32, 16]} />
          <meshStandardMaterial color="#5f6f52" roughness={0.6} />
        </mesh>
        <mesh material={gold}>
          <torusGeometry args={[0.16, 0.008, 8, 40]} />
        </mesh>
      </group>
    </group>
  )
}

/** An hourglass: two glass bulbs between brass ends, with sand in the bottom one. */
function Hourglass({ position, gold }: { position: [number, number, number]; gold: THREE.Material }) {
  return (
    <group position={position}>
      {[0.01, 0.27].map((y) => (
        <mesh key={y} position={[0, y, 0]} material={gold}>
          <cylinderGeometry args={[0.07, 0.07, 0.02, 20]} />
        </mesh>
      ))}
      {[0.08, 0.2].map((y, index) => (
        <mesh key={y} position={[0, y, 0]} rotation={[index === 0 ? Math.PI : 0, 0, 0]}>
          <coneGeometry args={[0.055, 0.12, 20, 1, true]} />
          <meshStandardMaterial color="#d8e2e6" transparent opacity={0.35} roughness={0.1} side={THREE.DoubleSide} />
        </mesh>
      ))}
      <mesh position={[0, 0.045, 0]}>
        <cylinderGeometry args={[0.025, 0.045, 0.05, 16]} />
        <meshStandardMaterial color="#c9a46a" roughness={0.9} />
      </mesh>
      {[0, 1, 2].map((post) => (
        <mesh
          key={post}
          position={[Math.cos((post * 2 * Math.PI) / 3) * 0.06, 0.14, Math.sin((post * 2 * Math.PI) / 3) * 0.06]}
          material={gold}
        >
          <cylinderGeometry args={[0.006, 0.006, 0.26, 6]} />
        </mesh>
      ))}
    </group>
  )
}
