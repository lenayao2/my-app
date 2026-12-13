import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import {
  HALL,
  OCULUS,
  SHELF_LABEL_WIDTH,
  START_POSITION,
  SUN,
  bookcaseBays,
  compassPoint,
  domeWindows,
  facingCentre,
  walk,
  windowDistance,
  type BookcasePiece,
  type HallBook,
  type HallPlan,
  type WalkKeys,
} from './hallLayout'
import { createDaylightTexture } from './glowTextures'
import {
  createFloorTexture,
  createRugTexture,
  createWallTexture,
} from './materialTextures'
import { CentreTable } from './CentreTable'
import { Plants } from './Plants'
import { SectionBanners } from './SectionBanners'
import { NAME_PLAQUE_DISTANCE } from './bannerLayout'
import { WallMap } from './WallMap'
import { Sunlight } from './Sunlight'
import { SPINE_FONT, SPINE_SLOT, atlasSlot, paintSpineSheets, sheetCount } from './spineTitles'

export interface HallSceneProps {
  plan: HallPlan
  /** True while a pop-up is open over the hall; walking and looking stop. */
  paused: boolean
  onPickBook: (itemId: string) => void
  /** True while the mouse is captured for looking around. */
  locked: boolean
  /** The title of the book under the aiming dot, or null. */
  onAim?: (title: string | null) => void
  /** Told the frames per second twice a second, while we tune smoothness. */
  onFps?: (fps: number) => void
}

const BOOKCASE_TOP = HALL.baseHeight + HALL.levels * HALL.levelHeight
/** The rug in the middle of the floor, under the round window. */
const RUG_RADIUS = 3

/** The hall's materials, made once and shared: walnut, gold trim, stone, floor, and rug. */
function createHallMaterials() {
  const wall = createWallTexture([13, 4])
  const dome = createWallTexture([13, 3])
  const floor = createFloorTexture([5, 5])
  const rug = createRugTexture()
  return {
    textures: [wall, dome, floor, rug],
    wood: new THREE.MeshStandardMaterial({ color: '#3d2516', roughness: 0.6 }),
    gold: new THREE.MeshStandardMaterial({ color: '#b8913f', metalness: 0.75, roughness: 0.35 }),
    wall: new THREE.MeshStandardMaterial({ map: wall, roughness: 0.95, side: THREE.BackSide }),
    dome: new THREE.MeshStandardMaterial({ map: dome, roughness: 0.95, side: THREE.BackSide }),
    floor: new THREE.MeshStandardMaterial({ map: floor, roughness: 0.9 }),
    rug: new THREE.MeshStandardMaterial({ map: rug, roughness: 1, alphaTest: 0.5 }),
  }
}

type HallMaterials = ReturnType<typeof createHallMaterials>
/** The main window glows warm rather than pure white, so it isn't glaring against the darker room. */
const MAIN_WINDOW = new THREE.Color(0.74, 0.67, 0.55)
/** The other windows glow a step softer and a little cooler, so the main one stands out. */
const SOFTER_WINDOW = new THREE.Color(0.62, 0.6, 0.6)

