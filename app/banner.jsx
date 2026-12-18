import { prepareImage } from './photos.js'
import React, { useEffect, useState } from 'react'
import {
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ChevronDown,
  Pause,
  Play,
  Edit3,
  ImagePlus,
  Tag,
  Trash2,
  Check,
  Moon,
  Sun
} from 'lucide-react'
import { defaultBanner } from './shared.js'

function source(slide, dark) {
  return dark ? slide.night : slide.day
}
const reduced = () => Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
export function HomeBanner({ config = defaultBanner, items, open, dark, blocked, children }) {
  const { slides, seconds } = config
  const n = slides.length
  const [current, setCurrent] = useState(0)
  const [paused, setPaused] = useState(reduced)
  const [reading, setReading] = useState(false)
  const [inactive, setInactive] = useState(document.hidden)
  const pos = current % n
  const active = slides[pos]
  const featured = items.find((x) => x.id === active.item)
  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)')
    function onMotion(e) {
      if (e.matches) setPaused(true)
    }
    function visibility() {
      setInactive(document.hidden)
    }
    mq?.addEventListener?.('change', onMotion)
    document.addEventListener('visibilitychange', visibility)
    return () => {
      mq?.removeEventListener?.('change', onMotion)
      document.removeEventListener('visibilitychange', visibility)
    }
  }, [])
  useEffect(() => {
    if (n <= 1 || paused || blocked || reading || inactive) return
    const timer = setInterval(() => setCurrent((v) => (v + 1) % n), seconds * 1000)
    return () => clearInterval(timer)
  }, [n, seconds, paused, blocked, reading, inactive])
  function jump(i) {
    setCurrent((i + n) % n)
    setPaused(true)
  }
  return (
    <section className="hero" aria-roledescription="carousel" aria-label="Featured costumes">
      <div className="bannerArt" aria-live={paused ? 'polite' : 'off'}>
        {slides.map((slide, i) => (
          <img
            key={slide.id}
            src={source(slide, dark)}
            alt={slide.alt}
            aria-hidden={i !== pos}
            className={'heroSlide' + (i === pos ? ' showing' : '')}
            fetchPriority={i === 0 ? 'high' : 'auto'}
          />
        ))}
      </div>
      <div className="petalDrift" aria-hidden="true">
        <i />
        <i />
        <i />
        <i />
        <i />
      </div>
      <div className="wrap heroInside">
        {children}
        <div className="slideBar">
          {featured && (
            <button
              className="featured"
              onMouseEnter={() => setReading(true)}
              onMouseLeave={() => setReading(false)}
              onFocus={() => setReading(true)}
              onBlur={() => setReading(false)}
              onClick={() => open(featured)}
            >
              <Tag />
              {featured.name}
              <span>·</span>
              {featured.series}
              <ChevronRight />
            </button>
          )}
          {n > 1 && (
            <div className="slideControls" role="group" aria-label="Slideshow controls">
              <button aria-label="Previous slide" onClick={() => jump(pos - 1)}>
                <ChevronLeft />
              </button>
              {n <= 5 ? (
                slides.map((s, i) => (
                  <button
                    key={s.id}
                    aria-label={'Show slide ' + (i + 1)}
                    aria-current={i === pos}
                    className="slideDot"
                    onClick={() => jump(i)}
                  >
                    <i />
                  </button>
                ))
              ) : (
                <span>
                  {pos + 1} / {n}
                </span>
              )}
              <button aria-label="Next slide" onClick={() => jump(pos + 1)}>
                <ChevronRight />
              </button>
              <button
                className="play"
                aria-label={paused ? 'Play slideshow' : 'Pause slideshow'}
                title={paused ? 'Play slideshow' : 'Pause slideshow'}
                onClick={() => setPaused((v) => !v)}
              >
                {paused ? <Play fill="currentColor" /> : <Pause fill="currentColor" />}
              </button>
            </div>
          )}
        </div>
      </div>
    </section>
  )
}

export function BannerOverview({ config = defaultBanner, dark, manage }) {
  const { slides, seconds } = config
  return (
    <div className="bannerOverview panel">
      <div className="pair">
        <div>
          <h3>Homepage banner</h3>
          <p>
            {slides.length}{' '}
            {slides.length === 1
              ? 'photo'
              : 'photos · ' + seconds + (seconds === 1 ? ' second' : ' seconds') + ' per slide'}
          </p>
        </div>
        <button className="outline" onClick={manage}>
          <Edit3 />
          Edit slideshow
        </button>
      </div>
      <div className="bannerGallery">
        {slides.map((s) => (
          <img key={s.id} alt={s.alt} src={source(s, dark)} />
        ))}
      </div>
    </div>
  )
}

