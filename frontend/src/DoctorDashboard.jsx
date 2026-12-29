import { useState } from 'react'
import { ConsultationEditor } from './ConsultationDetails.jsx'
import { healthLevels, organSummary } from './lib/healthStatus.js'
import { useAppointments } from './lib/useAppointments.js'
import { clinicNow } from './lib/clinicTime.js'
import { formatDate, formatTime } from './lib/format.js'

export default function DoctorDashboard({ doctor, accessToken, demoDoctors, onDemoDoctorChange }) {
  const [today] = useState(() => clinicNow().date)
  const [selectedDate, setSelectedDate] = useState(today)
  const { appointments, updateConsultation, error: loadError } = useAppointments(accessToken, doctor.name)

  const schedule = appointments?.filter((booking) =>
    booking.doctor === doctor.name && booking.date === selectedDate,
  )
  const selectedDay = new Date(`${selectedDate}T00:00:00`)
  const dayLabel = formatDate(selectedDay)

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
            {demoDoctors && (
              <label>
                Demo doctor
                <select value={doctor.name} onChange={(event) => onDemoDoctorChange(event.target.value)}>
                  {demoDoctors.map(({ name }) => <option key={name}>{name}</option>)}
                </select>
              </label>
            )}
            <label>
              Schedule date
              <input
                type="date"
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
              {schedule.map((appointment) => {
                const { id, date, time, clinic, visit_type: visitType, patient_name: patientName } = appointment
                return (
                  <li key={id}>
                    <time className="doctor-schedule-time" dateTime={`${date}T${time}`}>
                      {formatTime(new Date(`${date}T${time}:00`))}
                    </time>
                    <div>
                      <h3>{patientName || 'Patient name not provided'}</h3>
                      <p>{visitType === 'Video call' ? 'Video consultation · Online' : `In-person consultation · ${clinic}`}</p>
                      {(healthLevels[appointment.consultation?.health_status] || organSummary(appointment.consultation?.organs)) && (
                        <p className="doctor-health-summary">
                          {[healthLevels[appointment.consultation?.health_status]?.label, organSummary(appointment.consultation?.organs)]
                            .filter(Boolean)
                            .join(' · ')}
                        </p>
                      )}
                    </div>
                    <span className="doctor-schedule-reference">Confirmed · Booking #{id}</span>
                    <ConsultationEditor appointment={appointment} accessToken={accessToken} doctor={doctor.name} onSave={updateConsultation} />
                  </li>
                )
              })}
            </ol>
          </>
        )}
      </section>
    </section>
  )
}
