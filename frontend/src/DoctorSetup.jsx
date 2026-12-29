import { useState } from 'react'
import { formatFee } from './lib/format.js'
import { portalRequest } from './lib/portal.js'

const fields = [
  ['full_name', 'Full name', 120],
  ['specialty', 'Specialty', 120],
  ['qualifications', 'Qualifications', 500],
  ['registration_number', 'Medical registration number', 120],
  ['registration_authority', 'Registration council / authority', 120],
  ['clinic', 'Clinic or hospital', 120],
  ['location', 'Clinic location', 120],
]

export default function DoctorSetup({ user, profile, accessToken, onRefresh, refreshing }) {
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [submitted, setSubmitted] = useState(null)
  const application = submitted && (!profile || submitted.version > profile.version) ? submitted : profile
  const status = application?.status

  async function submit(event) {
    event.preventDefault()
    if (saving) return
    const form = Object.fromEntries(new FormData(event.currentTarget))
    setSaving(true)
    setError('')
    try {
      const saved = await portalRequest('/doctor-profile', accessToken, {
        method: 'PUT',
        body: {
          ...form,
          experience_years: Number(form.experience_years),
          consultation_fee: Number(form.consultation_fee),
          version: application?.version ?? 0,
        },
      })
      setSubmitted(saved)
      onRefresh()
    } catch (failure) {
      setError(failure.message || 'Could not submit your profile. Please try again.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className="patient-card doctor-setup" aria-labelledby="doctor-setup-title">
      <h1 id="doctor-setup-title">Set up your doctor profile</h1>
      <p>Tell the clinic about your practice. An administrator must approve your profile before patients can find you, book appointments, and receive consultations here.</p>
      {status === 'pending' && <div className="application-status" role="status"><h2>Awaiting admin approval</h2><p>Your profile has been submitted. You can sign out and return later to check the result.</p></div>}
      {status === 'rejected' && <div className="application-status" role="status"><h2>Changes requested</h2><p>{application.review_note}</p><p>Update your information below and submit it again.</p></div>}
      {error && <p role="alert">{error}</p>}
      {status === 'pending' ? (
        <dl className="application-facts">
          {fields.map(([key, label]) => <div key={key}><dt>{label}</dt><dd>{application[key]}</dd></div>)}
          <div><dt>Experience</dt><dd>{application.experience_years} years</dd></div>
          <div><dt>Consultation fee</dt><dd>{formatFee(application.consultation_fee)}</dd></div>
          {application.bio && <div><dt>About you</dt><dd>{application.bio}</dd></div>}
        </dl>
      ) : (
        <form key={application?.version ?? 0} className="doctor-profile-form" onSubmit={submit}>
          <fieldset disabled={saving || refreshing}>
            <legend>Professional information</legend>
            {fields.map(([key, label, maxLength]) => <label key={key}>{label}<input name={key} maxLength={maxLength} required defaultValue={application?.[key] ?? (key === 'full_name' ? user.user_metadata?.full_name ?? '' : '')} /></label>)}
            <label>Years of experience<input name="experience_years" type="number" min="0" max="80" step="1" required defaultValue={application?.experience_years ?? ''} /></label>
            <label>Consultation fee (₹)<input name="consultation_fee" type="number" min="0" max="100000" step="1" required defaultValue={application?.consultation_fee ?? ''} /></label>
            <label className="full-width">About you (optional)<textarea name="bio" rows={4} maxLength={2000} defaultValue={application?.bio ?? ''} /></label>
            <button className="confirm-button" type="submit">{saving ? 'Submitting…' : status === 'rejected' ? 'Resubmit for approval' : 'Submit for approval'}</button>
          </fieldset>
        </form>
      )}
      <button className="text-button" type="button" onClick={onRefresh} disabled={refreshing || saving}>{refreshing ? 'Checking status…' : 'Refresh approval status'}</button>
    </section>
  )
}
