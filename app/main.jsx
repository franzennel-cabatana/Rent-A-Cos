import {
  CheckIn,
  PickupMap,
  Availability,
  SyncPanel,
  PrivatePhoto,
  HistoryPanel,
  Progress
} from './market.jsx'
import { CostumeGallery, OwnerPhotos } from './gallery.jsx'
import { prepareImage } from './photos.js'
import QRCode from 'qrcode'
import React, { useState, useEffect, useRef, createContext, useContext } from 'react'
import { createRoot } from 'react-dom/client'
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Check,
  CheckCircle2,
  Bell,
  Sun,
  Moon,
  Heart,
  Search,
  CalendarDays,
  CalendarPlus,
  SlidersHorizontal,
  X,
  Shirt,
  Gamepad2,
  Clapperboard,
  Sparkles,
  Music2,
  Drama,
  LayoutGrid,
  ShoppingBag,
  Compass,
  UserRound,
  Store,
  ShieldCheck,
  Info,
  Plus,
  Edit3,
  Trash2,
  MapPin,
  CreditCard,
  Wallet,
  Landmark,
  LockKeyhole,
  Download,
  RefreshCw,
  PackageOpen,
  Inbox,
  Globe2,
  Users,
  ArrowDownWideNarrow,
  Star,
  MessageCircle,
  Flag
} from 'lucide-react'
import {
  categories,
  photoCountOK,
  commonSizes,
  distinctSizes,
  catalogSizes,
  methods,
  phDate,
  plusDay,
  duration,
  day,
  range,
  cost,
  rentalTotal,
  php,
  paid,
  booked,
  overlaps,
  eventsOf,
  currencies,
  stock
} from './shared'
import { ics, google } from './calendar'
import './style.css'
import { HomeBanner, BannerEditor, BannerOverview } from './banner.jsx'

const Ctx = createContext(null),
  useShop = () => useContext(Ctx)
const menus = {
  Renter: ['Explore', 'My Rentals', 'Calendar', 'Favorites'],
  Owner: ['Explore', 'My Store', 'Requests', 'Calendar'],
  Admin: ['Overview', 'Listings', 'Rentals', 'Members', 'Reports']
}
const icons = [UserRound, Store, ShieldCheck]
const initials = { Renter: 'MR', Owner: 'SA', Admin: 'AD' }
const months = (ym, n) =>
  new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5, 7) - 1 + n, 1)).toISOString().slice(0, 7)
const monthName = (m) =>
  new Date(m + '-01T08:00Z').toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC'
  })
const positions = ['Renter', 'Owner', 'Admin']
const empty = {
  items: stock,
  holds: [],
  reviews: [],
  reports: [],
  audit: [],
  notes: [],
  favorites: [],
  rentals: [],
  people: [],
  roles: positions.slice(0, 2),
  counts: {},
  mode: 'Demo'
}
const initialRole = location.search.includes('admin=1')
  ? 'Admin'
  : location.search.includes('paid=')
    ? 'Renter'
    : sessionStorage.getItem('lotusRole') === 'Owner'
      ? 'Owner'
      : 'Renter'
const sortOptions = ['Recommended', 'Lowest price', 'Highest price', 'Name A–Z']
const blankFilter = { sizes: [], min: '', max: '' }
const categoriesAll = ['All', ...categories]
const iconCategory = [LayoutGrid, Drama, Gamepad2, Clapperboard, Sparkles, Music2]
const tabIcons = {
  Explore: Compass,
  'My Rentals': ShoppingBag,
  Calendar: CalendarDays,
  Favorites: Heart,
  Requests: Inbox,
  'My Store': Shirt,
  Overview: LayoutGrid,
  Listings: Shirt,
  Rentals: ShoppingBag,
  Members: Users,
  Reports: Flag
}
function Brand() {
  return (
    <span className="brand">
      <img src="/images/rent-a-cos.webp" alt="Rent-A-Cos" width="420" height="420" />
    </span>
  )
}
function Empty({ icon: Icon = PackageOpen, title, children, action, label }) {
  return (
    <div className="empty">
      <Icon size={35} />
      <h3>{title}</h3>
      <p>{children}</p>
      {action && (
        <button className="primary" onClick={action}>
          {label}
        </button>
      )}
    </div>
  )
}
function Modal({ title, children, wide = false, photo = false }) {
  const { close } = useShop(),
    el = useRef()
  useEffect(() => {
    const d = el.current
    d.showModal()
    document.body.style.overflow = 'hidden'
    return () => {
      d.close()
      document.body.style.overflow = ''
    }
  }, [])
  return (
    <dialog
      ref={el}
      aria-label={title}
      className={(wide ? 'wide ' : '') + (photo ? 'photoModal' : '')}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onClick={(e) => {
        if (e.target === el.current) close()
      }}
    >
      <div className="modalBody">
        <button className="close round" onClick={close} aria-label="Close">
          <X size={20} />
        </button>
        {!photo && <h2>{title}</h2>}
        {children}
      </div>
    </dialog>
  )
}
function ErrorLine() {
  const { error } = useShop()
  return error ? (
    <p className="error" role="alert">
      {error}
    </p>
  ) : null
}
function Status({ r }) {
  return (
    <span className={'status s' + r.status.split(' ')[0]}>
      {r.completedAt ? 'Completed' : r.status === 'Approved' ? 'Awaiting payment' : r.status}
    </span>
  )
}
function Avatar({ role }) {
  return <span className="avatar">{initials[role]}</span>
}
function ThemeSwitch() {
  const { dark, setDark } = useShop()
  useEffect(() => {
    const theme = dark ? 'dark' : 'light'
    document.documentElement.dataset.theme = theme
    document.querySelector('meta[name="theme-color"]').content = dark ? '#112933' : '#fffefb'
  }, [dark])
  function toggleTheme() {
    const next = !dark
    setDark(next)
    try {
      localStorage.setItem('rent-a-cos-theme', next ? 'dark' : 'light')
    } catch {
      // The switch also works when the browser blocks persistence.
    }
  }
  return (
    <button
      type="button"
      className="themeSwitch"
      role="switch"
      aria-label="Dark mode"
      aria-checked={dark}
      title={dark ? 'Switch to light mode' : 'Switch to dark mode'}
      onClick={toggleTheme}
    >
      <Sun aria-hidden="true" />
      <Moon aria-hidden="true" />
    </button>
  )
}
function Header() {
  const { role, shop, page, go, switchTo, act, show, loaded, login, logout } = useShop()
  const [menu, set] = useState(''),
    head = useRef()
  useEffect(() => {
    function handle(e) {
      if (!head.current?.contains(e.target) || e.key === 'Escape') set('')
    }
    document.addEventListener('pointerdown', handle)
    document.addEventListener('keydown', handle)
    return () => {
      document.removeEventListener('pointerdown', handle)
      document.removeEventListener('keydown', handle)
    }
  }, [])
  const change = (k) => {
    set('')
    if (k !== 'Explore' && !shop.authenticated) return login(role === 'Admin' ? 'login' : 'welcome')
    go(k)
  }
  const toggle = (t) => {
    set(menu === t ? '' : t)
    if (t === 'notes' && shop.counts[role]) act({ type: 'read' })
  }
  return (
    <header>
      <div className="wrap bar">
        <button className="logo" aria-label="Rent-A-Cos home" onClick={() => change(menus[role][0])}>
          <Brand />
        </button>
        <nav>
          {menus[role].map((k) => {
            const Icon = tabIcons[k]
            return (
              <button className={page === k ? 'selected' : ''} key={k} onClick={() => change(k)}>
                <Icon size={18} />
                {k}
              </button>
            )
          })}
        </nav>
        <div className="actions" ref={head}>
          <ThemeSwitch />
          {!shop.authenticated ? (
            <div className="guest">
              <button onClick={() => login('login')}>Log in</button>
              {role !== 'Admin' && (
                <button className="primary" onClick={() => login('signup')}>
                  Sign up
                </button>
              )}
            </div>
          ) : (
            <>
              <button
                className="bell round"
                onClick={() => toggle('notes')}
                aria-label="Notifications"
                aria-expanded={menu === 'notes'}
              >
                <Bell size={22} />
                {shop.counts[role] > 0 && <b />}
              </button>
              <span className="vline" />
              <button
                className="profile"
                aria-label={'Switch role, ' + role}
                aria-expanded={menu === 'role'}
                onClick={() => toggle('role')}
              >
                <Avatar role={role} />
                {role}
                <ChevronDown size={16} />
              </button>
            </>
          )}
          {menu === 'role' && (
            <div className="popover roles">
              <strong>{shop.name || 'Rent-A-Cos'}</strong>
              {role !== 'Admin' && (
                <button
                  onClick={() => {
                    set('')
                    show({ type: 'profile' })
                  }}
                >
                  <UserRound />
                  My profile
                </button>
              )}
              <span className="meta">Account type</span>
              {shop.roles.map((k) => {
                const Icon = icons[positions.indexOf(k)]
                return (
                  <button
                    key={k}
                    onClick={() => {
                      set('')
                      switchTo(k)
                    }}
                  >
                    <Icon />
                    {k === 'Admin' ? 'Admin / Dev' : k}
                    {shop.counts[k] > 0 && <span className="badge">{shop.counts[k]}</span>}
                    {role === k && <Check className="end" />}
                  </button>
                )
              })}
              <hr />
              <button
                onClick={() => {
                  set('')
                  show({ type: 'guide' })
                }}
              >
                <Info />
                How it works
              </button>
              {role === 'Renter' && (
                <button
                  onClick={() => {
                    set('')
                    show({ type: 'currency' })
                  }}
                >
                  <Globe2 />
                  Display currency
                </button>
              )}
              <button
                onClick={() => {
                  set('')
                  logout()
                }}
              >
                <LockKeyhole />
                Log out
              </button>
            </div>
          )}
          {menu === 'notes' && (
            <div className="popover notes">
              <h3>Notifications</h3>
              {shop.notes.length ? (
                shop.notes.map((n) => (
                  <button
                    className="notice"
                    key={n.id}
                    onClick={() => {
                      change(
                        role === 'Renter'
                          ? 'My Rentals'
                          : role === 'Owner'
                            ? 'Requests'
                            : n.message.toLowerCase().includes('report')
                              ? 'Reports'
                              : 'Members'
                      )
                      if (shop.rentals.some((x) => x.id === n.booking))
                        show({ type: 'summary', id: n.booking })
                    }}
                  >
                    {n.message}
                    <small>{new Date(n.at).toLocaleString()}</small>
                  </button>
                ))
              ) : (
                <p>{loaded ? 'You’re all caught up.' : 'Loading…'}</p>
              )}
            </div>
          )}
        </div>
      </div>
    </header>
  )
}

