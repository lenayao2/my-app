import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { createSoftDisc, createSoftPatch } from './glowTextures'
import { SKYLIGHT, beamPoint, beamShape, windowBeam } from './hallLayout'

const SUN_COLOUR = new THREE.Color('#ffd99a')

/**
 * Glowing see-through light: strongest where you look straight through it and
 * fading at its edges and towards its far end, so it reads as a shaft of light.
 */
function createShaftMaterial(strength: number) {
  return new THREE.ShaderMaterial({
    uniforms: { colour: { value: SUN_COLOUR }, strength: { value: strength } },
    vertexShader: /* glsl */ `
      attribute float fade;
      varying float vFade;
      varying vec3 vNormal;
      varying vec3 vToCamera;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        vFade = fade;
        vNormal = normalize(mat3(modelMatrix) * normal);
        vToCamera = cameraPosition - world.xyz;
        gl_Position = projectionMatrix * viewMatrix * world;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 colour;
      uniform float strength;
      varying float vFade;
      varying vec3 vNormal;
      varying vec3 vToCamera;
      void main() {
        float facing = abs(dot(normalize(vNormal), normalize(vToCamera)));
        float glow = strength * vFade * pow(facing, 1.6);
        gl_FragColor = vec4(colour, glow);
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  })
}

/**
 * A closed box around the sunbeam, for the light's shader to draw on. Only its
 * inside faces are drawn, so each pixel is drawn once, even standing inside it.
 */
function createWindowBeamBox() {
  const { window, floor } = windowBeam()
  const faces = [
    [window[0], window[1], window[2], window[3]],
    [floor[0], floor[1], floor[2], floor[3]],
    ...[0, 1, 2, 3].map((side) => {
      const next = (side + 1) % 4
      return [window[side], window[next], floor[next], floor[side]]
    }),
  ]
  const all = [...window, ...floor]
  const centre = new THREE.Vector3(
    ...[0, 1, 2].map((axis) => all.reduce((sum, point) => sum + point[axis], 0) / all.length),
  )
  const positions: number[] = []
  for (const face of faces) {
    const [a, b, c] = face.map((point) => new THREE.Vector3(...point))
    const outward = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(c, a))
    const faceCentre = new THREE.Vector3()
    for (const point of face) faceCentre.add(new THREE.Vector3(...point))
    faceCentre.divideScalar(face.length)
    // Every face wound to point outwards, so "inside faces" means the same thing for all.
    const ordered = outward.dot(faceCentre.sub(centre)) < 0 ? [...face].reverse() : face
    for (const corner of [0, 1, 2, 0, 2, 3]) positions.push(...ordered[corner])
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  return geometry
}

/**
 * The sunbeam's light: for each pixel, how many metres of beam the line of
 * sight passes through (the same sums as beamSpan in hallLayout.ts). Thick
 * stretches glow, thin edges barely do, so the beam fades softly at its sides.
 */
function createBeamMaterial() {
  const shape = beamShape()
  return new THREE.ShaderMaterial({
    uniforms: {
      colour: { value: SUN_COLOUR },
      halfWidth: { value: shape.halfWidth },
      low: { value: shape.low },
      high: { value: shape.high },
      windowZ: { value: shape.windowZ },
      slope: { value: shape.slope },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorld;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        vWorld = world.xyz;
        gl_Position = projectionMatrix * viewMatrix * world;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 colour;
      uniform float halfWidth;
      uniform float low;
      uniform float high;
      uniform float windowZ;
      uniform float slope;
      varying vec3 vWorld;

      // Rises smoothly from 0 at one edge (0) to 1 in the middle (0.5) and back to 0 (at 1).
      float bell(float position) {
        float towardsMiddle = clamp(1.0 - abs(2.0 * position - 1.0), 0.0, 1.0);
        return towardsMiddle * towardsMiddle * (3.0 - 2.0 * towardsMiddle);
      }

      // Narrows [enter, leave] to where start + rate * distance stays between lo and hi.
      void keepBetween(float start, float rate, float lo, float hi, inout float enter, inout float leave) {
        if (abs(rate) < 1e-6) {
          if (start < lo || start > hi) leave = -1.0;
          return;
        }
        float first = (lo - start) / rate;
        float second = (hi - start) / rate;
        enter = max(enter, min(first, second));
        leave = min(leave, max(first, second));
      }

      void main() {
        vec3 origin = cameraPosition;
        vec3 direction = normalize(vWorld - cameraPosition);
        float enter = 0.0;
        float leave = 1000.0;
        keepBetween(origin.x, direction.x, -halfWidth, halfWidth, enter, leave);
        keepBetween(origin.z, direction.z, windowZ, 1000.0, enter, leave);
        keepBetween(origin.y + slope * (origin.z - windowZ), direction.y + slope * direction.z, low, high, enter, leave);
        keepBetween(origin.y, direction.y, 0.0, 1000.0, enter, leave);
        float span = max(0.0, leave - enter);
        if (span <= 0.0) discard;

        // Brighter near the window, fading towards the floor.
        vec3 middle = origin + direction * (enter + leave) * 0.5;
        float traced = middle.y + slope * (middle.z - windowZ);
        float towardsFloor = clamp(1.0 - middle.y / max(traced, 0.001), 0.0, 1.0);
        float fade = mix(1.0, 0.3, towardsFloor);
        // Fading gradually from the middle of the window to every edge, so no edge shows.
        float side = bell(0.5 + 0.5 * middle.x / halfWidth);
        float upright = bell((traced - low) / (high - low));

        float glow = 0.95 * (1.0 - exp(-span * 0.32)) * fade * side * upright;
        gl_FragColor = vec4(colour, glow);
      }
    `,
    transparent: true,
    depthWrite: false,
    // Drawn over everything (the beam stands in open air), so the floor doesn't hide its far side.
    depthTest: false,
    side: THREE.BackSide,
    blending: THREE.AdditiveBlending,
  })
}

