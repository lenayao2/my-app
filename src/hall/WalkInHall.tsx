import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { Library } from '../library'
import { planHall } from './hallLayout'

// The 3D code only loads once you walk in, so the normal app opens as fast as before.
const HallScene = lazy(() => import('./HallScene'))

/** How long to wait after the browser lets go of the mouse before deciding why. */
const SETTLE_MS = 150

interface WalkInHallProps {
  library: Library
  /** True while a pop-up is open over the hall; the mouse is let go so it can be used. */
  paused: boolean
  onOpenItem: (itemId: string) => void
  onLeave: () => void
}

/**
 * The walk-in library, filling the window. The mouse stays captured for looking
 * around the whole time, except inside pop-ups; Esc or Q leaves.
 */
export function WalkInHall({ library, paused, onOpenItem, onLeave }: WalkInHallProps) {
  const plan = useMemo(() => planHall(library), [library])
  const hall = useRef<HTMLElement>(null)
  const [locked, setLocked] = useState(false)
  /** The mouse was let go for some other reason (like switching apps); click to carry on. */
  const [waiting, setWaiting] = useState(false)
  const [aimedTitle, setAimedTitle] = useState<string | null>(null)
  /** True while the app itself is letting go of the mouse, so that isn't taken as Esc. */
  const lettingGo = useRef(false)
  const latest = useRef({ paused, onLeave })
  useEffect(() => {
    latest.current = { paused, onLeave }
  })

  const speedMeter = useRef<HTMLSpanElement>(null)
  const showFps = useCallback((fps: number) => {
    if (speedMeter.current) speedMeter.current.textContent = `${fps} fps`
  }, [])

  const capture = useCallback(() => {
    const element = hall.current
    if (!element || document.pointerLockElement === element) return
    // Safari may return nothing; other browsers return a promise. Either way a
    // refusal also fires "pointerlockerror", which shows "Click to continue".
    const result = element.requestPointerLock() as Promise<void> | undefined
    result?.catch(() => {})
  }, [])

  useEffect(() => {
    const element = hall.current
    let settling: number | undefined
    /** Whether the mouse was captured before this change; a refusal never was. */
    let wasLocked = false
    const letGo = () => {
      if (document.pointerLockElement === element) {
        lettingGo.current = true
        document.exitPointerLock()
      }
    }
    const onLockChange = () => {
      const nowLocked = document.pointerLockElement === element
      const lost = wasLocked && !nowLocked
      wasLocked = nowLocked
      setLocked(nowLocked)
      if (nowLocked) {
        setWaiting(false)
        return
      }
      // A refusal to capture (never captured) is handled by "pointerlockerror".
      if (!lost) return
      if (lettingGo.current) {
        lettingGo.current = false
        return
      }
      if (latest.current.paused) return
      // The browser let go. Esc means leave; switching to another app means wait.
      settling = window.setTimeout(() => {
        if (document.hasFocus()) latest.current.onLeave()
        else setWaiting(true)
      }, SETTLE_MS)
    }
    const onLockError = () => setWaiting(true)
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.code === 'KeyQ' && document.pointerLockElement === element) {
        event.preventDefault()
        letGo()
        latest.current.onLeave()
      }
    }
    document.addEventListener('pointerlockchange', onLockChange)
    document.addEventListener('pointerlockerror', onLockError)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.clearTimeout(settling)
      document.removeEventListener('pointerlockchange', onLockChange)
      document.removeEventListener('pointerlockerror', onLockError)
      window.removeEventListener('keydown', onKeyDown)
      letGo()
    }
  }, [])

  // Look around as soon as you walk in, let go for pop-ups, and capture again after.
  // This comes after the listening above, so the capture is never missed.
  useEffect(() => {
    if (!paused) {
      capture()
    } else if (document.pointerLockElement === hall.current) {
      lettingGo.current = true
      document.exitPointerLock()
    }
  }, [paused, capture])

  return (
    <section className="walk-in-hall" role="region" aria-label="Walk-in library" ref={hall}>
      <Suspense fallback={<p className="hall-loading">Opening the doors…</p>}>
        <HallScene
          plan={plan}
          paused={paused}
          locked={locked}
          onPickBook={onOpenItem}
          onAim={setAimedTitle}
          onFps={showFps}
        />
      </Suspense>
      <span className="hall-speed" ref={speedMeter} aria-hidden="true" />
      {locked && <span className="hall-aim" aria-hidden="true" />}
      {locked && aimedTitle !== null && <p className="hall-aimed-title">{aimedTitle}</p>}
      {locked && (
        <p className="hall-hint">
          W A S D to walk · click a book to open it · <span>Esc or Q to leave</span>
        </p>
      )}
      {waiting && !locked && !paused && (
        <div className="hall-waiting">
          <button type="button" className="hall-continue" onClick={capture}>
            Click to continue
          </button>
          <button type="button" className="hall-leave" onClick={onLeave}>
            Leave
          </button>
        </div>
      )}
    </section>
  )
}
