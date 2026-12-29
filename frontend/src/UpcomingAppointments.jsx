import { ConsultationDetails } from './ConsultationDetails.jsx'
import { clinicNow } from './lib/clinicTime.js'
import { formatDate, formatTime } from './lib/format.js'
import { useAppointments } from './lib/useAppointments.js'

export default function UpcomingAppointments({ accessToken, includeHistory = false }) {
  const { appointments, error, loadedAt } = useAppointments(accessToken)
  const now = loadedAt && clinicNow(loadedAt)
  // Clinic dates and times are fixed-width strings, so they compare in time order.
  const visibleAppointments = includeHistory ? appointments : appointments?.filter(
    ({ date, time }) => `${date}T${time}` >= `${now.date}T${now.time}`,
  )

  return (
    <section className="upcoming-appointments" aria-label={includeHistory ? 'Appointment history' : 'Upcoming appointments'}>
      {error ? (
        <p className="upcoming-state" role="status">Could not load appointments.</p>
      ) : visibleAppointments == null ? (
        <p className="upcoming-state">Loading your visits…</p>
      ) : visibleAppointments.length === 0 ? (
        <p className="upcoming-state">{includeHistory ? 'You have no appointments yet.' : 'You don’t have any upcoming appointments.'}</p>
      ) : (
        <ul className="upcoming-list">
          {visibleAppointments.map(({ id, doctor, clinic, date, time, consultation }) => {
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
                  <strong>{formatDate(visitDate, { day: '2-digit' })}</strong>
                  <small>{formatDate(visitDate, { month: 'short' })}</small>
                </span>
                <span className="upcoming-doctor-avatar">{initials}</span>
                <span className="upcoming-info">
                  <strong>{doctor}</strong>
                  <small>{clinic} · {formatTime(visitDate)}</small>
                  {includeHistory && <small>{visitDate.getFullYear()} · Booking #{id}</small>}
                </span>
                {consultation && <ConsultationDetails consultation={consultation} />}
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
