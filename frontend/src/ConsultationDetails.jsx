import { useState } from 'react'
import BodyMap from './BodyMap.jsx'
import { appointmentRequest } from './lib/appointments.js'
import { clinicNow } from './lib/clinicTime.js'
import { formatTime } from './lib/format.js'
import {
  checkedOrgans, checkupHasStarted, healthLevelKeys, healthLevels, organKeys, organResults, organs,
} from './lib/healthStatus.js'

const fields = [
  ['diagnosis', 'Diagnosis or condition'],
  ['symptoms', 'Symptoms and findings'],
  ['treatment', 'Treatment plan'],
  ['prescriptions', 'Prescriptions'],
  ['follow_up', 'Follow-up instructions'],
]

export function ConsultationDetails({ consultation }) {
  const checked = checkedOrgans(consultation.organs)
  return (
    <details className="consultation-details">
      <summary>Consultation details</summary>
      <dl>
        {healthLevels[consultation.health_status] && (
          <div><dt>Health status</dt><dd>{healthLevels[consultation.health_status].label}</dd></div>
        )}
        {Object.keys(checked).length > 0 && (
          <div>
            <dt>Organ check</dt>
            <dd>{organKeys.filter((key) => checked[key]).map((key) => `${organs[key]}: ${organResults[checked[key]]}`).join(' · ')}</dd>
          </div>
        )}
        {fields.filter(([key]) => consultation[key]).map(([key, label]) => (
          <div key={key}><dt>{label}</dt><dd>{consultation[key]}</dd></div>
        ))}
      </dl>
    </details>
  )
}

export function ConsultationEditor({ appointment, accessToken, doctor, onSave }) {
  const [saving, setSaving] = useState(false)
  const [status, setStatus] = useState('')
  const [confirming, setConfirming] = useState(false)
  const alreadyShared = Boolean(appointment.consultation)
  const checkupStarted = checkupHasStarted(appointment, clinicNow())
  const savedStatus = appointment.consultation?.health_status ?? ''
  const [organChoices, setOrganChoices] = useState(() => checkedOrgans(appointment.consultation?.organs))

  function chooseOrgan(key, result) {
    setOrganChoices(({ [key]: _previous, ...rest }) => (result ? { ...rest, [key]: result } : rest))
  }

  async function saveConsultation(event) {
    event.preventDefault()
    if (saving) return
    const body = Object.fromEntries(new FormData(event.currentTarget))
    if (!body.health_status) delete body.health_status
    for (const key of organKeys) delete body[`organ_${key}`]
    if (checkupStarted && Object.keys(organChoices).length) body.organs = organChoices
    if (!body.diagnosis.trim()) {
      setStatus('Enter a diagnosis or condition.')
      return
    }
    // The patient sees these details immediately, so sharing takes a second click.
    if (!confirming) {
      setStatus('')
      setConfirming(true)
      return
    }
    setConfirming(false)
    setSaving(true)
    setStatus('')
    try {
      const response = await appointmentRequest(`/appointments/${appointment.id}/consultation`, accessToken, {
        method: 'PUT',
        demoDoctor: doctor,
        body,
      })
      if (!response.ok) {
        const detail = await response.json().catch(() => null)
        throw new Error(typeof detail?.detail === 'string' ? detail.detail : '')
      }
      onSave(appointment.id, await response.json())
      setStatus('Consultation details saved and shared with the patient.')
    } catch (failure) {
      setStatus(failure.message || 'Could not save the consultation details. Try again.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <details className="consultation-details doctor-consultation">
      <summary>{appointment.consultation ? 'Edit consultation details' : 'Add consultation details'}</summary>
      <form onSubmit={saveConsultation} onChange={() => setConfirming(false)}>
        <fieldset disabled={saving}>
          <legend>Details shared with the patient</legend>
          {fields.map(([key, label]) => (
            <label key={key}>
              {label}
              <textarea name={key} rows={2} maxLength={4000} required={key === 'diagnosis'} defaultValue={appointment.consultation?.[key] ?? ''} />
            </label>
          ))}
          <fieldset className="health-status-input" disabled={!checkupStarted} aria-describedby={`health-hint-${appointment.id}`}>
            <legend>Health status after checkup</legend>
            <p id={`health-hint-${appointment.id}`} className="health-status-hint">
              {checkupStarted
                ? 'The patient sees this on their home screen.'
                : `Available once the visit starts at ${formatTime(new Date(`${appointment.date}T${appointment.time}:00`))}.`}
            </p>
            <div className="health-status-options">
              {healthLevelKeys.map((key) => (
                <label key={key} className={`health-status-option ${key}`}>
                  <input type="radio" name="health_status" value={key} defaultChecked={savedStatus === key} />
                  {healthLevels[key].label}
                </label>
              ))}
              <label className="health-status-option">
                <input type="radio" name="health_status" value="" defaultChecked={!savedStatus} />
                Not assessed
              </label>
            </div>
          </fieldset>
          <fieldset className="organ-check-input" disabled={!checkupStarted} aria-describedby={`health-hint-${appointment.id}`}>
            <legend>Organ check</legend>
            <p className="health-status-hint">
              {checkupStarted
                ? "Organs that need attention show in yellow on the patient's body diagram."
                : 'Available once the visit starts.'}
            </p>
            <div className="organ-check-layout">
              <div className="organ-check-rows">
                {organKeys.map((key) => (
                  <div key={key} className="organ-check-row" role="radiogroup" aria-label={organs[key]}>
                    <span className="organ-check-name">{organs[key]}</span>
                    {[['good', organResults.good], ['concern', organResults.concern], ['', 'Not checked']].map(([value, label]) => (
                      <label key={value || 'none'} className={`health-status-option organ-option ${value || 'unchecked'}`}>
                        <input
                          type="radio"
                          name={`organ_${key}`}
                          value={value}
                          checked={(organChoices[key] ?? '') === value}
                          onChange={() => chooseOrgan(key, value)}
                        />
                        {label}
                      </label>
                    ))}
                  </div>
                ))}
              </div>
              <div className="organ-check-preview">
                <BodyMap organs={organChoices} size="small" />
                <p>What the patient will see</p>
              </div>
            </div>
          </fieldset>
          {confirming ? (
            <div className="confirm-step" role="group" aria-labelledby={`share-${appointment.id}`}>
              <p id={`share-${appointment.id}`}>
                <strong>{alreadyShared ? 'Update the shared details?' : 'Share these details with the patient?'}</strong>{' '}
                The patient will see them in their health record right away.
              </p>
              <div className="application-actions">
                <button className="confirm-button" type="submit" autoFocus>{alreadyShared ? 'Yes, update' : 'Yes, share with patient'}</button>
                <button className="text-button" type="button" onClick={() => setConfirming(false)}>Keep editing</button>
              </div>
            </div>
          ) : (
            <button className="confirm-button" type="submit">{saving ? 'Saving…' : 'Save and share'}</button>
          )}
        </fieldset>
        <p role="status">{status}</p>
      </form>
    </details>
  )
}
