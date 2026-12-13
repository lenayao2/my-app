import { useEffect, useState, type DragEvent, type FormEvent, type MouseEvent } from 'react'
import {
  ROOT_FOLDER_ID,
  childFolders,
  folderChoices,
  folderDescendantCount,
  folderPath,
  imagesInFolder,
  imagesWithColour,
  imagesWithTags,
  REFERENCE_SORT_NAMES,
  sortReferenceImages,
  tagCounts,
  type ReferenceFolder,
  type ReferenceImage,
  type ReferenceImageChanges,
  type References,
  type ReferenceSort,
} from '../library'
import { colourName, coloursOfImage, type ColourFamily } from '../colours'
import { IMAGE_TYPES } from '../imageStore'
import { isTyping } from '../isTyping'
import { useImageUrl } from '../useImageUrl'
import { AddNameForm } from './AddNameForm'
import { ColourFinder } from './ColourFinder'
import { FolderSelect } from './FolderSelect'
import { ConfirmPrompt, InlineConfirm } from './InlineConfirm'
import { MoreMenu } from './MoreMenu'
import { ReferenceGrid } from './ReferenceGrid'

/**
 * Marks a drag that started on one of this page's own images. Browsers also
 * carry a dragged picture as a file, so without this mark the page would
 * add it again as a new image.
 */
const REFERENCE_DRAG = 'application/x-my-library-references'

interface ReferencesPageProps {
  references: References
  folderId: string
  /** Tags being found; when any are chosen, the page shows their images from every folder. */
  tags: string[]
  onChangeTags: (tags: string[]) => void
  /** True to show every image from every folder (unless tags are chosen). */
  showingAll: boolean
  onShowAll: () => void
  onOpenFolder: (folderId: string) => void
  onAddFolder: (name: string) => void
  onRenameFolder: (folderId: string, name: string) => void
  onDeleteFolder: (folder: ReferenceFolder) => void
  /** Every file dropped, pasted, or picked; the app keeps the images. */
  onAddFiles: (files: File[]) => void
  onOpenImage: (image: ReferenceImage) => void
  /** Takes images out of this folder and puts them in another. */
  onMoveImages: (imageIds: string[], toFolderId: string) => void
  /** Puts images in another folder too, keeping them here. */
  onAddImagesToFolder: (imageIds: string[], folderId: string) => void
  onRemoveImages: (imageIds: string[]) => void
  onDeleteImages: (imageIds: string[]) => void
  /** Saves an image's size the first time it loads. */
  onMeasureImage: (imageId: string, changes: ReferenceImageChanges) => void
  /** A colour being found; when chosen, the page shows images where it stands out. */
  colour: ColourFamily | null
  onChangeColour: (colour: ColourFamily | null) => void
}

/** Images ticked in Select mode, remembered for the folder (or tags) they were ticked in. */
interface Selection {
  scope: string
  ids: string[]
  /** The last image clicked, where a Shift-click range starts. */
  anchorId?: string
}

/** The files in a paste: copied images arrive as files or as file items. */
function pastedFiles(data: DataTransfer | null): File[] {
  if (data === null) return []
  const files = Array.from(data.files ?? [])
  if (files.length > 0) return files
  return Array.from(data.items ?? [])
    .filter((item) => item.kind === 'file')
    .map((item) => item.getAsFile())
    .filter((file): file is File => file !== null)
}

const isReferenceDrag = (event: DragEvent) =>
  Array.from(event.dataTransfer.types).includes(REFERENCE_DRAG)

/**
 * Shows the picture itself under the mouse while dragging, since Safari's
 * own snapshot of the card sometimes comes out blank. Several images get a
 * "+2" on the picture.
 */