/** The walk-in library: a round hall you explore with W A S D and the mouse. */
export default function HallScene({
  plan,
  paused,
  onPickBook,
  locked,
  onAim,
  onFps,
}: HallSceneProps) {
  const materials = useMemo(() => createHallMaterials(), [])
  useEffect(
    () => () => {
      for (const texture of materials.textures) texture.dispose()
      for (const material of [materials.wood, materials.gold, materials.wall, materials.dome]) {
        material.dispose()
      }
      materials.floor.dispose()
      materials.rug.dispose()
    },
    [materials],
  )
  return (
    <Canvas
      className="hall-canvas"
      dpr={[1, 1.5]}
      camera={{
        fov: 70,
        near: 0.05,
        far: 80,
        position: [START_POSITION[0], HALL.eyeHeight, START_POSITION[1]],
      }}
    >
      <color attach="background" args={['#120c08']} />
      <hemisphereLight args={['#f4e3c4', '#3a2618', 1.25]} />
      <ambientLight intensity={0.32} />
      {/* A soft warm light filling the middle of the hall, so the shelves aren't lost in shadow. */}
      <pointLight position={[0, 6, 0]} intensity={1.25} decay={0} color="#ffd9a0" />
      {/* The sun, coming in through the big window the same way as the sunbeam. */}
      <directionalLight
        position={[-SUN.direction[0] * 30, -SUN.direction[1] * 30, -SUN.direction[2] * 30]}
        intensity={2.4}
        color="#ffdca0"
      />
      <WindowGlow />
      <Room materials={materials} />
      <CentreTable wood={materials.wood} gold={materials.gold} />
      <Plants />
      <WallMap wood={materials.wood} gold={materials.gold} />
      <SectionBanners plan={plan} wood={materials.wood} gold={materials.gold} />
      <Sunlight />
      {plan.bookcases.map((bookcase) => (
        <Bookcase
          key={bookcase.sectionId}
          name={bookcase.name}
          pieces={bookcase.pieces}
          materials={materials}
        />
      ))}
      {plan.bookcases[0]?.pieces[0] && (
        <Ladder piece={plan.bookcases[0].pieces[0]} wood={materials.wood} />
      )}
      {plan.shelfLabels.map((label) => (
        <Label
          key={label.shelfId}
          text={label.name}
          position={label.position}
          rotationY={label.rotationY}
          width={SHELF_LABEL_WIDTH}
          height={0.11}
          small
        />
      ))}
      <Books key={plan.books.length} books={plan.books} />
      <SpineTitles books={plan.books} />
      <Walker
        books={plan.books}
        paused={paused}
        onPickBook={onPickBook}
        locked={locked}
        onAim={onAim}
      />
      {onFps && <SpeedMeter onFps={onFps} />}
    </Canvas>
  )
}

/**
 * Soft daylight spreading into the room from the windows: a broad warm glow
 * from the main window, and gentler ones from the side windows. They light the
 * shelves and floor near each window without any visible beam.
 */
function WindowGlow() {
  const [mainX, mainZ] = compassPoint(0, HALL.radius - 1.6)
  return (
    <group>
      <pointLight position={[mainX, 5, mainZ]} intensity={7} distance={18} decay={1} color="#ffe2b4" />
      {[90, 270].map((degrees) => {
        const [x, z] = compassPoint(degrees, HALL.radius - 1.4)
        return (
          <pointLight
            key={degrees}
            position={[x, 4, z]}
            intensity={3.5}
            distance={13}
            decay={1}
            color="#f6ead6"
          />
        )
      })}
    </group>
  )
}

/** A pointed (Gothic) arch, standing on the ground, centred on x = 0. */
function archShape(width: number, height: number): THREE.Shape {
  const half = width / 2
  const spring = height - width * 0.85
  const shape = new THREE.Shape()
  shape.moveTo(-half, 0)
  shape.lineTo(half, 0)
  shape.lineTo(half, spring)
  shape.quadraticCurveTo(half, spring + width * 0.55, 0, height)
  shape.quadraticCurveTo(-half, spring + width * 0.55, -half, spring)
  shape.lineTo(-half, 0)
  return shape
}

/** An arch-shaped flat piece whose picture is stretched to fit it exactly. */
function archGeometry(width: number, height: number): THREE.ShapeGeometry {
  const geometry = new THREE.ShapeGeometry(archShape(width, height))
  const positions = geometry.getAttribute('position')
  const uvs = geometry.getAttribute('uv')
  for (let index = 0; index < uvs.count; index += 1) {
    uvs.setXY(index, (positions.getX(index) + width / 2) / width, positions.getY(index) / height)
  }
  return geometry
}

/** A pointed arch on the wall: a window glowing with daylight, or (with a colour) the door. */
function Arch({
  degrees,
  bottom,
  width,
  height,
  daylight,
  tint,
  colour,
}: {
  degrees: number
  bottom: number
  width: number
  height: number
  daylight?: THREE.Texture
  /** Softens a window's daylight; missing means full brightness. */
  tint?: THREE.Color
  colour?: string
}) {
  const geometry = useMemo(() => archGeometry(width, height), [width, height])
  const [x, z] = compassPoint(degrees, windowDistance(width))
  return (
    <mesh geometry={geometry} position={[x, bottom, z]} rotation={[0, facingCentre(degrees), 0]}>
      {daylight ? (
        <meshBasicMaterial map={daylight} color={tint} toneMapped={false} />
      ) : (
        <meshStandardMaterial color={colour} roughness={0.9} />
      )}
    </mesh>
  )
}

