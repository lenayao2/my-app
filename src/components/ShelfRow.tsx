import { useEffect, useRef, useState, type DragEvent } from 'react'
import {
  SORT_NAMES,
  shelfSort,
  shelfCards,
  type Shelf,
  type ShelfFilter,
  type ShelfSort,
  type StatusLabels,
} from '../library'
import { EditableName } from './EditableName'
import { ItemCard } from './ItemCard'
import { SeriesCard } from './SeriesCard'
import { MoreMenu, type MoreMenuItem } from './MoreMenu'
import { ShelfTypesPanel } from './ShelfTypesPanel'

type DropPosition = 'before' | 'after'
/** Where a dragged card would land: beside a card, or into it, making or joining a series. */
type DropSpot = DropPosition | 'into'

interface ShelfRowProps {
  shelf: Shelf
  statusLabels: StatusLabels
  headingLevel: 'h3' | 'h4'
  onRename: (name: string) => void
  onDelete: () => void
  onAddItem: () => void
  onOpenItem: (itemId: string) => void
  onOpenSeries: (seriesId: string) => void
  /** Checks what's already on the shelf for items that belong together. */
  onFindSeries: () => void
  /** True on shelves of artists, which show round pictures. */
  holdsArtists: boolean
  /** An item just found by search: its card (or its series' card) glows and is scrolled to. */
  justFound?: { itemId: string; at: number }
  onDeleteItem: (itemId: string) => void
  /** Set on shelves whose items have a status, to show the filter. */
  onFilterChange?: (filter: ShelfFilter) => void
  onToggleFavouriteItem: (itemId: string) => void
  onSortChange: (sort: ShelfSort) => void
  onMoveItem: (itemId: string, targetId: string, position: DropPosition) => void
  /** Adds the dragged item to the series of the card it was dropped on, or starts one with it. */
  onGroupItem: (itemId: string, targetId: string) => void
  /** Set on shelves whose items have types, to let the types be changed. */
  onAddType?: (type: string) => void
  onRemoveType?: (type: string) => void
}

