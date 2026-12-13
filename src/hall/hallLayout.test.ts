import { describe, expect, it } from 'vitest'
import { createStarterLibrary, libraryReducer, type Library } from '../library'
import {
  HALL,
  OCULUS,
  START_POSITION,
  SKYLIGHT,
  SUN,
  beamPoint,
  beamSpan,
  CENTRE_TABLE,
  bookcaseBays,
  chairPlaces,
  domeWindows,
  keepInsideHall,
  planHall,
  walk,
  windowBeam,
  windowDistance,
} from './hallLayout'

function withItems(library: Library, shelfIndex: number, titles: string[]): Library {
  const shelf = library.sections[0].shelves[shelfIndex]
  return titles.reduce(
    (current, title, index) =>
      libraryReducer(current, {
        kind: 'addItem',
        shelfId: shelf.id,
        item: { title, coverUrl: '', link: '', status: index % 2 === 0 ? 'done' : 'planned' },
      }),
    library,
  )
}

const distanceFromCentre = ([x, , z]: [number, number, number]) => Math.hypot(x, z)

describe('planning the walk-in library', () => {
  it('gives every section a bookcase, in order, with its name', () => {
    const library = createStarterLibrary()
    const plan = planHall(library)
    expect(plan.bookcases.map((bookcase) => bookcase.name)).toEqual(
      library.sections.map((section) => section.name),
    )
    for (const bookcase of plan.bookcases) expect(bookcase.pieces.length).toBeGreaterThan(0)
  })

  it('leaves gaps on the left and right for the side windows, so no two bookcases join', () => {
    const plan = planHall(createStarterLibrary())
    const pieces = plan.bookcases.flatMap((bookcase) => bookcase.pieces)
    expect(pieces).toHaveLength(4)
    const covers = (degrees: number) =>
      pieces.some((piece) => piece.startDeg <= degrees && degrees <= piece.endDeg)
    for (const gap of [0, 90, 180, 270, -90]) expect(covers(gap)).toBe(false)
  })

  it('splits a bookcase into wide cubbies about two metres across', () => {
    const [piece] = planHall(createStarterLibrary()).bookcases[0].pieces
    const bays = bookcaseBays(piece)
    const metres = (((bays[1] - bays[0]) * Math.PI) / 180) * HALL.radius
    expect(metres).toBeGreaterThan(1.7)
    expect(metres).toBeLessThan(2.4)
    expect(bays[0]).toBe(piece.startDeg)
    expect(bays.at(-1)).toBeCloseTo(piece.endDeg)
  })

  it("fills a section's bookcase with its items, shelf by shelf, in order", () => {
    let library = withItems(createStarterLibrary(), 0, ['Frieren', 'Arcane'])
    library = withItems(library, 1, ['Severance'])
    const watch = library.sections[0]
    const books = planHall(library).books.filter((book) => book.sectionId === watch.id)
    const watchItems = watch.shelves.flatMap((shelf) => shelf.items)
    expect(books.map((book) => book.title)).toEqual(watchItems.map((item) => item.title))
    expect(books.map((book) => book.done)).toEqual(watchItems.map((item) => item.status === 'done'))
  })

  it('fills Read and Games too, but leaves Art empty for now', () => {
    let library = createStarterLibrary()
    const add = (sectionIndex: number, title: string) => {
      library = libraryReducer(library, {
        kind: 'addItem',
        shelfId: library.sections[sectionIndex].shelves[0].id,
        item: { title, coverUrl: '', link: '' },
      })
    }
    add(1, 'Piranesi')
    add(2, 'Hades')
    add(3, 'Wlop')
    const plan = planHall(library)
    expect(plan.books.map((book) => book.title)).toEqual(['Piranesi', 'Hades'])
    expect(plan.books[0].sectionId).toBe(library.sections[1].id)
    const art = library.sections[3]
    expect(plan.shelfLabels.some((label) => art.shelves.some((shelf) => shelf.id === label.shelfId))).toBe(false)
  })

  it("follows each shelf's Sort setting from the normal view", () => {
    let library = withItems(createStarterLibrary(), 0, ['Mob Psycho', 'Arcane', 'Frieren'])
    const shelf = library.sections[0].shelves[0]
    library = libraryReducer(library, { kind: 'setShelfSort', shelfId: shelf.id, sort: 'title' })
    const titles = planHall(library).books.map((book) => book.title)
    expect(titles).toEqual(['Arcane', 'Frieren', 'Mob Psycho'])
  })

  it("shows every book, even ones the shelf's filter hides in the normal view", () => {
    let library = withItems(createStarterLibrary(), 0, ['Watched one', 'To watch one'])
    const shelf = library.sections[0].shelves[0]
    library = libraryReducer(library, { kind: 'setShelfFilter', shelfId: shelf.id, filter: 'done' })
    expect(planHall(library).books.map((book) => book.title)).toEqual(['Watched one', 'To watch one'])
  })

  it("names each shelf's sort on its plaque", () => {
    let library = createStarterLibrary()
    const [animation, liveAction] = library.sections[0].shelves
    library = libraryReducer(library, { kind: 'setShelfSort', shelfId: animation.id, sort: 'title' })
    const names = planHall(library).shelfLabels.map((label) => label.name)
    expect(names).toContain('Animation · A–Z')
    expect(names).toContain(`${liveAction.name} · Custom`)
  })

  it('starts the books on the second shelf up', () => {
    const plan = planHall(withItems(createStarterLibrary(), 0, ['Frieren']))
    expect(plan.books[0].level).toBe(1)
    expect(plan.shelfLabels[0].level).toBe(1)
  })

  it('stands the books flush with the front edge of their shelf', () => {
    const titles = Array.from({ length: 60 }, (_, index) => `Show ${index}`)
    const plan = planHall(withItems(createStarterLibrary(), 0, titles))
    const bays = bookcaseBays(plan.bookcases[0].pieces[0])
    const halfBay = (((bays[1] - bays[0]) / 2) * Math.PI) / 180
    const boardFront =
      (HALL.radius - HALL.bookcaseDepth / 2) * Math.cos(halfBay) - HALL.bookcaseDepth / 2
    for (const book of plan.books) {
      // How far the book stands from the centre, measured straight out through its shelf.
      const facing = -book.rotationY
      const out = book.position[0] * Math.sin(facing) - book.position[2] * Math.cos(facing)
      expect(Math.abs(out - book.depth / 2 - boardFront)).toBeLessThan(0.02)
    }
  })

  it('puts every book on the bookcases, inside the round wall', () => {
    const titles = Array.from({ length: 40 }, (_, index) => `Show ${index}`)
    const plan = planHall(withItems(createStarterLibrary(), 0, titles))
    const top = HALL.baseHeight + HALL.levels * HALL.levelHeight
    for (const book of plan.books) {
      expect(distanceFromCentre(book.position)).toBeLessThan(HALL.radius)
      expect(distanceFromCentre(book.position)).toBeGreaterThan(HALL.radius - HALL.bookcaseDepth)
      expect(book.position[1] + book.height / 2).toBeLessThan(top)
    }
  })

  it('puts shelf name labels in front of the shelf boards, not half hidden behind them', () => {
    const plan = planHall(createStarterLibrary())
    const bays = bookcaseBays(plan.bookcases[0].pieces[0])
    const halfBay = (((bays[1] - bays[0]) / 2) * Math.PI) / 180
    // Boards are flat, so their front edge comes closest to the centre mid-cubby.
    const boardFront =
      (HALL.radius - HALL.bookcaseDepth / 2) * Math.cos(halfBay) - HALL.bookcaseDepth / 2
    for (const label of plan.shelfLabels) {
      expect(distanceFromCentre(label.position)).toBeLessThan(boardFront)
    }
  })

  it('starts each shelf on its own level, and lets a long shelf carry on to the next one', () => {
    const many = Array.from({ length: 400 }, (_, index) => `Episode ${index}`)
    let library = withItems(createStarterLibrary(), 0, many)
    library = withItems(library, 1, ['Severance'])
    const plan = planHall(library)
    const firstShelf = plan.books.filter((book) => !book.title.startsWith('Severance'))
    const levelsUsed = new Set(firstShelf.map((book) => book.level))
    expect(levelsUsed.size).toBeGreaterThan(1)
    const severance = plan.books.find((book) => book.title === 'Severance')
    expect(severance?.level).toBe(Math.max(...levelsUsed) + 1)
    const watchShelves = library.sections[0].shelves.map((shelf) => shelf.id)
    const watchLabels = plan.shelfLabels.filter((label) => watchShelves.includes(label.shelfId))
    expect(watchLabels.map((label) => label.level)).toEqual([1, severance?.level])
  })
})