/** The floor, round stone wall, dome, windows, and entrance door. */
function Room({ materials }: { materials: HallMaterials }) {
  const daylight = useMemo(() => createDaylightTexture(), [])
  useEffect(() => () => daylight.dispose(), [daylight])
  return (
    <group>
      {/* Stone flagstones, with a round rug in the middle under the round window. */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} material={materials.floor}>
        <circleGeometry args={[HALL.radius + 0.1, 64]} />
      </mesh>
      <mesh position={[0, 0.006, 0]} rotation={[-Math.PI / 2, 0, 0]} material={materials.rug}>
        <circleGeometry args={[RUG_RADIUS, 64]} />
      </mesh>
      <mesh position={[0, HALL.wallHeight / 2, 0]} material={materials.wall}>
        <cylinderGeometry args={[HALL.radius + 0.05, HALL.radius + 0.05, HALL.wallHeight, 64, 1, true]} />
      </mesh>
      <mesh
        position={[0, HALL.wallHeight, 0]}
        scale={[1, HALL.domeHeight / HALL.radius, 1]}
        material={materials.dome}
      >
        <sphereGeometry args={[HALL.radius + 0.05, 48, 16, 0, Math.PI * 2, 0, Math.PI / 2]} />
      </mesh>
      {/* The big arched window straight across from the entrance. */}
      <Arch
        degrees={0}
        bottom={HALL.bigWindow.bottom}
        width={HALL.bigWindow.width}
        height={HALL.bigWindow.height}
        daylight={daylight}
        tint={MAIN_WINDOW}
      />
      {/* Smaller arched windows in the gaps on the left and right. */}
      {[90, 270].map((degrees) => (
        <Arch
          key={degrees}
          degrees={degrees}
          bottom={0.9}
          width={1.8}
          height={6.5}
          daylight={daylight}
          tint={SOFTER_WINDOW}
        />
      ))}
      <DomeWindows daylight={daylight} tint={SOFTER_WINDOW} />
      {/* The big round window at the very top. */}
      <mesh position={OCULUS.position} rotation={[Math.PI / 2, 0, 0]}>
        <circleGeometry args={[OCULUS.radius, 48]} />
        <meshBasicMaterial map={daylight} color={SOFTER_WINDOW} toneMapped={false} />
      </mesh>
      <Arch degrees={180} bottom={0} width={2.4} height={3.8} colour="#24160d" />
    </group>
  )
}

/** The small arched windows in the dome, each tilted to lie along its curve. */
function DomeWindows({ daylight, tint }: { daylight: THREE.Texture; tint: THREE.Color }) {
  // Each window turned to face inwards, so it lies flat along the curve.
  const windows = useMemo(() => {
    const dummy = new THREE.Object3D()
    const target = new THREE.Vector3()
    return domeWindows().map((window) => {
      dummy.position.set(...window.position)
      dummy.lookAt(target.set(...window.position).add(new THREE.Vector3(...window.facing)))
      return { position: window.position, rotation: dummy.rotation.clone() }
    })
  }, [])
  const geometry = useMemo(() => {
    const made = archGeometry(0.9, 2.2)
    made.translate(0, -1.1, 0)
    return made
  }, [])
  return (
    <group>
      {windows.map((window) => (
        <mesh
          key={window.position.join()}
          geometry={geometry}
          position={window.position}
          rotation={window.rotation}
        >
          <meshBasicMaterial map={daylight} color={tint} toneMapped={false} />
        </mesh>
      ))}
    </group>
  )
}

/** Puts a box between two compass directions, as a flat panel across the curve. */
function placeAcross(
  dummy: THREE.Object3D,
  fromDeg: number,
  toDeg: number,
  distance: number,
  y: number,
  height: number,
  depth: number,
) {
  const half = (((toDeg - fromDeg) / 2) * Math.PI) / 180
  const middle = (fromDeg + toDeg) / 2
  const [x, z] = compassPoint(middle, distance * Math.cos(half))
  dummy.position.set(x, y, z)
  dummy.rotation.set(0, facingCentre(middle), 0)
  dummy.scale.set(2 * distance * Math.sin(half), height, depth)
  dummy.updateMatrix()
}

/** Places a batch of boxes (or columns) from their matrices, once they're drawn. */
function placeBatch(mesh: THREE.InstancedMesh | null, matrices: THREE.Matrix4[]) {
  if (!mesh) return
  matrices.forEach((matrix, index) => mesh.setMatrixAt(index, matrix))
  mesh.instanceMatrix.needsUpdate = true
  mesh.computeBoundingSphere()
}

