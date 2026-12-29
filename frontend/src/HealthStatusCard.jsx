import BodyMap, { OrganList } from './BodyMap.jsx'
import { formatDate } from './lib/format.js'
import { healthLevels, latestHealthStatus } from './lib/healthStatus.js'
import { useAppointments } from './lib/useAppointments.js'

export default function HealthStatusCard({ accessToken }) {
  const { appointments, error } = useAppointments(accessToken)
  const latest = appointments && latestHealthStatus(appointments)
  const level = latest?.status && healthLevels[latest.status]

  return (
    <section className={`patient-card health-status-card ${latest?.status ?? 'unknown'}`} aria-labelledby="health-status-title">
      <BodyMap organs={latest?.organs} />
      <div className="health-status-text">
        <p className="health-status-kicker">Body health</p>
        {error ? (
          <>
            <h2 id="health-status-title">Status unavailable</h2>
            <p role="status">Could not load your health status. Refresh the page to try again.</p>
          </>
        ) : !appointments ? (
          <>
            <h2 id="health-status-title">Checking…</h2>
            <p role="status">Loading your latest checkup.</p>
          </>
        ) : latest ? (
          <>
            <h2 id="health-status-title">{level ? level.title : 'Your latest organ check'}</h2>
            {level && <p className="health-status-badge">{level.label}</p>}
            {level && <p>{level.message}</p>}
            <OrganList organs={latest.organs} />
            <p className="organ-key">On the diagram, yellow means needs attention and grey means not checked.</p>
            <p className="health-status-source">
              Recorded by {latest.doctor} after your visit on {formatDate(new Date(`${latest.date}T${latest.time}:00`), { dateStyle: 'medium' })}.
            </p>
          </>
        ) : (
          <>
            <h2 id="health-status-title">Not assessed yet</h2>
            <p>Your doctor checks your organs and records your health after your checkup. The results will show on this body diagram.</p>
          </>
        )}
      </div>
    </section>
  )
}
