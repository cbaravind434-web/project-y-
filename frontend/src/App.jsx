import { useEffect, useRef, useState } from 'react'
import UpcomingAppointments from './UpcomingAppointments.jsx'
import HomePage from './HomePage.jsx'
import AdminDashboard from './AdminDashboard.jsx'
import DoctorDashboard from './DoctorDashboard.jsx'
import PatientDashboard from './PatientDashboard.jsx'
import LoginPage from './LoginPage.jsx'
import { supabase } from './lib/supabase.js'
import './App.css'

const doctors = [
  {
    name: 'Dr. Maya Chen',
    specialty: 'Cardiologist',
    detail: 'Heart & vascular care',
    initials: 'MC',
    color: 'lavender',
    rating: '4.9',
    experience: '12 years',
    fee: '$80',
  },
  {
    name: 'Dr. James Wilson',
    specialty: 'Dermatologist',
    detail: 'Skin & wellness',
    initials: 'JW',
    color: 'peach',
    rating: '4.8',
    experience: '9 years',
    fee: '$65',
  },
  {
    name: 'Dr. Aisha Patel',
    specialty: 'Family physician',
    detail: 'Primary care',
    initials: 'AP',
    color: 'mint',
    rating: '5.0',
    experience: '15 years',
    fee: '$70',
  },
]

const timeSlots = ['09:00 AM', '10:30 AM', '11:45 AM', '01:30 PM', '03:00 PM', '04:15 PM']

const portals = {
  patient: {
    label: 'Patient', name: 'Jordan Davis', initials: 'JD', home: '#home',
    pages: ['#home', '#patient', '#book', '#doctors', '#appointments', '#settings'],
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

const demoRoleKey = 'wellnest-demo-role'

function readDemoRole() {
  try {
    const savedRole = sessionStorage.getItem(demoRoleKey)
    return Object.hasOwn(portals, savedRole) ? savedRole : 'patient'
  } catch {
    return 'patient'
  }
}

function Icon({ name, size = 20 }) {
  const paths = {
    home: <><path d="m3 10 9-7 9 7" /><path d="M5 9v11h14V9M9 20v-6h6v6" /></>,
    calendar: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M16 3v4M8 3v4M3 10h18" /></>,
    doctors: <><circle cx="9" cy="8" r="3" /><path d="M3 20v-1a6 6 0 0 1 12 0v1M16 4.5a3 3 0 0 1 0 7M18 14a5 5 0 0 1 3 4.5V20" /></>,
    message: <><path d="M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8z" /></>,
    settings: <><circle cx="12" cy="12" r="3" /><path d="m19.4 15 .1.1 1.4 1.1-1.4 2.4-1.7-.7a8 8 0 0 1-1.7 1l-.3 1.8h-2.8l-.3-1.8a8 8 0 0 1-1.7-1l-1.7.7-1.4-2.4 1.4-1.1a7 7 0 0 1 0-2l-1.4-1.1 1.4-2.4 1.7.7a8 8 0 0 1 1.7-1l.3-1.8h2.8l.3 1.8a8 8 0 0 1 1.7 1l1.7-.7 1.4 2.4-1.4 1.1a7 7 0 0 1 0 2Z" /></>,
    search: <><circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" /></>,
    bell: <><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" /></>,
    pin: <><path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z" /><circle cx="12" cy="10" r="2.5" /></>,
    clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
    check: <path d="m5 12 4 4L19 6" />,
    arrow: <><path d="M5 12h14" /><path d="m13 6 6 6-6 6" /></>,
  }

  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {paths[name]}
    </svg>
  )
}

function getUpcomingDays(today) {
  return Array.from({ length: 7 }, (_, index) => {
    const date = new Date(today)
    date.setDate(today.getDate() + index)
    return {
      date,
      day: date.toLocaleDateString('en-US', { weekday: 'short' }),
      number: date.getDate(),
      month: date.toLocaleDateString('en-US', { month: 'short' }),
    }
  })
}

function AppointmentConfirmation({ appointment, onReturn }) {
  const heading = useRef(null)
  const visitDate = new Date(`${appointment.date}T${appointment.time}:00`)
  const details = [
    ['Doctor', appointment.doctor],
    ['Date', visitDate.toLocaleDateString('en-US', { dateStyle: 'full' })],
    ['Time', visitDate.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })],
    ['Visit type', appointment.visit_type],
    ['Location', appointment.visit_type === 'Video call' ? 'Online' : appointment.clinic],
    ['Booking reference', appointment.id],
  ]

  useEffect(() => {
    heading.current.focus()
  }, [])

  return (
    <section className="confirmation-card" aria-labelledby="confirmation-heading">
      <span className="confirmation-icon"><Icon name="check" size={28} /></span>
      <h1 id="confirmation-heading" ref={heading} tabIndex={-1}>Appointment confirmed</h1>
      <dl className="confirmation-details">
        {details.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <button className="confirm-button confirmation-return" type="button" onClick={onReturn}>
        Back to appointments <Icon name="arrow" size={17} />
      </button>
    </section>
  )
}

