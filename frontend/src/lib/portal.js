import { useEffect, useState } from 'react'
import { appointmentRequest } from './appointments.js'
import { formatFee } from './format.js'

export async function portalRequest(path, accessToken, options) {
  const response = await appointmentRequest(path, accessToken, options)
  let data
  try {
    data = await response.json()
  } catch {
    // A proxy or gateway error page is HTML, not the API's JSON error format.
    const error = new Error(response.ok
      ? 'The server sent an unexpected response. Try again.'
      : 'The Wellnest server is unavailable. Try again shortly.')
    error.status = response.status
    throw error
  }
  if (!response.ok) {
    const error = new Error(typeof data.detail === 'string' ? data.detail : 'Check the required fields and try again.')
    error.status = response.status
    throw error
  }
  return data
}

export function usePortalResource(path, accessToken) {
  const [revision, setRevision] = useState(0)
  const [result, setResult] = useState(null)
  useEffect(() => {
    if (!path) return
    const controller = new AbortController()
    portalRequest(path, accessToken, { signal: controller.signal })
      .then((data) => {
        if (!controller.signal.aborted) setResult({ path, accessToken, revision, data })
      })
      .catch((error) => {
        if (!controller.signal.aborted) setResult({ path, accessToken, revision, error: error.message })
      })
    return () => controller.abort()
  }, [path, accessToken, revision])
  const current = result?.path === path && result?.accessToken === accessToken ? result : null
  return {
    data: current?.data,
    error: current?.error,
    loading: Boolean(path) && current?.revision !== revision,
    reload: () => setRevision((value) => value + 1),
  }
}

export function directoryDoctor(profile) {
  return {
    ...profile,
    name: profile.full_name,
    initials: profile.full_name.replace(/^Dr\.\s*/i, '').split(/\s+/).slice(0, 2).map((word) => word[0]).join('').toUpperCase(),
    color: 'mint',
    experience: `${profile.experience_years} years`,
    fee: formatFee(profile.consultation_fee),
  }
}