/** The column of light from the round window, fading as it nears the floor. */
function createSkylightGeometry() {
  const geometry = new THREE.CylinderGeometry(
    SKYLIGHT.topRadius,
    SKYLIGHT.bottomRadius,
    SKYLIGHT.top,
    48,
    1,
    true,
  )
  geometry.translate(0, SKYLIGHT.top / 2, 0)
  const heights = geometry.getAttribute('position')
  const fades = Array.from({ length: heights.count }, (_, index) =>
    0.3 + 0.7 * (heights.getY(index) / SKYLIGHT.top),
  )
  geometry.setAttribute('fade', new THREE.Float32BufferAttribute(fades, 1))
  return geometry
}

/** The floor patch where the sunbeam lands, as a flat shape following its corners. */
function createSunPatchGeometry() {
  const { floor } = windowBeam()
  const geometry = new THREE.BufferGeometry()
  // Floor corners go: sill-left, sill-right, arch-right, arch-left.
  const lift = 0.012
  // A little bigger than the beam's footprint, since the patch fades from its middle.
  const middleX = floor.reduce((sum, [x]) => sum + x, 0) / floor.length
  const middleZ = floor.reduce((sum, [, , z]) => sum + z, 0) / floor.length
  const corners = floor.map(([x, , z]) => [
    middleX + (x - middleX) * 1.3,
    lift,
    middleZ + (z - middleZ) * 1.3,
  ])
  geometry.setAttribute(
    'position',
    new THREE.Float32BufferAttribute([0, 1, 2, 0, 2, 3].flatMap((index) => corners[index]), 3),
  )
  geometry.setAttribute(
    'uv',
    new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1], 2),
  )
  return geometry
}

const BEAM_MOTES = 520
const SKYLIGHT_MOTES = 260

/** A steady pseudo-random number from 0 to 1, so the dust is the same every visit. */
function seeded(index: number, salt: number) {
  const value = Math.sin(index * 12.9898 + salt * 78.233) * 43758.5453
  return value - Math.floor(value)
}