function showDragPicture(event: DragEvent<HTMLElement>, count: number) {
  const picture = event.currentTarget.querySelector('img')
  if (picture === null || typeof event.dataTransfer.setDragImage !== 'function') return
  const box = picture.getBoundingClientRect()
  if (count === 1) {
    event.dataTransfer.setDragImage(picture, event.clientX - box.left, event.clientY - box.top)
    return
  }
  const ghost = document.createElement('div')
  ghost.className = 'drag-ghost'
  const copy = picture.cloneNode() as HTMLImageElement
  const badge = document.createElement('span')
  badge.textContent = `+${count - 1}`
  ghost.append(copy, badge)
  document.body.append(ghost)
  event.dataTransfer.setDragImage(ghost, 24, 24)
  // The browser takes its snapshot straight away, so the copy can go.
  setTimeout(() => ghost.remove(), 0)
}

/**
 * One folder of References: the path back up, its folders as tiles, and its
 * images in a Pinterest-style grid. Images can be dragged in, pasted with
 * Cmd+V, or picked with Upload images; images already here can be dragged
 * onto a folder (or the path) to move them, with Option held to add them
 * there and keep them here too. Select mode acts on several at once.
 */
export function ReferencesPage({
  references,
  folderId,
  tags,
  onChangeTags,
  showingAll,
  onShowAll,
  onOpenFolder,
  onAddFolder,
  onRenameFolder,
  onDeleteFolder,
  onAddFiles,
  onOpenImage,
  onMoveImages,
  onAddImagesToFolder,
  onRemoveImages,
  onDeleteImages,
  onMeasureImage,
  colour,
  onChangeColour,
}: ReferencesPageProps) {
  const [droppingFiles, setDroppingFiles] = useState(false)
  /** The folder an image is being dragged over, to light it up. */
  const [dropTargetId, setDropTargetId] = useState<string | null>(null)
  const [selection, setSelection] = useState<Selection | null>(null)
  const [sort, setSort] = useState<ReferenceSort>('newest')
  /** Finding by tag or colour, browsing all images, or inside one folder. */
  const view =
    tags.length > 0 ? 'tags' : colour !== null ? 'colour' : showingAll ? 'all' : 'folder'
  const inFolder = view === 'folder'
  const path = inFolder ? folderPath(references, folderId) : []
  const folders = inFolder ? childFolders(references, folderId) : []
  const images =
    view === 'folder'
      ? imagesInFolder(references, folderId)
      : view === 'tags'
        ? imagesWithTags(references, tags)
        : view === 'colour' && colour !== null
          ? imagesWithColour(references, colour)
          : sortReferenceImages(references.images, sort)
  const folderName = path.at(-1)?.name ?? 'References'
  const heading = {
    folder: folderName,
    tags: `Tagged: ${tags.join(' + ')}`,
    colour: `Colour: ${colour === null ? '' : colourName(colour)}`,
    all: 'All images',
  }[view]
  /** What a selection belongs to, so it's forgotten on moving elsewhere. */
  const scope = {
    folder: folderId,
    tags: `tags:${tags.join('|')}`,
    colour: `colour:${colour}`,
    all: 'all',
  }[view]
  const selecting = selection?.scope === scope
  const selectedIds = selecting ? selection.ids : []
  const tagsToFind = tagCounts(references).filter(({ tag }) => !tags.includes(tag))

  useEffect(() => {
    const handlePaste = (event: ClipboardEvent) => {
      // Images are added to a folder, so pasting does nothing while finding by tag.
      if (!inFolder || isTyping(event.target)) return
      const files = pastedFiles(event.clipboardData)
      if (files.length > 0) {
        event.preventDefault()
        onAddFiles(files)
      }
    }
    document.addEventListener('paste', handlePaste)
    return () => document.removeEventListener('paste', handlePaste)
  }, [onAddFiles, inFolder])

  const stopSelecting = () => setSelection(null)

  const clickInSelectMode = (image: ReferenceImage, event: MouseEvent) => {
    const ids = new Set(selectedIds)
    const anchorIndex = images.findIndex((other) => other.id === selection?.anchorId)
    if (event.shiftKey && anchorIndex !== -1) {
      const index = images.findIndex((other) => other.id === image.id)
      const [from, to] = anchorIndex < index ? [anchorIndex, index] : [index, anchorIndex]
      images.slice(from, to + 1).forEach((other) => ids.add(other.id))
    } else if (ids.has(image.id)) {
      ids.delete(image.id)
    } else {
      ids.add(image.id)
    }
    setSelection({ scope, ids: [...ids], anchorId: image.id })
  }

  const startDrag = (image: ReferenceImage, event: DragEvent<HTMLElement>) => {
    // Dragging a ticked image takes every ticked image along.
    const ids = selectedIds.includes(image.id) ? selectedIds : [image.id]
    event.dataTransfer.setData(REFERENCE_DRAG, JSON.stringify(ids))
    event.dataTransfer.effectAllowed = 'copyMove'
    showDragPicture(event, ids.length)
  }

  /** Lets a folder tile or path step accept images dragged from this page. */
  const dropTarget = (targetId: string) => ({
    onDragOver: (event: DragEvent) => {
      if (!isReferenceDrag(event)) return
      event.preventDefault()
      event.stopPropagation()
      event.dataTransfer.dropEffect = event.altKey ? 'copy' : 'move'
      setDropTargetId(targetId)
    },
    onDragLeave: () => setDropTargetId(null),
    onDrop: (event: DragEvent) => {
      if (!isReferenceDrag(event)) return
      event.preventDefault()
      event.stopPropagation()
      setDropTargetId(null)
      const ids = JSON.parse(event.dataTransfer.getData(REFERENCE_DRAG)) as string[]
      if (event.altKey) onAddImagesToFolder(ids, targetId)
      else if (targetId !== folderId) onMoveImages(ids, targetId)
      stopSelecting()
    },
  })

  return (
    <section
      className={droppingFiles ? 'references dropping' : 'references'}
      aria-label="References"
      onDragOver={(event) => {
        // Only files from outside the app are added, and only inside a folder;
        // the page's own images are moved instead.
        const carriesFiles = Array.from(event.dataTransfer.types).includes('Files')
        if (!inFolder || isReferenceDrag(event) || !carriesFiles) return
        event.preventDefault()
        setDroppingFiles(true)
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          setDroppingFiles(false)
        }
      }}
      onDrop={(event) => {
        event.preventDefault()
        setDroppingFiles(false)
        if (!inFolder || isReferenceDrag(event)) return
        const files = Array.from(event.dataTransfer.files)
        if (files.length > 0) onAddFiles(files)
      }}
    >
      <nav className="folder-path" aria-label="Folder path">
        {[
          { id: ROOT_FOLDER_ID, name: 'References' },
          ...path,
          ...(inFolder ? [] : [{ id: scope, name: heading }]),
        ].map((folder, index, all) =>
          index === all.length - 1 ? (
            <span key={folder.id} aria-current="page">
              {folder.name}
            </span>
          ) : (
            <span key={folder.id}>
              <button
                type="button"
                className={dropTargetId === folder.id ? 'text-button drop-target' : 'text-button'}
                onClick={() => onOpenFolder(folder.id)}
                {...(inFolder ? dropTarget(folder.id) : {})}
              >
                {folder.name}
              </button>
              <span className="folder-path-divider" aria-hidden="true">
                ›
              </span>
            </span>
          ),
        )}
      </nav>

      <header className="references-header">
        <h3>{heading}</h3>
        <div className="references-actions">
          {view === 'all' && (
            <label className="sort-select">
              Sort
              <select
                aria-label="Sort all images"
                value={sort}
                onChange={(event) => setSort(event.target.value as ReferenceSort)}
              >
                {Object.entries(REFERENCE_SORT_NAMES).map(([value, name]) => (
                  <option key={value} value={value}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
          )}
          {tagsToFind.length > 0 && (
            <FolderSelect
              label="Find by tag"
              placeholder="Find by tag…"
              choices={tagsToFind.map(({ tag, count }) => ({
                id: tag,
                label: `${tag} (${count})`,
              }))}
              onPick={(tag) => onChangeTags([...tags, tag])}
            />
          )}
          <ColourFinder colour={colour} onChange={onChangeColour} />
          {inFolder && <AddNameForm label="folder" onAdd={onAddFolder} />}
          {images.length > 0 && !selecting && (
            <button
              type="button"
              className="secondary-button"
              onClick={() => setSelection({ scope, ids: [] })}
            >
              Select
            </button>
          )}
          {inFolder && (
            <label className="secondary-button upload-button">
              Upload images
              <input
                type="file"
                multiple
                accept={IMAGE_TYPES.join(',')}
                onChange={(event) => {
                  const files = Array.from(event.target.files ?? [])
                  if (files.length > 0) onAddFiles(files)
                  // Clears the choice so picking the same files again still works.
                  event.target.value = ''
                }}
              />
            </label>
          )}
        </div>
      </header>

      {view === 'tags' && (
        <ul className="chosen-tags" aria-label="Chosen tags">
          {tags.map((tag) => (
            <li key={tag}>
              {tag}
              <button
                type="button"
                className="icon-button reference-tag-remove"
                aria-label={`Stop finding ${tag}`}
                onClick={() => onChangeTags(tags.filter((other) => other !== tag))}
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      )}

      {selecting && (
        <SelectionBar
          references={references}
          folderId={folderId}
          inFolder={inFolder}
          selected={images.filter((image) => selectedIds.includes(image.id))}
          onMove={(toFolderId) => {
            onMoveImages(selectedIds, toFolderId)
            stopSelecting()
          }}
          onAddToFolder={(targetId) => {
            onAddImagesToFolder(selectedIds, targetId)
            stopSelecting()
          }}
          onRemove={() => {
            onRemoveImages(selectedIds)
            stopSelecting()
          }}
          onDelete={() => {
            onDeleteImages(selectedIds)
            stopSelecting()
          }}
          onCancel={stopSelecting}
        />
      )}

      {(folders.length > 0 || (inFolder && folderId === ROOT_FOLDER_ID)) && (
        <ul className="folder-tiles">
          {inFolder && folderId === ROOT_FOLDER_ID && references.images.length > 0 && (
            <li className="folder-tile all-images-tile">
              <button
                type="button"
                className="folder-open"
                aria-label="Open all images"
                onClick={onShowAll}
              >
                <span className="folder-icon" aria-hidden="true">
                  🖼
                </span>
                <span className="folder-name">All images</span>
                <span className="folder-count">
                  {references.images.length === 1
                    ? '1 image'
                    : `${references.images.length} images`}
                </span>
              </button>
            </li>
          )}
          {folders.map((folder) => (
            <FolderTile
              key={folder.id}
              folder={folder}
              count={folderDescendantCount(references, folder.id)}
              holdsAnything={
                folderDescendantCount(references, folder.id) > 0 ||
                childFolders(references, folder.id).length > 0
              }
              isDropTarget={dropTargetId === folder.id}
              dropHandlers={dropTarget(folder.id)}
              onOpen={() => onOpenFolder(folder.id)}
              onRename={(name) => onRenameFolder(folder.id, name)}
              onDelete={() => onDeleteFolder(folder)}
            />
          ))}
        </ul>
      )}

      {images.length === 0 && view === 'tags' && (
        <p className="references-empty">No images have all of these tags.</p>
      )}
      {images.length === 0 && view === 'colour' && (
        <p className="references-empty">No images where this colour stands out yet.</p>
      )}
      {images.length === 0 && inFolder ? (
        <p className="references-empty">
          {folders.length === 0 ? 'Nothing here yet. ' : ''}Drag images here, paste one with ⌘V,
          or use Upload images.
        </p>
      ) : (
        <ReferenceGrid
          images={images}
          className={selecting ? 'reference-grid selecting' : 'reference-grid'}
          renderCard={(image) => (
            <ReferenceCard
              key={image.id}
              image={image}
              selecting={selecting}
              selected={selectedIds.includes(image.id)}
              onClick={(event) =>
                selecting ? clickInSelectMode(image, event) : onOpenImage(image)
              }
              onDragStart={(event) => startDrag(image, event)}
              onMeasure={(changes) => onMeasureImage(image.id, changes)}
            />
          )}
        />
      )}

      {droppingFiles && (
        <div className="drop-hint" aria-hidden="true">
          Drop images to add them to {folderName}
        </div>
      )}
    </section>
  )
}

interface SelectionBarProps {
  references: References
  folderId: string
  /** False while finding by tag, where moving or removing from "this folder" means nothing. */
  inFolder: boolean
  selected: ReferenceImage[]
  onMove: (toFolderId: string) => void
  onAddToFolder: (folderId: string) => void
  onRemove: () => void
  onDelete: () => void
  /** Leaves Select mode. */
  onCancel: () => void
}

/** What can be done with the images ticked in Select mode. */
function SelectionBar({
  references,
  folderId,
  inFolder,
  selected,
  onMove,
  onAddToFolder,
  onRemove,
  onDelete,
  onCancel,
}: SelectionBarProps) {
  const count = selected.length
  const otherFolders = folderChoices(references).filter(
    (choice) => !inFolder || choice.id !== folderId,
  )
  const onlyHere = selected.filter((image) => image.folderIds.length === 1).length
  const images = (number: number) => (number === 1 ? '1 image' : `${number} images`)

  return (
    <div className="selection-bar" role="toolbar" aria-label="Selected images">
      <span className="selection-count">
        {count === 0 ? 'Click images to select them' : `${count} selected`}
      </span>
      {inFolder && (
        <FolderSelect
          label="Move selected to"
          placeholder="Move to…"
          choices={otherFolders}
          onPick={onMove}
          disabled={count === 0}
        />
      )}
      <FolderSelect
        label="Add selected to folder"
        placeholder="Add to folder…"
        choices={otherFolders}
        onPick={onAddToFolder}
        disabled={count === 0}
      />
      {inFolder && count > 0 && (
        <InlineConfirm
          label="Remove from this folder"
          className="secondary-button"
          question={`${images(onlyHere)} ${onlyHere === 1 ? 'is' : 'are'} only in this folder ` +
            'and will be deleted.'}
          confirmLabel="Remove"
          needsConfirm={onlyHere > 0}
          onConfirm={onRemove}
        />
      )}
      {count > 0 && (
        <InlineConfirm
          label="Delete"
          question={`Delete ${images(count)} everywhere?`}
          onConfirm={onDelete}
        />
      )}
      <button type="button" className="text-button" onClick={onCancel}>
        Done
      </button>
    </div>
  )
}

interface FolderTileProps {
  folder: ReferenceFolder
  /** Images in the folder and the folders inside it. */
  count: number
  /** True if deleting it would delete anything, so it asks first. */
  holdsAnything: boolean
  isDropTarget: boolean
  dropHandlers: {
    onDragOver: (event: DragEvent) => void
    onDragLeave: () => void
    onDrop: (event: DragEvent) => void
  }
  onOpen: () => void
  onRename: (name: string) => void
  onDelete: () => void
}

function FolderTile({
  folder,
  count,
  holdsAnything,
  isDropTarget,
  dropHandlers,
  onOpen,
  onRename,
  onDelete,
}: FolderTileProps) {
  const [draft, setDraft] = useState<string | null>(null)
  const [askingToDelete, setAskingToDelete] = useState(false)

  const handleRename = (event: FormEvent) => {
    event.preventDefault()
    if (draft !== null && draft.trim() !== '') onRename(draft)
    setDraft(null)
  }

  if (askingToDelete) {
    return (
      <li className="folder-tile folder-tile-asking">
        <ConfirmPrompt
          question={
            `Delete “${folder.name}” and everything in it? ` +
            'Images also in other folders stay there.'
          }
          onConfirm={() => {
            setAskingToDelete(false)
            onDelete()
          }}
          onCancel={() => setAskingToDelete(false)}
        />
      </li>
    )
  }

  return (
    <li className={isDropTarget ? 'folder-tile drop-target' : 'folder-tile'} {...dropHandlers}>
      {draft === null ? (
        <button
          type="button"
          className="folder-open"
          aria-label={`Open folder ${folder.name}`}
          onClick={onOpen}
        >
          <span className="folder-icon" aria-hidden="true">
            📁
          </span>
          <span className="folder-name">{folder.name}</span>
          <span className="folder-count">{count === 1 ? '1 image' : `${count} images`}</span>
        </button>
      ) : (
        <form className="folder-rename" onSubmit={handleRename}>
          <input
            aria-label="Folder name"
            value={draft}
            autoFocus
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => event.key === 'Escape' && setDraft(null)}
            onBlur={() => setDraft(null)}
          />
        </form>
      )}
      <MoreMenu
        name={folder.name}
        items={[
          { label: 'Rename', onSelect: () => setDraft(folder.name) },
          {
            label: 'Delete folder',
            onSelect: () => (holdsAnything ? setAskingToDelete(true) : onDelete()),
            danger: true,
          },
        ]}
      />
    </li>
  )
}

interface ReferenceCardProps {
  image: ReferenceImage
  selecting: boolean
  selected: boolean
  onClick: (event: MouseEvent) => void
  onDragStart: (event: DragEvent<HTMLElement>) => void
  /** Saves what's learned about the picture once it loads: its shape and main colours. */
  onMeasure: (changes: ReferenceImageChanges) => void
}

function ReferenceCard({
  image,
  selecting,
  selected,
  onClick,
  onDragStart,
  onMeasure,
}: ReferenceCardProps) {
  const url = useImageUrl(image.id)
  const shapeKnown = image.width !== undefined && image.height !== undefined
  return (
    <li className={selected ? 'reference-card selected' : 'reference-card'}>
      <button
        type="button"
        aria-label={`${selecting ? 'Select' : 'Open'} image ${image.name}`}
        aria-pressed={selecting ? selected : undefined}
        draggable
        // Holds the image's space before it loads, so nothing jumps.
        style={shapeKnown ? { aspectRatio: `${image.width} / ${image.height}` } : undefined}
        onClick={onClick}
        onDragStart={onDragStart}
      >
        {url ? (
          // The card is dragged, not the picture, so only the app's own drag data is carried.
          <img
            src={url}
            alt={image.name}
            loading="lazy"
            decoding="async"
            draggable={false}
            onLoad={(event) => {
              const picture = event.currentTarget
              const changes: ReferenceImageChanges = {}
              if (!shapeKnown && picture.naturalWidth > 0) {
                changes.width = picture.naturalWidth
                changes.height = picture.naturalHeight
              }
              if (image.colours === undefined) {
                const colours = coloursOfImage(picture)
                if (colours !== undefined) changes.colours = colours
              }
              if (Object.keys(changes).length > 0) onMeasure(changes)
            }}
          />
        ) : (
          <span className="reference-missing">
            {url === null ? 'Image not in this browser' : '…'}
          </span>
        )}
        {selecting && (
          <span className="reference-check" aria-hidden="true">
            {selected ? '✓' : ''}
          </span>
        )}
        {image.folderIds.length > 1 && (
          <span className="reference-badge">{image.folderIds.length} folders</span>
        )}
      </button>
    </li>
  )
}