/**
 * One section's bookcase, carved in dark walnut: back panels, shelf boards with
 * a thin gold edge, half-columns on the uprights, a moulded cornice along the
 * top and a skirting at the foot. Each kind of part is drawn as one batch.
 */
function Bookcase({
  name,
  pieces,
  materials,
}: {
  name: string
  pieces: BookcasePiece[]
  materials: HallMaterials
}) {
  const woodMesh = useRef<THREE.InstancedMesh>(null)
  const goldMesh = useRef<THREE.InstancedMesh>(null)
  const columnMesh = useRef<THREE.InstancedMesh>(null)
  const parts = useMemo(() => {
    const dummy = new THREE.Object3D()
    const wood: THREE.Matrix4[] = []
    const gold: THREE.Matrix4[] = []
    const columns: THREE.Matrix4[] = []
    const keep = (list: THREE.Matrix4[]) => list.push(dummy.matrix.clone())
    const depth = HALL.bookcaseDepth
    const middle = HALL.radius - depth / 2
    for (const piece of pieces) {
      const bays = bookcaseBays(piece)
      bays.slice(1).forEach((to, index) => {
        const from = bays[index]
        const half = (((to - from) / 2) * Math.PI) / 180
        placeAcross(dummy, from, to, HALL.radius - 0.03, BOOKCASE_TOP / 2, BOOKCASE_TOP, 0.04)
        keep(wood)
        placeAcross(dummy, from, to, middle, HALL.baseHeight / 2, HALL.baseHeight, depth)
        keep(wood)
        // A skirting along the foot, standing a little proud of the plinth.
        placeAcross(dummy, from, to, middle - 0.03, 0.07, 0.14, depth + 0.08)
        keep(wood)
        // The gold edge sits on the front of each board, which is flat across the cubby.
        const front = middle - (depth / 2 - 0.006) / Math.cos(half)
        for (let level = 0; level <= HALL.levels; level += 1) {
          const y = HALL.baseHeight + level * HALL.levelHeight + HALL.boardThickness / 2
          placeAcross(dummy, from, to, middle, y, HALL.boardThickness, depth)
          keep(wood)
          placeAcross(dummy, from, to, front, y, HALL.boardThickness * 0.45, 0.012)
          keep(gold)
        }
        // A moulding along the top, with a cornice overhanging it.
        placeAcross(dummy, from, to, middle, BOOKCASE_TOP + 0.25, 0.14, depth + 0.1)
        keep(wood)
        placeAcross(dummy, from, to, middle - 0.06, BOOKCASE_TOP + 0.36, 0.08, depth + 0.24)
        keep(wood)
        placeAcross(dummy, from, to, middle - 0.08, BOOKCASE_TOP + 0.33, 0.015, depth + 0.26)
        keep(gold)
      })
      for (const degrees of bays) {
        const [x, z] = compassPoint(degrees, middle)
        dummy.position.set(x, BOOKCASE_TOP / 2 + 0.1, z)
        dummy.rotation.set(0, facingCentre(degrees), 0)
        dummy.scale.set(0.07, BOOKCASE_TOP + 0.2, depth + 0.04)
        dummy.updateMatrix()
        keep(wood)
        // A rounded half-column on the front of each upright.
        const [columnX, columnZ] = compassPoint(degrees, HALL.radius - depth - 0.03)
        dummy.position.set(columnX, BOOKCASE_TOP / 2 + 0.15, columnZ)
        dummy.scale.set(1, BOOKCASE_TOP + 0.1, 1)
        dummy.updateMatrix()
        keep(columns)
      }
    }
    return { wood, gold, columns }
  }, [pieces])

  useLayoutEffect(() => {
    placeBatch(woodMesh.current, parts.wood)
    placeBatch(goldMesh.current, parts.gold)
    placeBatch(columnMesh.current, parts.columns)
  }, [parts])

  const widest = pieces.reduce(
    (best, piece) => (piece.endDeg - piece.startDeg > best.endDeg - best.startDeg ? piece : best),
    pieces[0],
  )
  const nameDegrees = widest ? (widest.startDeg + widest.endDeg) / 2 : 0
  // In front of the bookcase's banner, so its name stays readable.
  const [nameX, nameZ] = compassPoint(nameDegrees, NAME_PLAQUE_DISTANCE)

  return (
    <group>
      <instancedMesh ref={woodMesh} args={[undefined, materials.wood, parts.wood.length]}>
        <boxGeometry />
      </instancedMesh>
      <instancedMesh ref={goldMesh} args={[undefined, materials.gold, parts.gold.length]}>
        <boxGeometry />
      </instancedMesh>
      <instancedMesh ref={columnMesh} args={[undefined, materials.wood, parts.columns.length]}>
        <cylinderGeometry args={[0.055, 0.055, 1, 12]} />
      </instancedMesh>
      {widest && (
        <Label
          text={name}
          position={[nameX, BOOKCASE_TOP + 0.25, nameZ]}
          rotationY={facingCentre(nameDegrees)}
          width={2.4}
          height={0.4}
        />
      )}
    </group>
  )
}

