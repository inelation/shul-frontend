// Defaults for the New Auction form on /admin/auctions.
//
// Event date = the upcoming Saturday (today if today is Saturday in Eastern).
// Bidding ends at = upcoming Friday (today if Friday) at three hours before
// sunset, NYC reference, formatted as Eastern wall-clock since the backend
// parses datetime-local in the shul's configured timezone.

const NYC_LAT = 40.7128
const NYC_LNG = -74.0060
const EASTERN_TZ = 'America/New_York'
const RAD = Math.PI / 180

// NOAA approximate sunset (zenith = 90.833°) for the calendar date of `date`
// at the given location. Returns the UTC instant of sunset. Accurate to
// roughly a minute — fine for a pre-fill default the admin can adjust.
function sunsetUtc(date: Date, lat: number, lng: number): Date {
  const dayUtcMs = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate())
  const julian = dayUtcMs / 86400000 + 2440587.5
  // NOAA's standard form. Using floor with a midnight-UTC anchor would
  // round to the previous solar day and shift the result back ~24h.
  const n = Math.ceil(julian - 2451545.0 + 0.0008)
  const J = n - lng / 360.0
  const M = ((357.5291 + 0.98560028 * J) % 360 + 360) % 360
  const C =
    1.9148 * Math.sin(M * RAD) +
    0.0200 * Math.sin(2 * M * RAD) +
    0.0003 * Math.sin(3 * M * RAD)
  const lambda = ((M + C + 180 + 102.9372) % 360 + 360) % 360
  const Jtransit =
    2451545.0 + J + 0.0053 * Math.sin(M * RAD) - 0.0069 * Math.sin(2 * lambda * RAD)
  const sinDelta = Math.sin(lambda * RAD) * Math.sin(23.44 * RAD)
  const cosDelta = Math.cos(Math.asin(sinDelta))
  const cosOmega =
    (Math.sin(-0.833 * RAD) - Math.sin(lat * RAD) * sinDelta) /
    (Math.cos(lat * RAD) * cosDelta)
  if (cosOmega < -1 || cosOmega > 1) {
    // Polar day/night — won't happen in NYC. Fallback: 18:00 UTC.
    return new Date(dayUtcMs + 18 * 3600 * 1000)
  }
  const omega = Math.acos(cosOmega) / RAD
  const Jset = Jtransit + omega / 360
  return new Date((Jset - 2440587.5) * 86400000)
}

function dayOfWeekInTz(date: Date, tz: string): number {
  const w = new Intl.DateTimeFormat('en-US', { timeZone: tz, weekday: 'short' }).format(date)
  return ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(w)
}

function ymdInTz(date: Date, tz: string): { y: number; m: number; d: number } {
  const [y, m, d] = new Intl.DateTimeFormat('en-CA', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  })
    .format(date)
    .split('-')
    .map(Number)
  return { y, m, d }
}

function formatDateTimeLocalInTz(date: Date, tz: string): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(date)
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? ''
  // en-CA can emit "24" for midnight; normalize.
  const hour = get('hour') === '24' ? '00' : get('hour')
  return `${get('year')}-${get('month')}-${get('day')}T${hour}:${get('minute')}`
}

export type ShabbatDefaults = {
  name: string
  type: 'shabbat'
  eventDate: string // YYYY-MM-DD (Saturday in Eastern)
  endsAt: string    // YYYY-MM-DDTHH:MM (Friday at sunset-3h, Eastern wall clock)
}

export function shabbatDefaults(now: Date = new Date()): ShabbatDefaults {
  const dow = dayOfWeekInTz(now, EASTERN_TZ)
  const offsetToFriday = dow <= 5 ? 5 - dow : 5 + 7 - dow

  // Anchor the Friday/Saturday calculations on the Eastern calendar date.
  // Use noon UTC (≈ 7-8 AM Eastern) so the resulting Date round-trips back
  // to the same calendar day in `ymdInTz(..., EASTERN_TZ)` — anchoring at
  // 00:00 UTC would land at ~8 PM the previous day in Eastern and shift
  // both eventDate and the sunset reference back by one day.
  const today = ymdInTz(now, EASTERN_TZ)
  const fridayUtcAnchor = Date.UTC(today.y, today.m - 1, today.d, 12) + offsetToFriday * 86400000
  const friday = new Date(fridayUtcAnchor)
  const saturday = new Date(fridayUtcAnchor + 86400000)

  const sunset = sunsetUtc(friday, NYC_LAT, NYC_LNG)
  const endsAt = new Date(sunset.getTime() - 3 * 3600 * 1000)

  const sat = ymdInTz(saturday, EASTERN_TZ)
  const eventDate = `${sat.y}-${String(sat.m).padStart(2, '0')}-${String(sat.d).padStart(2, '0')}`

  return {
    name: 'Upcoming Shabbat',
    type: 'shabbat',
    eventDate,
    endsAt: formatDateTimeLocalInTz(endsAt, EASTERN_TZ),
  }
}
