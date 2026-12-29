import { useEffect, useState } from 'react'
import BookingPage from './BookingPage.jsx'
import Icon from './Icon.jsx'
import { doctors } from './lib/clinic.js'
import HomePage from './HomePage.jsx'
import AdminDashboard from './AdminDashboard.jsx'
import DoctorDashboard from './DoctorDashboard.jsx'
import PatientDashboard from './PatientDashboard.jsx'
import LoginPage from './LoginPage.jsx'
import DoctorSetup from './DoctorSetup.jsx'
import { directoryDoctor, usePortalResource } from './lib/portal.js'
import { canAccessPortal, loginPortal } from './lib/loginPortals.js'
import { usePatientProfile } from './lib/patientProfile.js'
import { supabase } from './lib/supabase.js'
import './App.css'

const portals = {
  patient: {
    label: 'Patient', name: 'Jordan Davis', initials: 'JD', home: '#home',
    pages: ['#home', '#patient', '#book'],
  },
  doctor: {
    label: 'Doctor', name: doctors[0].name, initials: doctors[0].initials, home: '#doctor',
    pages: ['#doctor'],
  },
  admin: {
    label: 'Admin', name: 'Clinic administrator', initials: 'AD', home: '#admin',
    pages: ['#admin'],
  },
}

function initialsOf(name) {
  const words = String(name ?? '').replace(/^Dr\.\s*/i, '').replace(/@.*/, '').split(/[\s._-]+/).filter(Boolean)
  return words.slice(0, 2).map((word) => Array.from(word)[0]).join('').toUpperCase() || '?'
}

function App() {
  const [entryRole] = useState(() => loginPortal(window.location.pathname))
  const [session, setSession] = useState(supabase ? undefined : null)
  const [isDemo, setIsDemo] = useState(false)

  useEffect(() => {
    if (!supabase) return
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, activeSession) => {
      setSession(activeSession)
    })
    return () => subscription.unsubscribe()
  }, [])

  if (session === undefined) {
    return <main className="login-page"><p role="status">Checking your session…</p></main>
  }

  if (!session && !isDemo) {
    return (
      <LoginPage
        accountType={entryRole}
        onSignIn={async (credentials) => {
          const { error } = await supabase.auth.signInWithPassword(credentials)
          if (error) throw error
          window.location.hash = ''
        }}
        onSignUp={async (credentials, profile) => {
          const { data, error } = await supabase.auth.signUp({
            ...credentials,
            options: {
              data: { ...profile, account_type: entryRole },
              emailRedirectTo: new URL(window.location.pathname, window.location.origin).href,
            },
          })
          if (error) throw error
          if (data.session) window.location.hash = ''
          return Boolean(data.session)
        }}
        authAvailable={Boolean(supabase)}
        onDemo={import.meta.env.DEV ? () => {
          window.location.hash = portals[entryRole].home
          setIsDemo(true)
        } : undefined}
      />
    )
  }

  const user = session?.user
  const PortalComponent = user ? SignedInPortal : Portal
  return (
    <PortalComponent
      key={user?.id ?? 'demo'}
      user={user}
      accessToken={session?.access_token}
      entryRole={entryRole}
      onSignOut={async () => {
        if (user) {
          const { error } = await supabase.auth.signOut({ scope: 'local' })
          if (error) throw error
        }
        setIsDemo(false)
        window.location.hash = '#login'
      }}
    />
  )
}

function SignedInPortal({ user, accessToken, onSignOut, entryRole }) {
  const { data, error, loading, reload } = usePortalResource('/me', accessToken)
  const [signOutError, setSignOutError] = useState('')
  const [signingOut, setSigningOut] = useState(false)

  async function signOut() {
    setSigningOut(true)
    setSignOutError('')
    try {
      await onSignOut()
    } catch {
      setSignOutError('Could not sign out. Try again.')
      setSigningOut(false)
    }
  }

  const allowed = data && canAccessPortal(entryRole, data.role)

  if (allowed && data.role !== 'doctor_applicant') {
    return <Portal key={data.role} user={user} accessToken={accessToken} onSignOut={onSignOut} account={data} />
  }

  return (
    <main className="onboarding-page">
      <header className="onboarding-header"><span className="brand">wellnest</span><button className="text-button" type="button" onClick={signOut} disabled={signingOut}>{signingOut ? 'Signing out…' : 'Sign out'}</button></header>
      {signOutError && <p role="alert">{signOutError}</p>}
      {error && <div className="patient-card"><p role="alert">{error}</p><button className="text-button" type="button" onClick={reload} disabled={loading}>Try again</button></div>}
      {!data && loading && <p role="status">Loading your account…</p>}
      {data && !allowed && <section className="patient-card"><h1>Account access restricted</h1><p>This account cannot access this portal. Sign out and use the sign-in page provided for your account.</p></section>}
      {allowed && data.role === 'doctor_applicant' && <DoctorSetup user={user} profile={data.doctor_profile} accessToken={accessToken} onRefresh={reload} refreshing={loading} />}
    </main>
  )
}

