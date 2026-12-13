import { useState } from 'react'
import { BACKGROUND_NAMES, type Background } from '../designs'

interface AtmospherePickerProps {
  background: Background
  onChange: (background: Background) => void
}

/** Picks the library's background: a button that opens the list of atmospheres. */
export function AtmospherePicker({ background, onChange }: AtmospherePickerProps) {
  const [open, setOpen] = useState(false)
  return (
    <div className="atmosphere-picker">
      <button
        type="button"
        className="text-button atmosphere-toggle"
        aria-expanded={open}
        onClick={() => setOpen((isOpen) => !isOpen)}
      >
        Atmosphere: {BACKGROUND_NAMES[background]} {open ? '▴' : '▾'}
      </button>
      {open && (
        <div className="atmosphere-choices" role="group" aria-label="Atmosphere">
          {(Object.keys(BACKGROUND_NAMES) as Background[]).map((choice) => (
            <button
              key={choice}
              type="button"
              aria-pressed={choice === background}
              onClick={() => onChange(choice)}
            >
              {BACKGROUND_NAMES[choice]}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
