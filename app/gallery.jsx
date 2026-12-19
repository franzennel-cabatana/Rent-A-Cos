import React, { useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, ImagePlus, X } from 'lucide-react'
import { prepareImage } from './photos.js'

export function CostumeGallery({ costume }) {
  const photos = costume.photos || [costume.photo]
  const [index, setIndex] = useState(0)
  const touch = useRef(null)
  const active = index % photos.length
  const detail = photos[active] === '/images/cosplay/nick-3.webp'
  const move = (offset) => setIndex((active + offset + photos.length) % photos.length)
  return (
    <section
      className="costumeGallery"
      aria-label={costume.name + ' photos'}
      onKeyDown={(e) => {
        if (['ArrowLeft', 'ArrowRight'].includes(e.key)) {
          e.preventDefault()
          move(e.key === 'ArrowLeft' ? -1 : 1)
        }
      }}
    >
      <div
        className="galleryStage"
        onTouchStart={(e) => (touch.current = e.touches.length === 1 ? e.touches[0] : null)}
        onTouchEnd={(e) => {
          if (!touch.current) return
          const dx = e.changedTouches[0].clientX - touch.current.clientX
          const dy = e.changedTouches[0].clientY - touch.current.clientY
          if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy)) move(dx > 0 ? -1 : 1)
          touch.current = null
        }}
      >
        <img className="galleryBackdrop" alt="" src={photos[active]} />
        <img
          className="portrait"
          src={photos[active]}
          alt={detail ? 'Nick Wilde costume detail' : costume.name + ' costume, photo ' + (active + 1)}
        />
        {photos.length > 1 && (
          <>
            <button
              className="round previousPhoto"
              type="button"
              aria-label="Previous costume photo"
              onClick={() => move(-1)}
            >
              <ChevronLeft />
            </button>
            <button
              className="round nextPhoto"
              type="button"
              aria-label="Next costume photo"
              onClick={() => move(1)}
            >
              <ChevronRight />
            </button>
            <span className="photoNumber" aria-live="polite">
              {detail && 'Detail · '}
              {active + 1} / {photos.length}
            </span>
          </>
        )}
      </div>
      {photos.length > 1 && (
        <div className="galleryRail">
          {photos.map((src, i) => (
            <button
              key={src}
              type="button"
              aria-label={'Show costume photo ' + (i + 1)}
              aria-pressed={i === active}
              onClick={() => setIndex(i)}
            >
              <img src={src} alt="" />
            </button>
          ))}
        </div>
      )}
    </section>
  )
}

export function OwnerPhotos({ photos, onChange, processing, setProcessing, disabled }) {
  const input = useRef(null)
  const [message, error] = useState('')
  const n = photos.length
  function change(next) {
    error('')
    onChange(next)
  }
  async function pick(event) {
    const files = Array.from(event.target.files)
    event.target.value = ''
    if (!files.length) return
    if (n + files.length > 5)
      return error('You can add up to ' + (5 - n) + ' more ' + (5 - n === 1 ? 'photo.' : 'photos.'))
    setProcessing(true)
    error('')
    try {
      const next = [...photos]
      for (const file of files) {
        const src = await prepareImage(file, 'costume')
        if (next.includes(src))
          throw Error('That photo is already selected. Choose different pictures.')
        next.push(src)
      }
      change(next)
    } catch (err) {
      error(err.message)
    } finally {
      setProcessing(false)
    }
  }
  return (
    <section className="ownerPhotos" aria-label="Costume photos">
      <div className="pair">
        <b>Costume photos</b>
        <span className={'photoCounter ' + (n >= 3 ? 'ready' : '')} aria-live="polite">
          {n} / 5
        </span>
      </div>
      <small>
        Add 3–5 different photos. Try a front view, a back view and a close-up. Tap a photo to make it
        the cover.
      </small>
      {n > 0 && (
        <div className="photoChoices">
          {photos.map((src, i) => (
            <div className="ownerPhoto" key={i}>
              <button
                aria-label={i === 0 ? 'Cover photo' : 'Make photo ' + (i + 1) + ' the cover'}
                type="button"
                aria-pressed={i === 0}
                disabled={disabled || processing}
                onClick={() => change((current) => [src, ...current.filter((photo) => photo !== src)])}
              >
                <img alt="" src={src} />
                {!i && <span>Cover</span>}
              </button>
              <button
                aria-label={'Remove photo ' + (i + 1)}
                type="button"
                className="round"
                disabled={disabled || processing}
                onClick={() => change((current) => current.filter((photo) => photo !== src))}
              >
                <X />
              </button>
            </div>
          ))}
        </div>
      )}
      <input
        ref={input}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        hidden
        multiple
        aria-label="Upload costume photos"
        onChange={pick}
      />
      {n < 5 && (
        <button
          className="outline"
          type="button"
          onClick={() => input.current.click()}
          disabled={disabled || processing}
        >
          <ImagePlus />
          {processing ? 'Preparing photos…' : 'Add photos'}
        </button>
      )}
      {message && (
        <small className="error" role="alert">
          {message}
        </small>
      )}
    </section>
  )
}
