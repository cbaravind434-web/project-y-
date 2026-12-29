import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createClient } from '@supabase/supabase-js'
import { loadPatientProfile } from '../src/lib/patientProfile.js'

const userId = '2e14a42d-e07a-415f-8f49-8441a8e16d8b'

function profileClient(...responses) {
  const requests = []
  const client = createClient('https://wellnest.example', 'test-key', {
    auth: { autoRefreshToken: false, detectSessionInUrl: false, persistSession: false },
    global: {
      fetch: async (url, options) => {
        requests.push(new Request(url, options))
        return responses.shift()
      },
    },
  })
  return { client, requests }
}

test('uses the saved patient name without replacing it with signup metadata', async () => {
  const profile = { full_name: 'Saved name' }
  const { client, requests } = profileClient(Response.json([profile]))

  assert.deepEqual(await loadPatientProfile(client, userId, 'Signup name', new AbortController().signal), profile)
  assert.deepEqual(requests.map((request) => request.method), ['GET'])
  const url = new URL(requests[0].url)
  assert.equal(url.pathname, '/rest/v1/patient_profiles')
  assert.equal(url.searchParams.get('id'), `eq.${userId}`)
  assert.equal(url.searchParams.get('select'), 'full_name')
})

test('initializes a missing profile without overwriting a row created concurrently', async () => {
  const profile = { full_name: 'Saved by another request' }
  const { client, requests } = profileClient(Response.json([]), new Response(null, { status: 201 }), Response.json([profile]))

  assert.deepEqual(await loadPatientProfile(client, userId, 'Signup name', new AbortController().signal), profile)
  assert.deepEqual(requests.map((request) => request.method), ['GET', 'POST', 'GET'])
  const insert = requests[1]
  assert.equal(new URL(insert.url).searchParams.get('on_conflict'), 'id')
  assert.match(insert.headers.get('Prefer'), /resolution=ignore-duplicates/)
  assert.deepEqual(await insert.json(), { id: userId, full_name: 'Signup name' })
})

test('leaves a missing profile empty when the account has no signup name', async () => {
  const { client, requests } = profileClient(Response.json([]))

  assert.equal(await loadPatientProfile(client, userId, '', new AbortController().signal), null)
  assert.deepEqual(requests.map((request) => request.method), ['GET'])
})
