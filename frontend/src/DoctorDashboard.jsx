import { useEffect, useState } from 'react'

function localDate() {
  const today = new Date()
  return [today.getFullYear(), today.getMonth() + 1, today.getDate()]
    .map((part) => String(part).padStart(2, '0'))
    .join('-')
}

function formatTime(date, time) {
  return new Date(`${date}T${time}:00`).toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
  })
}

export default function DoctorDashboard({ doctor }) {
  const today = localDate()
  const [selectedDate, setSelectedDate] = useState(today)
  const [appointments, setAppointments] = useState(null)
  const [loadError, setLoadError] = useState(false)

  useEffect(() => {
    const controller = new AbortController()
    async function loadSchedule() {
      try {
        const response = await fetch('/api/appointments', { signal: controller.signal })
        if (!response.ok) throw new Error('Could not load appointments.')
        const bookings = await response.json()
        if (!controller.signal.aborted) setAppointments(bookings)
      } catch {
        if (!controller.signal.aborted) setLoadError(true)
      }
    }
    loadSchedule()
    return () => controller.abort()
  }, [])

  const schedule = appointments?.filter((booking) =>
    booking.doctor === doctor.name && booking.date === selectedDate,
  )
  const selectedDay = new Date(`${selectedDate}T00:00:00`)
  const dayLabel = selectedDay.toLocaleDateString('en-US', { dateStyle: 'full' })

  return (
    <section className="doctor-dashboard" aria-labelledby="doctor-dashboard-title">
      <header className="doctor-workspace-header">
        <div>
          <h1 id="doctor-dashboard-title">Doctor dashboard</h1>
          <p>{doctor.name} · {doctor.specialty}</p>
        </div>
        <span className={`doctor-avatar ${doctor.color}`} aria-hidden="true">{doctor.initials}</span>
      </header>

      <section className="patient-card doctor-schedule" aria-labelledby="doctor-schedule-title">
        <div className="doctor-schedule-header">
          <div>
            <h2 id="doctor-schedule-title">{selectedDate === today ? 'Today’s appointments' : 'Scheduled appointments'}</h2>
            <p className="doctor-schedule-date">{dayLabel}</p>
          </div>
          <div className="doctor-schedule-filters">
            <label>
              Schedule date
              <input
                type="date"
                min={today}
                value={selectedDate}
                onChange={(event) => setSelectedDate(event.target.value || today)}
              />
            </label>
            <button className="text-button doctor-today-button" type="button" onClick={() => setSelectedDate(today)}>
              Today
            </button>
          </div>
        </div>

        {loadError ? (
          <p role="alert">Could not load the schedule. Refresh the page to try again.</p>
        ) : schedule === undefined ? (
          <p role="status">Loading the schedule…</p>
        ) : schedule.length === 0 ? (
          <p role="status">You have no appointments on this date.</p>
        ) : (
          <>
            <dl className="doctor-schedule-totals">
              <div><dt>Confirmed</dt><dd>{schedule.length}</dd></div>
              <div><dt>In person</dt><dd>{schedule.filter(({ visit_type }) => visit_type === 'In person').length}</dd></div>
              <div><dt>Video calls</dt><dd>{schedule.filter(({ visit_type }) => visit_type === 'Video call').length}</dd></div>
            </dl>
            <ol className="doctor-schedule-list" aria-label="Appointments in time order">
              {schedule.map(({ id, date, time, clinic, visit_type: visitType }) => (
                <li key={id}>
                  <time className="doctor-schedule-time" dateTime={`${date}T${time}`}>
                    {formatTime(date, time)}
                  </time>
                  <div>
                    <h3>{visitType === 'Video call' ? 'Video consultation' : 'In-person consultation'}</h3>
                    <p>{visitType === 'Video call' ? 'Online' : clinic}</p>
                  </div>
                  <span className="doctor-schedule-reference">Confirmed · Booking #{id}</span>
                </li>
              ))}
            </ol>
            <p>Patient names are unavailable for these demo bookings.</p>
          </>
        )}
      </section>
    </section>
  )
}
