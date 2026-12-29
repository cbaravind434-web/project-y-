import { useEffect, useState } from 'react'
import { appointmentRequest } from './appointments.js'

export function useAppointments(accessToken, demoDoctor) {
  const [result, setResult] = useState(null)

  useEffect(() => {
    const controller = new AbortController()

    async function loadAppointments() {
      try {
        const response = await appointmentRequest('/my-appointments', accessToken, {
          demoDoctor,
          signal: controller.signal,
        })
        if (!response.ok) throw new Error('Could not load appointments.')
        const bookings = await response.json()
        if (!controller.signal.aborted) {
          setResult({ accessToken, demoDoctor, appointments: bookings, loadedAt: new Date(), error: false })
        }
      } catch {
        if (!controller.signal.aborted) {
          setResult({ accessToken, demoDoctor, appointments: null, error: true })
        }
      }
    }

    loadAppointments()
    return () => controller.abort()
  }, [accessToken, demoDoctor])

  function updateConsultation(id, consultation) {
    setResult((current) => current && ({
      ...current,
      appointments: current.appointments?.map((appointment) =>
        appointment.id === id ? { ...appointment, consultation } : appointment,
      ),
    }))
  }

  // Hide data from the previous account while its replacement request is pending.
  const current = result?.accessToken === accessToken && result?.demoDoctor === demoDoctor ? result : null
  return {
    appointments: current?.appointments ?? null,
    error: current?.error ?? false,
    loadedAt: current?.loadedAt,
    updateConsultation,
  }
}
