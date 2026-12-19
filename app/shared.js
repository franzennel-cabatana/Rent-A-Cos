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
// Sample listings use stable IDs independent of their display order.
// A range in a folder name is one adjustable size, not two copies of a set.
const sets = [
  [
    'nicole',
    'Nicole Demara',
    'Zenless Zone Zero',
    'Games',
    850,
    'M',
    'Cunning Cutie set with a pink top, blue vest, shorts, belt and hair bows.'
  ],
  [
    'rengoku',
    'Kyojuro Rengoku',
    'Demon Slayer',
    'Anime',
    600,
    'M-L',
    'Black uniform, white belt, flame-edged haori and two-tone wig.'
  ],
  [
    'frieren',
    'Frieren',
    'Frieren',
    'Anime',
    700,
    'S',
    'White and gold capelet, tunic, striped shirt, belt and pointed ears.'
  ],
  [
    'miku',
    'Hatsune Miku',
    'Vocaloid',
    'Vocaloid',
    650,
    'M-L',
    'Racing Miku set with a white racing jacket, black shorts and turquoise twin tails.'
  ],
  [
    'ada',
    'Ada Wong',
    'Resident Evil',
    'Games',
    900,
    'M-L',
    'Red dress, black gloves, harness, belt and short black wig.'
  ],
  [
    'riyo',
    'Riyo Reaper',
    'Gachiakuta',
    'Anime',
    650,
    'M',
    'White jacket, dark top, trousers, belt and red wig.'
  ],
  [
    'burnice',
    'Burnice',
    'Zenless Zone Zero',
    'Games',
    800,
    'M',
    'Black and red jacket, skirt, gloves, glasses and a blonde wig.',
    4
  ],
  [
    'reze',
    'Reze',
    'Chainsaw Man',
    'Anime',
    1000,
    'S',
    'Bomb Devil set with a replica helmet, collared shirt, bow, black shorts and long gloves.',
    4
  ],
  [
    'cc',
    'C.C.',
    'Code Geass',
    'Anime',
    750,
    'M',
    'Blue and gold gown, matching gloves, headpiece and long green wig.'
  ],
  [
    'tayama',
    'Tayama',
    'Smoking Behind the Supermarket With You',
    'Anime',
    800,
    'M-L',
    'Black jacket, white dress, slim belt, choker and burgundy wig.'
  ],
  [
    'hinako',
    'Hinako Shimizu',
    'Silent Hill f',
    'Games',
    700,
    'S',
    'Navy sailor uniform with white trim, red scarf and pleated skirt.'
  ],
  [
    'nick',
    'Nick Wilde',
    'Zootopia',
    'Movies',
    950,
    'L',
    'Green patterned shirt, striped tie, orange wig and fox ears.'
  ]
]
export const stock = sets.map(([key, name, series, category, price, fit, includes, count = 3]) => {
  const photos = Array.from(
    { length: count },
    (_, i) => '/images/cosplay/' + key + '-' + (i + 1) + '.webp'
  )
  return {
    id: 'cosplay-' + key,
    name,
    series,
    category,
    price,
    includes,
    ...(key === 'nicole'
      ? { variant: 'Cunning Cutie' }
      : key === 'miku'
        ? { variant: 'Racing Miku' }
        : {}),
    sizes: [fit],
    photos,
    photo: photos[0],
    owner: 'studio',
    location: 'SM Megamall, Building A entrance, Mandaluyong',
    status: 'Open to Rent',
    rules:
      'Do keep the set dry and return every piece in the garment bag. Tell the owner promptly about any damage.\n\nDo not cut or restyle the wig, alter the costume, wash it, or use permanent adhesives.'
  }
})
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

// A theme-specific gradient sits above both bundled and administrator-uploaded photos.
const feature = (key, view, alt) => {
  const item = stock.find((entry) => entry.id === 'cosplay-' + key)
  const photo = item.photos[view - 1]
  return { id: key, item: item.id, alt, day: photo, night: photo }
}
export const defaultBanner = {
  seconds: 5,
  slides: [
    feature('nicole', 3, 'Nicole Demara in her pink and blue Cunning Cutie outfit'),
    feature('frieren', 2, 'Frieren exploring the forest in a white and gold cape'),
    feature('rengoku', 2, 'Kyojuro Rengoku in a flame-edged haori against a gold backdrop')
  ]
}
