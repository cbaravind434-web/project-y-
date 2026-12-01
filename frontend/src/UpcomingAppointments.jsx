import { useEffect, useState } from 'react'

export default function UpcomingAppointments() {
  const [appointments, setAppointments] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    fetch('/api/appointments')
      .then((response) => {
        if (!response.ok) throw new Error('Could not load appointments.')
        return response.json()
      })
      .then(setAppointments)
      .catch(() => setError('Could not load appointments.'))
  }, [])

  return (
    <section>
      <h2>Upcoming Appointments</h2>
      {error ? <p>{error}</p> : appointments === null ? <p>Loading…</p> : (
        <ul>
          {appointments.map(({ id, doctor, clinic, date }) => (
            <li key={id}>{doctor} · {clinic} · {date}</li>
          ))}
        </ul>
      )}
    </section>
  )
}