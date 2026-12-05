export default function AdminDashboard({ doctors }) {
  return (
    <section className="admin-dashboard" aria-labelledby="admin-dashboard-title">
      <header className="admin-dashboard-header">
        <h1 id="admin-dashboard-title">Admin dashboard</h1>
        <p>Clinic directory and portal access</p>
      </header>

      <div className="patient-health-grid">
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

        <section className="patient-card" aria-labelledby="admin-access-title">
          <h2 id="admin-access-title">Portal access</h2>
          <dl className="admin-access-list">
            <div><dt>Patient</dt><dd>Health profile and appointment booking</dd></div>
            <div><dt>Doctor</dt><dd>Assigned appointment schedule</dd></div>
            <div><dt>Admin</dt><dd>Clinic directory and role overview</dd></div>
          </dl>
        </section>
      </div>
    </section>
  )
}
