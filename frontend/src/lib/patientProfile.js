import { useEffect, useState } from 'react'

export async function loadPatientProfile(client, userId, signupName, signal) {
  const profiles = client.from('patient_profiles')
  const findProfile = () => profiles.select('full_name').eq('id', userId).abortSignal(signal).maybeSingle()
  const existing = await findProfile()
  if (existing.error) throw existing.error
  if (existing.data || !signupName || signal.aborted) return existing.data

  // A retry or a second tab can arrive here before the first insert finishes.
  const { error } = await profiles
    .upsert({ id: userId, full_name: signupName }, { onConflict: 'id', ignoreDuplicates: true })
    .abortSignal(signal)
  if (error) throw error

  const saved = await findProfile()
  if (saved.error) throw saved.error
  if (!saved.data) throw new Error('The saved patient profile could not be read.')
  return saved.data
}

export function usePatientProfile(client, user) {
  const [result, setResult] = useState(null)
  const [attempt, setAttempt] = useState(0)
  const userId = user?.id
  const metadataName = user?.user_metadata?.full_name
  const signupName = typeof metadataName === 'string' ? metadataName.trim() : ''
  const nameToSave = Array.from(signupName).length <= 100 ? signupName : ''

  useEffect(() => {
    if (!client || !userId) return
    const controller = new AbortController()
    loadPatientProfile(client, userId, nameToSave, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setResult({ userId, data })
      })
      .catch(() => {
        if (!controller.signal.aborted) setResult({ userId, error: true })
      })
    return () => controller.abort()
  }, [client, userId, nameToSave, attempt])

  const current = result?.userId === userId ? result : null
  return {
    name: current?.data?.full_name || signupName || user?.email || 'Patient',
    error: current?.error ?? false,
    retry: () => {
      setResult(null)
      setAttempt((value) => value + 1)
    },
  }
}
