import { useEffect, useState } from 'react'

interface InlineConfirmProps {
  /** The button's text, e.g. "Delete image". */
  label: string
  /** Asked in the button's place, e.g. "Delete everywhere?". */
  question: string
  /** The button that goes ahead, e.g. "Delete". */
  confirmLabel?: string
  onConfirm: () => void
  /** False to act straight away, e.g. when nothing would be lost. */
  needsConfirm?: boolean
  className?: string
}

/** How long the question waits before turning back into the button. */
const WAIT_MILLISECONDS = 6000

/**
 * A button that asks "are you sure?" in its own place, so the answer is
 * right under the mouse instead of in a pop-up in the middle of the screen.
 */
export function InlineConfirm({
  label,
  question,
  confirmLabel = 'Delete',
  onConfirm,
  needsConfirm = true,
  className = 'text-button danger',
}: InlineConfirmProps) {
  const [asking, setAsking] = useState(false)

  useEffect(() => {
    if (!asking) return
    const timer = setTimeout(() => setAsking(false), WAIT_MILLISECONDS)
    return () => clearTimeout(timer)
  }, [asking])

  if (!asking) {
    return (
      <button
        type="button"
        className={className}
        onClick={() => (needsConfirm ? setAsking(true) : onConfirm())}
      >
        {label}
      </button>
    )
  }

  return (
    <ConfirmPrompt
      question={question}
      confirmLabel={confirmLabel}
      onConfirm={() => {
        setAsking(false)
        onConfirm()
      }}
      onCancel={() => setAsking(false)}
    />
  )
}

interface ConfirmPromptProps {
  question: string
  confirmLabel?: string
  onConfirm: () => void
  onCancel: () => void
}

/** A question with a go-ahead and a Cancel button, shown where the action was. */
export function ConfirmPrompt({
  question,
  confirmLabel = 'Delete',
  onConfirm,
  onCancel,
}: ConfirmPromptProps) {
  return (
    <span className="inline-confirm" role="group" aria-label={question}>
      <span className="inline-confirm-question">{question}</span>
      <button type="button" className="danger-button" autoFocus onClick={onConfirm}>
        {confirmLabel}
      </button>
      <button type="button" className="secondary-button" onClick={onCancel}>
        Cancel
      </button>
    </span>
  )
}
