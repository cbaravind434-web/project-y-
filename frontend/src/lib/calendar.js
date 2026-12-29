import { clinicDateTime } from './clinicTime.js'
import { formatDate } from './format.js'

export function localDate(date = new Date()) {
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map((part) => String(part).padStart(2, '0'))
    .join('-')
}

/** Seven calendar days starting at a YYYY-MM-DD clinic date. */
export function getUpcomingDays(todayDate) {
  const [year, month, day] = todayDate.split('-').map(Number)
  return Array.from({ length: 7 }, (_, index) => {
    const date = new Date(year, month - 1, day + index)
    return {
      date,
      day: formatDate(date, { weekday: 'short' }),
      number: date.getDate(),
      month: formatDate(date, { month: 'short' }),
    }
  })
}

function calendarTimestamp(date) {
  return date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z')
}

// RFC 5545 text values escape backslashes, separators, and line breaks.
function calendarText(value) {
  return String(value ?? '')
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n')
}

export function appointmentCalendar(appointment, durationMinutes = 30, { now = new Date(), host = 'wellnest.local' } = {}) {
  const start = clinicDateTime(appointment.date, appointment.time)
  const end = new Date(start.getTime() + durationMinutes * 60_000)
  const video = appointment.visit_type === 'Video call'
  const alarms = ['PT24H', 'PT1H'].flatMap((leadTime) => [
    'BEGIN:VALARM',
    `TRIGGER:-${leadTime}`,
    'ACTION:DISPLAY',
    `DESCRIPTION:${calendarText(`Wellnest appointment with ${appointment.doctor}`)}`,
    'END:VALARM',
  ])
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Wellnest//Appointment Reminder//EN',
    'BEGIN:VEVENT',
    `UID:wellnest-${appointment.id}@${host}`,
    `DTSTAMP:${calendarTimestamp(now)}`,
    `DTSTART:${calendarTimestamp(start)}`,
    `DTEND:${calendarTimestamp(end)}`,
    `SUMMARY:${calendarText(`${video ? 'Video visit' : 'Appointment'} with ${appointment.doctor}`)}`,
    `LOCATION:${calendarText(video ? 'Online video visit' : appointment.clinic)}`,
    `DESCRIPTION:${calendarText(`${appointment.visit_type} with ${appointment.doctor}.\nBooking reference: ${appointment.id}`)}`,
    ...alarms,
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ].join('\r\n')
}

export function appointmentCalendarUrl(appointment, durationMinutes) {
  const calendar = appointmentCalendar(appointment, durationMinutes, { host: window.location.hostname || 'wellnest.local' })
  return `data:text/calendar;charset=utf-8,${encodeURIComponent(calendar)}`
}
