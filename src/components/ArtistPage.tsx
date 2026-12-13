import { useState, type FormEvent, type ReactNode } from 'react'
import {
  isWebUrl,
  platformName,
  type ItemDetailChanges,
  type LibraryItem,
  type Profile,
} from '../library'
import { CoverControls } from './CoverControls'
import { AddNameForm } from './AddNameForm'
import { useCoverUrl } from '../useImageUrl'
import { EditableName } from './EditableName'
import { FavouriteButton } from './FavouriteButton'

interface ArtistPageProps {
  artist: LibraryItem & { profile: Profile }
  backLabel: string
  onBack: () => void
  onRename: (name: string) => void
  onDelete: () => void
  onToggleFavourite: () => void
  onAddLink: (url: string, label: string) => void
  onDeleteLink: (linkId: string) => void
  onAddShelf: (name: string) => void
  /** Changes the artist's picture link or uploaded picture. */
  onEditPicture: (changes: ItemDetailChanges) => void
  /** Keeps an uploaded or dropped picture as the artist's picture. */
  onUploadPicture: (file: File) => void
  /** The artist's own shelves (art books, works, ...). */
  children: ReactNode
}

/** Everything connected to one artist: their links and shelves of their work. */
export function ArtistPage({
  artist,
  backLabel,
  onBack,
  onRename,
  onDelete,
  onToggleFavourite,
  onAddLink,
  onDeleteLink,
  onAddShelf,
  onEditPicture,
  onUploadPicture,
  children,
}: ArtistPageProps) {
  const pictureUrl = useCoverUrl(artist)
  /** The picture address that failed to load, so a new picture gets a fresh try. */
  const [failedPicture, setFailedPicture] = useState<string | null>(null)
  const pictureFailed = failedPicture === pictureUrl

  return (
    <div className="artist-page">
      <button type="button" className="text-button back-button" onClick={onBack}>
        ← {backLabel}
      </button>

      <header className="artist-header">
        <div
          className="artist-picture-column"
          data-testid="artist-picture-drop"
          title="Drop a picture here to use it"
          onDragOver={(event) => event.preventDefault()}
          onDrop={(event) => {
            event.preventDefault()
            const file = Array.from(event.dataTransfer.files).find((dropped) =>
              dropped.type.startsWith('image/'),
            )
            if (file) onUploadPicture(file)
          }}
        >
          {pictureUrl !== '' && !pictureFailed ? (
            <img
              className="artist-picture"
              src={pictureUrl}
              alt={`Picture of ${artist.title}`}
              onError={() => setFailedPicture(pictureUrl)}
            />
          ) : (
            <div className="artist-picture cover-placeholder" aria-hidden="true">
              {artist.title.slice(0, 1).toUpperCase()}
            </div>
          )}
          <CoverControls
            noun="picture"
            link={artist.coverUrl}
            hasPicture={artist.coverImageId !== undefined || artist.coverUrl !== ''}
            onUpload={onUploadPicture}
            onSaveLink={(link) => onEditPicture({ coverUrl: link, coverImageId: '' })}
            onRemove={() => onEditPicture({ coverUrl: '', coverImageId: '' })}
          />
        </div>
        <div className="artist-heading">
          <EditableName name={artist.title} label="artist" headingLevel="h2" onRename={onRename} />
          <div className="artist-actions">
            <FavouriteButton item={artist} onToggle={onToggleFavourite} variant="labelled" />
            <button type="button" className="text-button danger" onClick={onDelete}>
              Delete artist
            </button>
          </div>
        </div>
      </header>

      <section className="artist-links" aria-labelledby="links-heading">
        <h3 id="links-heading">Links</h3>
        {artist.profile.links.length === 0 ? (
          <p className="empty-section">
            No links yet. Add their socials, portfolio, or shop below.
          </p>
        ) : (
          <ul className="link-chips">
            {artist.profile.links.map((link) => {
              const name = link.label || platformName(link.url)
              return (
                <li key={link.id} className="link-chip">
                  <a href={link.url} target="_blank" rel="noreferrer">
                    {name}
                  </a>
                  <button
                    type="button"
                    className="icon-button"
                    aria-label={`Delete link ${name}`}
                    title="Delete link"
                    onClick={() => onDeleteLink(link.id)}
                  >
                    ×
                  </button>
                </li>
              )
            })}
          </ul>
        )}
        <AddLinkForm onAdd={onAddLink} />
      </section>

      {children}

      <AddNameForm label="shelf" onAdd={onAddShelf} />
    </div>
  )
}

function AddLinkForm({ onAdd }: { onAdd: (url: string, label: string) => void }) {
  const [url, setUrl] = useState('')
  const [label, setLabel] = useState('')
  const [error, setError] = useState<string | null>(null)

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    if (!isWebUrl(url.trim())) {
      setError('Paste a web address starting with https://')
      return
    }
    onAdd(url, label)
    setUrl('')
    setLabel('')
    setError(null)
  }

  return (
    <form className="add-link-form" onSubmit={handleSubmit} noValidate>
      <input
        aria-label="Link address"
        placeholder="Paste a link (Instagram, ArtStation, website…)"
        value={url}
        onChange={(event) => setUrl(event.target.value)}
        aria-invalid={error !== null}
      />
      <input
        aria-label="Link name (optional)"
        placeholder="Name (optional)"
        value={label}
        onChange={(event) => setLabel(event.target.value)}
      />
      <button type="submit" className="primary-button" disabled={url.trim() === ''}>
        Add link
      </button>
      {error && <span className="field-error">{error}</span>}
    </form>
  )
}
