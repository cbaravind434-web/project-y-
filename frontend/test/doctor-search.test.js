import assert from 'node:assert/strict'
import { test } from 'node:test'
import { filterDoctors } from '../src/lib/doctorSearch.js'

const doctors = [
  { id: 1, name: 'Dr. Maya Chen', specialty: 'Cardiologist', location: 'Indiranagar, Bengaluru, Karnataka' },
  { id: 2, name: 'Dr. Maya Chen', specialty: 'Dermatologist', location: 'Mumbai, Maharashtra' },
  { id: 3, name: 'Dr. Aisha Patel', specialty: 'Family physician', location: 'Whitefield, Bengaluru, Karnataka' },
  { id: 4, name: 'Dr. James Wilson', specialty: 'Dermatologist' },
]

test('patients can find doctors by city, area, or state', () => {
  assert.deepEqual(filterDoctors(doctors, '', 'Bengaluru').map(({ id }) => id), [1, 3])
  assert.deepEqual(filterDoctors(doctors, '', 'whitefield').map(({ id }) => id), [3])
  assert.deepEqual(filterDoctors(doctors, '', 'Maharashtra').map(({ id }) => id), [2])
})

test('location combines with name or specialty and distinguishes same-name doctors', () => {
  assert.deepEqual(filterDoctors(doctors, 'maya', 'Mumbai').map(({ id }) => id), [2])
  assert.deepEqual(filterDoctors(doctors, 'cardio', 'Bengaluru').map(({ id }) => id), [1])
  assert.deepEqual(filterDoctors(doctors, 'dermatologist', 'Bengaluru'), [])
})

test('search ignores capitalization and extra whitespace', () => {
  assert.deepEqual(filterDoctors(doctors, '  MAYA   CHEN ', ' BENGALURU,   KARNATAKA ').map(({ id }) => id), [1])
})

test('clearing filters restores doctors with and without location information', () => {
  assert.deepEqual(filterDoctors(doctors, '', ''), doctors)
  assert.deepEqual(filterDoctors(doctors, ' ', ' '), doctors)
  assert.deepEqual(filterDoctors([...doctors, { name: 'Example', specialty: 'Primary care', location: null }], '', 'Delhi'), [])
})

