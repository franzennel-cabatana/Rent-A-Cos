import React, { useState, useEffect } from 'react'
import { MapPin, CalendarPlus, Camera, Check, ChevronLeft, ChevronRight, Star } from 'lucide-react'
import { php, paid, rentalTotal, day, phDate, duration, plusDay } from './shared.js'
import { prepareImage } from './photos.js'

export function PickupMap({ location, apiKey }) {
  const [show, toggle] = useState(false)
  const q = encodeURIComponent(location)
  return (
    <div className="mapBlock">
      <div className="flex">
        <a
          className="link"
          href={'https://www.google.com/maps/dir/?api=1&destination=' + q}
          target="_blank"
          rel="noreferrer"
        >
          <MapPin />
          Directions to pickup
        </a>
        {apiKey && (
          <button type="button" className="link" onClick={() => toggle(!show)}>
            {show ? 'Hide map' : 'Show map'}
          </button>
        )}
      </div>
      {apiKey && show && (
        <iframe
          title="Pickup map"
          referrerPolicy="strict-origin-when-cross-origin"
          loading="lazy"
          allowFullScreen
          src={
            'https://www.google.com/maps/embed/v1/place?key=' + encodeURIComponent(apiKey) + '&q=' + q
          }
        />
      )}
    </div>
  )
}

