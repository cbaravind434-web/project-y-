import assert from 'node:assert/strict'
import { test } from 'node:test'
import { appointmentCalendar, getUpcomingDays } from '../src/lib/calendar.js'
import { clinicDateTime, clinicNow, differsFromClinicTime } from '../src/lib/clinicTime.js'
import { formatDate, formatFee } from '../src/lib/format.js'

test('clinic time follows the clinic timezone, not the device', () => {
  const instant = new Date('2026-03-10T20:00:00Z')
  assert.deepEqual(clinicNow(instant, 'Asia/Kolkata'), { date: '2026-03-11', time: '01:30' })
  assert.deepEqual(clinicNow(instant, 'America/New_York'), { date: '2026-03-10', time: '16:00' })
})

test('clinic wall-clock times convert to the exact instant, including across daylight saving', () => {
  assert.equal(clinicDateTime('2026-03-11', '09:00', 'Asia/Kolkata').toISOString(), '2026-03-11T03:30:00.000Z')
  assert.equal(clinicDateTime('2026-03-07', '09:00', 'America/New_York').toISOString(), '2026-03-07T14:00:00.000Z')
  assert.equal(clinicDateTime('2026-03-09', '09:00', 'America/New_York').toISOString(), '2026-03-09T13:00:00.000Z')
})

test('the booking calendar starts on the clinic date and spans a week', () => {
  const days = getUpcomingDays('2026-12-30')
  assert.equal(days.length, 7)
  assert.deepEqual([days[0].number, days[1].number, days[2].number], [30, 31, 1])
})

test('calendar reminders include the end time, doctor, location, and escaped text', () => {
  const calendar = appointmentCalendar({
    id: 42, doctor: 'Dr. Maya Chen', date: '2026-03-11', time: '09:00',
    visit_type: 'In person', clinic: 'Willow Clinic, Indiranagar; Bengaluru',
  }, 30, { now: new Date('2026-03-01T00:00:00Z'), host: 'example.test' })
  const lines = calendar.split('\r\n')
  assert.ok(lines.includes('DTSTART:20260311T033000Z'))
  assert.ok(lines.includes('DTEND:20260311T040000Z'))
  assert.ok(lines.includes('SUMMARY:Appointment with Dr. Maya Chen'))
  assert.ok(lines.includes('LOCATION:Willow Clinic\\, Indiranagar\\; Bengaluru'))
  assert.ok(lines.includes('DESCRIPTION:In person with Dr. Maya Chen.\\nBooking reference: 42'))
  assert.ok(lines.includes('UID:wellnest-42@example.test'))
})

test('video reminders use an online location', () => {
  const calendar = appointmentCalendar({
    id: 7, doctor: 'Dr. Aisha Patel', date: '2026-03-11', time: '15:00', visit_type: 'Video call', clinic: 'Secure video visit',
  })
  assert.ok(calendar.includes('\r\nSUMMARY:Video visit with Dr. Aisha Patel\r\n'))
  assert.ok(calendar.includes('\r\nLOCATION:Online video visit\r\n'))
})

test('the clinic-time note compares clock readings, so timezone aliases do not trigger it', () => {
  const instant = new Date('2026-03-10T20:00:00Z')
  assert.equal(differsFromClinicTime(instant, Intl.DateTimeFormat().resolvedOptions().timeZone), false)
  // Kiritimati is UTC+14, so its clock differs from almost every device.
  const deviceZone = Intl.DateTimeFormat().resolvedOptions().timeZone
  assert.equal(differsFromClinicTime(instant, 'Pacific/Kiritimati'), deviceZone !== 'Pacific/Kiritimati')
})

test('fees show in rupees with Indian digit grouping', () => {
  assert.equal(formatFee(150000), '₹1,50,000')
  assert.equal(formatDate(new Date(2026, 11, 29)), 'Tuesday, 29 December 2026')
})
