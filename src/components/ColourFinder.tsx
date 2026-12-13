import { useCallback, useRef, useState } from 'react'
import { COLOUR_FAMILIES, colourName, type ColourFamily } from '../colours'
import { useDismiss } from '../useDismiss'

interface ColourFinderProps {
  /** The colour being found, if any. */
  colour: ColourFamily | null
  onChange: (colour: ColourFamily | null) => void
}

/**
 * A small "Find by colour ▾" button that opens a pop-down of colour
 * swatches, kept out of the way since it isn't used all the time. While a
 * colour is being found, the button shows it.
 */
export function ColourFinder({ colour, onChange }: ColourFinderProps) {
  const [open, setOpen] = useState(false)
  const container = useRef<HTMLDivElement>(null)
  useDismiss(open, container, useCallback(() => setOpen(false), []))
  const chosen = COLOUR_FAMILIES.find((entry) => entry.family === colour)

  return (
    <div className="colour-finder" ref={container}>
      <button
        type="button"
        className="folder-select colour-finder-button"
        aria-expanded={open}
        aria-label={chosen ? `Find by colour: ${chosen.name}` : 'Find by colour'}
        onClick={() => setOpen(!open)}
      >
        {chosen ? (
          <>
            <span className="colour-finder-dot" style={{ background: chosen.swatch }} />
            {chosen.name}
          </>
        ) : (
          'Find by colour'
        )}{' '}
        {open ? '▴' : '▾'}
      </button>
      {open && (
        <div className="colour-swatches" role="group" aria-label="Find by colour">
          {COLOUR_FAMILIES.map((entry) => (
            <button
              key={entry.family}
              type="button"
              className="colour-swatch"
              aria-label={entry.name}
              aria-pressed={colour === entry.family}
              title={`Find ${entry.name.toLowerCase()} images`}
              style={{ background: entry.swatch }}
              onClick={() => {
                onChange(colour === entry.family ? null : entry.family)
                setOpen(false)
              }}
            />
          ))}
          {colour !== null && (
            <button
              type="button"
              className="text-button colour-finder-clear"
              onClick={() => {
                onChange(null)
                setOpen(false)
              }}
            >
              Stop finding {colourName(colour).toLowerCase()}
            </button>
          )}
        </div>
      )}
    </div>
  )
}
