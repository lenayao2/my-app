import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { compassPoint, facingCentre } from './hallLayout'
import { MAP_PLACE, createMapTexture } from './mapDrawing'

const FRAME = 0.09
/** How far the frame stands out from the map, towards the middle of the hall. */
const FRAME_OUT = 0.04

/** A strip curving with the round wall, `height` tall, reaching `halfDegrees` either side of the door. */
function curvedStrip(radius: number, height: number, halfDegrees: number) {
  const half = (halfDegrees * Math.PI) / 180
  // The hall's compass 180 (the door) is three.js's angle 0 on a cylinder.
  return new THREE.CylinderGeometry(radius, radius, height, 64, 1, true, -half, half * 2)
}

/** A copy of a material that shows from the inside of a curved strip. */
function insideFacing(material: THREE.Material): THREE.Material {
  const copy = material.clone()
  copy.side = THREE.BackSide
  return copy
}

/**
 * The old map above the door, on a strip curving with the round wall, in a
 * walnut frame (curved top and bottom, straight sides) with a thin gold line.
 */
export function WallMap({ wood, gold }: { wood: THREE.Material; gold: THREE.Material }) {
  const { degrees, height, bottom, radius, halfAngleDegrees } = MAP_PLACE
  const framePad = ((FRAME / radius) * 180) / Math.PI
  const pieces = useMemo(
    () => ({
      texture: createMapTexture(),
      map: curvedStrip(radius, height, halfAngleDegrees),
      frameBand: curvedStrip(radius - FRAME_OUT, FRAME, halfAngleDegrees + framePad),
      goldBand: curvedStrip(radius - FRAME_OUT - 0.004, 0.014, halfAngleDegrees),
      // Curved strips are seen from inside the hall, so they need inside-facing copies of the materials.
      woodInside: insideFacing(wood),
      goldInside: insideFacing(gold),
    }),
    [radius, height, halfAngleDegrees, framePad, wood, gold],
  )
  useEffect(
    () => () => {
      for (const piece of Object.values(pieces)) piece.dispose()
    },
    [pieces],
  )
  const middle = bottom + height / 2
  const ends = [degrees - halfAngleDegrees - framePad / 2, degrees + halfAngleDegrees + framePad / 2]
  return (
    <group>
      <mesh geometry={pieces.map} position={[0, middle, 0]}>
        <meshStandardMaterial map={pieces.texture} roughness={0.95} side={THREE.BackSide} />
      </mesh>
      {/* The frame's curved top and bottom, each with a gold line just inside it. */}
      {[1, -1].map((edge) => (
        <group key={edge}>
          <mesh
            geometry={pieces.frameBand}
            position={[0, middle + edge * (height / 2 + FRAME / 2), 0]}
            material={pieces.woodInside}
          />
          <mesh
            geometry={pieces.goldBand}
            position={[0, middle + edge * (height / 2 - 0.03), 0]}
            material={pieces.goldInside}
          />
        </group>
      ))}
      {/* The frame's straight sides, one at each end of the curve. */}
      {ends.map((end) => {
        const [x, z] = compassPoint(end, radius - FRAME_OUT / 2)
        return (
          <mesh key={end} position={[x, middle, z]} rotation={[0, facingCentre(end), 0]} material={wood}>
            <boxGeometry args={[FRAME, height + FRAME * 2, FRAME_OUT + 0.02]} />
          </mesh>
        )
      })}
    </group>
  )
}
