import { useEffect, useRef } from 'react'
import Icon from './Icon.jsx'
import { appointmentCalendarUrl } from './lib/calendar.js'
import { formatDate, formatTime } from './lib/format.js'

export default function AppointmentConfirmation({ appointment, onReturn }) {
  const heading = useRef(null)
  const visitDate = new Date(`${appointment.date}T${appointment.time}:00`)
  const details = [
    ['Doctor', appointment.doctor],
    ['Date', formatDate(visitDate)],
    ['Time', formatTime(visitDate)],
    ['Visit type', appointment.visit_type],
    ['Location', appointment.visit_type === 'Video call' ? 'Online' : appointment.clinic],
    ['Booking reference', appointment.id],
  ]

  useEffect(() => {
    heading.current.focus()
  }, [])

  return (
    <section className="confirmation-card" aria-labelledby="confirmation-heading">
      <span className="confirmation-icon"><Icon name="check" size={28} /></span>
      <h1 id="confirmation-heading" ref={heading} tabIndex={-1}>Appointment confirmed</h1>
      <dl className="confirmation-details">
        {details.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <div className="confirmation-reminder">
        <a
          href={appointmentCalendarUrl(appointment, appointment.duration_minutes)}
          download={`wellnest-appointment-${appointment.id}.ics`}
          aria-describedby="appointment-reminder-help"
        >
          Download calendar reminder
        </a>
        <p id="appointment-reminder-help">Save the downloaded event in your calendar for alerts 24 hours and 1 hour before your appointment.</p>
      </div>
      <button className="confirm-button confirmation-return" type="button" onClick={onReturn}>
        Back to appointments <Icon name="arrow" size={17} />
      </button>
    </section>
  )
}

