import { useRef, type MouseEvent } from 'react'

/**
 * Props for a pop-up's dark backdrop: a click on it closes the pop-up, but
 * only if the press started on it too. A press inside the pop-up that is let
 * go outside (like sweeping to select a whole title) leaves it open.
 */
export function useBackdropClose(close: () => void) {
  const pressedOnBackdrop = useRef(false)
  return {
    onMouseDown: (event: MouseEvent<HTMLElement>) => {
      pressedOnBackdrop.current = event.target === event.currentTarget
    },
    onClick: (event: MouseEvent<HTMLElement>) => {
      if (event.target === event.currentTarget && pressedOnBackdrop.current) close()
      pressedOnBackdrop.current = false
    },
  }
}