export function BannerEditor({ config = defaultBanner, dark, act, busy, error, issue, items }) {
  const { slides, seconds } = config
  const [draft, setDraft] = useState(null)
  const [confirm, setConfirm] = useState(null)
  const [processing, setProcessing] = useState(false)
  const [night, setNight] = useState(dark)
  const [notice, setNotice] = useState('')
  function edit(s) {
    setDraft(
      s
        ? {
            id: s.id,
            alt: s.alt,
            item: items.some((x) => x.id === s.item) ? s.item : '',
            day: s.day,
            night: s.night
          }
        : { alt: '', item: '' }
    )
    issue('')
    setNotice('')
    setConfirm(null)
  }
  async function save(params) {
    const result = await act({ type: 'banner', ...params })
    if (result) {
      setDraft(null)
      setConfirm(null)
      setNotice('Slideshow updated.')
    }
  }
  async function upload(e) {
    const file = e.target.files[0]
    if (!file) return
    e.target.value = ''
    setProcessing(true)
    issue('')
    try {
      const image = await prepareImage(file)
      setDraft((d) => ({ ...d, alt: d.alt || file.name.replace(/\.[^.]*$/, '').slice(0, 120), image }))
    } catch (err) {
      issue(err.message)
    } finally {
      setProcessing(false)
    }
  }
  if (draft) {
    const preview = draft.image || source(draft, night)
    return (
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault()
          save({
            op: draft.id ? 'edit' : 'add',
            id: draft.id,
            item: draft.item,
            alt: draft.alt,
            image: draft.image
          })
        }}
      >
        <div className="pair bannerHeading">
          <label className="outline chooseArt">
            <ImagePlus />
            {preview ? 'Replace picture' : 'Choose picture'}
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              disabled={busy || processing}
              onChange={upload}
            />
          </label>
          <button type="button" className="link" onClick={() => setNight((n) => !n)}>
            {night ? <Sun /> : <Moon />}Preview {night ? 'light' : 'dark'} mode
          </button>
        </div>
        {preview && (
          <div className="bannerPreview" data-theme={night ? 'dark' : 'light'}>
            <img src={preview} alt={draft.alt} />
            <div>
              Cosplay in
              <br />
              <em>full bloom.</em>
            </div>
          </div>
        )}
        <p>
          For best results, use a wide photo with the subject on the right. Both themes apply the fade
          automatically.
        </p>
        <label>
          Photo description
          <input
            required
            maxLength={120}
            value={draft.alt}
            onChange={(e) => setDraft({ ...draft, alt: e.target.value })}
          />
        </label>
        <label>
          Featured costume
          <select value={draft.item} onChange={(e) => setDraft({ ...draft, item: e.target.value })}>
            <option value="">No link</option>
            {items.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name} · {x.ownerName}
              </option>
            ))}
          </select>
        </label>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <div className="pair">
          <button
            type="button"
            disabled={busy || processing}
            onClick={() => {
              issue('')
              setDraft(null)
            }}
          >
            Cancel
          </button>
          <button className="primary" disabled={busy || processing || !preview || !draft.alt.trim()}>
            {processing ? 'Preparing…' : draft.id ? 'Save changes' : 'Add slide'}
          </button>
        </div>
      </form>
    )
  }
  return (
    <div className="stack">
      <div className="pair bannerHeading">
        <label className="timing">
          Time per slide
          <select
            value={seconds}
            disabled={busy}
            onChange={(e) => save({ op: 'interval', seconds: Number(e.target.value) })}
          >
            {[1, 2, 3, 4, 5, 6, 8, 10, 15, 20, 30, 60].map((s) => (
              <option key={s} value={s}>
                {s} {s === 1 ? 'second' : 'seconds'}
              </option>
            ))}
          </select>
        </label>
        <button className="primary" disabled={busy} onClick={() => edit()}>
          <ImagePlus />
          Add picture
        </button>
      </div>
      <small>
        Changes are published immediately. Your pictures get the same color fade as the originals.
      </small>
      {error ? (
        <p role="alert" className="error">
          {error}
        </p>
      ) : (
        notice && (
          <small role="status" className="success">
            <Check />
            {notice}
          </small>
        )
      )}
      {slides.map((s, i) => (
        <div key={s.id} className="slideRow">
          <img alt="" src={source(s, dark)} />
          <div className="grow">
            <b>{s.alt}</b>
            <small>{items.find((x) => x.id === s.item)?.name || 'No costume link'}</small>
          </div>
          {confirm === s.id ? (
            <div className="flex">
              <button disabled={busy} onClick={() => setConfirm(null)}>
                Cancel
              </button>
              <button
                className="outline"
                disabled={busy}
                onClick={() => save({ op: 'remove', id: s.id })}
              >
                Remove slide
              </button>
            </div>
          ) : (
            <div className="flex">
              <button
                className="round"
                title="Move up"
                aria-label={'Move slide ' + (i + 1) + ' up'}
                disabled={busy || i === 0}
                onClick={() => save({ op: 'move', direction: -1, id: s.id })}
              >
                <ChevronUp />
              </button>
              <button
                className="round"
                title="Move down"
                aria-label={'Move slide ' + (i + 1) + ' down'}
                disabled={busy || i === slides.length - 1}
                onClick={() => save({ op: 'move', direction: 1, id: s.id })}
              >
                <ChevronDown />
              </button>
              <button
                className="round"
                title="Edit picture"
                aria-label={'Edit slide ' + (i + 1)}
                disabled={busy}
                onClick={() => edit(s)}
              >
                <Edit3 />
              </button>
              <button
                className="round"
                title="Remove picture"
                aria-label={'Remove slide ' + (i + 1)}
                disabled={busy || slides.length === 1}
                onClick={() => setConfirm(s.id)}
              >
                <Trash2 />
              </button>
            </div>
          )}
        </div>
      ))}
      {confirm === 'reset' ? (
        <div className="stack">
          <p>Remove all custom pictures and restore the three original slides at one second each?</p>
          <div className="pair">
            <button onClick={() => setConfirm(null)}>Cancel</button>
            <button className="outline" disabled={busy} onClick={() => save({ op: 'restore' })}>
              Restore originals
            </button>
          </div>
        </div>
      ) : (
        <button className="link" onClick={() => setConfirm('reset')}>
          Restore original slideshow
        </button>
      )}
    </div>
  )
}