function Portal({ user, accessToken, onSignOut, account, entryRole = 'patient' }) {
  const [year] = useState(() => new Date().getFullYear())
  const [confirmedAppointment, setConfirmedAppointment] = useState(null)
  const [demoDoctor, setDemoDoctor] = useState(doctors[0].name)
  const [signingOut, setSigningOut] = useState(false)
  const [signOutError, setSignOutError] = useState(false)
  const role = user ? account.role : entryRole
  const patientProfile = usePatientProfile(supabase, role === 'patient' ? user : null)
  const [locationHash, setLocationHash] = useState(() => window.location.hash)
  const portal = portals[role]
  const landingPage = user && role === 'patient' ? '#patient' : portal.home
  const page = !locationHash || locationHash === '#login' ? landingPage : locationHash
  const doctor = user
    ? (account.doctor_profile ? directoryDoctor(account.doctor_profile) : null)
    : doctors.find(({ name }) => name === demoDoctor)
  const profileName = user
    ? (role === 'patient' ? patientProfile.name : (role === 'doctor' && doctor?.name) || user.email || portal.label)
    : portal.name
  const profileInitials = user ? initialsOf(profileName) : portal.initials
  const canOpenPage = portal.pages.includes(page)
  const showHome = canOpenPage && page === '#home'
  const showPatient = canOpenPage && page === '#patient'
  const showDoctor = canOpenPage && page === '#doctor'
  const showAdmin = canOpenPage && page === '#admin'
  const showBooking = canOpenPage && role === 'patient' && !showHome && !showPatient
  const pageTitle = !canOpenPage ? 'Page not found'
    : showHome ? 'Home'
    : showDoctor ? 'Schedule'
    : showAdmin ? 'Admin dashboard'
    : showPatient ? 'My health'
    : confirmedAppointment ? 'Confirmation' : 'Book a visit'

  useEffect(() => {
    function updateView() {
      setLocationHash(window.location.hash)
      setConfirmedAppointment(null)
    }

    window.addEventListener('hashchange', updateView)
    return () => window.removeEventListener('hashchange', updateView)
  }, [])

  async function signOut() {
    setSigningOut(true)
    setSignOutError(false)
    try {
      await onSignOut()
    } catch {
      setSignOutError(true)
      setSigningOut(false)
    }
  }


  return (
    <div className="app-shell">
      <aside className="sidebar">
        <a className="brand" href={portal.home} onClick={() => setConfirmedAppointment(null)} aria-label="Wellnest home">
          <span className="brand-mark"><span /></span>
          <span>wellnest</span>
        </a>

        <div className="sidebar-label">MENU</div>
        <nav className="side-nav" aria-label="Main navigation" onClick={() => setConfirmedAppointment(null)}>
          {role === 'patient' && (
            <>
              <a className={showHome ? 'nav-link active' : 'nav-link'} href="#home" aria-current={showHome ? 'page' : undefined}><Icon name="home" /> Home</a>
              <a className={showBooking ? 'nav-link active' : 'nav-link'} href="#book" aria-current={showBooking ? 'page' : undefined}><Icon name="calendar" /> Book a visit</a>
              <a className={showPatient ? 'nav-link active' : 'nav-link'} href="#patient" aria-current={showPatient ? 'page' : undefined}><Icon name="user" /> My health</a>
            </>
          )}
          {role === 'doctor' && <a className={showDoctor ? 'nav-link active' : 'nav-link'} href="#doctor" aria-current={showDoctor ? 'page' : undefined}><Icon name="clock" /> Schedule</a>}
          {role === 'admin' && <a className={showAdmin ? 'nav-link active' : 'nav-link'} href="#admin" aria-current={showAdmin ? 'page' : undefined}><Icon name="home" /> Admin dashboard</a>}
        </nav>

        <div className="sidebar-bottom">
          <div className="sidebar-profile">
            <div className="profile-avatar" aria-hidden="true">{profileInitials}</div>
            <div><strong className="portal-account-name" title={profileName}>{profileName}</strong><span>{portal.label} account</span></div>
          </div>
        </div>
      </aside>

      <main className="main-area" id="home">
        <header className="topbar">
          <div className="breadcrumb"><span className="breadcrumb-parent">{portal.label} portal <span>/</span> </span><strong>{pageTitle}</strong></div>
          <div className="topbar-actions">
            <button className="text-button portal-sign-out" type="button" onClick={signOut} disabled={signingOut}>
              {user ? (signingOut ? 'Signing out…' : 'Sign out') : 'Exit demo'}
            </button>
            {role === 'patient' && (
              <a
                className="profile-avatar top-avatar"
                href="#patient"
                aria-label="Open my health"
                aria-current={showPatient ? 'page' : undefined}
              >
                {profileInitials}
              </a>
            )}
          </div>
        </header>

        <div className="page-content">
          {signOutError && <p role="alert">Could not sign out. Try again.</p>}
          {!canOpenPage && (
            <section className="patient-card" aria-labelledby="restricted-page-title">
              <h1 id="restricted-page-title">Page not found</h1>
              <p>This page doesn’t exist or isn’t available in the {portal.label.toLowerCase()} portal.</p>
              <a className="text-button" href={portal.home}>Back to {portal.label.toLowerCase()} portal</a>
            </section>
          )}
          {showHome && <HomePage accessToken={accessToken} />}
          {showPatient && <PatientDashboard user={user} accessToken={accessToken} profile={patientProfile} />}
          {showDoctor && (doctor ? (
            <DoctorDashboard
              key={doctor.name}
              doctor={doctor}
              accessToken={accessToken}
              demoDoctors={user ? undefined : doctors}
              onDemoDoctorChange={setDemoDoctor}
            />
          ) : (
            <section className="patient-card">
              <h1>Doctor dashboard</h1>
              <p>Your account is waiting for a clinic schedule assignment.</p>
            </section>
          ))}
          {showAdmin && <AdminDashboard doctors={doctors} accessToken={accessToken} />}
          {showBooking && <BookingPage accessToken={accessToken} confirmedAppointment={confirmedAppointment} setConfirmedAppointment={setConfirmedAppointment} />}
          <footer className="page-footer">© {year} Wellnest Health <span>·</span> Here for your wellbeing.</footer>
        </div>
      </main>
    </div>
  )
}

export default App