/** A shelf: its name, filter and sort, an "Add" tile, and a row of covers, one per item or series. */
export function ShelfRow({
  shelf,
  statusLabels,
  headingLevel,
  onRename,
  onDelete,
  onAddItem,
  onOpenItem,
  onOpenSeries,
  onFindSeries,
  holdsArtists,
  justFound,
  onDeleteItem,
  onFilterChange,
  onToggleFavouriteItem,
  onSortChange,
  onMoveItem,
  onGroupItem,
  onAddType,
  onRemoveType,
}: ShelfRowProps) {
  const [editingTypes, setEditingTypes] = useState(false)
  const [draggingId, setDraggingId] = useState<string | null>(null)
  const [dropTarget, setDropTarget] = useState<{ id: string; position: DropSpot } | null>(
    null,
  )

  const filter = shelf.filter ?? 'all'
  const sort = shelfSort(shelf)
  const cards = shelfCards(shelf)
  const canReorder = sort === 'custom' && cards.length > 1
  /** True while a whole series is being dragged: it can be moved, but not put into another card. */
  const draggingSeries = draggingId !== null && shelf.series?.some((series) => series.entryIds[0] === draggingId)
  const filterOptions: [ShelfFilter, string][] = [
    ['all', 'All'],
    ['done', statusLabels.done],
    ['planned', statusLabels.planned],
  ]
  const addLabel = holdsArtists ? 'Add artist' : 'Add item'
  const menuItems: MoreMenuItem[] = [
    { label: 'Find series', onSelect: onFindSeries },
    ...(onAddType ? [{ label: 'Edit types', onSelect: () => setEditingTypes(true) }] : []),
    { label: 'Delete shelf', onSelect: onDelete, danger: true },
  ]

  const list = useRef<HTMLUListElement>(null)
  // Brings a card just found by search into the middle of the screen.
  useEffect(() => {
    if (justFound === undefined) return
    list.current?.querySelector('.just-found')?.scrollIntoView?.({ block: 'center', behavior: 'smooth' })
  }, [justFound])

  const endDrag = () => {
    setDraggingId(null)
    setDropTarget(null)
  }

  /**
   * A card is split in even thirds: its middle groups; its left and right
   * edges reorder (only in Custom order, where order is Lena's own).
   */
  const handleDragOver = (event: DragEvent<HTMLLIElement>, targetId: string) => {
    if (draggingId === null || draggingId === targetId) return
    const box = event.currentTarget.getBoundingClientRect()
    const across = event.clientX - box.left
    let position: DropSpot | null =
      across < box.width / 3 ? 'before' : across > (box.width * 2) / 3 ? 'after' : 'into'
    if (position === 'into' && (draggingSeries || holdsArtists)) position = null
    if (position !== 'into' && !canReorder) position = null
    if (position === null) {
      if (dropTarget?.id === targetId) setDropTarget(null)
      return
    }
    event.preventDefault()
    if (dropTarget?.id !== targetId || dropTarget.position !== position) {
      setDropTarget({ id: targetId, position })
    }
  }

  /**
   * While a gold line shows, letting go anywhere on the shelf (the carried
   * cover, the Add item tile, a hairline between cards) lands on that line.
   * Cards set the line as the pointer passes; this only keeps the drop allowed.
   */
  const keepDropAllowed = (event: DragEvent<HTMLUListElement>) => {
    if (draggingId !== null && dropTarget !== null) event.preventDefault()
  }

  const handleDrop = (event: DragEvent<HTMLUListElement>) => {
    event.preventDefault()
    if (draggingId !== null && dropTarget !== null) {
      if (dropTarget.position === 'into') onGroupItem(draggingId, dropTarget.id)
      else onMoveItem(draggingId, dropTarget.id, dropTarget.position)
    }
    endDrag()
  }

  return (
    <section className="shelf" aria-label={shelf.name}>
      <header className="shelf-header">
        <div className="header-title">
          <EditableName
            name={shelf.name}
            label="shelf"
            headingLevel={headingLevel}
            onRename={onRename}
          />
          <MoreMenu name={shelf.name} items={menuItems} />
        </div>
        <div className="shelf-controls">
          {onFilterChange && (
            <div className="segmented" role="group" aria-label={`Show on ${shelf.name}`}>
              {filterOptions.map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={filter === value}
                  onClick={() => onFilterChange(value)}
                >
                  {label}
                </button>
              ))}
            </div>
          )}
          <label className="sort-select">
            Sort
            <select
              aria-label={`Sort ${shelf.name}`}
              value={sort}
              onChange={(event) => onSortChange(event.target.value as ShelfSort)}
            >
              {Object.entries(SORT_NAMES).map(([value, name]) => (
                <option key={value} value={value}>
                  {name}
                </option>
              ))}
            </select>
          </label>
        </div>
      </header>
      {editingTypes && onAddType && onRemoveType && (
        <ShelfTypesPanel
          shelf={shelf}
          onAddType={onAddType}
          onRemoveType={onRemoveType}
          onClose={() => setEditingTypes(false)}
        />
      )}
      <ul
        ref={list}
        className={holdsArtists ? 'shelf-items holds-artists' : 'shelf-items'}
        onDragEnter={keepDropAllowed}
        onDragOver={keepDropAllowed}
        onDrop={handleDrop}
      >
        {/* First, so adding never needs a scroll to the end of a long shelf. */}
        <li>
          <button
            type="button"
            className={holdsArtists ? 'add-item-tile add-item-tile-artist' : 'add-item-tile'}
            aria-label={`Add item to ${shelf.name}`}
            onClick={onAddItem}
          >
            <span className="add-plus">+</span>
            {shelf.items.length === 0 ? 'Add your first item' : addLabel}
          </button>
        </li>
        {cards.length === 0 && shelf.items.length > 0 && (
          <li className="filter-empty">
            Nothing marked “{filter === 'done' ? statusLabels.done : statusLabels.planned}” on
            this shelf yet.
          </li>
        )}
        {cards.map((card) => {
          // A series moves by its first entry, which carries the rest along.
          const id = card.kind === 'series' ? card.series.entryIds[0] : card.item.id
          const classes = ['shelf-slot']
          if (canReorder || (card.kind === 'item' && !holdsArtists)) classes.push('reorderable')
          if (id === draggingId) classes.push('dragging')
          const holdsFound =
            card.kind === 'series' ? card.series.entryIds.includes(justFound?.itemId ?? '') : card.item.id === justFound?.itemId
          if (holdsFound) classes.push('just-found')
          if (dropTarget?.id === id) classes.push(`drop-${dropTarget.position}`)
          return (
            <li
              key={card.kind === 'series' ? card.series.id : id}
              className={classes.join(' ')}
              // Any single card can be dragged into another; a series only moves, in Custom order.
              draggable={card.kind === 'item' && !holdsArtists ? cards.length > 1 : canReorder}
              onDragStart={(event) => {
                event.dataTransfer.effectAllowed = 'move'
                event.dataTransfer.setData('text/plain', id)
                setDraggingId(id)
              }}
              // Safari only takes a drop once entering has been accepted too, so both are handled.
              onDragEnter={(event) => handleDragOver(event, id)}
              onDragOver={(event) => handleDragOver(event, id)}
              onDragEnd={endDrag}
            >
              {card.kind === 'series' ? (
                <SeriesCard
                  series={card.series}
                  cover={card.cover}
                  entries={card.entries}
                  done={card.done}
                  statusLabels={statusLabels}
                  onOpen={() => onOpenSeries(card.series.id)}
                />
              ) : (
                <ItemCard
                  item={card.item}
                  statusLabels={statusLabels}
                  onOpen={() => onOpenItem(card.item.id)}
                  onDelete={() => onDeleteItem(card.item.id)}
                  onToggleFavourite={() => onToggleFavouriteItem(card.item.id)}
                />
              )}
              {dropTarget?.id === id && dropTarget.position === 'into' && (
                <span className="drop-into-label">Add to series</span>
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}
