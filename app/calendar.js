const stamp = (e) => e.date.replaceAll('-', '') + 'T' + e.hour
const title = (e) => e.type + ' • ' + e.booking.name + ' | Rent-A-Cos'
export function google(e) {
  const query = new URLSearchParams({
    action: 'TEMPLATE',
    text: title(e),
    dates: stamp(e) + '0000Z/' + stamp(e) + '3000Z',
    location: e.booking.location,
    details: 'Cosplay rental • ' + e.booking.id.slice(0, 8)
  })
  return 'https://calendar.google.com/calendar/render?' + query
}
function escape(s) {
  return s
    .replaceAll('\\', '\\\\')
    .replaceAll('\n', '\\n')
    .replaceAll(',', '\\,')
    .replaceAll(';', '\\;')
    .replaceAll('\r', '')
}
function fold(line) {
  let result = '',
    len = 0
  for (const c of line) {
    const n = new TextEncoder().encode(c).length
    if (len + n > 74) {
      result += '\r\n '
      len = 1
    }
    result += c
    len += n
  }
  return result
}
export function ics(events) {
  const stampNow = new Date().toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z'
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Rent-A-Cos//Rentals//EN',
    'CALSCALE:GREGORIAN'
  ]
  for (const e of events)
    lines.push(
      'BEGIN:VEVENT',
      'UID:' + e.id + '@rent-a-cos',
      'DTSTAMP:' + stampNow,
      'DTSTART:' + stamp(e) + '0000Z',
      'DTEND:' + stamp(e) + '3000Z',
      'SUMMARY:' + escape(title(e)),
      'LOCATION:' + escape(e.booking.location),
      'END:VEVENT'
    )
  lines.push('END:VCALENDAR', '')
  return lines.map(fold).join('\r\n')
}