describe('the windows', () => {
  it("stand far enough in that a wide window's edges don't hide behind the curved wall", () => {
    for (const width of [1.8, 4.6]) {
      const distance = windowDistance(width)
      expect(Math.hypot(distance, width / 2)).toBeLessThan(HALL.radius)
    }
  })
})

describe('the dome', () => {
  /** 1 on the dome's curved surface, less inside it. */
  const onDome = ([x, y, z]: [number, number, number]) =>
    (x ** 2 + z ** 2) / HALL.radius ** 2 + (y - HALL.wallHeight) ** 2 / HALL.domeHeight ** 2

  it('starts just above the big window, so the window stays whole', () => {
    const top = HALL.bigWindow.bottom + HALL.bigWindow.height
    expect(HALL.wallHeight).toBeGreaterThan(top)
    expect(HALL.wallHeight - top).toBeLessThan(0.6)
  })

  it('is a low dome, not a full half ball', () => {
    expect(HALL.domeHeight).toBeLessThan(HALL.radius)
  })

  it('has a ring of small windows along its curve, right where it starts', () => {
    const windows = domeWindows()
    expect(windows.length).toBeGreaterThanOrEqual(12)
    for (const window of windows) {
      const lowerEdge = window.position[1] - 1.1
      expect(lowerEdge).toBeGreaterThan(HALL.wallHeight)
      expect(lowerEdge).toBeLessThan(HALL.wallHeight + 0.6)
      expect(onDome(window.position)).toBeGreaterThan(0.9)
      expect(onDome(window.position)).toBeLessThan(1)
    }
  })

  it('has a big round window, about ten metres across, filling the top', () => {
    expect(OCULUS.position[0]).toBe(0)
    expect(OCULUS.position[2]).toBe(0)
    expect(OCULUS.radius * 2).toBeCloseTo(10)
    const edge: [number, number, number] = [OCULUS.radius, OCULUS.position[1], 0]
    expect(onDome(edge)).toBeCloseTo(1, 1)
  })
})