/** A rolling ladder leaning on the bookcase. */
function Ladder({ piece, wood }: { piece: BookcasePiece; wood: THREE.Material }) {
  const degrees = piece.startDeg + (piece.endDeg - piece.startDeg) * 0.3
  const [x, z] = compassPoint(degrees, HALL.radius - HALL.bookcaseDepth)
  const length = BOOKCASE_TOP - 0.3
  const lean = Math.atan2(1.1, length)
  const rungs = Math.floor(length / 0.35)
  return (
    <group position={[x, 0, z]} rotation={[0, facingCentre(degrees), 0]}>
      <group position={[0, 0, 1.15]} rotation={[-lean, 0, 0]}>
        {[-0.26, 0.26].map((side) => (
          <mesh key={side} position={[side, length / 2, 0]} material={wood}>
            <boxGeometry args={[0.06, length, 0.06]} />
          </mesh>
        ))}
        {Array.from({ length: rungs }, (_, index) => (
          <mesh key={index} position={[0, 0.3 + index * 0.35, 0]} material={wood}>
            <boxGeometry args={[0.52, 0.035, 0.05]} />
          </mesh>
        ))}
      </group>
    </group>
  )
}

/**
 * Paints a name onto a plaque-shaped picture for a label. It paints again once
 * the Cinzel font has loaded, in case it wasn't ready the first time.
 */
function createLabelTexture(
  text: string,
  width: number,
  height: number,
  small: boolean,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = Math.round((512 * height) / width)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  const font = `700 ${Math.round(canvas.height * 0.62)}px Cinzel, Georgia, serif`
  const paint = () => {
    const context = canvas.getContext('2d')
    if (!context) return
    context.fillStyle = small ? '#2a1a0f' : '#1e130b'
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.strokeStyle = '#a4844f'
    context.lineWidth = Math.max(2, canvas.height * 0.06)
    context.strokeRect(0, 0, canvas.width, canvas.height)
    context.fillStyle = '#e2c98f'
    context.font = font
    context.textAlign = 'center'
    context.textBaseline = 'middle'
    context.fillText(text, canvas.width / 2, canvas.height / 2, canvas.width * 0.92)
    texture.needsUpdate = true
  }
  paint()
  document.fonts?.load(font).then(paint, () => {})
  return texture
}

/** A name painted onto a small plaque, using the app's Cinzel lettering. */
function Label({
  text,
  position,
  rotationY,
  width,
  height,
  small,
}: {
  text: string
  position: [number, number, number]
  rotationY: number
  width: number
  height: number
  small?: boolean
}) {
  const texture = useMemo(
    () => createLabelTexture(text, width, height, small === true),
    [text, width, height, small],
  )

  useEffect(() => () => texture.dispose(), [texture])

  return (
    <mesh position={position} rotation={[0, rotationY, 0]}>
      <planeGeometry args={[width, height]} />
      <meshBasicMaterial map={texture} toneMapped={false} />
    </mesh>
  )
}

