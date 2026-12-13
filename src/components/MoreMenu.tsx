import { useCallback, useRef, useState } from 'react'
import { useDismiss } from '../useDismiss'

export interface MoreMenuItem {
  label: string
  onSelect: () => void
  /** Shown in red, for actions like deleting. */
  danger?: boolean
}

interface MoreMenuProps {
  /** What the menu is for, e.g. "Animation"; the button is named "More for Animation". */
  name: string
  items: MoreMenuItem[]
}

/**
 * A small ⋯ button that opens a menu of less common actions, so they stay
 * out of the way until wanted. Escape or a click anywhere else closes it.
 */
export function MoreMenu({ name, items }: MoreMenuProps) {
  const [open, setOpen] = useState(false)
  const container = useRef<HTMLDivElement>(null)

  useDismiss(open, container, useCallback(() => setOpen(false), []))

  return (
    <div className="more-menu" ref={container}>
      <button
        type="button"
        className="icon-button more-menu-button"
        aria-label={`More for ${name}`}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        ⋯
      </button>
      {open && (
        <div className="more-menu-list" role="menu" aria-label={`More for ${name}`}>
          {items.map((item) => (
            <button
              key={item.label}
              type="button"
              role="menuitem"
              className={item.danger ? 'more-menu-item danger' : 'more-menu-item'}
              onClick={() => {
                setOpen(false)
                item.onSelect()
              }}
            >
              {item.label}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