function getAccountRole(user) {
  const role = user.app_metadata?.role
  return Object.hasOwn(portals, role) ? role : 'patient'
}

function App() {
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
        onSignIn={async (credentials) => {
          const { data, error } = await supabase.auth.signInWithPassword(credentials)
          if (error) throw error
          const role = getAccountRole(data.user)
          window.location.hash = role === 'patient' ? '#patient' : portals[role].home
        }}
        onSignUp={async (credentials, profile) => {
          const { data, error } = await supabase.auth.signUp({
            ...credentials,
            options: {
              data: profile,
              emailRedirectTo: new URL(window.location.pathname, window.location.origin).href,
            },
          })
          if (error) throw error
          if (data.session) window.location.hash = '#patient'
          return Boolean(data.session)
        }}
        authAvailable={Boolean(supabase)}
        onDemo={import.meta.env.DEV ? () => {
          window.location.hash = portals[readDemoRole()].home
          setIsDemo(true)
        } : undefined}
      />
    )
  }

  const user = session?.user
  return (
    <Portal
      key={user?.id ?? 'demo'}
      user={user}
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

function Portal({ user, onSignOut }) {
  const [calendar] = useState(() => {
    const today = new Date()
    return {
      days: getUpcomingDays(today),
      todayLabel: today.toLocaleDateString('en-US', {
        weekday: 'long',
        month: 'long',
        day: 'numeric',
      }).toUpperCase(),
      year: today.getFullYear(),
    }
  })
  const days = calendar.days
  const [selectedDoctor, setSelectedDoctor] = useState(doctors[0])
  const [selectedDate, setSelectedDate] = useState(days[1])
  const [selectedTime, setSelectedTime] = useState(timeSlots[1])
  const [visitType, setVisitType] = useState('In person')
  const [query, setQuery] = useState('')
  const [bookingMessage, setBookingMessage] = useState('')
  const [isBooking, setIsBooking] = useState(false)
  const [bookingCount, setBookingCount] = useState(0)
  const [confirmedAppointment, setConfirmedAppointment] = useState(null)
  const [demoRole, setDemoRole] = useState(readDemoRole)
  const [signingOut, setSigningOut] = useState(false)
  const [signOutError, setSignOutError] = useState(false)
  const role = user ? getAccountRole(user) : demoRole
  const [locationHash, setLocationHash] = useState(() => window.location.hash)
  const portal = portals[role]
  const landingPage = user && role === 'patient' ? '#patient' : portal.home
  const page = !locationHash || locationHash === '#login' ? landingPage : locationHash
  const doctor = user
    ? doctors.find(({ name }) => name === user.app_metadata?.doctor_name)
    : doctors[0]
  const profileName = user
    ? (role === 'doctor' && doctor?.name) || user.email || portal.label
    : portal.name
  const canOpenPage = portal.pages.includes(page)
  const showHome = canOpenPage && page === '#home'
  const showPatient = canOpenPage && page === '#patient'
  const showDoctor = canOpenPage && page === '#doctor'
  const showAdmin = canOpenPage && page === '#admin'
  const showBooking = canOpenPage && role === 'patient' && !showHome && !showPatient
  const pageTitle = !canOpenPage ? 'Access restricted'
    : showHome ? 'Home'
    : showDoctor ? 'Schedule'
    : showAdmin ? 'Admin dashboard'
    : showPatient ? 'Patient dashboard'
    : confirmedAppointment ? 'Confirmation' : 'Appointments'
  const upcomingHeading = useRef(null)

  useEffect(() => {
    function updateView() {
      setLocationHash(window.location.hash)
      setConfirmedAppointment(null)
    }

    window.addEventListener('hashchange', updateView)
    return () => window.removeEventListener('hashchange', updateView)
  }, [])

  function switchRole(event) {
    const nextRole = event.target.value
    const nextPage = portals[nextRole].home
    setDemoRole(nextRole)
    setLocationHash(nextPage)
    setConfirmedAppointment(null)
    window.location.hash = nextPage
    try {
      sessionStorage.setItem(demoRoleKey, nextRole)
    } catch {
      // The selected role still applies to the current page.
    }
  }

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

  function returnToAppointments() {
    setConfirmedAppointment(null)
    requestAnimationFrame(() => upcomingHeading.current.focus())
  }

  const filteredDoctors = doctors.filter((doctor) =>
    `${doctor.name} ${doctor.specialty}`.toLowerCase().includes(query.toLowerCase()),
  )

  async function confirmBooking(event) {
    event.preventDefault()
    if (isBooking) return
    setIsBooking(true)
    setBookingMessage('')

    const day = selectedDate.date
    const date = [day.getFullYear(), day.getMonth() + 1, day.getDate()]
      .map((part) => String(part).padStart(2, '0'))
      .join('-')
    const [clock, period] = selectedTime.split(' ')
    const [hour, minute] = clock.split(':')
    const hour24 = Number(hour) % 12 + (period === 'PM' ? 12 : 0)

    try {
      const response = await fetch('/api/appointments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          doctor: selectedDoctor.name,
          date,
          time: `${String(hour24).padStart(2, '0')}:${minute}`,
          visit_type: visitType,
        }),
      })
      if (response.status === 409) {
        setBookingMessage('This doctor is already booked at that time. Choose another slot.')
        return
      }
      if (!response.ok) throw new Error('Could not save appointment.')
      const appointment = await response.json()
      setBookingCount((count) => count + 1)
      setConfirmedAppointment(appointment)
    } catch {
      setBookingMessage('Could not save your appointment. Please try again.')
    } finally {
      setIsBooking(false)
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
              <a className={showBooking ? 'nav-link active' : 'nav-link'} href="#book" aria-current={showBooking ? 'page' : undefined}><Icon name="calendar" /> Appointments</a>
              <a className="nav-link" href="#doctors"><Icon name="doctors" /> Find a doctor</a>
              <a className="nav-link" href="#appointments"><Icon name="message" /> Messages<span className="nav-count">2</span></a>
            </>
          )}
          {role === 'doctor' && <a className={showDoctor ? 'nav-link active' : 'nav-link'} href="#doctor" aria-current={showDoctor ? 'page' : undefined}><Icon name="clock" /> Schedule</a>}
          {role === 'admin' && <a className={showAdmin ? 'nav-link active' : 'nav-link'} href="#admin" aria-current={showAdmin ? 'page' : undefined}><Icon name="home" /> Admin dashboard</a>}
        </nav>

        <div className="sidebar-bottom">
          <div className="help-card">
            <div className="help-icon">?</div>
            <strong>Need a hand?</strong>
            <p>Our care team is here for you.</p>
            <a href="mailto:hello@wellnest.example">Get in touch <Icon name="arrow" size={15} /></a>
          </div>
          {role === 'patient' && <a className="nav-link" href="#settings"><Icon name="settings" /> Settings</a>}
          <div className="sidebar-profile">
            <div className="profile-avatar">{portal.initials}</div>
            <div><strong className="portal-account-name" title={profileName}>{profileName}</strong><span>{portal.label} account</span></div>
            <button type="button" className="more-button" aria-label="More profile options">···</button>
          </div>
        </div>
      </aside>

      <main className="main-area" id="home">
        <header className="topbar">
          <div className="breadcrumb">{portal.label} portal <span>/</span> <strong>{pageTitle}</strong></div>
          <div className="topbar-actions">
            {!user && (
              <label className="demo-role-control">
                Demo role
                <select value={role} onChange={switchRole}>
                  {Object.entries(portals).map(([value, { label }]) => <option key={value} value={value}>{label}</option>)}
                </select>
              </label>
            )}
            <button className="text-button portal-sign-out" type="button" onClick={signOut} disabled={signingOut}>
              {user ? (signingOut ? 'Signing out…' : 'Sign out') : 'Exit demo'}
            </button>
            <button type="button" className="icon-button notification-button" aria-label="Notifications">
              <Icon name="bell" />
              <span className="notification-dot" />
            </button>
            {role === 'patient' && (
              <a
                className="profile-avatar top-avatar"
                href="#patient"
                aria-label="Open patient dashboard"
                aria-current={showPatient ? 'page' : undefined}
              >
                JD
              </a>
            )}
          </div>
        </header>

        <div className="page-content">
          {signOutError && <p role="alert">Could not sign out. Try again.</p>}
          {!canOpenPage && (
            <section className="patient-card" aria-labelledby="restricted-page-title">
              <h1 id="restricted-page-title">Access restricted</h1>
              <p>This page is unavailable for the {portal.label.toLowerCase()} role.</p>
              <a className="text-button" href={portal.home}>Back to {portal.label.toLowerCase()} portal</a>
            </section>
          )}
          {showHome && <HomePage bookingCount={bookingCount} />}
          {showPatient && <PatientDashboard user={user} />}
          {showDoctor && (doctor ? <DoctorDashboard doctor={doctor} /> : (
            <section className="patient-card">
              <h1>Doctor dashboard</h1>
              <p>Your account is waiting for a clinic schedule assignment.</p>
            </section>
          ))}
          {showAdmin && <AdminDashboard doctors={doctors} />}
          {showBooking && confirmedAppointment && (
            <AppointmentConfirmation appointment={confirmedAppointment} onReturn={returnToAppointments} />
          )}
          <section className="welcome-row" hidden={!showBooking || Boolean(confirmedAppointment)}>
            <div>
              <p className="eyebrow">{calendar.todayLabel}</p>
              <h1>Your health, <span>your time.</span></h1>
              <p className="welcome-copy">Book a visit with a care team that puts you first.</p>
            </div>
            <div className="welcome-illustration" aria-hidden="true">
              <span className="sun-shape" />
              <span className="flower flower-one">✳</span>
              <span className="flower flower-two">✳</span>
              <span className="plant-stem" />
              <span className="plant-leaf leaf-one" />
              <span className="plant-leaf leaf-two" />
              <span className="plant-pot" />
            </div>
          </section>

          <div className="content-grid" hidden={!showBooking || Boolean(confirmedAppointment)}>
            <section className="booking-card" id="book">
              <div className="booking-heading">
                <div>
                  <span className="section-kicker">LET’S GET YOU FEELING GOOD</span>
                  <h2>Book an appointment</h2>
                  <p>Choose your doctor, then find a time that works for you.</p>
                </div>
                <div className="step-indicator"><span>1</span> of 3</div>
              </div>

              <form onSubmit={confirmBooking}>
                <div className="form-section" id="doctors">
                  <div className="section-title-row">
                    <h3><span className="step-number">01</span> Choose a specialist</h3>
                    <label className="doctor-search">
                      <Icon name="search" size={17} />
                      <input
                        type="search"
                        aria-label="Search doctors"
                        placeholder="Search doctors"
                        value={query}
                        onChange={(event) => setQuery(event.target.value)}
                      />
                    </label>
                  </div>
                  <div className="doctor-list">
                    {filteredDoctors.map((doctor) => (
                      <button
                        className={`doctor-card ${selectedDoctor.name === doctor.name ? 'selected' : ''}`}
                        key={doctor.name}
                        type="button"
                        onClick={() => {
                          setSelectedDoctor(doctor)
                          setBookingMessage('')
                        }}
                        aria-pressed={selectedDoctor.name === doctor.name}
                      >
                        <span className={`doctor-avatar ${doctor.color}`}>{doctor.initials}</span>
                        <span className="doctor-info">
                          <strong>{doctor.name}</strong>
                          <span>{doctor.specialty}</span>
                          <span className="doctor-rating"><span>★</span> {doctor.rating} <i>·</i> {doctor.experience}</span>
                        </span>
                        <span className="doctor-fee">{doctor.fee}<small>/ visit</small></span>
                        <span className="selection-check"><Icon name="check" size={14} /></span>
                      </button>
                    ))}
                    {filteredDoctors.length === 0 && (
                      <p className="empty-search">No doctors match that search. Try another name or specialty.</p>
                    )}
                  </div>
                </div>

                <div className="form-section date-section">
                  <div className="section-title-row">
                    <h3><span className="step-number">02</span> Pick a date</h3>
                    <button className="text-button" type="button" onClick={() => setSelectedDate(days[0])}>
                      <Icon name="calendar" size={16} /> View calendar
                    </button>
                  </div>
                  <div className="date-list" role="group" aria-label="Available dates">
                    {days.map((day) => {
                      const isSelected = selectedDate.date.toDateString() === day.date.toDateString()
                      return (
                        <button
                          className={`date-option ${isSelected ? 'selected' : ''}`}
                          type="button"
                          key={day.date.toISOString()}
                          onClick={() => {
                            setSelectedDate(day)
                            setBookingMessage('')
                          }}
                          aria-pressed={isSelected}
                        >
                          <span>{day.day}</span>
                          <strong>{day.number}</strong>
                          <span>{day.month}</span>
                        </button>
                      )
                    })}
                  </div>
                </div>

                <div className="form-section time-section">
                  <div className="section-title-row">
                    <h3><span className="step-number">03</span> Choose a time</h3>
                    <span className="timezone">All times in your local timezone</span>
                  </div>
                  <div className="time-list" role="group" aria-label="Available times">
                    {timeSlots.map((time) => (
                      <button
                        className={`time-option ${selectedTime === time ? 'selected' : ''}`}
                        type="button"
                        key={time}
                        onClick={() => {
                          setSelectedTime(time)
                          setBookingMessage('')
                        }}
                        aria-pressed={selectedTime === time}
                      >
                        {time}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="visit-type">
                  <div>
                    <strong>How would you like to meet?</strong>
                    <span>Choose an in-person visit or video call.</span>
                  </div>
                  <div className="visit-toggle" role="group" aria-label="Appointment type">
                    {['In person', 'Video call'].map((type) => (
                      <button
                        type="button"
                        className={visitType === type ? 'selected' : ''}
                        key={type}
                        onClick={() => {
                          setVisitType(type)
                          setBookingMessage('')
                        }}
                        aria-pressed={visitType === type}
                      >
                        {type}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="booking-footer">
                  <span><Icon name="pin" size={17} /> {visitType === 'Video call' ? 'Secure video visit' : 'Willow Creek Medical Center'}</span>
                  <button className="confirm-button" type="submit" disabled={isBooking}>
                    {isBooking ? 'Saving appointment…' : 'Confirm appointment'} <Icon name="arrow" size={17} />
                  </button>
                </div>
                {bookingMessage && <p className="booking-message" role="status">{bookingMessage}</p>}
              </form>
            </section>

            <aside className="right-column" id="appointments">
              <div className="summary-card">
                <div className="summary-heading">
                  <span className="summary-icon"><Icon name="calendar" size={19} /></span>
                  <span className="summary-label">YOUR SELECTION</span>
                </div>
                <h3>Looking good.</h3>
                <p className="summary-subtitle">A little time for your health goes a long way.</p>
                <div className="summary-doctor">
                  <span className={`doctor-avatar small ${selectedDoctor.color}`}>{selectedDoctor.initials}</span>
                  <span><strong>{selectedDoctor.name}</strong><small>{selectedDoctor.specialty}</small></span>
                </div>
                <div className="summary-detail"><Icon name="calendar" size={17} /><span>{selectedDate.day}, {selectedDate.month} {selectedDate.number}</span></div>
                <div className="summary-detail"><Icon name="clock" size={17} /><span>{selectedTime} <small>· 30 min</small></span></div>
                <div className="summary-detail"><Icon name="pin" size={17} /><span>{visitType}</span></div>
                <div className="summary-total"><span>Visit fee</span><strong>{selectedDoctor.fee}</strong></div>
                <p className="summary-note">No payment needed today</p>
              </div>

              <div className="next-card">
                <div className="next-heading">
                  <div><span className="section-kicker">STAY ON TOP OF YOUR CARE</span><h3 ref={upcomingHeading} tabIndex={-1}>Coming up</h3></div>
                  <a href="#appointments" aria-label="View all appointments"><Icon name="arrow" size={17} /></a>
                </div>
                {showBooking && <UpcomingAppointments bookingCount={bookingCount} />}
              </div>

              <div className="care-note">
                <span className="care-note-icon">✳</span>
                <p><strong>A note from us</strong><br />Taking care of yourself is always time well spent.</p>
              </div>
            </aside>
          </div>
          <footer className="page-footer">© {calendar.year} Wellnest Health <span>·</span> Here for your wellbeing.</footer>
        </div>
      </main>
    </div>
  )
}

export default App