export function SyncPanel({ shop, act, busy, error }) {
  const sync = shop.calendarState
  if (!shop.canSync && !shop.emailOTP) return null
  return (
    <div className="panel syncPanel">
      {shop.canSync && (
        <div className="pair">
          <div>
            <h3>Google Calendar</h3>
            <p>
              {sync?.connected
                ? sync.retry
                  ? 'Sync interrupted. Retrying in five minutes.'
                  : sync.last
                    ? 'Last synced ' + new Date(sync.last).toLocaleString()
                    : 'Connected. New paid rentals sync automatically.'
                : 'Add upcoming pickups and returns to your primary calendar automatically.'}
            </p>
          </div>
          <button
            type="button"
            className="outline"
            disabled={busy}
            onClick={() =>
              act(
                { type: sync?.connected ? 'calendar-disconnect' : 'calendar-connect' },
                sync?.connected ? 'Sync stopped. Existing events are unchanged.' : ''
              )
            }
          >
            <CalendarPlus />
            {sync?.connected ? 'Disconnect' : 'Connect calendar'}
          </button>
        </div>
      )}
      {shop.emailOTP && !shop.profile?.email?.endsWith('@lotus.test') && (
        <label className="check">
          <input
            type="checkbox"
            disabled={busy}
            checked={!shop.profile?.mailOff}
            onChange={(e) =>
              act({ type: 'mail-reminders', enabled: e.target.checked }, 'Reminder preference saved')
            }
          />{' '}
          Email me pickup and return reminders
        </label>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </div>
  )
}

export function PrivatePhoto({ src, role, label }) {
  const [url, set] = useState('')
  useEffect(() => {
    let live = true,
      link
    async function get() {
      try {
        const res = await fetch(src + '?role=' + role, {
          headers: { 'X-Rent-A-Cos-Auth': sessionStorage.getItem('lotusMFA' + role) || '' },
          cache: 'no-store'
        })
        if (!res.ok) throw Error()
        const blob = await res.blob()
        if (live) {
          link = URL.createObjectURL(blob)
          set(link)
        }
      } catch {
        if (live) set('failed')
      }
    }
    get()
    return () => {
      live = false
      if (link) URL.revokeObjectURL(link)
    }
  }, [src, role])
  return url && url !== 'failed' ? (
    <a className="conditionThumb" href={url} target="_blank" rel="noreferrer">
      <img alt={label} src={url} />
      <span>{label}</span>
    </a>
  ) : (
    <small>{url ? 'Photo unavailable' : 'Loading photo…'}</small>
  )
}
export function CheckIn({ r, role, shop, busy, act }) {
  const [error, fail] = useState(''),
    [loading, wait] = useState(false),
    [confirm, check] = useState(false)
  if (!paid(r)) return null
  const photos = r.evidence || []
  async function file(e, when) {
    const file = e.target.files[0]
    e.target.value = ''
    if (!file) return
    wait(true)
    fail('')
    try {
      const image = await prepareImage(file, 'costume')
      await act({ type: 'conditionPhoto', when, image, id: r.id }, 'Condition photo saved')
    } catch (e) {
      fail(e.message)
    } finally {
      wait(false)
    }
  }
  const owner = role === 'Owner'
  return (
    <>
      <details className="inspection" open={!!photos.length || undefined}>
        <summary>
          <Camera /> Condition photos · {photos.length}
        </summary>
        <small>
          Visible to both participants and administrators. Photograph the costume only. Keep faces, IDs
          and other personal details out of the frame.
        </small>
        <div className="two">
          {['before', 'after'].map((when) => {
            const before = when === 'before',
              group = photos.filter((p) => p.when === when)
            const allowed =
              role !== 'Admin' &&
              !r.completedAt &&
              (before ? r.status !== 'Returned' : r.status !== 'Paid') &&
              !group.some((p) => p.author === shop.profile.id)
            return (
              <div className="inspectionSide" key={when}>
                <b>{before ? 'Before rental' : 'After rental'}</b>
                {group.map((p) => (
                  <PrivatePhoto
                    key={p.src}
                    src={p.src}
                    role={role}
                    label={p.role + ' · ' + new Date(p.at).toLocaleDateString()}
                  />
                ))}
                {allowed ? (
                  <label className="outline attachPhoto">
                    Add photo
                    <input
                      type="file"
                      disabled={busy || loading}
                      accept="image/jpeg,image/png,image/webp"
                      onChange={(e) => file(e, when)}
                    />
                  </label>
                ) : (
                  !group.length && <small>No photo</small>
                )}
              </div>
            )
          })}
        </div>
        {error && <p className="error">{error}</p>}
      </details>
      {r.status === 'Returned' && !r.completedAt && owner && (
        <div className="settlement">
          {r.disputed ? (
            <p>Settlement is paused until an administrator resolves the dispute.</p>
          ) : (
            <>
              <label className="check">
                <input type="checkbox" checked={confirm} onChange={(e) => check(e.target.checked)} />I
                checked every piece and settled any outstanding fees or refund.
              </label>
              <button
                disabled={!confirm || busy}
                className="primary"
                onClick={() =>
                  act({ type: 'complete', id: r.id, confirmed: confirm }, 'Rental completed')
                }
              >
                Complete rental
              </button>
            </>
          )}
        </div>
      )}
    </>
  )
}

const names = {
  Pending: 'Request submitted',
  Approved: 'Owner approved',
  Paid: 'Payment confirmed',
  'Picked up': 'Picked up',
  Returned: 'Returned',
  Completed: 'Completed'
}
export function Progress({ r, role }) {
  const status = r.completedAt ? 'Completed' : r.status
  const i = Object.keys(names).indexOf(status)
  const owner = role === 'Owner'
  const next = {
    Pending: owner
      ? 'Review this request and approve or decline.'
      : 'Waiting for the owner to review your request.',
    Approved: owner ? 'Waiting for payment.' : 'Pay to confirm your reservation.',
    Paid: owner ? 'Check the costume before handoff.' : 'Meet the owner at the pickup location.',
    'Picked up': owner
      ? 'Inspect the set when it comes back.'
      : 'Return all pieces by 5 PM Manila time.',
    Returned: r.disputed
      ? 'An administrator is reviewing this rental.'
      : owner
        ? 'Settle the balance, then mark the rental complete.'
        : 'Confirm any refund with the owner.',
    Completed: 'The rental is complete. You can now leave a review.'
  }
  if (i < 0)
    return (
      <small>
        {status} · {new Date(r.history?.at(-1)?.at || r.created).toLocaleString()}
      </small>
    )
  return (
    <div className="progressBox">
      <ol aria-label="Rental progress">
        {Object.entries(names).map(([key, label], j) => {
          const at =
            r.history?.find((x) => x.status === key)?.at ||
            {
              Pending: r.created,
              Approved: r.approvedAt,
              Paid: r.paidAt,
              'Picked up': r.pickedUpAt,
              Returned: r.returnedAt,
              Completed: r.completedAt
            }[key]
          return (
            <li className={j <= i ? 'done' : ''} aria-current={i === j ? 'step' : undefined} key={key}>
              <span>{j <= i ? <Check /> : j + 1}</span>
              <b>{label}</b>
              {at && (
                <time>
                  {new Date(at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}
                </time>
              )}
            </li>
          )
        })}
      </ol>
      {role !== 'Admin' && <p>{next[status]}</p>}
      {status === 'Approved' && r.approvedAt && !r.hasCheckout && (
        <small>Payment due by {new Date(r.approvedAt + 86400000).toLocaleString()}.</small>
      )}
    </div>
  )
}

export function HistoryPanel({ shop, role, show, go }) {
  const [tab, select] = useState('')
  const payments = shop.rentals.filter(paid).sort((a, b) => b.paidAt - a.paidAt)
  const upcoming = payments
    .filter((r) => r.status === 'Paid' && r.from >= phDate())
    .sort((a, b) => a.from.localeCompare(b.from))
  const reviews = shop.reviews.filter((v) => shop.rentals.some((r) => r.id === v.rental))
  const isAdmin = role === 'Admin'
  const views = isAdmin ? ['Transactions'] : ['Upcoming', 'Payment history', 'Reviews', 'My reports']
  const rows =
    tab === 'Upcoming'
      ? upcoming
      : tab === 'Reviews'
        ? reviews
        : tab === 'My reports'
          ? shop.reports
          : payments
  return (
    <section className="ledger">
      <div className="flex">
        {views.map((v) => (
          <button
            key={v}
            className={'chip ' + (v === tab ? 'on' : '')}
            aria-pressed={tab === v}
            onClick={() => select(v === tab ? '' : v)}
          >
            {v}
          </button>
        ))}
        {role === 'Renter' && (
          <button className="chip" onClick={() => go('Favorites')}>
            Favorites · {shop.favorites.length}
          </button>
        )}
      </div>
      {tab && (
        <div className="panel historyList">
          <h3>{tab}</h3>
          {!rows.length && <p>Nothing to show yet.</p>}
          {rows.map((e) => {
            if (tab === 'My reports')
              return (
                <div key={e.id}>
                  <b>
                    {e.kind} · {e.status}
                  </b>
                  <p>{e.reason}</p>
                  {e.resolution && <p>{e.resolution}</p>}
                </div>
              )
            const review = tab === 'Reviews',
              r = review ? shop.rentals.find((r) => r.id === e.rental) : e
            return (
              <button
                className="historyRow"
                key={e.id}
                onClick={() => show({ type: 'summary', id: r.id })}
              >
                <img alt="" src={r.photo} />
                <span>
                  <b>{r.name}</b>
                  <small>
                    {review
                      ? e.authorName + ' · ' + e.rating + ' stars'
                      : tab === 'Upcoming'
                        ? day(r.from, true) + ' · ' + r.location
                        : new Date(r.paidAt).toLocaleDateString() +
                          ' · ' +
                          r.mode +
                          ' · ' +
                          r.method +
                          ' · ' +
                          r.reference}
                  </small>
                  {review && <p>{e.body}</p>}
                </span>
                {review ? <Star /> : <b>{php(rentalTotal(r))}</b>}
              </button>
            )
          })}
        </div>
      )}
    </section>
  )
}

export function Availability({ item, holds }) {
  const today = phDate()
  const [offset, step] = useState(0)
  const month = (n) =>
    new Date(Date.UTC(Number(today.slice(0, 4)), Number(today.slice(5, 7)) - 1 + n, 1))
      .toISOString()
      .slice(0, 10)
  const start = month(offset)
  const bookings = holds.filter((h) => h.item === item.id)
  return (
    <details className="availableMonth">
      <summary>Availability calendar</summary>
      <div className="pair">
        <button
          type="button"
          className="round"
          aria-label="Previous month"
          disabled={!offset}
          onClick={() => step(offset - 1)}
        >
          <ChevronLeft />
        </button>
        <b>
          {new Date(start).toLocaleDateString('en-US', {
            month: 'long',
            year: 'numeric',
            timeZone: 'UTC'
          })}
        </b>
        <button
          type="button"
          className="round"
          aria-label="Next month"
          onClick={() => step(offset + 1)}
        >
          <ChevronRight />
        </button>
      </div>
      <div className="dateTiles">
        {'SMTWTFS'.split('').map((t, i) => (
          <small key={i}>{t}</small>
        ))}
        {Array.from({ length: new Date(start).getUTCDay() }, (_, i) => (
          <i key={'gap' + i} />
        ))}
        {Array.from({ length: duration(start, month(offset + 1)) }, (_, i) => {
          const date = plusDay(start, i)
          const hold = bookings.find((h) => date >= h.from && date <= h.to)
          const status =
            date < today
              ? 'Past'
              : hold
                ? date > hold.end
                  ? 'Cleaning'
                  : 'Reserved'
                : item.status !== 'Open to Rent'
                  ? 'Unavailable'
                  : 'Open'
          return (
            <span
              key={date}
              data-state={status}
              title={day(date) + ' · ' + status}
              aria-label={day(date) + ' ' + status}
            >
              {i + 1}
            </span>
          )
        })}
      </div>
      <div className="legend">
        <span>Open</span>
        <span>Reserved or unavailable</span>
        <span>Cleaning</span>
      </div>
    </details>
  )
}
