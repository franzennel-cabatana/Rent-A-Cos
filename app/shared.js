export const categories = ['Anime', 'Games', 'Movies', 'Fantasy', 'Vocaloid']
export const photoCountOK = (photos) =>
  Array.isArray(photos) && photos.length >= 3 && photos.length <= 5
export const commonSizes = ['XS', 'S', 'M', 'L', 'XL', 'XXL', 'One size']
export function distinctSizes(labels) {
  const seen = new Set()
  return labels
    .map((label) => label.trim().replace(/\s+/g, ' '))
    .filter((label) => {
      const code = label.toLowerCase()
      if (!label || seen.has(code)) return false
      seen.add(code)
      return true
    })
}
export function catalogSizes(items) {
  const available = distinctSizes(items.flatMap((item) => item.sizes))
  const rank = (s) => commonSizes.findIndex((v) => v.toLowerCase() === s.toLowerCase())
  const order = (s) => (rank(s) < 0 ? commonSizes.length : rank(s))
  return available.sort(
    (a, b) => order(a) - order(b) || a.localeCompare(b, undefined, { numeric: true })
  )
}
export const methods = ['Card', 'E-wallet', 'Bank transfer']
export const currencies = ['PHP', 'USD', 'EUR', 'JPY', 'SGD']
export const ratesURL = 'https://api.frankfurter.dev/v1/latest?base=PHP&symbols=USD,EUR,JPY,SGD'
export const phDate = (now = Date.now()) => new Date(now + 28800000).toISOString().slice(0, 10)
export const plusDay = (day, n = 1) =>
  new Date(Date.parse(day) + n * 86400000).toISOString().slice(0, 10)
export const duration = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000)
export const overlaps = (a, b) => a.from <= b.to && b.from <= a.to
export const booked = (r) => ['Approved', 'Paid', 'Picked up'].includes(r.status)
export const paid = (r) => ['Paid', 'Picked up', 'Returned'].includes(r.status)
export const cost = (r) => r.price * duration(r.from, r.to)
export const rentalTotal = (r) => cost(r) + (r.deposit || 0)
export const php = (n) => '₱' + n.toLocaleString('en-US')
export const day = (d, year = false) =>
  new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', {
    timeZone: 'UTC',
    month: 'short',
    day: 'numeric',
    ...(year ? { year: 'numeric' } : {})
  })
export const range = (from, to) =>
  day(from, from.slice(0, 4) !== to.slice(0, 4)) + ' – ' + day(to, true)
export const stock = [
  [
    'Raiden Shogun',
    'Genshin Impact',
    'Games',
    850,
    'S, M',
    'Embroidered kimono, obi, wig, hair ornament, gloves and foam katana.'
  ],
  [
    'Satoru Gojo',
    'Jujutsu Kaisen',
    'Anime',
    600,
    'L, XL',
    'High-collar jacket, matching trousers, white wig, blindfold and round sunglasses.'
  ],
  [
    'Yor Forger',
    'Spy × Family',
    'Anime',
    700,
    'S, M',
    'Thorn Princess dress, gold rose headband, long gloves, wig and two foam stilettos.'
  ],
  [
    'Saber',
    'Fate/stay night',
    'Anime',
    950,
    'M, L',
    'Blue gown, silver EVA armor, gauntlets, blonde wig and a lightweight Excalibur prop.'
  ],
  [
    'Yae Miko',
    'Genshin Impact',
    'Games',
    900,
    'S, M',
    'Shrine maiden robe, pink wig with fox ears, gold ornaments, obi and earrings.'
  ],
  [
    'Howl',
    'Howl’s Moving Castle',
    'Movies',
    650,
    'M, L',
    'Diamond-patterned cape, white blouse, black trousers, pendant and blonde wig.'
  ],
  [
    'Forest Elf',
    'Original design',
    'Fantasy',
    800,
    'XS, S',
    'Leaf-trimmed dress, silver wig, pointed ears, crown and forest-green cape.'
  ],
  [
    'Doctor Strange',
    'Marvel',
    'Movies',
    1000,
    'L, XL, XXL',
    'Cloak of Levitation, navy tunic, belt, bracers and Eye of Agamotto pendant.'
  ],
  [
    'Elsa',
    'Frozen',
    'Movies',
    750,
    'S, M, L',
    'Sequined blue gown, sheer snowflake cape and braided blonde wig.'
  ],
  [
    'Celestial Witch',
    'Original design',
    'Fantasy',
    800,
    'M, L',
    'Star-embroidered hat, moon necklace, midnight-blue dress and capelet.'
  ],
  [
    'Roronoa Zoro',
    'One Piece',
    'Anime',
    700,
    'L, XL',
    'Green robe, sash, cropped green wig and three lightweight prop swords.'
  ],
  [
    'Hatsune Miku',
    'Vocaloid',
    'Vocaloid',
    650,
    'XS, S, M',
    'Twin-tail wig, silver top, pleated skirt, sleeves, teal tie and headphones.'
  ]
].map(([name, series, category, price, fit, includes], i) => ({
  name,
  series,
  category,
  price,
  sizes: fit.split(', '),
  includes,
  photo: '/images/outfit-' + i + '.webp',
  photos: ['outfit', 'garment', 'detail'].map((view) => '/images/' + view + '-' + i + '.webp'),
  id: 'costume-' + i,
  owner: 'studio',
  location: 'SM Megamall, Building A entrance, Mandaluyong',
  status: 'Open to Rent',
  rules:
    'Do keep the set dry and return every piece in the garment bag. Tell the owner promptly about any damage.\n\nDo not cut or restyle the wig, alter the costume, wash it, or use permanent adhesives.'
}))
export function eventsOf(rentals, role) {
  return rentals
    .filter(paid)
    .flatMap((r) =>
      ['from', 'to'].map((k) => ({
        booking: r,
        date: r[k],
        type: k === 'to' ? 'Return' : role === 'Owner' ? 'Hand off' : 'Pickup',
        time: k === 'to' ? '5:00 PM' : '10:00 AM',
        hour: k === 'to' ? '09' : '02',
        id: r.id + '-' + k
      }))
    )
    .sort((a, b) => (a.date + a.hour).localeCompare(b.date + b.hour))
}

// Built-in art has a second exposure for dark mode. A custom photo works in both modes.
export const defaultBanner = {
  seconds: 5,
  slides: [
    {
      id: 'garden',
      alt: 'Yae Miko in a lotus garden',
      day: '/images/garden-day.webp',
      night: '/images/garden.webp',
      item: 'costume-4'
    },
    {
      id: 'meadow',
      alt: 'Howl in a flower meadow',
      day: '/images/meadow-0.webp',
      night: '/images/meadow-1.webp',
      item: 'costume-5'
    },
    {
      id: 'wisteria',
      alt: 'Raiden Shogun under wisteria',
      day: '/images/wisteria-0.webp',
      night: '/images/wisteria-1.webp',
      item: 'costume-0'
    }
  ]
}
