import { stock, defaultBanner, booked } from '../app/shared.js'

// Old catalogs were stored inside the shop JSON. Only retire the unedited, bundled
// records. New IDs keep ratings, reservations and favorites tied to the old costume.
const originalNames = [
  'Raiden Shogun',
  'Satoru Gojo',
  'Yor Forger',
  'Saber',
  'Yae Miko',
  'Howl',
  'Forest Elf',
  'Doctor Strange',
  'Elsa',
  'Celestial Witch',
  'Roronoa Zoro',
  'Hatsune Miku'
]
const originalSlides = [
  ['garden', 'garden-day', 'garden', 'Yae Miko in a lotus garden', 4],
  ['meadow', 'meadow-0', 'meadow-1', 'Howl in a flower meadow', 5],
  ['wisteria', 'wisteria-0', 'wisteria-1', 'Raiden Shogun under wisteria', 0]
]
function originalSample(item) {
  const i = originalNames.indexOf(item.name)
  if (i < 0 || item.id !== 'costume-' + i || item.owner !== 'studio') return false
  // Saving a listing in the editor always sets condition, even if its cover did not change.
  if (item.condition || item.created || item.status !== 'Open to Rent') return false
  const photos = ['outfit', 'garment', 'detail'].map((view) => '/images/' + view + '-' + i + '.webp')
  return (
    item.photo === photos[0] && (!item.photos || JSON.stringify(item.photos) === JSON.stringify(photos))
  )
}

export function updateSamples(shop) {
  if (shop.photoCatalog === 1) return false
  const active = new Set(
    shop.rentals
      .filter((r) => r.status === 'Pending' || booked(r) || (r.status === 'Returned' && !r.completedAt))
      .map((r) => r.item)
  )
  const hasSamples = shop.items.some(originalSample)
  if (hasSamples) {
    shop.items = shop.items.filter((item) => !originalSample(item) || active.has(item.id))
    for (const item of stock) {
      if (!shop.items.some((x) => x.id === item.id)) shop.items.push(structuredClone(item))
    }
  }
  // Preserve the chosen interval, slide order, custom images and links.
  for (const slide of shop.banner?.slides || []) {
    const index = originalSlides.findIndex(([id]) => id === slide.id)
    if (index < 0) continue
    const [, day, night, alt, number] = originalSlides[index]
    if (
      slide.day !== '/images/' + day + '.webp' ||
      slide.night !== '/images/' + night + '.webp' ||
      slide.alt !== alt ||
      slide.item !== 'costume-' + number
    )
      continue
    const next = defaultBanner.slides[index]
    Object.assign(slide, next, { item: shop.items.some((x) => x.id === next.item) ? next.item : '' })
  }
  shop.photoCatalog = 1
  return true
}
