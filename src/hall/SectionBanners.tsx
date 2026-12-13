import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { BANNER, bannerPlaces, createBannerTexture, type BannerPlace } from './bannerLayout'
import { HALL, compassPoint, facingCentre, type HallPlan } from './hallLayout'

/** The cloth, with soft vertical folds that deepen towards the bottom where it hangs free. */
function createClothGeometry() {
  const geometry = new THREE.PlaneGeometry(BANNER.width, BANNER.length, 16, 24)
  const positions = geometry.getAttribute('position')
  for (let index = 0; index < positions.count; index += 1) {
    const x = positions.getX(index)
    const fromTop = (BANNER.length / 2 - positions.getY(index)) / BANNER.length
    const fold = Math.sin((x / BANNER.width) * Math.PI * 4) * 0.018 * (0.3 + 0.7 * fromTop)
    positions.setZ(index, fold)
  }
  geometry.computeVertexNormals()
  return geometry
}

/** A banner over each bookcase in its section's colour and emblem, hanging from a rod on two brackets. */
export function SectionBanners({
  plan,
  wood,
  gold,
}: {
  plan: HallPlan
  wood: THREE.Material
  gold: THREE.Material
}) {
  const banners = useMemo(() => bannerPlaces(plan), [plan])
  const cloth = useMemo(() => createClothGeometry(), [])
  useEffect(() => () => cloth.dispose(), [cloth])
  return (
    <group>
      {banners.map((banner) => (
        <Banner key={banner.name} banner={banner} cloth={cloth} wood={wood} gold={gold} />
      ))}
    </group>
  )
}

function Banner({
  banner,
  cloth,
  wood,
  gold,
}: {
  banner: BannerPlace
  cloth: THREE.BufferGeometry
  wood: THREE.Material
  gold: THREE.Material
}) {
  const texture = useMemo(() => createBannerTexture(banner.emblem, banner.colour), [banner])
  useEffect(() => () => texture.dispose(), [texture])
  const [x, z] = compassPoint(banner.degrees, BANNER.distance)
  const rodLength = BANNER.width + 0.16
  // The brackets reach back from the rod's ends to the stone wall behind the bookcase.
  const bracketLength = HALL.radius + 0.05 - BANNER.distance
  return (
    <group position={[x, BANNER.top, z]} rotation={[0, facingCentre(banner.degrees), 0]}>
      <mesh geometry={cloth} position={[0, -BANNER.length / 2 - 0.03, 0]}>
        <meshStandardMaterial map={texture} alphaTest={0.5} roughness={0.9} side={THREE.DoubleSide} />
      </mesh>
      <mesh rotation={[0, 0, Math.PI / 2]} material={wood}>
        <cylinderGeometry args={[0.025, 0.025, rodLength, 12]} />
      </mesh>
      {[-1, 1].map((end) => (
        <group key={end}>
          <mesh position={[(end * rodLength) / 2, 0, 0]} material={gold}>
            <sphereGeometry args={[0.04, 14, 10]} />
          </mesh>
          <mesh position={[(end * BANNER.width) / 2, 0.02, -bracketLength / 2]}>
            <boxGeometry args={[0.03, 0.03, bracketLength]} />
            <meshStandardMaterial color="#2b2520" metalness={0.6} roughness={0.5} />
          </mesh>
        </group>
      ))}
    </group>
  )
}
