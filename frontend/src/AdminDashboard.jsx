import DoctorApplications from './DoctorApplications.jsx'

export default function AdminDashboard({ doctors, accessToken }) {
  return (
    <section className="admin-dashboard" aria-labelledby="admin-dashboard-title">
      <header className="admin-dashboard-header">
        <h1 id="admin-dashboard-title">Admin dashboard</h1>
        <p>Doctor applications and clinic directory</p>
      </header>

      {accessToken ? <DoctorApplications accessToken={accessToken} /> : <p className="patient-card">Sign in as an administrator to review doctor applications. Demo mode shows the sample directory only.</p>}
      {!accessToken && <div className="patient-health-grid">
        <section className="patient-card" aria-labelledby="admin-directory-title">
          <h2 id="admin-directory-title">Doctor directory</h2>
          <ul className="admin-doctor-list">
            {doctors.map(({ name, specialty, initials, color }) => (
              <li key={name}>
                <span className={`doctor-avatar small ${color}`} aria-hidden="true">{initials}</span>
                <div><strong>{name}</strong><span>{specialty}</span></div>
              </li>
            ))}
          </ul>
        </section>
      </div>}
    </section>
  )
}
