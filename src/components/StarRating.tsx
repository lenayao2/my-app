import { useState } from 'react'

const STAR_COUNT = 5

function Stars({ value }: { value: number }) {
  return (
    <>
      {Array.from({ length: STAR_COUNT }, (_, index) => {
        const fill = Math.min(Math.max(value - index, 0), 1)
        return (
          <span key={index} className="star" aria-hidden="true">
            <span className="star-empty">★</span>
            <span className="star-fill" style={{ width: `${fill * 100}%` }}>
              ★
            </span>
          </span>
        )
      })}
    </>
  )
}

function formatRating(rating: number): string {
  return `${rating} ${rating === 1 ? 'star' : 'stars'}`
}

/** Small stars that only show a rating, for shelf covers. */
export function StarDisplay({ rating }: { rating: number }) {
  return (
    <span className="stars stars-small" role="img" aria-label={`Rated ${formatRating(rating)}`}>
      <Stars value={rating} />
    </span>
  )
}

interface StarInputProps {
  rating: number | undefined
  onChange: (rating: number | undefined) => void
}

/** Clickable stars: the left half of a star gives a half star, the right half a full one. */
export function StarInput({ rating, onChange }: StarInputProps) {
  const [hovered, setHovered] = useState<number | null>(null)
  const shown = hovered ?? rating ?? 0

  return (
    <div className="star-input">
      <div
        className="stars stars-large"
        role="radiogroup"
        aria-label="Your rating"
        onMouseLeave={() => setHovered(null)}
      >
        <Stars value={shown} />
        <div className="star-hit-areas">
          {Array.from({ length: STAR_COUNT * 2 }, (_, index) => {
            const value = (index + 1) / 2
            return (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={rating === value}
                aria-label={formatRating(value)}
                onMouseEnter={() => setHovered(value)}
                onFocus={() => setHovered(value)}
                onBlur={() => setHovered(null)}
                onClick={() => onChange(value)}
              />
            )
          })}
        </div>
      </div>
      <span className="star-input-label">
        {shown > 0 ? `${shown} / 5` : 'Not rated'}
      </span>
      {rating !== undefined && (
        <button type="button" className="text-button" onClick={() => onChange(undefined)}>
          Clear
        </button>
      )}
    </div>
  )
}
