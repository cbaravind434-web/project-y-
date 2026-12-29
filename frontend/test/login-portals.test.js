import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createServer } from 'vite'
import { canAccessPortal, loginPortal } from '../src/lib/loginPortals.js'
import { portalRequest } from '../src/lib/portal.js'

let server
let LoginPage

before(async () => {
  server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  LoginPage = (await server.ssrLoadModule('/src/LoginPage.jsx')).default
})

after(async () => { await server?.close() })

test('doctor and admin login URLs are separate from patient entry points', () => {
  assert.equal(loginPortal('/'), 'patient')
  assert.equal(loginPortal('/login'), 'patient')
  assert.equal(loginPortal('/doctor/login'), 'doctor')
  assert.equal(loginPortal('/doctor/login/'), 'doctor')
  assert.equal(loginPortal('/admin/login'), 'admin')
  assert.equal(loginPortal('/admin/login/'), 'admin')
  assert.equal(loginPortal('/patient/doctor/login'), 'patient')
})

test('only matching account roles can open each portal', () => {
  const allowed = {
    patient: ['patient'],
    doctor: ['doctor', 'doctor_applicant'],
    admin: ['admin'],
  }
  for (const portal of Object.keys(allowed)) {
    for (const role of ['patient', 'doctor', 'doctor_applicant', 'admin', undefined, 'unknown']) {
      assert.equal(canAccessPortal(portal, role), allowed[portal].includes(role), `${portal}: ${role}`)
    }
  }
  assert.equal(canAccessPortal(undefined, undefined), false)
  assert.equal(canAccessPortal('unknown', 'unknown'), false)
})

test('patient login does not advertise doctor or admin access', () => {
  const html = renderToStaticMarkup(createElement(LoginPage, { authAvailable: true }))
  assert.match(html, /Patient sign in/)
  assert.match(html, /Create an account/)
  assert.doesNotMatch(html, /doctor|admin|Account type|Demo role/i)
})

test('doctor login has its own entry and registration prompt', () => {
  const html = renderToStaticMarkup(createElement(LoginPage, { accountType: 'doctor', authAvailable: true }))
  assert.match(html, /Doctor sign in/)
  assert.match(html, /Create an account/)
  assert.match(html, /require admin approval/)
  assert.doesNotMatch(html, /Patient sign in|Account type/)
})

test('admin login does not offer public registration', () => {
  const html = renderToStaticMarkup(createElement(LoginPage, { accountType: 'admin', authAvailable: true }))
  assert.match(html, /Administrator sign in/)
  assert.doesNotMatch(html, /Create an account|Account type/)
})

test('booking shows location filtering and the doctors clinic locations', async () => {
  const { default: BookingPage } = await server.ssrLoadModule('/src/BookingPage.jsx')
  const html = renderToStaticMarkup(createElement(BookingPage, { setConfirmedAppointment() {} }))
  assert.match(html, /Location/)
  assert.match(html, /City, area, or state/)
  assert.match(html, /Bengaluru, Karnataka/)
  assert.match(html, /Mumbai, Maharashtra/)
  assert.match(html, /role="status"[^>]*>3 doctors found/)
})

test('booking waits for live availability before enabling confirmation', async () => {
  const { default: BookingPage } = await server.ssrLoadModule('/src/BookingPage.jsx')
  const html = renderToStaticMarkup(createElement(BookingPage, { setConfirmedAppointment() {} }))
  assert.match(html, /role="status"[^>]*>Checking available times/)
  assert.match(html, /<button[^>]+type="submit"[^>]+disabled=""[^>]*>Confirm appointment/)
  assert.doesNotMatch(html, /class="time-option/)
})

test('booking requests retain the conflict status needed to refresh availability', async (context) => {
  const message = 'This doctor is already booked at that time.'
  context.mock.method(globalThis, 'fetch', async () => Response.json({ detail: message }, { status: 409 }))
  await assert.rejects(portalRequest('/appointments', 'test-token', { method: 'POST' }), {
    status: 409,
    message,
  })
})

test('a non-JSON gateway error reports that the server is unavailable', async (context) => {
  context.mock.method(globalThis, 'fetch', async () => new Response('<html>Bad gateway</html>', { status: 502 }))
  await assert.rejects(portalRequest('/doctors', 'test-token'), {
    status: 502,
    message: 'The Wellnest server is unavailable. Try again shortly.',
  })
})
