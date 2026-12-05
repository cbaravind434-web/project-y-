import { useEffect, useState } from 'react'

export default function UpcomingAppointments({ bookingCount }) {
  const [appointments, setAppointments] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    fetch('/api/appointments', { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error('Could not load appointments.')
        return response.json()
      })
      .then((appointments) => {
        if (controller.signal.aborted) return
        setAppointments(appointments)
        setError('')
      })
      .catch(() => {
        if (!controller.signal.aborted) setError('Could not load appointments.')
      })
    return () => controller.abort()
  }, [bookingCount])

  return (
    <section className="upcoming-appointments" aria-label="Upcoming appointments">
      {error ? (
        <p className="upcoming-state" role="status">{error}</p>
      ) : appointments === null ? (
        <p className="upcoming-state">Loading your visits…</p>
      ) : appointments.length === 0 ? (
        <p className="upcoming-state">You don’t have any upcoming appointments.</p>
      ) : (
        <ul className="upcoming-list">
          {appointments.map(({ id, doctor, clinic, date, time }) => {
            const visitDate = new Date(`${date}T${time}:00`)
            const initials = doctor
              .replace(/^Dr\.\s*/i, '')
              .split(/\s+/)
              .map((part) => part[0])
              .join('')
              .slice(0, 2)

            return (
              <li className="upcoming-item" key={id}>
                <span className="upcoming-date">
                  <strong>{visitDate.toLocaleDateString('en-US', { day: '2-digit' })}</strong>
                  <small>{visitDate.toLocaleDateString('en-US', { month: 'short' })}</small>
                </span>
                <span className="upcoming-doctor-avatar">{initials}</span>
                <span className="upcoming-info">
                  <strong>{doctor}</strong>
                  <small>{clinic} · {visitDate.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}</small>
                </span>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
