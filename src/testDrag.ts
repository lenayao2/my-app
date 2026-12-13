import { createEvent, fireEvent } from '@testing-library/react'

/**
 * Drags over `element` with the pointer `x` pixels from the left of the page.
 * The test browser has no real drag events, so it would quietly drop the
 * pointer's position; this sets it on the event by hand.
 */
export function dragOverAt(element: HTMLElement, x: number, dataTransfer: object) {
  const event = createEvent.dragOver(element, { dataTransfer })
  Object.defineProperty(event, 'clientX', { value: x })
  fireEvent(element, event)
}