describe('the room', () => {
  it('is a bit smaller than before, with bookcases just as tall', () => {
    expect(HALL.radius).toBe(7.5)
    expect(HALL.baseHeight + HALL.levels * HALL.levelHeight).toBeCloseTo(8.98)
  })

  it("leaves gaps wide enough for the windows' full width", () => {
    const gapWidth = (halfAngle: number) => 2 * HALL.radius * Math.sin((halfAngle * Math.PI) / 180)
    expect(gapWidth(HALL.windowHalfAngle)).toBeGreaterThan(HALL.bigWindow.width + 0.5)
    expect(gapWidth(HALL.sideWindowHalfAngle)).toBeGreaterThan(1.8 + 0.5)
  })
})

describe('the sunlight', () => {
  it('comes down through the big window at a slant, like late morning sun', () => {
    expect(SUN.elevationDegrees).toBeGreaterThan(30)
    expect(SUN.elevationDegrees).toBeLessThan(70)
    const [x, y, z] = SUN.direction
    expect(x).toBeCloseTo(0)
    expect(y).toBeLessThan(0)
    expect(z).toBeGreaterThan(0)
  })

  it('shines a beam from the whole big window down onto the floor inside the hall', () => {
    const { window, floor } = windowBeam()
    const halfWidth = HALL.bigWindow.width / 2
    const windowZ = -windowDistance(HALL.bigWindow.width)
    for (const [x, , z] of window) {
      expect(Math.abs(x)).toBeCloseTo(halfWidth)
      expect(z).toBeCloseTo(windowZ)
    }
    for (const point of floor) {
      expect(point[1]).toBeCloseTo(0)
      expect(distanceFromCentre(point)).toBeLessThan(HALL.radius)
    }
  })

  it('keeps every point of the beam (where dust drifts) inside the hall, between window and floor', () => {
    expect(beamPoint(0.5, 0.5, 0)[2]).toBeCloseTo(-windowDistance(HALL.bigWindow.width))
    expect(beamPoint(0.5, 0.5, 1)[1]).toBeCloseTo(0)
    for (const u of [0, 0.5, 1]) {
      for (const v of [0, 0.5, 1]) {
        for (const along of [0, 0.3, 0.7, 1]) {
          const point = beamPoint(u, v, along)
          expect(distanceFromCentre(point)).toBeLessThan(HALL.radius)
          expect(point[1]).toBeGreaterThanOrEqual(-0.001)
          expect(point[1]).toBeLessThanOrEqual(HALL.bigWindow.bottom + HALL.bigWindow.height + 0.001)
        }
      }
    }
  })

  it('measures how much of the beam a line of sight passes through, thinning to nothing at its edges', () => {
    const eye: [number, number, number] = [START_POSITION[0], HALL.eyeHeight, START_POSITION[1]]
    const towards = (target: [number, number, number]): [number, number, number] => {
      const offset = target.map((value, index) => value - eye[index])
      const length = Math.hypot(...offset)
      return offset.map((value) => value / length) as [number, number, number]
    }
    const middle = beamPoint(0.5, 0.5, 0.5)
    const nearEdge = beamPoint(0.97, 0.5, 0.5)

    const throughMiddle = beamSpan(eye, towards(middle))
    const throughEdge = beamSpan(eye, towards(nearEdge))
    expect(throughMiddle).toBeGreaterThan(0.5)
    expect(throughEdge).toBeGreaterThan(0)
    expect(throughEdge).toBeLessThan(throughMiddle)
    // Standing to one side of the beam and looking further away from it.
    expect(beamSpan([4.5, HALL.eyeHeight, 0], [1, 0, 0])).toBe(0)
    // Looking the other way, away from the window.
    expect(beamSpan(eye, [0, 0, 1])).toBe(0)
  })

  it('lets a soft column of light fall from the round window into the middle of the hall', () => {
    expect(SKYLIGHT.top).toBeCloseTo(OCULUS.position[1], 0)
    expect(SKYLIGHT.topRadius).toBeLessThanOrEqual(OCULUS.radius)
    expect(SKYLIGHT.bottomRadius).toBeLessThan(HALL.radius - HALL.bookcaseDepth - 1)
  })
})