/** Dust drifting slowly in the sunbeam and the column of light. */
function Dust() {
  const points = useRef<THREE.Points>(null)
  const motes = useMemo(
    () =>
      Array.from({ length: BEAM_MOTES + SKYLIGHT_MOTES }, (_, index) => ({
        inBeam: index < BEAM_MOTES,
        a: seeded(index, 1),
        b: seeded(index, 2),
        c: seeded(index, 3),
        phase: seeded(index, 4) * Math.PI * 2,
        speed: 0.05 + seeded(index, 5) * 0.08,
      })),
    [],
  )
  const geometry = useMemo(() => {
    const made = new THREE.BufferGeometry()
    made.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(motes.length * 3), 3))
    return made
  }, [motes])
  const sprite = useMemo(() => createSoftDisc(), [])
  useEffect(
    () => () => {
      geometry.dispose()
      sprite.dispose()
    },
    [geometry, sprite],
  )

  useFrame(({ clock }) => {
    const time = clock.getElapsedTime()
    const positions = geometry.getAttribute('position') as THREE.BufferAttribute
    motes.forEach((mote, index) => {
      const sway = time * mote.speed + mote.phase
      if (mote.inBeam) {
        const across = 0.08 + 0.84 * Math.min(1, Math.max(0, mote.a + 0.04 * Math.sin(sway)))
        const up = 0.05 + 0.9 * mote.b
        // Drifting slowly down the beam, starting again at the window.
        const along = (mote.c + time * mote.speed * 0.02) % 1
        const [x, y, z] = beamPoint(across, up, 0.05 + 0.9 * along)
        positions.setXYZ(index, x, y + 0.05 * Math.sin(sway * 1.3), z)
      } else {
        const angle = mote.a * Math.PI * 2 + time * mote.speed * 0.05
        const height = ((mote.b + time * mote.speed * 0.01) % 1) * SKYLIGHT.top * 0.9
        const radius =
          Math.sqrt(mote.c) *
          (SKYLIGHT.bottomRadius + (SKYLIGHT.topRadius - SKYLIGHT.bottomRadius) * (height / SKYLIGHT.top)) *
          0.85
        positions.setXYZ(index, Math.cos(angle) * radius, height + 0.3, Math.sin(angle) * radius)
      }
    })
    positions.needsUpdate = true
  })

  return (
    <points ref={points} geometry={geometry} frustumCulled={false}>
      <pointsMaterial
        map={sprite}
        color="#ffe7b8"
        size={0.035}
        sizeAttenuation
        transparent
        opacity={0.85}
        depthWrite={false}
        blending={THREE.AdditiveBlending}
      />
    </points>
  )
}

/** Sunbeams, their warm patches on the floor, and the dust drifting in them. */
export function Sunlight() {
  const pieces = useMemo(
    () => ({
      beam: createWindowBeamBox(),
      beamMaterial: createBeamMaterial(),
      skylight: createSkylightGeometry(),
      skylightMaterial: createShaftMaterial(0.045),
      patch: createSunPatchGeometry(),
      patchTexture: createSoftPatch(),
      disc: createSoftDisc(),
    }),
    [],
  )
  useEffect(
    () => () => {
      for (const piece of Object.values(pieces)) piece.dispose()
    },
    [pieces],
  )
  return (
    <group>
      <mesh geometry={pieces.beam} material={pieces.beamMaterial} renderOrder={10} frustumCulled={false} />
      <mesh geometry={pieces.skylight} material={pieces.skylightMaterial} />
      <mesh geometry={pieces.patch}>
        <meshBasicMaterial
          map={pieces.patchTexture}
          side={THREE.DoubleSide}
          color="#ffc56e"
          transparent
          opacity={0.55}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
          toneMapped={false}
        />
      </mesh>
      <mesh position={[0, 0.011, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[SKYLIGHT.bottomRadius * 1.2, 48]} />
        <meshBasicMaterial
          map={pieces.disc}
          color="#ffd48a"
          transparent
          opacity={0.22}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
          toneMapped={false}
        />
      </mesh>
      <Dust />
    </group>
  )
}