function App() {
  const [dark, setDark] = useState(() => document.documentElement.dataset.theme === 'dark')
  const [role, roleSet] = useState(initialRole),
    [page, pageSet] = useState(menus[initialRole][0]),
    [shop, update] = useState(empty),
    [modal, setModal] = useState(null),
    [busy, lock] = useState(false),
    [error, issue] = useState(''),
    [toast, say] = useState(''),
    [loaded, ready] = useState(false),
    [offline, disconnect] = useState(false)
  const [dates, dateSet] = useState({ from: '', to: '' }),
    [month, setMonth] = useState(phDate().slice(0, 7)),
    [currency, setCurrency] = useState(localStorage.getItem('lotusMoney') || 'PHP'),
    [rates, setRates] = useState(null),
    [refreshing, refreshSet] = useState(false),
    [rateFail, setRateFail] = useState(false)
  const timer = useRef(),
    seq = useRef(0),
    working = useRef(false),
    roleRef = useRef(role),
    first = useRef(true)
  function notify(t) {
    say(t)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => say(''), 3800)
  }
  function show(obj) {
    issue('')
    setModal(obj)
  }
  const close = () => {
    if (!working.current) show(null)
  }
  function go(k) {
    pageSet(k)
    show(null)
    window.scrollTo({ top: 0 })
  }
  function switchTo(k, keep = false) {
    if (working.current || roleRef.current === k) return
    roleRef.current = k
    roleSet(k)
    ready(false)
    sessionStorage.setItem('lotusRole', k)
    update(empty)
    if (keep) pageSet('Explore')
    else go(menus[k][0])
  }
  async function sync(body) {
    const id = ++seq.current
    const roleKey = 'lotusMFA' + roleRef.current
    const res = await fetch('/api/shop?role=' + roleRef.current, {
      method: body ? 'POST' : 'GET',
      headers: {
        'Content-Type': 'application/json',
        'X-Rent-A-Cos-Auth': sessionStorage.getItem(roleKey) || ''
      },
      body: body ? JSON.stringify(body) : undefined,
      cache: 'no-store'
    })
    if (!res.headers.get('Content-Type')?.includes('application/json'))
      throw Error('The account API is unavailable. Run the Node service with npm start.')
    const v = await res.json()
    if (!res.ok) {
      if (res.status === 401 && body) sync().catch(() => {})
      if (res.status === 409) sync().catch(() => {})
      throw Error(v.error || 'Please try again.')
    }
    if (id === seq.current) {
      if (v.access) sessionStorage.setItem(roleKey, v.access)
      if (!v.authenticated) sessionStorage.removeItem(roleKey)
      const { access, secret, demoCode, nonce, challenge, recoveryCodes, ...safe } = v
      update(safe)
      ready(true)
      disconnect(false)
    }
    return v
  }
  async function act(a, message, onDone) {
    if (working.current) return
    working.current = true
    lock(true)
    issue('')
    try {
      const v = await sync(a)
      if (v.redirect) {
        location.assign(v.redirect)
        return
      }
      if (onDone) onDone(v)
      if (v.notice || message) notify(v.notice || message)
      return v
    } catch (e) {
      issue(e.message)
      if (!modal) notify(e.message)
    } finally {
      working.current = false
      lock(false)
    }
  }
  async function refresh() {
    refreshSet(true)
    setRateFail(false)
    try {
      const v = await (await fetch('/api/rates')).json()
      if (!v.rates) throw Error()
      setRates(v)
    } catch {
      setRateFail(true)
      setRates(null)
    } finally {
      refreshSet(false)
    }
  }
  const money = (n) =>
    currency !== 'PHP' && rates?.rates[currency]
      ? new Intl.NumberFormat('en-US', {
          style: 'currency',
          currency,
          currencyDisplay: 'narrowSymbol'
        }).format(n * rates.rates[currency])
      : php(n)
  useEffect(() => {
    refresh()
  }, [])
  useEffect(() => {
    let live = true
    async function load() {
      if (!live || working.current) return
      try {
        const v = await sync()
        if (!live || !v) return
        if (first.current) {
          first.current = false
          const p = new URLSearchParams(location.search),
            id = p.get('paid') || p.get('cancel')
          if (p.has('state') && (p.has('code') || p.has('error'))) {
            history.replaceState({}, '', '/')
            if (!v.authenticated) return notify('Please log in again and reconnect your calendar.')
            go('Calendar')
            if (p.has('error')) return notify('Calendar connection cancelled.')
            act(
              { type: 'calendar-confirm', state: p.get('state'), code: p.get('code') },
              'Google Calendar connected'
            )
            return
          }
          if (id) {
            history.replaceState({}, '', '/')
            go('My Rentals')
            const r = v.rentals.find((x) => x.id === id)
            if (r) {
              show({ type: 'summary', id })
              if (p.has('paid') && r.hasCheckout) act({ type: 'verify', id }, 'Payment confirmed')
            }
          }
        }
      } catch {
        if (live) disconnect(true)
      }
    }
    load()
    const t = setInterval(() => {
      if (!document.hidden) load()
    }, 7000)
    window.addEventListener('focus', load)
    return () => {
      live = false
      clearInterval(t)
      window.removeEventListener('focus', load)
    }
  }, [role])
  const calendar = (r) => {
    setMonth(r.from.slice(0, 7))
    go('Calendar')
  }
  function login(stage = 'welcome', item = null, target = role) {
    show({ type: 'login', stage, item, target })
  }
  function logout() {
    act({ type: 'logout' }, 'Logged out', () => {
      for (const k of positions) sessionStorage.removeItem('lotusMFA' + k)
      if (role === 'Admin') {
        location.assign('/')
        return
      }
      if (role !== 'Renter') switchAfter('Renter')
      else go('Explore')
    })
  }
  function switchAfter(k) {
    setTimeout(() => switchTo(k), 0)
  }
  function verified(next) {
    if (!shop.authenticated) return login()
    if (role !== 'Admin' && shop.profile?.verification !== 'Verified') return show({ type: 'profile' })
    next()
  }
  const ctx = {
    dark,
    setDark,
    login,
    logout,
    verified,
    switchAfter,
    shop,
    role,
    page,
    go,
    show,
    close,
    act,
    notify,
    modal,
    busy,
    loaded,
    offline,
    error,
    issue,
    switchTo,
    dates,
    dateSet,
    calendar,
    month,
    setMonth,
    currency,
    setCurrency,
    rates,
    refresh,
    refreshing,
    rateFail,
    money
  }
  return (
    <Ctx.Provider value={ctx}>
      <Header />
      {offline && (
        <div className="offline" role="alert">
          Couldn’t reach your account.{' '}
          <button onClick={() => sync().catch(() => notify('Please check your connection.'))}>
            Try again
          </button>
        </div>
      )}
      <main>
        {['Explore', 'Favorites'].includes(page) ? (
          <Explore key={page} saved={page === 'Favorites'} />
        ) : !loaded ? (
          <p className="wrap loading">Loading…</p>
        ) : !shop.authenticated ? (
          <section className="wrap standard">
            <Empty
              icon={LockKeyhole}
              title={role === 'Admin' ? 'Administration' : 'Sign in required'}
              label="Log in"
              action={() => login('login')}
            >
              Use your signed-in account and authenticator to continue.
            </Empty>
          </section>
        ) : page === 'Calendar' ? (
          <Calendar />
        ) : page === 'Overview' ? (
          <Overview />
        ) : page === 'Members' ? (
          <Members />
        ) : page === 'Reports' ? (
          <AdminReports />
        ) : ['Listings', 'My Store'].includes(page) ? (
          <Inventory />
        ) : (
          <Orders />
        )}
      </main>
      <footer className="wrap">
        <Brand />
        <div>
          <button onClick={() => show({ type: 'guide' })}>How it works</button>
          <button onClick={() => show({ type: 'currency' })}>
            <Globe2 size={16} />
            {currency}
          </button>
        </div>
      </footer>
      {modal && <Modals key={modal.type} />}
      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </Ctx.Provider>
  )
}
function Explore({ saved }) {
  const { shop, show, dates, dateSet, act, loaded, money, login, role, dark, modal } = useShop()
  const [term, search] = useState(''),
    [q, setQ] = useState(''),
    [type, choose] = useState('All'),
    [sort, order] = useState(sortOptions[0]),
    [filter, setFilter] = useState(blankFilter),
    [recentVersion, refreshRecent] = useState(0)
  const list = useRef()
  const n = filter.sizes.length + Number(!!filter.min) + Number(!!filter.max)
  const all = shop.items.filter((x) => !saved || shop.favorites.includes(x.id))
  const recentIds = (() => {
    try {
      const saved = JSON.parse(localStorage.getItem('rent-a-cos-recent') || '[]')
      const recent = Array.isArray(saved) ? saved : []
      return Array.isArray(recent) ? recent : []
    } catch {
      return []
    }
  })()
  void recentVersion
  const recentlyViewed = recentIds.map((id) => all.find((item) => item.id === id)).filter(Boolean)
  const featured = [...all]
    .filter((x) => x.status === 'Open to Rent')
    .sort(
      (a, b) =>
        (b.demand || 0) - (a.demand || 0) || b.rating - a.rating || (b.created || 0) - (a.created || 0)
    )
    .slice(0, 4)
  const fresh = [...all]
    .filter((x) => x.created && x.status === 'Open to Rent')
    .sort((a, b) => b.created - a.created)
    .slice(0, 4)
  const popularity = (k) =>
    all.filter((x) => x.category === k).reduce((n, x) => n + 1 + (x.demand || 0), 0)
  const trending = categories
    .filter((k) => popularity(k) > 0)
    .sort((a, b) => popularity(b) - popularity(a))
  const items = all.filter(
    (x) =>
      (type === 'All' || x.category === type) &&
      (!q ||
        [x.name, x.series, x.category, x.variant || '']
          .join(' ')
          .toLowerCase()
          .includes(q.toLowerCase().trim())) &&
      (!dates.from || x.status === 'Open to Rent') &&
      (!filter.sizes.length ||
        filter.sizes.some((s) => x.sizes.some((k) => k.toLowerCase() === s.toLowerCase()))) &&
      x.price >= +filter.min &&
      (!filter.max || x.price <= +filter.max) &&
      (saved ||
        !dates.from ||
        !shop.holds.some(
          (h) =>
            h.item === x.id &&
            overlaps({ ...dates, to: plusDay(dates.to, x.cleaningBufferDays || 0) }, h)
        ))
  )
  if (sort !== sortOptions[0])
    items.sort((a, b) =>
      sort === sortOptions[1]
        ? a.price - b.price
        : sort === sortOptions[2]
          ? b.price - a.price
          : a.name.localeCompare(b.name)
    )
  function clear() {
    choose('All')
    setFilter(blankFilter)
    setQ('')
    search('')
    dateSet({ from: '', to: '' })
  }
  function open(x) {
    show({ type: 'item', item: x })
  }
  function find(e) {
    e.preventDefault()
    setQ(term.trim())
    setTimeout(() => list.current?.scrollIntoView({ behavior: 'smooth' }), 0)
  }
  return (
    <>
      {!saved && (
        <HomeBanner config={shop.banner} items={all} open={open} dark={dark} blocked={!!modal}>
          <div className="heroText">
            <h1>
              Cosplay in
              <br />
              <em>full bloom.</em>
              <span className="twinkles" aria-hidden="true">
                <i />
                <i />
                <i />
              </span>
            </h1>
            <p>Rent the perfect costume for your next event.</p>
            <form className="search" onSubmit={find}>
              <label>
                <Search size={21} />
                <input
                  type="search"
                  value={term}
                  onChange={(e) => {
                    search(e.target.value)
                    if (!e.target.value) setQ('')
                  }}
                  aria-label="Search costumes"
                  placeholder="Search characters or series"
                />
              </label>
              <button
                type="button"
                className="dateButton"
                onClick={() => show({ type: 'dates', value: dates, apply: dateSet })}
              >
                <CalendarDays size={19} />
                {dates.from ? day(dates.from) + ' – ' + day(dates.to) : 'Rental dates'}
                <ChevronDown size={15} />
              </button>
              <button className="primary submit" type="submit">
                Search
              </button>
            </form>
          </div>
        </HomeBanner>
      )}
      {!saved && (
        <section className="wrap highlights" aria-label="Marketplace highlights">
          <div className="highlightHead">
            <h2>Trending categories</h2>
            <span className="muted">Find your next character</span>
          </div>
          <div className="trending">
            {trending.slice(0, 5).map((category) => (
              <button
                className={'chip ' + (type === category ? 'on' : '')}
                key={category}
                onClick={() => {
                  choose(category)
                  list.current?.scrollIntoView({ behavior: 'smooth' })
                }}
              >
                {category}
                <span>{all.filter((x) => x.category === category).length}</span>
              </button>
            ))}
          </div>
          <div className="highlightHead">
            <h2>Featured costumes</h2>
            <span className="muted">Popular and new arrivals</span>
          </div>
          <div className="spotlightGrid">
            {featured.map((item) => (
              <button className="spotlightCard" key={item.id} onClick={() => open(item)}>
                <img src={item.photo} alt="" />
                <span>
                  <b>{item.name}</b>
                  <small>
                    {item.rating ? (
                      <>
                        <Star fill="currentColor" /> {item.rating} · {item.reviewCount} reviews
                      </>
                    ) : (
                      item.category
                    )}
                  </small>
                </span>
                {item.ownerVerified && <CheckCircle2 aria-label="Verified owner" />}
              </button>
            ))}
          </div>
          {fresh.some((item) => !featured.includes(item)) && (
            <>
              <div className="highlightHead">
                <h2>New arrivals</h2>
              </div>
              <div className="spotlightGrid">
                {fresh.map((x) => (
                  <button className="spotlightCard" key={x.id} onClick={() => open(x)}>
                    <img src={x.photo} alt="" />
                    <span>
                      <b>{x.name}</b>
                      <small>{x.ownerName}</small>
                    </span>
                    {x.ownerVerified && <CheckCircle2 aria-label="Verified owner" />}
                  </button>
                ))}
              </div>
            </>
          )}
          {!!recentlyViewed.length && (
            <>
              <div className="highlightHead">
                <h2>Recently viewed</h2>
                <button
                  className="link"
                  onClick={() => {
                    localStorage.removeItem('rent-a-cos-recent')
                    refreshRecent((v) => v + 1)
                  }}
                >
                  Clear history
                </button>
              </div>
              <div className="spotlightGrid">
                {recentlyViewed.slice(0, 4).map((item) => (
                  <button className="spotlightCard" key={item.id} onClick={() => open(item)}>
                    <img src={item.photo} alt="" />
                    <span>
                      <b>{item.name}</b>
                      <small>{item.series}</small>
                    </span>
                  </button>
                ))}
              </div>
            </>
          )}
        </section>
      )}
      <section className={'wrap catalog ' + (saved ? 'standard' : '')} ref={list}>
        <div className="listhead">
          <h2>{saved ? 'Favorites' : q ? 'Search results' : 'Explore costumes'}</h2>
          <div className="tools">
            <button
              className={'outline ' + (n ? 'tinted' : '')}
              onClick={() => show({ type: 'filters', value: filter, apply: setFilter })}
            >
              <SlidersHorizontal size={17} />
              Filters{n > 0 && <span className="badge">{n}</span>}
            </button>
            <label className="sort">
              <ArrowDownWideNarrow className="smallSort" size={18} />
              <select aria-label="Sort costumes" value={sort} onChange={(e) => order(e.target.value)}>
                {sortOptions.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
              <ChevronDown size={16} />
            </label>
          </div>
        </div>
        {(!saved || all.length > 0) && (
          <div className="categories">
            {categoriesAll.map((k, i) => {
              const Icon = iconCategory[i]
              return (
                <button
                  key={k}
                  className={'chip ' + (type === k ? 'on' : '')}
                  onClick={() => choose(k)}
                  aria-pressed={type === k}
                >
                  <Icon size={17} />
                  {k}
                </button>
              )
            })}
          </div>
        )}
        {(q || (!saved && dates.from) || n > 0) && (
          <div className="applied">
            <span>
              {items.length} result{items.length !== 1 ? 's' : ''}
              {q ? ' for “' + q + '”' : ''}
              {!saved && dates.from ? ' • ' + range(dates.from, dates.to) : ''}
            </span>
            <button className="link" onClick={clear}>
              Clear all <X size={15} />
            </button>
          </div>
        )}
        <div className="grid">
          {items.map((x, i) => {
            const fav = shop.favorites.includes(x.id)
            return (
              <article className="costume" key={x.id}>
                <button className="card" onClick={() => open(x)}>
                  <div className="image">
                    <img src={x.photo} alt={x.name + ' costume'} loading={i > 3 ? 'lazy' : 'eager'} />
                  </div>
                  <div className="caption">
                    <h3>{x.name}</h3>
                    {x.ownerVerified && (
                      <span className="verifiedBadge" title="Verified owner">
                        <CheckCircle2 size={15} /> Verified
                      </span>
                    )}
                    <p>{x.series}</p>
                    {!!x.rating && (
                      <small className="reviewChip">
                        <Star fill="currentColor" /> {x.rating} ({x.reviewCount})
                      </small>
                    )}
                    <div className="price">
                      <strong>{money(x.price)}</strong> / day
                      <span className="fit" title={x.sizes.join(' · ')}>
                        {x.sizes.join(' · ')}
                      </span>
                    </div>
                  </div>
                </button>
                <button
                  className="rentQuick"
                  disabled={x.status !== 'Open to Rent'}
                  onClick={() => (!shop.authenticated ? login('welcome', x) : open(x))}
                >
                  {x.status === 'Open to Rent' ? 'Rent' : x.status}
                </button>
                {role === 'Renter' && (
                  <button
                    className={'save round ' + (fav ? 'liked' : '')}
                    aria-label={(fav ? 'Remove from favorites: ' : 'Save to favorites: ') + x.name}
                    aria-pressed={fav}
                    onClick={() =>
                      !shop.authenticated
                        ? login('welcome', x)
                        : act(
                            { type: 'favorite', item: x.id, save: !fav },
                            fav ? 'Removed from favorites' : 'Saved to favorites'
                          )
                    }
                  >
                    <Heart size={20} fill={fav ? 'currentColor' : 'none'} />
                  </button>
                )}
              </article>
            )
          })}
        </div>
        {loaded &&
          !items.length &&
          (saved && !all.length ? (
            <NoFavorites />
          ) : (
            <Empty icon={Search} title="No matching costumes" action={clear} label="Reset search">
              Try another name, size, or date range.
            </Empty>
          ))}
      </section>
    </>
  )
}
function NoFavorites() {
  const { go } = useShop()
  return (
    <Empty
      icon={Heart}
      title="Your favorites are waiting"
      action={() => go('Explore')}
      label="Explore costumes"
    >
      Tap the heart on a costume to save it here.
    </Empty>
  )
}
function GoogleConfirm({ client, nonce, verify }) {
  const outer = useRef(),
    [failed, fail] = useState(false)
  useEffect(() => {
    let live = true
    function mount() {
      if (!live) return
      const api = window.google.accounts.id
      api.initialize({ client_id: client, nonce, callback: (v) => verify(v.credential) })
      api.renderButton(outer.current, { theme: 'outline', type: 'standard', size: 'large' })
    }
    if (window.google?.accounts) mount()
    else {
      const s = document.createElement('script')
      s.src = 'https://accounts.google.com/gsi/client'
      s.async = true
      s.onload = mount
      s.onerror = () => fail(true)
      document.head.appendChild(s)
    }
    return () => {
      live = false
    }
  }, [client, nonce])
  return <div ref={outer}>{failed ? 'Could not load Google sign-in. Try again later.' : ''}</div>
}
function Login() {
  const { shop, role, modal, show, issue, act, busy, loaded, switchTo, go, offline } = useShop()
  const [step, set] = useState(modal.stage),
    [code, input] = useState(''),
    [qr, picture] = useState(''),
    [secret, setup] = useState('')
  const [email, address] = useState(''),
    [password, pass] = useState(''),
    [proof, setProof] = useState({}),
    [mailbox, inbox] = useState('')
  const admin = role === 'Admin',
    test = email.trim().toLowerCase().endsWith('@lotus.test') && shop.demo,
    otp = shop.emailOTP || test
  const heading = {
    welcome: 'Log in or sign up',
    login: admin ? 'Admin access' : 'Log in',
    signup: 'Create your account',
    forgot: 'Reset your password',
    reset: 'Choose a new password',
    email: 'Verify your email',
    mfa: secret ? 'Set up your authenticator' : 'Two-step verification'
  }
  function change(t) {
    issue('')
    input('')
    set(t)
  }
  async function start(challenge) {
    const v = await act({ type: 'begin', email, challenge })
    if (!v) return
    if (v.secret) {
      setup(v.secret)
      picture(
        await QRCode.toDataURL(
          'otpauth://totp/Rent-A-Cos:' +
            encodeURIComponent((admin ? 'Admin' : email) + ' (' + role + ')') +
            '?issuer=Rent-A-Cos&secret=' +
            v.secret,
          { width: 220, margin: 2 }
        )
      )
    }
    change('mfa')
  }
  async function verify(googleToken) {
    const v = await act({ type: 'email', email, challenge: proof.challenge, proof: code, googleToken })
    if (v) await start(proof.challenge)
  }
  function received(v) {
    if (v.demoCode) inbox(v.demoCode)
    if (v.delivery === 'recent') issue('Use your previous code or request another after 45 seconds.')
    if (v.delivery === 'failed') issue('Could not deliver a code. Please try again.')
  }
  async function submit(e) {
    e.preventDefault()
    if (step === 'forgot') {
      const v = await act({ type: 'reset-start', email })
      if (v) {
        setProof({ challenge: v.challenge })
        change('reset')
        received(v)
        if (!v.delivery && !v.demoCode)
          issue('If this verified account exists, a reset code has been sent.')
      }
      return
    }
    if (step === 'reset') {
      const v = await act({
        type: 'reset-finish',
        email,
        challenge: proof.challenge,
        proof: code,
        password
      })
      if (v) {
        pass('')
        input('')
        change('login')
        issue('Password updated. Log in with your new password and authenticator.')
      }
      return
    }
    if (step === 'signup' || step === 'login') {
      const activation = admin ? new URLSearchParams(location.hash.slice(1)).get('setup') : undefined
      const v = await act({
        type: step === 'signup' ? 'register' : 'login',
        email,
        password,
        setup: activation
      })
      if (!v) return
      if (activation) history.replaceState(null, '', '/?admin=1')
      pass('')
      setProof({ challenge: v.challenge, nonce: v.nonce })
      if (v.verifiedEmail) return start(v.challenge)
      change('email')
      received(v)
      return
    }
    if (step === 'email') return verify()
    if (step === 'mfa')
      await act(
        { type: 'unlock', email, challenge: proof.challenge, code },
        'Signed in as ' + role,
        (v) => {
          if (v.recoveryCodes?.length) {
            show({ type: 'recoveryCodes', codes: v.recoveryCodes, item: modal.item })
            return
          }
          if (admin) return go('Overview')
          if (!v.profile?.name || v.profile?.verification === 'Unverified')
            return show({ type: 'profile' })
          if (modal.item && role === 'Renter') return show({ type: 'item', item: modal.item })
          show(null)
        }
      )
  }
  return (
    <Modal title={heading[step]}>
      {step === 'welcome' ? (
        <div className="stack">
          <p>
            {modal.item
              ? 'Please log in or sign up before renting ' + modal.item.name + '.'
              : 'Log in or sign up to access your rentals, favorites and calendar.'}
          </p>
          <button className="primary" onClick={() => change('login')}>
            Log in
          </button>
          <button className="outline" onClick={() => change('signup')}>
            Sign up
          </button>
        </div>
      ) : (
        <form className="stack" onSubmit={submit}>
          {['login', 'signup', 'forgot', 'reset'].includes(step) && (
            <>
              {!admin && ['login', 'signup', 'forgot'].includes(step) && (
                <>
                  <div className="choice">
                    {positions.slice(0, 2).map((k, i) => {
                      const Icon = icons[i]
                      return (
                        <button
                          type="button"
                          className={role === k ? 'on' : ''}
                          key={k}
                          onClick={() => {
                            issue('')
                            switchTo(k, true)
                          }}
                        >
                          <Icon />
                          {k}
                        </button>
                      )
                    })}
                  </div>
                  <label>
                    Email address
                    <input
                      autoComplete="email"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => address(e.target.value)}
                      placeholder={
                        shop.demo && !shop.google && !shop.emailOTP
                          ? 'name@lotus.test'
                          : 'you@example.com'
                      }
                    />
                  </label>
                </>
              )}
              {step === 'reset' && (
                <>
                  <p>
                    Enter the code sent to <b>{email}</b>.
                  </p>
                  {test && (
                    <details className="box">
                      <summary>Open test mailbox</summary>
                      <p>
                        {mailbox
                          ? 'Your demo code is ' + mailbox + '.'
                          : 'No demo code is available for this address.'}
                      </p>
                    </details>
                  )}
                  <label>
                    Email reset code
                    <input
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      maxLength={6}
                      required
                      value={code}
                      onChange={(e) => input(e.target.value.replace(/\D/g, ''))}
                    />
                  </label>
                </>
              )}
              {['login', 'signup', 'reset'].includes(step) && (
                <label>
                  {step === 'reset'
                    ? 'New password'
                    : admin && location.hash
                      ? 'Create administrator password'
                      : 'Password'}
                  <input
                    type="password"
                    minLength={10}
                    maxLength={120}
                    required
                    autoComplete={step === 'signup' ? 'new-password' : 'current-password'}
                    value={password}
                    onChange={(e) => pass(e.target.value)}
                    placeholder="At least 10 characters"
                  />
                </label>
              )}
              {step === 'signup' && shop.demo && !shop.emailOTP && !shop.google && (
                <small>
                  Demo mailbox enabled. Use{' '}
                  {role === 'Owner'
                    ? 'store@lotus.test for the sample store, or another @lotus.test address.'
                    : 'an address ending in @lotus.test, such as mika@lotus.test.'}{' '}
                  Use fictional profile details.
                  <button
                    className="link newMailbox"
                    type="button"
                    onClick={() => {
                      issue('')
                      address(
                        role.toLowerCase() + '-' + crypto.randomUUID().slice(0, 8) + '@lotus.test'
                      )
                    }}
                  >
                    Generate a test address
                  </button>
                </small>
              )}
            </>
          )}
          {step === 'email' && (
            <>
              <p>
                Verify <b>{email}</b> before continuing.
              </p>
              {otp && (
                <>
                  {test && (
                    <details className="box">
                      <summary>Open test mailbox</summary>
                      <p>
                        {mailbox
                          ? 'Your demo code is ' + mailbox + '.'
                          : 'Request another test code below.'}{' '}
                        No external email is sent.
                      </p>
                    </details>
                  )}
                  <label>
                    Email verification code
                    <input
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      maxLength={6}
                      required
                      placeholder="000000"
                      value={code}
                      onChange={(e) => input(e.target.value)}
                    />
                  </label>
                  <button
                    type="button"
                    className="link"
                    onClick={async () => {
                      const v = await act({ type: 'resend', email, challenge: proof.challenge })
                      if (v) received(v)
                    }}
                  >
                    Resend code
                  </button>
                </>
              )}
              {shop.google && !test && (
                <GoogleConfirm client={shop.google} nonce={proof.nonce} verify={verify} />
              )}
            </>
          )}
          {step === 'mfa' && (
            <>
              {secret ? (
                <>
                  <p>
                    Scan this QR code with an authenticator app. Keep the entry for future{' '}
                    {role.toLowerCase()} logins.
                  </p>
                  <img className="qr" src={qr} alt="Authenticator setup QR code" />
                  <details>
                    <summary>Enter a setup key instead</summary>
                    <code>{secret}</code>
                  </details>
                </>
              ) : (
                <p>Enter the current code from your Rent-A-Cos {role} authenticator.</p>
              )}
              <label>
                Authenticator code
                <input
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={secret ? 6 : 16}
                  pattern={secret ? '[0-9]{6}' : '[0-9]{6}|[A-Fa-f0-9]{16}'}
                  required
                  placeholder={secret ? '000000' : '6-digit code or recovery code'}
                  value={code}
                  onChange={(e) =>
                    input(
                      secret
                        ? e.target.value.replace(/\D/g, '')
                        : e.target.value.replace(/[^a-fA-F0-9]/g, '').toUpperCase()
                    )
                  }
                />
              </label>
            </>
          )}
          <ErrorLine />
          {!loaded && offline && (
            <div role="alert" className="error">
              The account API is offline. Check the Node service and reload this page.
            </div>
          )}
          {(step !== 'email' || otp) && (
            <button className="primary" disabled={busy || !loaded}>
              {busy
                ? 'Please wait…'
                : step === 'email'
                  ? 'Verify email'
                  : step === 'mfa'
                    ? 'Verify and log in'
                    : step === 'forgot'
                      ? 'Send reset code'
                      : step === 'reset'
                        ? 'Update password'
                        : step === 'signup'
                          ? 'Sign up'
                          : 'Continue'}
            </button>
          )}
          {!admin && ['login', 'signup'].includes(step) && (
            <button
              type="button"
              className="link"
              onClick={() => change(step === 'login' ? 'signup' : 'login')}
            >
              {step === 'login' ? 'New to Rent-A-Cos? Sign up' : 'Already registered? Log in'}
            </button>
          )}
          {step === 'login' && !admin && (
            <button type="button" className="link" onClick={() => change('forgot')}>
              Forgot password?
            </button>
          )}
          {['forgot', 'reset'].includes(step) && (
            <button type="button" className="link" onClick={() => change('login')}>
              Back to log in
            </button>
          )}
        </form>
      )}
    </Modal>
  )
}
function Profile() {
  const { shop, role, act, busy, show } = useShop()
  const [recoveryCode, setRecoveryCode] = useState('')
  const p = shop.profile || {},
    owner = role === 'Owner'
  const [v, form] = useState({
    name: p.name || '',
    phone: p.phone || '',
    city: p.city || '',
    store: p.store || '',
    bio: p.bio || ''
  })
  const changed = p.name !== v.name || p.phone !== v.phone,
    verified = p.verification === 'Verified' && !changed,
    pending = p.verification === 'Pending' && !changed
  function submit(type) {
    return act({ type, values: v }, 'Profile saved', () => {
      if (type === 'profile') show(null)
    })
  }
  return (
    <Modal title={owner ? 'Store profile' : 'My profile'}>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault()
          submit(e.nativeEvent.submitter?.value || 'profile')
        }}
      >
        <div className="banner">
          <ShieldCheck />
          {verified
            ? 'Verified ' + role.toLowerCase()
            : pending
              ? 'Verification pending'
              : p.verification === 'Declined'
                ? 'Review needed'
                : 'Identity verification required'}
        </div>
        {pending ? (
          <p>
            Arrange an in-person or video check with the administrator. Show a valid photo ID, this
            reference <b>{p.verificationCode}</b> and{' '}
            {owner ? 'proof that you own your costumes.' : 'proof of your contact details.'} No ID image
            is stored.
          </p>
        ) : (
          !verified && (
            <p>
              {p.reason && <b>{p.reason} </b>}An administrator must confirm your identity and{' '}
              {owner
                ? 'costume ownership before you can list or approve rentals.'
                : 'contact details before you can request a rental.'}
            </p>
          )
        )}
        <label>
          Full legal name
          <input
            required
            minLength={3}
            maxLength={80}
            value={v.name}
            onChange={(e) => form({ ...v, name: e.target.value })}
          />
        </label>
        <div className="two">
          <label>
            Phone number
            <input
              required
              type="tel"
              maxLength={24}
              value={v.phone}
              onChange={(e) => form({ ...v, phone: e.target.value })}
            />
          </label>
          <label>
            City
            <input
              required
              maxLength={80}
              value={v.city}
              onChange={(e) => form({ ...v, city: e.target.value })}
            />
          </label>
        </div>
        {owner && (
          <label>
            Store name
            <input
              required
              maxLength={80}
              value={v.store}
              onChange={(e) => form({ ...v, store: e.target.value })}
            />
          </label>
        )}
        <label>
          {owner ? 'Public store description' : 'About me'}
          <textarea
            rows={3}
            maxLength={350}
            value={v.bio}
            onChange={(e) => form({ ...v, bio: e.target.value })}
          />
        </label>
        {p.verification === 'Verified' && changed && (
          <small>Changing your legal name or phone requires a new review.</small>
        )}
        {p.loginHistory?.length > 0 && (
          <details>
            <summary>Recent sign-ins</summary>
            {p.loginHistory.map((entry, index) => (
              <p key={entry.at + '-' + index}>
                {new Date(entry.at).toLocaleString()} · {entry.userAgent}
              </p>
            ))}
          </details>
        )}
        <label>
          Current authenticator code to replace recovery codes
          <input
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            pattern="[0-9]{6}"
            value={recoveryCode}
            onChange={(event) => setRecoveryCode(event.target.value.replace(/\D/g, ''))}
          />
        </label>
        <button
          type="button"
          className="outline"
          disabled={busy || recoveryCode.length !== 6}
          onClick={() =>
            act({ type: 'recovery-codes', code: recoveryCode }, '', (v) => {
              if (v.recoveryCodes?.length) show({ type: 'recoveryCodes', codes: v.recoveryCodes })
            })
          }
        >
          <LockKeyhole /> Replace MFA recovery codes
        </button>
        <ErrorLine />
        {!verified && !pending && (
          <button className="primary" value="submit" disabled={busy}>
            Submit for verification
          </button>
        )}
        <button className={verified || pending ? 'primary' : 'outline'} value="profile" disabled={busy}>
          Save profile
        </button>
      </form>
    </Modal>
  )
}
function RecoveryCodes() {
  const { modal, role, shop, show, go } = useShop()
  function finish() {
    if (role === 'Admin') return go('Overview')
    if (!shop.profile?.name || shop.profile?.verification === 'Unverified')
      return show({ type: 'profile' })
    if (modal.item) return show({ type: 'item', item: modal.item })
    show(null)
  }
  return (
    <Modal title="Save your MFA recovery codes">
      <div className="stack">
        <p>
          Each code works once if you lose access to your authenticator. Store these somewhere private;
          they will not be shown again.
        </p>
        <div className="recoveryCodes">
          {modal.codes.map((code) => (
            <code key={code}>{code}</code>
          ))}
        </div>
        <button className="primary" onClick={finish}>
          I’ve saved these codes
        </button>
      </div>
    </Modal>
  )
}
function Item() {
  const { modal, shop, show, dates, busy, role, login, verified, money, act, go, switchAfter } =
    useShop()
  const x = shop.items.find((i) => i.id === modal.item.id) || modal.item,
    store = shop.stores?.find((s) => s.id === x.owner),
    r = modal.rental
  const [stage, step] = useState(r ? 'rules' : 'details'),
    [agree, setAgree] = useState(false),
    [size, fit] = useState(r?.size || x.sizes[0]),
    [from, start] = useState(r?.from || dates.from),
    [to, end] = useState(r?.to || dates.to),
    [note, write] = useState(r?.note || '')
  const rules = useRef(x.rules)
  const unavailable = x.status !== 'Open to Rent',
    days = duration(from, to),
    conflict = shop.holds.some(
      (h) =>
        h.item === x.id &&
        from &&
        to &&
        overlaps({ from, to: plusDay(to, x.cleaningBufferDays || 0) }, h)
    )
  useEffect(() => {
    try {
      const recent = JSON.parse(localStorage.getItem('rent-a-cos-recent') || '[]')
      localStorage.setItem(
        'rent-a-cos-recent',
        JSON.stringify([x.id, ...recent.filter((id) => id !== x.id)].slice(0, 8))
      )
    } catch {
      // Browsing remains available when local storage is disabled.
    }
  }, [x.id])
  function rent() {
    if (!shop.authenticated) return login('welcome', x)
    if (role !== 'Renter') {
      switchAfter('Renter')
      return
    }
    verified(() => step('rules'))
  }
  function submit(e) {
    e.preventDefault()
    act(
      {
        type: 'request',
        item: x.id,
        id: r?.id,
        price: x.price,
        deposit: x.deposit || 0,
        lateFeePerDay: x.lateFeePerDay || 0,
        cleaningBufferDays: x.cleaningBufferDays || 0,
        from,
        to,
        size,
        note,
        agreed: agree,
        rules: rules.current
      },
      r ? 'Request updated' : 'Request sent to the owner',
      () => go('My Rentals')
    )
  }
  return (
    <Modal title={x.name} wide photo>
      <div className="detail">
        <CostumeGallery costume={x} />
        <div className="detailbody stack">
          <div>
            <span className="meta">
              {x.series}
              {x.variant && ' · ' + x.variant}
            </span>
            <h2>{x.name}</h2>
            <div className="price">
              <strong>{money(x.price)}</strong> / day
            </div>
          </div>
          {stage === 'details' ? (
            <>
              <button className="storeline" onClick={() => show({ type: 'store', id: x.owner })}>
                <Store size={19} />
                {x.ownerName || 'Sora Atelier'}
                {store?.verified && <CheckCircle2 size={16} />}
                <ChevronRight className="end" />
              </button>
              <div>
                <b>Condition</b>
                <p>{x.condition || 'Good'}</p>
              </div>
              <div>
                <b>What’s included</b>
                <p>{x.includes}</p>
              </div>
              <div>
                <b>Available sizes</b>
                <p>{x.sizes.join(' · ')}</p>
                {x.fitNotes && <p className="rules">{x.fitNotes}</p>}
              </div>
              {!!x.reviewCount && (
                <div className="listingReviews">
                  <b>
                    <Star fill="currentColor" /> {x.rating} / 5 · {x.reviewCount} renter review(s)
                  </b>
                  {shop.reviews
                    .filter((review) => review.item === x.id && review.role === 'Renter')
                    .slice(0, 3)
                    .map((review) => (
                      <blockquote key={review.id}>
                        <b>
                          {review.authorName} · {review.rating} stars
                        </b>
                        <p>{review.body}</p>
                      </blockquote>
                    ))}
                </div>
              )}
              <span className="inline muted">
                <MapPin />
                {x.location}
              </span>
              <PickupMap location={x.location} apiKey={shop.mapsKey} />
              <Availability item={x} holds={shop.holds} />
              {!!x.deposit && <p>Refundable security deposit: {php(x.deposit)}</p>}
              {!!x.lateFeePerDay && <p>Late return fee: {php(x.lateFeePerDay)} per day</p>}
              {!!x.cleaningBufferDays && (
                <p>{x.cleaningBufferDays} cleaning day(s) are reserved after each rental.</p>
              )}
              {role !== 'Admin' && (
                <button
                  className="link"
                  onClick={() =>
                    shop.authenticated
                      ? show({ type: 'report', kind: 'costume', target: x.id })
                      : login('welcome')
                  }
                >
                  <Flag /> Report this costume
                </button>
              )}
              {shop.authenticated && !store?.verified && (
                <small>
                  Sample listing. Rental requests open when this store completes verification.
                </small>
              )}
              <button className="primary" disabled={unavailable} onClick={rent}>
                {unavailable
                  ? x.status
                  : role === 'Owner' && shop.authenticated
                    ? 'Switch to Renter'
                    : r
                      ? 'Edit request'
                      : 'Rent'}
              </button>
            </>
          ) : stage === 'rules' ? (
            <>
              <div>
                <h3>Rental rules</h3>
                <p className="rules">{rules.current}</p>
                <small>
                  Deposit {php(x.deposit || 0)} · Late fee {php(x.lateFeePerDay || 0)} per day or part
                  of a day after 5 PM Manila time
                </small>
              </div>
              <label className="check">
                <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
                I’ve read and agree to the owner’s rental rules.
              </label>
              <button className="primary" disabled={!agree} onClick={() => step('form')}>
                Choose rental dates
              </button>
            </>
          ) : (
            <form className="stack" onSubmit={submit}>
              <b>Choose a size</b>
              <div className="flex sizeList">
                {x.sizes.map((k) => (
                  <button
                    type="button"
                    key={k}
                    className={'chip ' + (size === k ? 'on' : '')}
                    aria-pressed={size === k}
                    onClick={() => fit(k)}
                  >
                    {k}
                  </button>
                ))}
              </div>
              {x.fitNotes && <small className="rules">{x.fitNotes}</small>}
              {!x.sizes.includes(size) && (
                <p role="alert" className="error">
                  The owner changed the sizes. Choose one of the current options.
                </p>
              )}
              <DateFields from={from} to={to} start={start} end={end} />
              <small>Pickup at 10 AM · Return at 5 PM · Manila time</small>
              {shop.holds
                .filter((h) => h.item === x.id && h.to >= phDate())
                .map((h) => (
                  <small key={h.from}>Reserved {range(h.from, h.to)}</small>
                ))}
              <label>
                Message to owner (optional)
                <textarea maxLength={300} value={note} onChange={(e) => write(e.target.value)} />
              </label>
              {days > 0 && (
                <div className="stack totalBreakdown">
                  <span>
                    {days} day{days !== 1 ? 's' : ''}
                    {' · '}
                    {php(days * x.price)}
                  </span>
                  {!!x.deposit && <span>Refundable security deposit · {php(x.deposit)}</span>}
                  <div className="pair">
                    <b>Total due</b>
                    <b>{php(days * x.price + (x.deposit || 0))}</b>
                  </div>
                </div>
              )}
              {conflict && <p className="error">These dates are already taken.</p>}
              <ErrorLine />
              <button
                className="primary"
                disabled={busy || conflict || !x.sizes.includes(size) || !store?.verified}
              >
                {r ? 'Update request' : 'Request to rent'}
              </button>
              {!store?.verified && (
                <small>
                  This sample store needs a verified owner before it can receive rental requests.
                </small>
              )}
              <button type="button" className="link" onClick={() => step('rules')}>
                Review rules
              </button>
            </form>
          )}
        </div>
      </div>
    </Modal>
  )
}
function DateFields({ from, to, start, end }) {
  return (
    <div className="two">
      <label>
        Pickup
        <input
          type="date"
          required
          min={phDate()}
          value={from}
          onChange={(e) => {
            start(e.target.value)
            if (e.target.value && (!to || to <= e.target.value || duration(e.target.value, to) > 30))
              end(plusDay(e.target.value))
          }}
        />
      </label>
      <label>
        Return
        <input
          type="date"
          required
          min={plusDay(from || phDate())}
          max={from ? plusDay(from, 30) : undefined}
          value={to}
          onChange={(e) => end(e.target.value)}
        />
      </label>
    </div>
  )
}
function FilterModal() {
  const { modal: m, show, shop } = useShop(),
    date = m.type === 'dates'
  const [v, set] = useState(m.value)
  function done(x) {
    m.apply(x)
    show(null)
  }
  return (
    <Modal title={date ? 'Rental dates' : 'Filters'}>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault()
          done(v)
        }}
      >
        {date ? (
          <>
            <DateFields
              from={v.from}
              to={v.to}
              start={(from) => set((o) => ({ ...o, from }))}
              end={(to) => set((o) => ({ ...o, to }))}
            />
            <small>Rent for 1–30 days. Dates are in Manila time.</small>
          </>
        ) : (
          <>
            <b>Size</b>
            <Sizes
              options={catalogSizes(shop.items)}
              selected={v.sizes}
              set={(sizes) => set({ ...v, sizes })}
            />
            <b>Daily price (PHP)</b>
            <div className="two">
              <label>
                Minimum
                <input
                  type="number"
                  placeholder="₱0"
                  min="0"
                  value={v.min}
                  onChange={(e) => set({ ...v, min: e.target.value })}
                />
              </label>
              <label>
                Maximum
                <input
                  type="number"
                  min={v.min || 0}
                  placeholder="No limit"
                  value={v.max}
                  onChange={(e) => set({ ...v, max: e.target.value })}
                />
              </label>
            </div>
          </>
        )}
        <div className="pair">
          <button
            type="button"
            className="link"
            onClick={() => done(date ? { from: '', to: '' } : blankFilter)}
          >
            Clear
          </button>
          <button className="primary">{date ? 'Apply dates' : 'Apply filters'}</button>
        </div>
      </form>
    </Modal>
  )
}
function Sizes({ options, selected, set }) {
  return (
    <div className="flex sizeList">
      {options.map((label) => {
        const active = selected.some((x) => x.toLowerCase() === label.toLowerCase())
        return (
          <button
            type="button"
            key={label}
            aria-pressed={active}
            className={'chip ' + (active ? 'on' : '')}
            onClick={() =>
              set(
                active
                  ? selected.filter((s) => s.toLowerCase() !== label.toLowerCase())
                  : [...selected, label]
              )
            }
          >
            {label}
            {active && <Check size={14} />}
          </button>
        )
      })}
    </div>
  )
}
function OwnerSizes({ value, onChange, pending, setPending }) {
  const custom = value.filter((s) => !commonSizes.some((c) => c.toLowerCase() === s.toLowerCase()))
  function add() {
    if (!pending.trim()) return
    onChange(distinctSizes([...value, pending]))
    setPending('')
  }
  return (
    <div className="ownerSizes">
      <b>Available sizes</b>
      <small>Select the sizes you offer or add your own. Tap a selected size to remove it.</small>
      <Sizes options={[...commonSizes, ...custom]} selected={value} set={onChange} />
      <div className="customSize">
        <input
          aria-label="Custom size"
          placeholder="e.g. 28–30 in waist"
          maxLength={80}
          value={pending}
          onChange={(e) => setPending(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              add()
            }
          }}
        />
        <button className="outline" type="button" disabled={!pending.trim()} onClick={add}>
          <Plus />
          Add size
        </button>
      </div>
    </div>
  )
}
const statuses = ['Open to Rent', 'Rented', 'Unavailable']
function Inventory() {
  const { shop, role, show, act, busy, verified } = useShop()
  const p = shop.profile,
    owner = role === 'Owner',
    items = shop.items.filter((x) => !owner || x.owner === p.id),
    earnings = shop.rentals.filter(paid).reduce((sum, rental) => sum + cost(rental), 0),
    pendingRequests = shop.rentals.filter((rental) => rental.status === 'Pending').length,
    overdue = shop.rentals.filter(
      (rental) =>
        rental.status === 'Picked up' &&
        Date.now() > Date.parse(rental.to + 'T17:00:00+08:00') &&
        rental.owner === p.id
    ).length
  return (
    <section className="wrap standard">
      <div className="listhead">
        <h2>{owner ? p.store || 'My Store' : 'Listings'}</h2>
        <div className="flex">
          {owner && (
            <button className="outline" onClick={() => show({ type: 'profile' })}>
              <Edit3 />
              Edit profile
            </button>
          )}
          <button
            className="primary"
            onClick={() =>
              role === 'Owner' ? verified(() => show({ type: 'editor' })) : show({ type: 'editor' })
            }
          >
            <Plus />
            Add costume
          </button>
        </div>
      </div>
      {owner && (
        <div className="storeIntro">
          <p>{p.bio}</p>
          <div className="inline muted">
            <MapPin />
            {p.city || 'Add a city'} · {p.verification}
          </div>
          {p.verification !== 'Verified' && (
            <button className="link" onClick={() => show({ type: 'profile' })}>
              View verification
            </button>
          )}
        </div>
      )}
      {owner && (
        <div className="stats ownerStats">
          <div className="panel">
            <p>Total earnings</p>
            <h2>{php(earnings)}</h2>
          </div>
          <div className="panel">
            <p>Pending requests</p>
            <h2>{pendingRequests}</h2>
          </div>
          <div className="panel">
            <p>Overdue returns</p>
            <h2>{overdue}</h2>
          </div>
        </div>
      )}
      {owner && <RevenueChart rentals={shop.rentals} title="Monthly earnings" />}
      {owner && <PopularCostumes rentals={shop.rentals} items={items} />}
      <div className="rows">
        {items.map((x) => (
          <div className="row" key={x.id}>
            <img src={x.photo} alt="" />
            <div className="grow">
              <h3>{x.name}</h3>
              <p>
                {x.series} · {php(x.price)} / day
              </p>
              <small>
                {x.sizes.join(' · ')} · {x.ownerName}
              </small>
              {!photoCountOK(x.photos) && (
                <p className="error">Add at least three photos to show this listing in search.</p>
              )}
            </div>
            <label className="sort">
              <select
                aria-label={x.name + ' status'}
                value={x.status}
                disabled={busy}
                onChange={(e) =>
                  act({ type: 'toggle', item: x.id, status: e.target.value }, 'Status updated')
                }
              >
                {statuses.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
              <ChevronDown />
            </label>
            <div className="flex">
              <button
                className="round"
                aria-label={'Edit ' + x.name}
                onClick={() => show({ type: 'editor', item: x })}
              >
                <Edit3 />
              </button>
              <button
                className="round"
                aria-label={'Delete ' + x.name}
                onClick={() => show({ type: 'confirm', action: 'delete', item: x })}
              >
                <Trash2 />
              </button>
            </div>
          </div>
        ))}
      </div>
      {!items.length && (
        <Empty title="No costumes yet" icon={Shirt}>
          Add your first costume to your store.
        </Empty>
      )}
    </section>
  )
}
function Editor() {
  const { modal, act, busy, show, issue } = useShop(),
    x = modal.item
  const [v, set] = useState(
      x || {
        name: '',
        series: '',
        price: '',
        category: 'Anime',
        status: statuses[0],
        condition: 'Good',
        deposit: 0,
        lateFeePerDay: 0,
        cleaningBufferDays: 0,
        photos: [],
        sizes: [],
        includes: '',
        rules: '',
        location: ''
      }
    ),
    [customSize, setCustomSize] = useState(''),
    [photos, setPhotos] = useState(x?.photos || (x?.photo ? [x.photo] : [])),
    [saving, wait] = useState(false)
  const field = (name) => ({
    required: true,
    value: v[name],
    onChange: (e) => set((o) => ({ ...o, [name]: e.target.value }))
  })
  return (
    <Modal title={x ? 'Edit costume' : 'Add costume'}>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault()
          if (saving || busy) return
          if (!photoCountOK(photos)) return issue('Add 3 to 5 photos of this costume.')
          act(
            {
              type: 'save',
              item: x?.id,
              values: {
                ...v,
                photos,
                sizes: distinctSizes([...v.sizes, customSize]),
                price: Number(v.price)
              }
            },
            x ? 'Changes saved' : 'Costume added',
            () => show(null)
          )
        }}
      >
        <OwnerPhotos
          photos={photos}
          onChange={(next) => {
            setPhotos(next)
            issue('')
          }}
          processing={saving}
          setProcessing={wait}
          disabled={busy}
        />
        <div className="two">
          <label>
            Character
            <input {...field('name')} maxLength={80} />
          </label>
          <label>
            Series
            <input {...field('series')} maxLength={80} />
          </label>
        </div>
        <div className="two">
          <label>
            Category
            <select {...field('category')}>
              {categories.map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
          </label>
          <label>
            Daily price (PHP)
            <input {...field('price')} type="number" min={50} max={99999} />
          </label>
        </div>
        <label>
          Availability
          <select {...field('status')}>
            {statuses.map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
        </label>
        <OwnerSizes
          value={v.sizes}
          onChange={(sizes) => set({ ...v, sizes })}
          pending={customSize}
          setPending={setCustomSize}
        />
        <label>
          Fit and measurements (optional)
          <textarea
            maxLength={400}
            placeholder="For example: bust 86–90 cm, waist 70 cm, hips 94 cm, height 160–170 cm"
            value={v.fitNotes || ''}
            onChange={(e) => set({ ...v, fitNotes: e.target.value })}
          />
        </label>
        <div className="two">
          <label>
            Costume condition
            <select
              value={v.condition || 'Good'}
              onChange={(e) => set({ ...v, condition: e.target.value })}
            >
              {['New', 'Excellent', 'Good', 'Fair'].map((condition) => (
                <option key={condition}>{condition}</option>
              ))}
            </select>
          </label>
          <label>
            Cleaning buffer days
            <select
              value={v.cleaningBufferDays || 0}
              onChange={(e) => set({ ...v, cleaningBufferDays: Number(e.target.value) })}
            >
              {[0, 1, 2, 3].map((days) => (
                <option key={days} value={days}>
                  {days}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="two">
          <label>
            Refundable security deposit (PHP)
            <input
              type="number"
              min="0"
              max="99999"
              step="1"
              value={v.deposit || 0}
              onChange={(e) => set({ ...v, deposit: Number(e.target.value) })}
            />
          </label>
          <label>
            Late fee per day (PHP)
            <input
              type="number"
              min="0"
              max="99999"
              step="1"
              value={v.lateFeePerDay || 0}
              onChange={(e) => set({ ...v, lateFeePerDay: Number(e.target.value) })}
            />
          </label>
        </div>
        <small>
          Deposits are included in checkout. Any refund or fee adjustment is recorded when the owner
          confirms the return.
        </small>
        <label>
          What’s included
          <textarea maxLength={500} {...field('includes')} />
        </label>
        <label>
          Pickup and return location
          <input {...field('location')} maxLength={180} />
        </label>
        <label>
          Rental rules
          <textarea
            rows={5}
            placeholder="What should renters do and avoid?"
            {...field('rules')}
            maxLength={1500}
          />
        </label>
        {!photoCountOK(photos) && (
          <small role="status">
            Add at least {3 - photos.length} more {photos.length === 2 ? 'photo' : 'photos'} to save
            this costume.
          </small>
        )}
        <ErrorLine />
        <button className="primary" disabled={busy || saving || !photoCountOK(photos)}>
          {x ? 'Save changes' : 'Post costume'}
        </button>
      </form>
    </Modal>
  )
}
function Members() {
  const { shop, show } = useShop()
  return (
    <section className="wrap standard">
      <h2>Member verification</h2>
      <div className="rows">
        {[...shop.people]
          .sort((a, b) => Number(b.verification === 'Pending') - Number(a.verification === 'Pending'))
          .map((p) => (
            <div className="row" key={p.id}>
              <UserRound />
              <div className="grow">
                <h3>{p.name || p.email}</h3>
                <p>
                  {p.role} · {p.email}
                </p>
              </div>
              <span className="status">
                {p.banned ? 'Banned' : p.suspended ? 'Suspended' : p.verification}
              </span>
              <button className="outline" onClick={() => show({ type: 'review', person: p })}>
                {p.verification === 'Pending' ? 'Review' : 'Details'}
              </button>
            </div>
          ))}
      </div>
      {!shop.people.length && (
        <Empty icon={Users} title="No members yet">
          New accounts will appear here.
        </Empty>
      )}
    </section>
  )
}
function AdminReports() {
  const { shop, show } = useShop()
  return (
    <section className="wrap standard">
      <h2>Reports and disputes</h2>
      <div className="rows">
        {shop.reports.map((report) => (
          <div className="row" key={report.id}>
            <Flag />
            <div className="grow">
              <h3>{report.kind[0].toUpperCase() + report.kind.slice(1)} report</h3>
              <p>{report.reason}</p>
              <small>
                About{' '}
                {report.kind === 'member'
                  ? shop.people.find((x) => x.id === report.target)?.name || report.target
                  : report.kind === 'costume'
                    ? shop.items.find((i) => i.id === report.item)?.name || report.item
                    : shop.rentals.find((r) => r.id === report.rental)?.name || report.rental}
              </small>
              {report.kind === 'member' && shop.people.some((x) => x.id === report.target) && (
                <button
                  className="link"
                  onClick={() =>
                    show({ type: 'review', person: shop.people.find((x) => x.id === report.target) })
                  }
                >
                  Review account
                </button>
              )}
              {report.rental && (
                <button className="link" onClick={() => show({ type: 'summary', id: report.rental })}>
                  View rental and condition photos
                </button>
              )}
              {report.resolution && <p>{report.resolution}</p>}
              <small>
                From {report.reporterName} · {new Date(report.created).toLocaleString()}
              </small>
              {report.photos?.length > 0 && (
                <div className="reportPhotos">
                  {report.photos.map((photo) => (
                    <PrivatePhoto src={photo} role="Admin" label="View evidence" key={photo} />
                  ))}
                </div>
              )}
            </div>
            <span className="status">{report.status}</span>
            {report.status === 'Open' && (
              <button className="outline" onClick={() => show({ type: 'resolveReport', report })}>
                Resolve
              </button>
            )}
          </div>
        ))}
      </div>
      {!shop.reports.length && (
        <Empty icon={Flag} title="No reports">
          User and costume reports will appear here for administrator review.
        </Empty>
      )}
      <h3 className="subheading">Administrator activity</h3>
      <div className="rows">
        {shop.audit.map((entry) => (
          <div className="row" key={entry.id}>
            <div className="grow">
              <b>{entry.action}</b>
              <small>
                {entry.actor} · {new Date(entry.at).toLocaleString()}
              </small>
            </div>
            <span>{entry.target}</span>
          </div>
        ))}
      </div>
    </section>
  )
}
function Review() {
  const {
      modal: { person: p },
      busy,
      act,
      show
    } = useShop(),
    [one, a] = useState(false),
    [two, b] = useState(false),
    [confirmBan, askBan] = useState(false),
    [reason, set] = useState('')
  function send(approve) {
    act(
      {
        type: 'review',
        id: p.id,
        verificationCode: p.verificationCode,
        approve,
        identity: one,
        legitimacy: two,
        reason
      },
      'Review saved',
      () => show(null)
    )
  }
  return (
    <Modal title={p.name || p.role}>
      <div className="stack">
        <p>
          {p.role} · {p.email}
          <br />
          {p.phone} · {p.city}
        </p>
        {p.store && <b>{p.store}</b>}
        <p>{p.bio}</p>
        {p.verification === 'Pending' ? (
          <>
            <div className="box">
              Review reference <b>{p.verificationCode}</b>
              <p>
                Check this reference and the original ID in person or on a live video call. Do not
                retain copies.
              </p>
            </div>
            <label className="check">
              <input type="checkbox" checked={one} onChange={(e) => a(e.target.checked)} />I matched
              their face and legal name to a valid ID.
            </label>
            <label className="check">
              <input type="checkbox" checked={two} onChange={(e) => b(e.target.checked)} />I confirmed{' '}
              {p.role === 'Owner'
                ? 'ownership of the costumes and store.'
                : 'their contact details and rental eligibility.'}
            </label>
            <button className="primary" disabled={busy || !one || !two} onClick={() => send(true)}>
              Verify {p.role.toLowerCase()}
            </button>
            <label>
              Reason for declining
              <input value={reason} onChange={(e) => set(e.target.value)} maxLength={200} />
            </label>
            <button className="outline" disabled={busy || !reason.trim()} onClick={() => send(false)}>
              Decline verification
            </button>
          </>
        ) : (
          <>
            <p>
              {p.verification} {p.reason}
            </p>
          </>
        )}
        <button
          className="outline"
          disabled={busy}
          onClick={() =>
            act(
              { type: 'suspend', id: p.id, suspend: !p.suspended && !p.banned },
              p.suspended || p.banned ? 'Account reinstated' : 'Account suspended',
              () => show(null)
            )
          }
        >
          {p.suspended || p.banned ? 'Reinstate account' : 'Suspend account'}
        </button>
        {!p.banned &&
          (confirmBan ? (
            <div className="stack">
              <p>Ban this account and revoke its session until an administrator reinstates it?</p>
              <div className="pair">
                <button onClick={() => askBan(false)}>Cancel</button>
                <button
                  disabled={busy}
                  className="outline"
                  onClick={() => act({ type: 'ban', id: p.id }, 'Account banned', () => show(null))}
                >
                  Confirm ban
                </button>
              </div>
            </div>
          ) : (
            <button className="link" onClick={() => askBan(true)}>
              Ban account
            </button>
          ))}
        <ErrorLine />
      </div>
    </Modal>
  )
}
function Overview() {
  const { shop, go, rates, rateFail, refresh, show, dark } = useShop()
  const stats = [
    [
      'Members',
      'Awaiting verification',
      shop.people.filter((x) => x.verification === 'Pending').length
    ],
    ['Listings', 'Costumes', shop.items.length],
    ['Rentals', 'Paid rentals', shop.rentals.filter(paid).length]
  ]
  const revenue = shop.rentals.filter(paid).reduce((sum, rental) => sum + cost(rental), 0)
  return (
    <section className="wrap standard">
      <h2>Administration</h2>
      <div className="adminLinks flex">
        <button className="chip" onClick={() => go('Members')}>
          {shop.people.length} registered users
        </button>
        <button className="chip" onClick={() => go('Reports')}>
          {
            new Set(
              shop.reports
                .filter((x) => x.kind === 'member' && x.status === 'Open')
                .map((x) => x.target)
            ).size
          }{' '}
          reported accounts
        </button>
        <button className="chip" onClick={() => go('Rentals')}>
          Monitor transactions
        </button>
      </div>
      <div className="stats">
        {stats.map(([target, label, n]) => (
          <button className="panel" key={target} onClick={() => go(target)}>
            <p>{label}</p>
            <h2>{n}</h2>
          </button>
        ))}
      </div>
      <div className="stats adminStats">
        <div className="panel">
          <p>Gross rental revenue</p>
          <h2>{php(revenue)}</h2>
        </div>
        <div className="panel">
          <p>Open reports</p>
          <h2>{shop.reports.filter((r) => r.status === 'Open').length}</h2>
        </div>
        <div className="panel">
          <p>Overdue returns</p>
          <h2>
            {
              shop.rentals.filter(
                (r) => r.status === 'Picked up' && Date.now() > Date.parse(r.to + 'T17:00:00+08:00')
              ).length
            }
          </h2>
        </div>
      </div>
      <RevenueChart rentals={shop.rentals} title="Monthly revenue" />
      <PopularCostumes rentals={shop.rentals} items={shop.items} />
      <BannerOverview config={shop.banner} dark={dark} manage={() => show({ type: 'banner' })} />
      <h3>Integrations</h3>
      <div className="rows">
        {[
          ['PayMongo', shop.mode === 'Demo' ? 'Demo checkout only' : shop.mode + ' checkout'],
          [
            'Frankfurter',
            rates
              ? 'PHP exchange rates · ' + rates.date
              : rateFail
                ? 'Unable to refresh rates'
                : 'Loading rates…'
          ],
          [
            'Email verification',
            shop.emailOTP
              ? 'Resend'
              : shop.google
                ? 'Google Identity Services'
                : shop.demo
                  ? 'Test mailbox only'
                  : 'No provider configured'
          ],
          ['Google Maps', shop.mapsKey ? 'Interactive maps and directions' : 'Directions links'],
          [
            'Google Calendar',
            shop.canSync ? 'Automatic sync available' : 'Google links and iCalendar export'
          ],
          ['Photo storage', shop.cloudPhotos ? 'Cloudinary listing photos' : 'Local database']
        ].map(([name, status]) => (
          <div className="row" key={name}>
            <b className="grow">{name}</b>
            <span>{status}</span>
            {name === 'Frankfurter' && (
              <button className="outline" onClick={refresh}>
                Refresh
              </button>
            )}
          </div>
        ))}
      </div>
    </section>
  )
}
function RevenueChart({ rentals, title }) {
  const current = new Date(phDate() + 'T12:00:00Z')
  const months = Array.from({ length: 6 }, (_, index) => {
    const date = new Date(Date.UTC(current.getUTCFullYear(), current.getUTCMonth() - 5 + index, 1))
    return {
      key: date.toISOString().slice(0, 7),
      label: date.toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' }),
      total: 0
    }
  })
  for (const rental of rentals) {
    if (!paid(rental) || !rental.paidAt) continue
    const key = new Date(rental.paidAt + 28800000).toISOString().slice(0, 7)
    const month = months.find((entry) => entry.key === key)
    if (month) month.total += cost(rental)
  }
  const max = Math.max(1, ...months.map((month) => month.total))
  return (
    <div className="panel revenueChart">
      <h3>{title}</h3>
      <div className="revenueBars">
        {months.map((month) => (
          <div className="revenueBar" key={month.key} title={php(month.total)}>
            <span style={{ height: Math.max(5, (month.total / max) * 100) + '%' }} />
            <small>{month.label}</small>
          </div>
        ))}
      </div>
    </div>
  )
}
function PopularCostumes({ rentals, items }) {
  const counts = new Map()
  for (const rental of rentals) {
    if (paid(rental)) counts.set(rental.item, (counts.get(rental.item) || 0) + 1)
  }
  const popular = [...counts]
    .map(([id, count]) => ({ item: items.find((entry) => entry.id === id), count }))
    .filter((entry) => entry.item)
    .sort((a, b) => b.count - a.count)
    .slice(0, 5)
  if (!popular.length) return null
  return (
    <div className="popularCostumes">
      <h3>Most rented costumes</h3>
      {popular.map(({ item, count }) => (
        <div className="row" key={item.id}>
          <img src={item.photo} alt="" />
          <b className="grow">{item.name}</b>
          <span>
            {count} rental{count === 1 ? '' : 's'}
          </span>
        </div>
      ))}
    </div>
  )
}
function Orders() {
  const { shop, role, page, go, show } = useShop()
  const [filter, set] = useState('All')
  const items = shop.rentals.filter(
    (r) =>
      filter === 'All' ||
      (filter === 'Active'
        ? booked(r)
        : filter === 'Closed'
          ? !booked(r) && r.status !== 'Pending'
          : r.status === 'Pending')
  )
  return (
    <section className="wrap standard">
      <h2>{page}</h2>
      <HistoryPanel shop={shop} role={role} show={show} go={go} />
      <div className="categories">
        {['All', 'Pending', 'Active', 'Closed'].map((x) => (
          <button key={x} className={'chip ' + (x === filter ? 'on' : '')} onClick={() => set(x)}>
            {x}
          </button>
        ))}
      </div>
      <div className="rows">
        {items.map((r) => (
          <button className="row" key={r.id} onClick={() => show({ type: 'summary', id: r.id })}>
            <img src={r.photo} alt="" />
            <div className="grow">
              <h3>{r.name}</h3>
              <p>{range(r.from, r.to)}</p>
              <small>
                {role === 'Renter' ? r.ownerName : r.renterName} · Size {r.size} · {php(cost(r))}
              </small>
            </div>
            <Status r={r} />
            <ChevronRight />
          </button>
        ))}
      </div>
      {!items.length && (
        <Empty
          icon={ShoppingBag}
          title={filter === 'All' ? 'No rentals yet' : 'No ' + filter.toLowerCase() + ' rentals'}
          action={role === 'Renter' ? () => go('Explore') : null}
          label="Explore costumes"
        >
          {role === 'Renter'
            ? 'Your rental requests and payments will appear here.'
            : 'Rental requests will appear here.'}
        </Empty>
      )}
    </section>
  )
}
function Summary() {
  const { shop, role, modal, show, act, busy, calendar } = useShop()
  const [message, setMessage] = useState('')
  const r = shop.rentals.find((x) => x.id === modal.id),
    owner = role === 'Owner',
    renter = role === 'Renter'
  if (!r)
    return (
      <Modal title="Rental unavailable">
        <p>Please refresh the page.</p>
      </Modal>
    )
  const x = shop.items.find((x) => x.id === r.item)
  function run(type, message) {
    act({ type, id: r.id }, message)
  }
  return (
    <Modal title="Rental details">
      <div className="stack">
        <div className="mini">
          <img src={r.photo} alt="" />
          <div>
            <h3>{r.name}</h3>
            <p>
              Size {r.size} · {owner ? r.renterName : r.ownerName}
            </p>
            <Status r={r} />
          </div>
        </div>
        <Progress r={r} role={role} />
        <div className="box stack">
          <div className="pair">
            <b>{owner ? 'Hand off' : 'Pickup'}</b>
            {day(r.from, true)} · 10 AM
          </div>
          <div className="pair">
            <b>Return</b>
            {day(r.to, true)} · 5 PM
          </div>
          <small className="inline">
            <MapPin />
            {r.location} · Manila time
          </small>
        </div>
        <PickupMap location={r.location} apiKey={shop.mapsKey} />
        {r.note && <p>“{r.note}”</p>}
        <details>
          <summary>Accepted rental rules</summary>
          <p className="rules">{r.rules}</p>
        </details>
        <div className="pair">
          <span>
            {php(r.price)} × {duration(r.from, r.to)} days
          </span>
          <b>{php(cost(r))}</b>
        </div>
        {(!!r.deposit || !!r.lateFeePerDay) && (
          <div className="box stack depositSummary">
            <small>Late fee {php(r.lateFeePerDay || 0)} per day or part of a day after 5 PM</small>
            <div className="pair">
              <b>Refundable security deposit</b>
              <span>{php(r.deposit)}</span>
            </div>
            {r.status === 'Returned' && (
              <>
                <div className="pair">
                  <span>Late fee ({r.lateDays || 0} days)</span>
                  <span>{php(r.lateFee || 0)}</span>
                </div>
                {!!r.damageDeduction && (
                  <div className="pair">
                    <span>Damage deduction</span>
                    <span>{php(r.damageDeduction)}</span>
                  </div>
                )}
                <div className="pair">
                  <b>Deposit refund due</b>
                  <b>{php(r.depositRefund || 0)}</b>
                </div>
                {!!r.additionalLateFee && <p>Additional late fee due: {php(r.additionalLateFee)}</p>}
                <small>
                  The owner arranges any refund through the payment provider or directly with the
                  renter.
                </small>
              </>
            )}
          </div>
        )}
        {paid(r) && (
          <small>
            {r.mode} payment · {r.method} · {r.reference}
          </small>
        )}
        <CheckIn role={role} r={r} shop={shop} busy={busy} act={act} />
        {r.messages?.length > 0 && (
          <div className="conversation">
            <h3>
              <MessageCircle /> Messages
            </h3>
            {r.messages.map((entry) => (
              <div className="messageBubble" key={entry.id}>
                <b>
                  {entry.name} · {entry.role}
                </b>
                <p>{entry.body}</p>
                <small>{new Date(entry.at).toLocaleString()}</small>
              </div>
            ))}
          </div>
        )}
        {role !== 'Admin' && ['Pending', 'Approved', 'Paid', 'Picked up'].includes(r.status) && (
          <form
            className="messageForm"
            onSubmit={(event) => {
              event.preventDefault()
              act({ type: 'message', id: r.id, message }, 'Message sent', () => setMessage(''))
            }}
          >
            <label>
              Message {owner ? 'renter' : 'owner'}
              <textarea
                required
                maxLength={1000}
                value={message}
                onChange={(event) => setMessage(event.target.value)}
              />
            </label>
            <button className="outline" disabled={busy || !message.trim()}>
              <MessageCircle /> Send message
            </button>
          </form>
        )}
        <ErrorLine />
        {owner && r.status === 'Pending' && (
          <>
            <button
              className="primary"
              disabled={busy}
              onClick={() => run('approve', 'Approved. The renter can now pay.')}
            >
              Approve request
            </button>
            <button
              disabled={busy}
              className="outline"
              onClick={() => run('decline', 'Request declined')}
            >
              Decline
            </button>
          </>
        )}
        {owner && r.status === 'Paid' && (
          <button
            className="primary"
            disabled={busy}
            onClick={() => run('handoff', 'Handoff recorded')}
          >
            Confirm handoff
          </button>
        )}
        {owner && r.status === 'Picked up' && (
          <button className="primary" disabled={busy} onClick={() => run('return', 'Return recorded')}>
            Confirm return
          </button>
        )}
        {renter && r.status === 'Pending' && x && (
          <button className="outline" onClick={() => show({ type: 'item', item: x, rental: r })}>
            Edit request
          </button>
        )}
        {renter && r.status === 'Approved' && (
          <button className="primary" onClick={() => show({ type: 'payment', id: r.id })}>
            {r.hasCheckout ? 'Resume checkout' : 'Pay ' + php(rentalTotal(r))}
          </button>
        )}
        {r.completedAt &&
          role !== 'Admin' &&
          !shop.reviews.some(
            (review) => review.rental === r.id && review.author === shop.profile?.id
          ) && (
            <button className="outline" onClick={() => show({ type: 'reviewRental', id: r.id })}>
              <Star /> Leave a review
            </button>
          )}
        {role !== 'Admin' && (
          <>
            <button
              className="link"
              onClick={() => show({ type: 'report', kind: 'rental', target: r.id, id: r.id })}
            >
              <Flag /> Report rental
            </button>
            <button
              className="link"
              onClick={() =>
                show({
                  type: 'report',
                  kind: 'member',
                  target: owner ? r.renter : r.owner,
                  id: r.id
                })
              }
            >
              <Flag /> Report {owner ? 'renter' : 'owner'}
            </button>
          </>
        )}
        {r.hasCheckout && role !== 'Admin' && (
          <button
            className="outline"
            disabled={busy}
            onClick={() => run('verify', 'Payment confirmed')}
          >
            Check payment
          </button>
        )}
        {paid(r) && role !== 'Admin' && (
          <>
            <button className="outline" onClick={() => calendar(r)}>
              <CalendarDays />
              View calendar
            </button>
            <DownloadEvents events={eventsOf([r], role)} />
          </>
        )}
        {!owner && !r.hasCheckout && ['Pending', 'Approved'].includes(r.status) && (
          <button className="link" onClick={() => show({ type: 'confirm', action: 'cancel', r })}>
            Cancel request
          </button>
        )}
      </div>
    </Modal>
  )
}
function ReviewRental() {
  const { modal, shop, act, busy, show } = useShop()
  const [rating, setRating] = useState(5)
  const [body, setBody] = useState('')
  const rental = shop.rentals.find((entry) => entry.id === modal.id)
  return (
    <Modal title="Share your rental review">
      <form
        className="stack"
        onSubmit={(event) => {
          event.preventDefault()
          act({ type: 'reviewRental', id: rental.id, rating, body }, 'Review submitted', () =>
            show({ type: 'summary', id: rental.id })
          )
        }}
      >
        <p>Share your experience with this completed rental.</p>
        <div className="ratingPicker" role="group" aria-label="Rating">
          {[1, 2, 3, 4, 5].map((value) => (
            <button
              type="button"
              key={value}
              aria-label={value + ' stars'}
              aria-pressed={rating === value}
              onClick={() => setRating(value)}
            >
              <Star fill={value <= rating ? 'currentColor' : 'none'} />
            </button>
          ))}
        </div>
        <label>
          Your review
          <textarea
            required
            minLength={5}
            maxLength={1000}
            value={body}
            onChange={(event) => setBody(event.target.value)}
          />
        </label>
        <ErrorLine />
        <button className="primary" disabled={busy || body.trim().length < 5}>
          Submit review
        </button>
      </form>
    </Modal>
  )
}
function ReportModal() {
  const { modal, act, busy, show, issue } = useShop()
  const [reason, setReason] = useState('')
  const [photos, setPhotos] = useState([])
  const [preparing, setPreparing] = useState(false)
  async function addPhoto(index, file) {
    if (!file) return
    setPreparing(true)
    issue('')
    try {
      const image = await prepareImage(file, 'costume')
      setPhotos((current) => Object.assign([], current, { [index]: image }))
    } catch (error) {
      issue(error.message)
    } finally {
      setPreparing(false)
    }
  }
  return (
    <Modal title="Report an issue">
      <form
        className="stack"
        onSubmit={(event) => {
          event.preventDefault()
          act(
            {
              type: 'report',
              kind: modal.kind,
              target: modal.target,
              id: modal.id,
              item: modal.kind === 'costume' ? modal.target : undefined,
              reason,
              images: photos.filter(Boolean)
            },
            'Report sent to the administrator',
            () => show(null)
          )
        }}
      >
        <p>Reports are private and reviewed by an administrator. Include relevant details only.</p>
        <label>
          What happened?
          <textarea
            required
            minLength={8}
            maxLength={500}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
          />
        </label>
        <div className="two">
          {[0, 1].map((index) => (
            <label key={index}>
              {index === 0 ? 'Before photo (optional)' : 'After photo (optional)'}
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(event) => addPhoto(index, event.target.files[0])}
              />
              {photos[index] && <small>Photo ready</small>}
            </label>
          ))}
        </div>
        <ErrorLine />
        <button className="primary" disabled={busy || preparing || reason.trim().length < 8}>
          {preparing ? 'Preparing photos…' : 'Submit report'}
        </button>
      </form>
    </Modal>
  )
}
function ResolveReport() {
  const { modal, act, busy, show } = useShop()
  const [resolution, setResolution] = useState('')
  const [depositAdjustment, setDepositAdjustment] = useState(0)
  return (
    <Modal title="Resolve report">
      <form
        className="stack"
        onSubmit={(event) => {
          event.preventDefault()
          act(
            {
              type: 'resolveReport',
              id: modal.report.id,
              resolution,
              depositAdjustment: Number(depositAdjustment)
            },
            'Report resolved',
            () => show(null)
          )
        }}
      >
        <p>{modal.report.reason}</p>
        <label>
          Resolution note
          <textarea
            required
            minLength={5}
            maxLength={500}
            value={resolution}
            onChange={(event) => setResolution(event.target.value)}
          />
        </label>
        {modal.report.rental && (
          <label>
            Damage deposit adjustment (PHP, optional)
            <input
              type="number"
              min="0"
              max="99999"
              step="1"
              value={depositAdjustment}
              onChange={(event) => setDepositAdjustment(event.target.value)}
            />
          </label>
        )}
        <ErrorLine />
        <button className="primary" disabled={busy || resolution.trim().length < 5}>
          Mark resolved
        </button>
      </form>
    </Modal>
  )
}
function Payment() {
  const { shop, modal, busy, act, show } = useShop()
  const r = shop.rentals.find((x) => x.id === modal.id),
    [pick, set] = useState(0)
  const demo = shop.mode === 'Demo'
  return (
    <Modal title="Payment">
      <div className="stack">
        <div className="pair">
          <b>{r.name}</b>
          <strong>{php(rentalTotal(r))}</strong>
        </div>
        <p>{range(r.from, r.to)}</p>
        {!!r.deposit && <small>Includes {php(r.deposit)} refundable security deposit.</small>}
        {methods.map((m, i) => {
          const Icon = [CreditCard, Wallet, Landmark][i]
          return (
            <button key={m} onClick={() => set(i)} className={'method ' + (i === pick ? 'on' : '')}>
              <Icon />
              {m}
              <small>{['Visa / Mastercard', 'GCash / Maya', 'Online banking'][i]}</small>
              {i === pick && <CheckCircle2 />}
            </button>
          )
        })}
        <div className="banner">
          <LockKeyhole />
          {demo
            ? 'Demo checkout. No money will be charged.'
            : 'Continue to PayMongo for secure ' + (shop.mode === 'Test' ? 'test ' : '') + 'checkout.'}
        </div>
        <ErrorLine />
        <button
          className="primary"
          disabled={busy}
          onClick={() =>
            act({ type: 'pay', id: r.id, method: methods[pick], demo }, 'Payment confirmed', () =>
              show({ type: 'summary', id: r.id })
            )
          }
        >
          {demo ? 'Confirm demo payment' : 'Continue to PayMongo'}
        </button>
      </div>
    </Modal>
  )
}
function DownloadEvents({ events }) {
  return (
    <a
      className="outline"
      download="Rent-A-Cos.ics"
      href={'data:text/calendar;charset=utf-8,' + encodeURIComponent(ics(events))}
    >
      <Download />
      Download both dates (.ics)
    </a>
  )
}
function Calendar() {
  const { shop, role, month, setMonth, show, act, busy, error } = useShop()
  const [chosen, pick] = useState('')
  const days = duration(month + '-01', months(month, 1) + '-01')
  const offset = new Date(month + '-01T00:00Z').getUTCDay()
  const events = eventsOf(shop.rentals, role).filter((e) => e.date.startsWith(month))
  const view = events.filter((e) => !chosen || e.date === chosen)
  function move(n) {
    pick('')
    setMonth(months(month, n))
  }
  return (
    <section className="wrap standard">
      <div className="listhead">
        <h2>Calendar</h2>
        <span className="muted">Manila time</span>
      </div>
      <SyncPanel shop={shop} act={act} busy={busy} error={error} />
      <div className="calendar">
        <div className="panel">
          <div className="pair">
            <button className="round" aria-label="Previous month" onClick={() => move(-1)}>
              <ChevronLeft />
            </button>
            <h3>{monthName(month)}</h3>
            <button className="round" aria-label="Next month" onClick={() => move(1)}>
              <ChevronRight />
            </button>
          </div>
          <div className="month">
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
              <span key={d}>{d}</span>
            ))}
            {Array.from({ length: offset }, (_, i) => (
              <i key={i} />
            ))}
            {Array.from({ length: days }, (_, i) => {
              const d = month + '-' + String(i + 1).padStart(2, '0'),
                list = events.filter((e) => e.date === d)
              return (
                <button
                  key={d}
                  className={(chosen === d ? 'on ' : '') + (d === phDate() ? 'today' : '')}
                  onClick={() => pick(d === chosen ? '' : d)}
                >
                  {i + 1}
                  {list.length > 0 && (
                    <small>
                      {list[0].type}
                      {list.length > 1 ? ' +' + (list.length - 1) : ''}
                    </small>
                  )}
                </button>
              )
            })}
          </div>
        </div>
        <div>
          <div className="pair">
            <h3>{chosen ? day(chosen, true) : 'This month'}</h3>
            {chosen && (
              <button className="link" onClick={() => pick('')}>
                Show month
              </button>
            )}
          </div>
          {view.map((e) => (
            <div className="event" key={e.id}>
              <button className="mini" onClick={() => show({ type: 'summary', id: e.booking.id })}>
                <img src={e.booking.photo} alt="" />
                <div>
                  <b>
                    {e.type} · {e.booking.name}
                  </b>
                  <p>
                    {day(e.date)} · {e.time}
                  </p>
                  <small>{e.booking.location}</small>
                </div>
              </button>
              <a className="link" target="_blank" rel="noreferrer" href={google(e)}>
                <CalendarPlus />
                Add to Google Calendar
              </a>
            </div>
          ))}
          {!view.length && (
            <p>
              There are no handoffs or returns {chosen ? 'on this date' : 'this month'}. Paid rentals
              appear here automatically.
            </p>
          )}
        </div>
      </div>
    </section>
  )
}
function Currency() {
  const { currency, setCurrency, rates, refresh, refreshing, rateFail, show } = useShop()
  return (
    <Modal title="Display currency">
      <div className="stack">
        <p>Prices are estimates from Frankfurter. Payments are always in Philippine pesos.</p>
        {currencies.map((k) => (
          <button
            className={'method ' + (currency === k ? 'on' : '')}
            key={k}
            disabled={k !== 'PHP' && !rates}
            onClick={() => {
              setCurrency(k)
              localStorage.setItem('lotusMoney', k)
              show(null)
            }}
          >
            {k}
            {rates && k !== 'PHP' && (
              <small>
                ₱1 ≈ {rates.rates[k]} {k}
              </small>
            )}
            {currency === k && <Check />}
          </button>
        ))}
        <div className="pair">
          <small>
            {refreshing
              ? 'Loading rates…'
              : rateFail
                ? 'Rates unavailable'
                : rates
                  ? 'Rates from ' + rates.date
                  : ''}
          </small>
          <button className="link" disabled={refreshing} onClick={refresh}>
            <RefreshCw />
            Refresh
          </button>
        </div>
      </div>
    </Modal>
  )
}
function BannerManager() {
  const { shop, act, busy, issue, dark, error } = useShop()
  return (
    <BannerEditor
      config={shop.banner}
      items={shop.items}
      dark={dark}
      act={act}
      busy={busy}
      error={error}
      issue={issue}
    />
  )
}
function Modals() {
  const { modal: m, shop, show, act, busy } = useShop()
  if (m.type === 'banner')
    return (
      <Modal title="Homepage banner" wide>
        <BannerManager />
      </Modal>
    )
  const Component = {
    login: Login,
    profile: Profile,
    recoveryCodes: RecoveryCodes,
    item: Item,
    dates: FilterModal,
    filters: FilterModal,
    editor: Editor,
    review: Review,
    reviewRental: ReviewRental,
    summary: Summary,
    payment: Payment,
    currency: Currency,
    report: ReportModal,
    resolveReport: ResolveReport
  }[m.type]
  if (Component) return <Component />
  if (m.type === 'confirm') {
    const del = m.action === 'delete'
    return (
      <Modal title={del ? 'Delete listing?' : 'Cancel request?'}>
        <div className="stack">
          <p>
            {del
              ? m.item.name + ' will be removed from your store.'
              : 'The owner will be notified that you cancelled ' + m.r.name + '.'}
          </p>
          <ErrorLine />
          <button
            className="primary"
            disabled={busy}
            onClick={() =>
              act(
                { type: m.action, id: m.r?.id, item: m.item?.id },
                del ? 'Listing deleted' : 'Request cancelled',
                () => show(null)
              )
            }
          >
            {del ? 'Delete listing' : 'Confirm cancellation'}
          </button>
        </div>
      </Modal>
    )
  }
  if (m.type === 'store') {
    const store = shop.stores?.find((v) => v.id === m.id)
    return (
      <Modal title={store?.name || 'Store profile'}>
        <div className="stack">
          <small>
            {store?.verified ? 'Verified owner' : 'Sample collection'} · {store?.city}
          </small>
          <p>{store?.bio}</p>
          {shop.items
            .filter((i) => i.owner === m.id)
            .map((i) => (
              <button className="mini" key={i.id} onClick={() => show({ type: 'item', item: i })}>
                <img src={i.photo} alt="" />
                <div>
                  <h3>{i.name}</h3>
                  <small>
                    {i.status} · {php(i.price)} / day
                  </small>
                </div>
                <ChevronRight className="end" />
              </button>
            ))}
        </div>
      </Modal>
    )
  }
  return (
    <Modal title="How it works">
      <div className="stack">
        <h3>Set up your profile</h3>
        <p>
          Verify your email, add an authenticator and submit your profile for an identity check. Owners
          also show proof of costume ownership.
        </p>
        <h3>Request a costume</h3>
        <p>
          Read the owner’s rules, choose your size and dates, then send a request. The owner will
          receive a notification to approve or decline it.
        </p>
        <h3>Pay and meet</h3>
        <p>
          After approval, pay by card, e-wallet or bank transfer. Both calendars will show the 10 AM
          handoff and 5 PM return, in Manila time.
        </p>
        {shop.demo && (
          <small>
            Use fictional details in this demo. The sample collection belongs to store@lotus.test and
            accepts requests after owner verification.
          </small>
        )}
      </div>
    </Modal>
  )
}
createRoot(document.getElementById('root')).render(<App />)