describe('the table in the middle', () => {
  it('is a big round table, sitting on the rug in the middle of the hall', () => {
    expect(CENTRE_TABLE.radius * 2).toBeGreaterThan(2.5)
    expect(CENTRE_TABLE.radius * 2).toBeLessThan(3.2)
  })

  it('has six chairs evenly around it, facing it, just clear of its edge', () => {
    const chairs = chairPlaces()
    expect(chairs).toHaveLength(6)
    const angles = chairs.map(({ position: [x, , z] }) => Math.atan2(x, -z))
    const gaps = angles.map((angle, index) => {
      const next = angles[(index + 1) % angles.length]
      return (((next - angle) * 180) / Math.PI + 360) % 360
    })
    for (const gap of gaps) expect(gap).toBeCloseTo(60)
    for (const chair of chairs) {
      expect(distanceFromCentre(chair.position)).toBeGreaterThan(CENTRE_TABLE.radius + 0.2)
      expect(distanceFromCentre(chair.position)).toBeLessThan(CENTRE_TABLE.clearance)
      // Its front (+z) points at the middle of the table.
      const [x, , z] = chair.position
      const front = [Math.sin(chair.rotationY), Math.cos(chair.rotationY)]
      const towardsMiddle = [-x / Math.hypot(x, z), -z / Math.hypot(x, z)]
      expect(front[0] * towardsMiddle[0] + front[1] * towardsMiddle[1]).toBeCloseTo(1)
    }
  })
})

describe('walking around the hall', () => {
  it('walks forward towards the big window when facing it', () => {
    const [x, z] = walk([0, 5], { forward: true }, 0, 1)
    expect(x).toBeCloseTo(0)
    expect(z).toBeLessThan(5)
  })

  it("can't walk through the table and chairs in the middle", () => {
    const [x, z] = keepInsideHall([0.3, 0.4])
    expect(Math.hypot(x, z)).toBeCloseTo(CENTRE_TABLE.clearance)
    // Walking straight at the table from the entrance stops at its edge.
    let position: [number, number] = [0, 4]
    for (let step = 0; step < 60; step += 1) position = walk(position, { forward: true }, 0, 0.1)
    expect(Math.hypot(...position)).toBeCloseTo(CENTRE_TABLE.clearance)
    expect(keepInsideHall([0, 4])).toEqual([0, 4])
  })

  it("can't walk through the bookcases", () => {
    const [x, z] = keepInsideHall([20, 0])
    expect(Math.hypot(x, z)).toBeLessThan(HALL.radius - HALL.bookcaseDepth)
    expect(keepInsideHall([1, 2])).toEqual([1, 2])
  })
})
