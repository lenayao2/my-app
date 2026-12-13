import { useEffect, useState } from 'react'
import { startRain, stopRain } from '../ambience'

/**
 * A switch for the background rain. It's off whenever the app opens, and
 * the click that turns it on starts the rain. Off pauses it; On carries on
 * from where it stopped.
 */
export function AmbienceToggle() {
  const [on, setOn] = useState(false)

  useEffect(() => {
    if (!on) return
    void startRain()
    return stopRain
  }, [on])

  return (
    <button
      type="button"
      className="text-button ambience-toggle"
      aria-label="Rain sounds"
      aria-pressed={on}
      title={on ? 'Pause the rain' : 'Play gentle rain in the background'}
      onClick={() => setOn(!on)}
    >
      🌧 Rain: {on ? 'On' : 'Off'}
    </button>
  )
}
