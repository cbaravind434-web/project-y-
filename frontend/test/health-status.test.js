import assert from 'node:assert/strict'
import { test } from 'node:test'
import { checkedOrgans, checkupHasStarted, latestHealthStatus, organSummary } from '../src/lib/healthStatus.js'

const visit = (id, date, time, health_status, organs) => ({
  id, date, time, doctor: `Dr. ${id}`, consultation: health_status === undefined ? null : { diagnosis: 'Checkup', health_status, organs },
})

test('the patient sees the status from their most recent assessed checkup', () => {
  const appointments = [
    visit('A', '2026-12-01', '09:00', 'needs_attention'),
    visit('B', '2026-12-20', '10:30', 'good'),
    visit('C', '2026-12-25', '09:00', null),
    visit('D', '2026-12-28', '15:00'),
  ]
  assert.deepEqual(latestHealthStatus(appointments), { status: 'good', organs: {}, doctor: 'Dr. B', date: '2026-12-20', time: '10:30' })
})

test('no status is shown until a doctor records a known level', () => {
  assert.equal(latestHealthStatus(null), null)
  assert.equal(latestHealthStatus([visit('A', '2026-12-01', '09:00', 'excellent')]), null)
})

test('a status can be recorded only once the visit has started', () => {
  const appointment = { date: '2026-12-29', time: '10:30' }
  assert.equal(checkupHasStarted(appointment, { date: '2026-12-29', time: '10:29' }), false)
  assert.equal(checkupHasStarted(appointment, { date: '2026-12-29', time: '10:30' }), true)
  assert.equal(checkupHasStarted(appointment, { date: '2026-12-30', time: '08:00' }), true)
})

test('an organ check alone counts as an assessment and keeps only known organs', () => {
  const appointments = [
    visit('A', '2026-12-01', '09:00', 'good'),
    visit('B', '2026-12-20', '10:30', null, { heart: 'good', liver: 'concern', spleen: 'good', lungs: 'bad' }),
  ]
  assert.deepEqual(latestHealthStatus(appointments), {
    status: null, organs: { heart: 'good', liver: 'concern' }, doctor: 'Dr. B', date: '2026-12-20', time: '10:30',
  })
  assert.deepEqual(checkedOrgans(undefined), {})
})

test('the doctor sees a short organ summary', () => {
  assert.equal(organSummary({}), '')
  assert.equal(organSummary({ heart: 'good', lungs: 'good' }), '2 checked · all healthy')
  assert.equal(organSummary({ heart: 'good', liver: 'concern' }), '2 checked · 1 needs attention')
  assert.equal(organSummary({ liver: 'concern', kidneys: 'concern' }), '2 checked · 2 need attention')
})
