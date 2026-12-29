// Appointment dates and times are clinic wall-clock values. Keep this in sync
// with WELLNEST_CLINIC_TIMEZONE on the API.
export const clinicTimeZone = import.meta.env?.VITE_CLINIC_TIMEZONE || 'Asia/Kolkata'

function zonedParts(date, timeZone) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(date)
  return Object.fromEntries(parts.map(({ type, value }) => [type, value]))
}

/** The clinic's current date (YYYY-MM-DD) and time (HH:MM). */
export function clinicNow(now = new Date(), timeZone = clinicTimeZone) {
  const parts = zonedParts(now, timeZone)
  return { date: `${parts.year}-${parts.month}-${parts.day}`, time: `${parts.hour}:${parts.minute}` }
}

function offsetMilliseconds(utcMilliseconds, timeZone) {
  const parts = zonedParts(new Date(utcMilliseconds), timeZone)
  const wall = Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute, +parts.second)
  return wall - Math.floor(utcMilliseconds / 1000) * 1000
}

/** The exact instant of a clinic wall-clock date and time. */
export function clinicDateTime(date, time, timeZone = clinicTimeZone) {
  const [year, month, day] = date.split('-').map(Number)
  const [hour, minute] = time.split(':').map(Number)
  const wall = Date.UTC(year, month - 1, day, hour, minute)
  const guess = wall - offsetMilliseconds(wall, timeZone)
  // A second pass corrects the guess when it lands across a daylight-saving change.
  return new Date(wall - offsetMilliseconds(guess, timeZone))
}

/**
 * True when the viewer's device clock reads differently from the clinic's.
 * Compares clock readings, not zone names, because devices may report an alias
 * such as Asia/Calcutta for Asia/Kolkata.
 */
export function differsFromClinicTime(now = new Date(), timeZone = clinicTimeZone) {
  const pad = (value) => String(value).padStart(2, '0')
  const device = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}`
  const clinic = clinicNow(now, timeZone)
  return device !== `${clinic.date} ${clinic.time}`
}

/** A readable clinic timezone name, such as India Standard Time. */
export function clinicTimeZoneName(timeZone = clinicTimeZone) {
  const part = new Intl.DateTimeFormat('en-IN', { timeZone, timeZoneName: 'long' })
    .formatToParts(new Date())
    .find(({ type }) => type === 'timeZoneName')
  return part?.value ?? timeZone
}
