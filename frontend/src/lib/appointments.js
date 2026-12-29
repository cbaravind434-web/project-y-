let demoSession

export async function appointmentRequest(path, accessToken, { demoDoctor, body, ...options } = {}) {
  const headers = {}
  if (accessToken) {
    headers.Authorization = `Bearer ${accessToken}`
  } else {
    if (!demoSession) {
      const key = 'wellnest-demo-appointment-session'
      try {
        demoSession = localStorage.getItem(key) || crypto.randomUUID()
        localStorage.setItem(key, demoSession)
      } catch {
        demoSession ||= crypto.randomUUID()
      }
    }
    headers['X-Demo-Session'] = demoSession
    if (demoDoctor) headers['X-Demo-Doctor'] = demoDoctor
  }
  if (body) headers['Content-Type'] = 'application/json'
  return fetch(`/api${path}`, {
    ...options,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  })
}
