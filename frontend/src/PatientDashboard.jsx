import { useState } from 'react'

const patient = {
  name: 'Jordan Davis',
  initials: 'JD',
  place: 'Bengaluru, Karnataka',
  bloodGroup: 'O+',
  healthStatus: 'Stable',
  currentConditions: ['Seasonal allergic rhinitis'],
  currentPrescriptions: ['Sample prescription'],
  medicalHistory: ['Childhood asthma', 'Appendectomy in 2018'],
  allergies: ['Penicillin', 'Pollen'],
}

const healthLevels = ['Stable', 'Needs attention', 'Critical']

function profileText(value, fallback) {
  return typeof value === 'string' && value.trim() ? value.trim() : fallback
}

export default function PatientDashboard({ user }) {
  const [today] = useState(() => new Intl.DateTimeFormat('en-IN', { dateStyle: 'long' }).format(new Date()))
  const metadata = user?.user_metadata
  const name = user ? profileText(metadata?.full_name, user.email || 'Patient') : patient.name
  const initials = user ? name.split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase() : patient.initials
  const place = user ? profileText(metadata?.place, 'Not provided') : patient.place
  const bloodGroup = user ? profileText(metadata?.blood_group, 'Not provided') : patient.bloodGroup
  const age = Number.isInteger(metadata?.age) ? metadata.age : 'Not provided'

  return (
    <section className="patient-dashboard" id="patient" aria-labelledby="patient-title">
      <header className="patient-dashboard-header">
        <h1 id="patient-title">Patient dashboard</h1>
        <p>{user ? 'Your patient profile' : 'Sample patient profile'}</p>
      </header>

      <section className="patient-card patient-profile" aria-labelledby="patient-name">
        <div className="profile-avatar patient-avatar" aria-hidden="true">{initials}</div>
        <div>
          <h2 id="patient-name">{name}</h2>
          <dl className="patient-facts">
            <div><dt>Location</dt><dd>{place}</dd></div>
            <div><dt>Blood group</dt><dd>{bloodGroup}</dd></div>
            {user && <div><dt>Age</dt><dd>{age}</dd></div>}
          </dl>
        </div>
      </section>

      {!user && <div className="patient-health-grid">
        <section className="patient-card patient-health-status" aria-labelledby="patient-health-status">
          <h2 id="patient-health-status">Health status</h2>
          <p>Current status <strong>{patient.healthStatus}</strong></p>
          <ul aria-label="Health status levels">
            {healthLevels.map((level) => (
              <li key={level} aria-current={level === patient.healthStatus ? 'true' : undefined}>
                {level}
              </li>
            ))}
          </ul>
        </section>
        <section className="patient-card" aria-labelledby="patient-prescriptions">
          <h2 id="patient-prescriptions">Current prescriptions</h2>
          <p className="patient-card-date">As of {today}</p>
          <ul>
            {patient.currentPrescriptions.map((entry) => <li key={entry}>{entry}</li>)}
          </ul>
        </section>
        <section className="patient-card" aria-labelledby="patient-conditions">
          <h2 id="patient-conditions">Current conditions</h2>
          <ul>
            {patient.currentConditions.map((entry) => <li key={entry}>{entry}</li>)}
          </ul>
        </section>
        <section className="patient-card" aria-labelledby="patient-history">
          <h2 id="patient-history">Medical history</h2>
          <ul>
            {patient.medicalHistory.map((entry) => <li key={entry}>{entry}</li>)}
          </ul>
        </section>
        <section className="patient-card" aria-labelledby="patient-allergies">
          <h2 id="patient-allergies">Allergies</h2>
          <ul>
            {patient.allergies.map((entry) => <li key={entry}>{entry}</li>)}
          </ul>
        </section>
      </div>}

      <a className="confirm-button patient-book-link" href="#book">Book an appointment</a>
    </section>
  )
}
