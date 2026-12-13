// Lena's background choice, picked from "Atmosphere" in the sidebar. The rest
// of the Grimoire look is fixed (magic circle with the unrolled scroll, gold
// colours, rich ornaments, simple corner frames, the gilded-rule ledge).

/** Variations on the dusty old library: light beams and drifting dust. */
export type Background =
  | 'dusty'
  | 'morning'
  | 'golden'
  | 'moonlit'
  | 'midnight'
  | 'lattice'
  | 'torchlit'
  | 'candlelit'

export interface DesignChoice {
  background: Background
}

export const BACKGROUND_NAMES: Record<Background, string> = {
  dusty: 'Dusty library',
  morning: 'Morning light',
  golden: 'Golden hour',
  moonlit: 'Moonlit stacks',
  midnight: 'Midnight archive',
  lattice: 'Window lattice',
  torchlit: 'Torchlit hall',
  candlelit: 'Candlelit reading room',
}

export const DEFAULT_DESIGN: DesignChoice = {
  background: 'dusty',
}

function pick<T extends string>(value: unknown, names: Record<T, string>, fallback: T): T {
  return typeof value === 'string' && value in names ? (value as T) : fallback
}

/** Reads a saved choice, falling back to the default for anything unknown. */
export function parseDesign(saved: string | null): DesignChoice {
  try {
    const parsed = JSON.parse(saved ?? '{}') as Record<string, unknown>
    return {
      background: pick(parsed.background, BACKGROUND_NAMES, DEFAULT_DESIGN.background),
    }
  } catch {
    return DEFAULT_DESIGN
  }
}
