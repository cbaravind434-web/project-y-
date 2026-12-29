import { useState } from 'react'
import { formatDateTime, formatFee } from './lib/format.js'
import { portalRequest, usePortalResource } from './lib/portal.js'

function ApplicationReview({ application, accessToken, onReviewed }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [completed, setCompleted] = useState(null)
  const [confirmingApproval, setConfirmingApproval] = useState(false)
  const current = completed ?? application

  async function review(event) {
    event.preventDefault()
    if (busy) return
    const status = event.nativeEvent.submitter?.value
    if (!status) return
    const note = String(new FormData(event.currentTarget).get('note')).trim()
    if (status === 'rejected' && !note) {
      setError('Add a reason so the doctor knows what to correct.')
      return
    }
    // Approval grants doctor access, so it takes a second, deliberate click.
    if (status === 'approved' && !confirmingApproval) {
      setError('')
      setConfirmingApproval(true)
      return
    }
    setConfirmingApproval(false)
    setBusy(true)
    setError('')
    try {
      const saved = await portalRequest(`/admin/doctor-applications/${application.id}/review`, accessToken, {
        method: 'PUT', body: { status, note, version: application.version },
      })
      setCompleted(saved)
      onReviewed()
    } catch (failure) {
      setError(failure.message || 'Could not save this decision. Try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <article className="application-card">
      <header><h3>{current.full_name}</h3><span className={`application-badge ${current.status}`}>{current.status}</span></header>
      <p>{current.specialty} · {current.email}</p>
      <dl className="application-facts">
        <div><dt>Qualifications</dt><dd>{current.qualifications}</dd></div>
        <div><dt>Medical registration</dt><dd>{current.registration_number} · {current.registration_authority}</dd></div>
        <div><dt>Experience</dt><dd>{current.experience_years} years</dd></div>
        <div><dt>Clinic</dt><dd>{current.clinic} · {current.location}</dd></div>
        <div><dt>Consultation fee</dt><dd>{formatFee(current.consultation_fee)}</dd></div>
        <div><dt>Submitted</dt><dd>{formatDateTime(new Date(current.submitted_at))}</dd></div>
        {current.bio && <div><dt>About</dt><dd>{current.bio}</dd></div>}
        {current.review_note && <div><dt>Review note</dt><dd>{current.review_note}</dd></div>}
      </dl>
      {current.status === 'pending' && <form onSubmit={review}>
        <fieldset disabled={busy}>
          <legend>Review application</legend>
          <label>Review note (required for rejection)<textarea name="note" maxLength={2000} rows={3} /></label>
          {confirmingApproval ? (
            <div className="confirm-step" role="group" aria-labelledby={`approve-${current.id}`}>
              <p id={`approve-${current.id}`}><strong>Approve {current.full_name}?</strong> They will get doctor access, and patients will be able to book them.</p>
              <div className="application-actions">
                <button type="submit" className="confirm-button" value="approved" autoFocus>Yes, approve doctor</button>
                <button type="button" className="text-button" onClick={() => setConfirmingApproval(false)}>Cancel</button>
              </div>
            </div>
          ) : (
            <div className="application-actions">
              <button type="submit" className="confirm-button" value="approved">Approve doctor</button>
              <button type="submit" className="text-button reject-button" value="rejected">Request changes</button>
            </div>
          )}
        </fieldset>
      </form>}
      {busy && <p role="status">Saving decision…</p>}
      {error && <p role="alert">{error}</p>}
    </article>
  )
}

export default function DoctorApplications({ accessToken }) {
  const { data, error, loading, reload } = usePortalResource('/admin/doctor-applications', accessToken)
  const [filter, setFilter] = useState('pending')
  const applications = data?.filter((entry) => entry.status === filter)
  return (
    <section className="patient-card doctor-applications" aria-labelledby="doctor-applications-title">
      <div className="doctor-schedule-header">
        <div><h2 id="doctor-applications-title">Doctor applications</h2><p>Review credentials before granting doctor access.</p></div>
        <button className="text-button" type="button" onClick={reload} disabled={loading}>{loading ? 'Loading…' : 'Refresh applications'}</button>
      </div>
      <label className="application-filter">Show<select value={filter} onChange={(event) => setFilter(event.target.value)}>
        <option value="pending">Pending approval</option><option value="approved">Approved</option><option value="rejected">Changes requested</option>
      </select></label>
      {error && <p role="alert">{error}</p>}
      {!data && loading && <p role="status">Loading doctor applications…</p>}
      {applications?.length === 0 && <p>No {filter === 'rejected' ? 'rejected' : filter} applications.</p>}
      {applications?.map((entry) => <ApplicationReview key={`${entry.id}:${entry.version}`} application={entry} accessToken={accessToken} onReviewed={reload} />)}
    </section>
  )
}