/** Every book in the hall, drawn as one batch so hundreds stay smooth. */
function Books({ books }: { books: HallBook[] }) {
  const mesh = useRef<THREE.InstancedMesh>(null)
  useLayoutEffect(() => {
    const current = mesh.current
    if (!current) return
    const dummy = new THREE.Object3D()
    const colour = new THREE.Color()
    books.forEach((book, index) => {
      dummy.position.set(...book.position)
      dummy.rotation.set(0, book.rotationY, 0)
      dummy.scale.set(book.width, book.height, book.depth)
      dummy.updateMatrix()
      current.setMatrixAt(index, dummy.matrix)
      current.setColorAt(index, colour.set(book.colour))
    })
    current.count = books.length
    current.instanceMatrix.needsUpdate = true
    if (current.instanceColor) current.instanceColor.needsUpdate = true
    current.computeBoundingSphere()
  }, [books])

  if (books.length === 0) return null
  return (
    <instancedMesh ref={mesh} name="books" args={[undefined, undefined, books.length]}>
      <boxGeometry />
      <meshStandardMaterial roughness={0.7} />
    </instancedMesh>
  )
}

/** How much of a spine its title strip covers. */
const TITLE_STRIP = { width: 0.8, height: 0.88 }

/**
 * Builds one batch of title strips per sheet: a see-through strip on the front
 * of each book's spine, showing that book's slot on the shared sheet.
 */
function createSpineTitles(books: HallBook[]) {
  const sheets = Array.from({ length: sheetCount(books.length) }, () => {
    const canvas = document.createElement('canvas')
    canvas.width = SPINE_SLOT.sheetSize
    canvas.height = SPINE_SLOT.sheetSize
    return canvas
  })
  const textures = sheets.map((sheet) => {
    const texture = new THREE.CanvasTexture(sheet)
    texture.colorSpace = THREE.SRGBColorSpace
    texture.anisotropy = 4
    return texture
  })
  const paint = () => {
    paintSpineSheets(books, sheets)
    for (const texture of textures) texture.needsUpdate = true
  }
  paint()
  // Paint again once the Cinzel font has loaded, in case it wasn't ready.
  document.fonts?.load(`700 32px ${SPINE_FONT}`).then(paint, () => {})

  const corner = new THREE.Vector3()
  const matrix = new THREE.Matrix4()
  const turn = new THREE.Quaternion()
  const up = new THREE.Vector3(0, 1, 0)
  const scale = new THREE.Vector3(1, 1, 1)
  const geometries = sheets.map((_, sheet) => {
    const onSheet = books
      .map((book, index) => ({ book, slot: atlasSlot(index) }))
      .filter(({ slot }) => slot.sheet === sheet)
    const positions = new Float32Array(onSheet.length * 12)
    const uvs = new Float32Array(onSheet.length * 8)
    const indices: number[] = []
    const size = SPINE_SLOT.sheetSize
    onSheet.forEach(({ book, slot }, n) => {
      matrix.compose(
        new THREE.Vector3(...book.position),
        turn.setFromAxisAngle(up, book.rotationY),
        scale,
      )
      const halfWidth = (book.width * TITLE_STRIP.width) / 2
      const halfHeight = (book.height * TITLE_STRIP.height) / 2
      const front = book.depth / 2 + 0.002
      // Corners: bottom left, bottom right, top right, top left.
      const corners: [number, number][] = [
        [-halfWidth, -halfHeight],
        [halfWidth, -halfHeight],
        [halfWidth, halfHeight],
        [-halfWidth, halfHeight],
      ]
      corners.forEach(([x, y], c) => {
        corner.set(x, y, front).applyMatrix4(matrix)
        positions.set([corner.x, corner.y, corner.z], n * 12 + c * 3)
      })
      const left = slot.x / size
      const right = (slot.x + SPINE_SLOT.width) / size
      const top = 1 - slot.y / size
      const bottom = 1 - (slot.y + SPINE_SLOT.height) / size
      uvs.set([left, bottom, right, bottom, right, top, left, top], n * 8)
      const first = n * 4
      indices.push(first, first + 1, first + 2, first, first + 2, first + 3)
    })
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2))
    geometry.setIndex(indices)
    geometry.computeVertexNormals()
    return geometry
  })
  return { textures, geometries }
}

/** Every book's title on its spine. */
function SpineTitles({ books }: { books: HallBook[] }) {
  const titles = useMemo(() => createSpineTitles(books), [books])
  useEffect(
    () => () => {
      for (const texture of titles.textures) texture.dispose()
      for (const geometry of titles.geometries) geometry.dispose()
    },
    [titles],
  )
  return (
    <group>
      {titles.geometries.map((geometry, sheet) => (
        <mesh key={sheet} geometry={geometry}>
          <meshStandardMaterial
            map={titles.textures[sheet]}
            emissiveMap={titles.textures[sheet]}
            emissive="#ffffff"
            emissiveIntensity={0.35}
            transparent
            depthWrite={false}
            roughness={0.6}
          />
        </mesh>
      ))}
    </group>
  )
}

