import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { flowers, ivyStrands, leaves, pots, type Pot } from './greenery'

const DARK_LEAF = new THREE.Color('#2f4a26')
const LIGHT_LEAF = new THREE.Color('#5f7d3a')
const TERRACOTTA = '#8a4a2e'
const SOIL = '#2a1d14'

/** A small pointed leaf, flat, about one unit long, growing from its stalk at the origin. */
function createLeafGeometry() {
  const shape = new THREE.Shape()
  shape.moveTo(0, 0)
  shape.quadraticCurveTo(0.45, 0.35, 0, 1)
  shape.quadraticCurveTo(-0.45, 0.35, 0, 0)
  return new THREE.ShapeGeometry(shape, 4)
}

/** The ivy's stems: thin brown-green tubes along every strand, merged into one shape. */
function createStemGeometry() {
  const tubes = ivyStrands().map((strand) => {
    const curve = new THREE.CatmullRomCurve3(strand.points.map((point) => new THREE.Vector3(...point)))
    return new THREE.TubeGeometry(curve, strand.points.length * 3, 0.008, 4, false)
  })
  const merged = mergeGeometries(tubes)
  for (const tube of tubes) tube.dispose()
  return merged
}

/**
 * The hall's greenery: ivy over the bookcases and beside the big window,
 * potted plants by the window, and flowers on the table. Every
 * leaf is drawn in one batch and every flower in another, so it stays smooth.
 */
export function Plants() {
  const leafMesh = useRef<THREE.InstancedMesh>(null)
  const flowerMesh = useRef<THREE.InstancedMesh>(null)
  const allLeaves = useMemo(() => leaves(), [])
  const allFlowers = useMemo(() => flowers(), [])
  const leafGeometry = useMemo(() => createLeafGeometry(), [])
  const stems = useMemo(() => createStemGeometry(), [])
  useEffect(
    () => () => {
      leafGeometry.dispose()
      stems.dispose()
    },
    [leafGeometry, stems],
  )

  useLayoutEffect(() => {
    const dummy = new THREE.Object3D()
    const colour = new THREE.Color()
    if (leafMesh.current) {
      allLeaves.forEach((leaf, index) => {
        dummy.position.set(...leaf.position)
        dummy.rotation.set(...leaf.rotation)
        dummy.scale.setScalar(leaf.size)
        dummy.updateMatrix()
        leafMesh.current?.setMatrixAt(index, dummy.matrix)
        leafMesh.current?.setColorAt(index, colour.copy(DARK_LEAF).lerp(LIGHT_LEAF, leaf.shade))
      })
      leafMesh.current.instanceMatrix.needsUpdate = true
      if (leafMesh.current.instanceColor) leafMesh.current.instanceColor.needsUpdate = true
      leafMesh.current.computeBoundingSphere()
    }
    if (flowerMesh.current) {
      allFlowers.forEach((flower, index) => {
        dummy.position.set(...flower.position)
        dummy.rotation.set(0, index, 0)
        dummy.scale.setScalar(flower.size)
        dummy.updateMatrix()
        flowerMesh.current?.setMatrixAt(index, dummy.matrix)
        flowerMesh.current?.setColorAt(index, colour.set(flower.colour))
      })
      flowerMesh.current.instanceMatrix.needsUpdate = true
      if (flowerMesh.current.instanceColor) flowerMesh.current.instanceColor.needsUpdate = true
      flowerMesh.current.computeBoundingSphere()
    }
  }, [allLeaves, allFlowers])

  return (
    <group>
      <instancedMesh ref={leafMesh} args={[leafGeometry, undefined, allLeaves.length]}>
        <meshStandardMaterial roughness={0.7} side={THREE.DoubleSide} />
      </instancedMesh>
      <instancedMesh ref={flowerMesh} args={[undefined, undefined, allFlowers.length]}>
        <icosahedronGeometry args={[1, 0]} />
        <meshStandardMaterial roughness={0.8} />
      </instancedMesh>
      <mesh geometry={stems}>
        <meshStandardMaterial color="#3d3a22" roughness={0.9} />
      </mesh>
      {pots().map((pot, index) => (
        <PlantPot key={index} pot={pot} />
      ))}
    </group>
  )
}

/** A terracotta pot (with a rim) full of soil. */
function PlantPot({ pot }: { pot: Pot }) {
  const { position, radius, height } = pot
  return (
    <group position={position}>
      <mesh position={[0, height / 2, 0]}>
        <cylinderGeometry args={[radius, radius * 0.75, height, 20]} />
        <meshStandardMaterial color={TERRACOTTA} roughness={0.85} />
      </mesh>
      <mesh position={[0, height - radius * 0.08, 0]}>
        <cylinderGeometry args={[radius * 1.08, radius * 1.08, radius * 0.18, 20]} />
        <meshStandardMaterial color={TERRACOTTA} roughness={0.85} />
      </mesh>
      <mesh position={[0, height - 0.005, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[radius * 0.95, 20]} />
        <meshStandardMaterial color={SOIL} roughness={1} />
      </mesh>
    </group>
  )
}
