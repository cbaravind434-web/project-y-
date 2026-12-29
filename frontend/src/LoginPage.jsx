import { useState } from 'react'

const bloodGroups = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-']

export default function LoginPage({ accountType = 'patient', authAvailable, onSignIn, onSignUp, onDemo }) {
  const [signingUp, setSigningUp] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [email, setEmail] = useState('')
  const label = { patient: 'Patient', doctor: 'Doctor', admin: 'Administrator' }[accountType]
  const title = signingUp ? `Create a ${accountType} account` : `${label} sign in`
  const description = signingUp
    ? accountType === 'doctor'
      ? 'Create an account, then complete your professional profile for admin approval.'
      : 'Enter your details to set up your patient profile.'
    : {
      patient: 'Sign in to book appointments and manage your health profile.',
      doctor: 'Sign in to manage your practice. New doctor accounts require admin approval.',
      admin: 'Sign in to review doctor applications and manage clinic access.',
    }[accountType]

  function switchForm() {
    setSigningUp(!signingUp)
    setError('')
    setNotice('')
  }

  async function submit(event) {
    event.preventDefault()
    if (busy || !authAvailable) return

    const fields = new FormData(event.currentTarget)
    const credentials = {
      email: fields.get('email').trim(),
      password: fields.get('password'),
    }
    const fullName = signingUp ? fields.get('full_name').trim() : ''
    const place = signingUp && accountType === 'patient' ? fields.get('place').trim() : ''
    if (signingUp && (!fullName || (accountType === 'patient' && !place))) {
      setError(accountType === 'doctor' ? 'Enter your full name.' : 'Enter your full name and city or town.')
      return
    }
    if (signingUp && credentials.password !== fields.get('confirm_password')) {
      setError('The passwords do not match.')
      return
    }
    setBusy(true)
    setError('')
    setNotice('')
    try {
      if (signingUp) {
        const hasSession = await onSignUp(credentials, {
          full_name: fullName,
          account_type: accountType,
          ...(accountType === 'patient' ? {
            age: Number(fields.get('age')),
            blood_group: fields.get('blood_group') || null,
            place,
          } : {}),
        })
        if (!hasSession) {
          setSigningUp(false)
          setNotice('Check your email for a confirmation link, then return to sign in.')
        }
      } else {
        await onSignIn(credentials)
      }
    } catch (failure) {
      const message = {
        invalid_credentials: 'Check your email and password and try again.',
        email_not_confirmed: 'Confirm your email before signing in.',
        over_request_rate_limit: 'Too many attempts. Wait a moment and try again.',
        over_email_send_rate_limit: 'Too many emails were requested. Wait a moment and try again.',
        weak_password: 'Choose a stronger password that meets the account password requirements.',
        signup_disabled: 'Account registration is currently unavailable.',
        user_already_exists: 'An account already exists for this email. Try signing in.',
        email_address_not_authorized: 'Confirmation email could not be sent to this address.',
      }[failure?.code]
      setError(message ?? (signingUp ? 'Could not create your account. Please try again.' : 'Could not sign in. Please try again.'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="login-page">
      <section className="login-card patient-card" aria-labelledby="login-title">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true"><span /></span>
          <span>wellnest</span>
        </div>
        <h1 id="login-title">{title}</h1>
        <p>{description}</p>
        {notice && <p className="login-notice" role="status">{notice}</p>}
        <form key={String(signingUp)} className="login-form" onSubmit={submit}>
          {signingUp && (
            <>
              <label htmlFor="signup-name">Full name</label>
              <input id="signup-name" name="full_name" autoComplete="name" maxLength={100} required />
              {accountType === 'patient' && (
                <>
                  <div className="signup-details">
                    <div>
                      <label htmlFor="signup-age">Age</label>
                      <input id="signup-age" name="age" type="number" min="0" max="130" step="1" required />
                    </div>
                    <div>
                      <label htmlFor="signup-blood-group">Blood group (optional)</label>
                      <select id="signup-blood-group" name="blood_group">
                        <option value="">Select if known</option>
                        {bloodGroups.map((group) => <option key={group}>{group}</option>)}
                      </select>
                    </div>
                  </div>
                  <label htmlFor="signup-place">City or town</label>
                  <input id="signup-place" name="place" autoComplete="address-level2" maxLength={120} required />
                </>
              )}
            </>
          )}
          <label htmlFor="login-email">Email address</label>
          <input id="login-email" name="email" type="email" autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)} required />
          <label htmlFor="login-password">Password</label>
          <input id="login-password" name="password" type="password" autoComplete={signingUp ? 'new-password' : 'current-password'} minLength={signingUp ? 8 : undefined} aria-describedby={signingUp ? 'signup-password-hint' : undefined} required />
          {signingUp && (
            <>
              <small id="signup-password-hint">Use at least 8 characters.</small>
              <label htmlFor="signup-confirm-password">Confirm password</label>
              <input id="signup-confirm-password" name="confirm_password" type="password" autoComplete="new-password" required />
            </>
          )}
          {error && <p role="alert">{error}</p>}
          {!authAvailable && <p role="status">Account access is unavailable until Supabase is configured.</p>}
          <button className="confirm-button" type="submit" disabled={busy || !authAvailable}>
            {busy ? (signingUp ? 'Creating account…' : 'Signing in…') : title}
          </button>
        </form>
        <div className="login-actions">
          {accountType !== 'admin' && <button className="text-button" type="button" onClick={switchForm} disabled={busy}>
            {signingUp ? 'Back to sign in' : 'Create an account'}
          </button>}
          {!signingUp && onDemo && <button className="text-button" type="button" onClick={onDemo} disabled={busy}>Explore local demo</button>}
        </div>
      </section>
    </main>
  )
}