const KEYS: Record<string, keyof WalkKeys> = {
  KeyW: 'forward',
  ArrowUp: 'forward',
  KeyS: 'back',
  ArrowDown: 'back',
  KeyA: 'left',
  ArrowLeft: 'left',
  KeyD: 'right',
  ArrowRight: 'right',
}

/**
 * Walking and looking: while the mouse is captured, W A S D walks and the mouse
 * looks around. Clicking opens the book under the aiming dot.
 */
function Walker({
  books,
  paused,
  locked,
  onPickBook,
  onAim,
}: Pick<HallSceneProps, 'paused' | 'locked' | 'onPickBook' | 'onAim'> & {
  books: HallBook[]
}) {
  const { camera, scene } = useThree()
  const keys = useRef<WalkKeys>({})
  const position = useRef<[number, number]>([...START_POSITION])
  const look = useRef({ yaw: 0, pitch: 0.12 })
  const aimed = useRef<number | null>(null)
  const raycaster = useMemo(() => new THREE.Raycaster(), [])
  const centre = useMemo(() => new THREE.Vector2(0, 0), [])
  const latest = useRef({ books, paused, locked, onPickBook, onAim })
  useEffect(() => {
    latest.current = { books, paused, locked, onPickBook, onAim }
    // Stop walking when the mouse is let go, so a held key doesn't keep you moving.
    if (!locked || paused) keys.current = {}
  })

  useEffect(() => {
    const looking = () => latest.current.locked && !latest.current.paused
    const onKey = (pressed: boolean) => (event: KeyboardEvent) => {
      const key = KEYS[event.code]
      if (key === undefined || !looking()) return
      event.preventDefault()
      keys.current[key] = pressed
    }
    const onKeyDown = onKey(true)
    const onKeyUp = onKey(false)
    const onMouseMove = (event: MouseEvent) => {
      if (!looking()) return
      // Safari sometimes reports a huge jump right after capturing the mouse.
      if (Math.abs(event.movementX) > 250 || Math.abs(event.movementY) > 250) return
      look.current.yaw -= event.movementX * 0.0022
      look.current.pitch = Math.max(
        -1.45,
        Math.min(1.45, look.current.pitch - event.movementY * 0.0022),
      )
    }
    const onMouseDown = () => {
      if (!looking()) return
      const book = aimed.current === null ? undefined : latest.current.books[aimed.current]
      if (book) latest.current.onPickBook(book.itemId)
    }
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    document.addEventListener('mousemove', onMouseMove)
    document.addEventListener('mousedown', onMouseDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
      document.removeEventListener('mousemove', onMouseMove)
      document.removeEventListener('mousedown', onMouseDown)
    }
  }, [])

  useFrame((_, delta) => {
    const seconds = Math.min(delta, 0.1)
    if (!latest.current.paused) {
      position.current = walk(position.current, keys.current, look.current.yaw, seconds)
    }
    camera.position.set(position.current[0], HALL.eyeHeight, position.current[1])
    camera.rotation.set(look.current.pitch, look.current.yaw, 0, 'YXZ')

    // Find the book under the aiming dot (for clicking, and its title at the bottom).
    const books = scene.getObjectByName('books') as THREE.InstancedMesh | undefined
    let hit: number | null = null
    if (books && latest.current.locked && !latest.current.paused) {
      raycaster.setFromCamera(centre, camera)
      const found = raycaster.intersectObject(books, false)[0]
      hit = found?.instanceId ?? null
    }
    if (hit !== aimed.current) {
      aimed.current = hit
      latest.current.onAim?.(hit === null ? null : (latest.current.books[hit]?.title ?? null))
    }
  })

  return null
}

/** Counts frames per second, reported twice a second. Temporary, for tuning. */
function SpeedMeter({ onFps }: { onFps: (fps: number) => void }) {
  const counted = useRef({ frames: 0, since: 0 })
  useFrame(({ clock }) => {
    const now = clock.getElapsedTime()
    counted.current.frames += 1
    if (now - counted.current.since >= 0.5) {
      onFps(Math.round(counted.current.frames / (now - counted.current.since)))
      counted.current = { frames: 0, since: now }
    }
  })
  return null
}
