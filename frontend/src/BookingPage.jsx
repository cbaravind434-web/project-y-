import WelcomeIllustration from './WelcomeIllustration.jsx'
import { useRef, useState } from 'react'
import AppointmentConfirmation from './AppointmentConfirmation.jsx'
import Icon from './Icon.jsx'
import UpcomingAppointments from './UpcomingAppointments.jsx'
import { directoryDoctor, portalRequest, usePortalResource } from './lib/portal.js'
import { getUpcomingDays, localDate } from './lib/calendar.js'
import { clinicNow, clinicTimeZoneName, differsFromClinicTime } from './lib/clinicTime.js'
import { doctors } from './lib/clinic.js'
import { filterDoctors } from './lib/doctorSearch.js'
import { formatDate, formatTime } from './lib/format.js'

export default function BookingPage(props) {
  return props.accessToken ? <ApprovedDoctorBooking {...props} /> : <BookingForm {...props} doctors={doctors} />
}

function ApprovedDoctorBooking(props) {
  const { data, error, loading, reload } = usePortalResource('/doctors', props.accessToken)
  if (!data?.length) {
    return <section className="patient-card"><h1>Book an appointment</h1>
      {error ? <p role="alert">{error}</p> : <p role="status">{loading ? 'Loading doctors…' : 'No approved doctors are available yet. Please check back later.'}</p>}
      <button className="text-button" type="button" onClick={reload} disabled={loading}>Refresh doctors</button>
    </section>
  }
  return <BookingForm {...props} doctors={data.map(directoryDoctor)} />
}

function BookingForm({ accessToken, confirmedAppointment, setConfirmedAppointment, doctors }) {
  const [calendar] = useState(() => {
    const days = getUpcomingDays(clinicNow().date)
    return {
      days,
      showsClinicTime: differsFromClinicTime(),
      todayLabel: formatDate(days[0].date, {
        weekday: 'long',
        month: 'long',
        day: 'numeric',
      }).toUpperCase(),
    }
  })
  const days = calendar.days
  const [selectedDoctorKey, setSelectedDoctorKey] = useState(doctors[0].id ?? doctors[0].name)
  const [selectedDate, setSelectedDate] = useState(days[1])
  const [selectedTime, setSelectedTime] = useState(null)
  const [visitType, setVisitType] = useState('In person')
  const [query, setQuery] = useState('')
  const [location, setLocation] = useState('')
  const [bookingMessage, setBookingMessage] = useState('')
  const [isBooking, setIsBooking] = useState(false)
  const upcomingHeading = useRef(null)

  const filteredDoctors = filterDoctors(doctors, query, location)
  const selectedDoctor = filteredDoctors.find((doctor) =>
    (doctor.id ?? doctor.name) === selectedDoctorKey,
  )
  const bookingDate = localDate(selectedDate.date)
  const availabilityQuery = selectedDoctor && new URLSearchParams({
    date: bookingDate,
    ...(selectedDoctor.id ? { doctor_id: selectedDoctor.id } : { doctor: selectedDoctor.name }),
  })
  const availabilityPath = availabilityQuery && !confirmedAppointment
    ? `/appointments/availability?${availabilityQuery}`
    : null
  const { data: availability, error: availabilityError, loading: loadingTimes, reload: reloadTimes } =
    usePortalResource(availabilityPath, accessToken)
  const availableSlots = loadingTimes || !availability ? [] : availability.times.map((time) => ({
    time,
    label: formatTime(new Date(`${bookingDate}T${time}`)),
  }))
  const selectedSlot = availableSlots.find(({ time }) => time === selectedTime)

  function returnToAppointments() {
    reloadTimes()
    setConfirmedAppointment(null)
    requestAnimationFrame(() => upcomingHeading.current?.focus())
  }

  function chooseDate(day) {
    if (day === selectedDate) return
    setSelectedDate(day)
    setSelectedTime(null)
    setBookingMessage('')
    reloadTimes()
  }

  async function confirmBooking(event) {
    event.preventDefault()
    if (isBooking || !selectedDoctor || !selectedSlot) return
    setIsBooking(true)
    setBookingMessage('')

    try {
      const appointment = await portalRequest('/appointments', accessToken, {
        method: 'POST',
        body: {
          doctor: selectedDoctor.name,
          doctor_id: selectedDoctor.id,
          date: bookingDate,
          time: selectedSlot.time,
          visit_type: visitType,
        },
      })
      setSelectedTime(null)
      setConfirmedAppointment({ ...appointment, duration_minutes: availability.duration_minutes })
    } catch (error) {
      if (error.status === 409) {
        setSelectedTime(null)
        reloadTimes()
      }
      setBookingMessage(error.message || 'Could not save your appointment. Please try again.')
    } finally {
      setIsBooking(false)
    }
  }

  if (confirmedAppointment) {
    return <AppointmentConfirmation appointment={confirmedAppointment} onReturn={returnToAppointments} />
  }

  return (
    <>
      <section className="welcome-row">
        <div>
          <p className="eyebrow">{calendar.todayLabel}</p>
          <h1>Your health, <span>your time.</span></h1>
          <p className="welcome-copy">Book a visit with a care team that puts you first.</p>
        </div>
        <WelcomeIllustration />
      </section>

      <div className="content-grid">
        <section className="booking-card" id="book">
          <div className="booking-heading">
            <div>
              <span className="section-kicker">LET’S GET YOU FEELING GOOD</span>
              <h2>Book an appointment</h2>
              <p>Choose your doctor, then find a time that works for you.</p>
            </div>
          </div>

          <form onSubmit={confirmBooking}>
            <div className="form-section" id="doctors">
              <div className="section-title-row">
                <h3><span className="step-number">01</span> Choose a specialist</h3>
              </div>
              <div className="doctor-filters">
                <label>
                  Name or specialty
                  <span className="doctor-search"><Icon name="search" size={17} />
                    <input
                      type="search"
                      placeholder="Search doctors"
                      value={query}
                      onChange={(event) => { setQuery(event.target.value); setBookingMessage('') }}
                    />
                  </span>
                </label>
                <label>
                  Location
                  <span className="doctor-search"><Icon name="pin" size={17} />
                    <input
                      type="search"
                      placeholder="City, area, or state"
                      value={location}
                      onChange={(event) => { setLocation(event.target.value); setBookingMessage('') }}
                    />
                  </span>
                </label>
              </div>
              <div className="doctor-filter-status">
                <p role="status">{filteredDoctors.length} {filteredDoctors.length === 1 ? 'doctor' : 'doctors'} found</p>
                {(query || location) && <button className="text-button" type="button" onClick={() => { setQuery(''); setLocation(''); setBookingMessage('') }}>Clear filters</button>}
              </div>
              <div className="doctor-list">
                {filteredDoctors.map((doctor) => (
                  <button
                    className={`doctor-card ${selectedDoctor === doctor ? 'selected' : ''}`}
                    key={doctor.id ?? doctor.name}
                    type="button"
                    disabled={isBooking}
                    onClick={() => {
                      if (selectedDoctor === doctor) return
                      setSelectedDoctorKey(doctor.id ?? doctor.name)
                      setSelectedTime(null)
                      setBookingMessage('')
                      reloadTimes()
                    }}
                    aria-pressed={selectedDoctor === doctor}
                  >
                    <span className={`doctor-avatar ${doctor.color}`}>{doctor.initials}</span>
                    <span className="doctor-info">
                      <strong>{doctor.name}</strong>
                      <span>{doctor.specialty}</span>
                      <span className="doctor-rating">{doctor.experience} experience</span>
                      <span className="doctor-location">{doctor.location || 'Location not provided'}</span>
                    </span>
                    <span className="doctor-fee">{doctor.fee}<small>/ visit</small></span>
                    <span className="selection-check"><Icon name="check" size={14} /></span>
                  </button>
                ))}
                {filteredDoctors.length === 0 && (
                  <p className="empty-search">No doctors match these filters. Try another name, specialty, or location, or clear the filters.</p>
                )}
              </div>
            </div>

            <div className="form-section date-section">
              <div className="section-title-row">
                <h3><span className="step-number">02</span> Pick a date</h3>
              </div>
              <div className="date-list" role="group" aria-label="Available dates">
                {days.map((day) => {
                  const isSelected = selectedDate.date.toDateString() === day.date.toDateString()
                  return (
                    <button
                      className={`date-option ${isSelected ? 'selected' : ''}`}
                      type="button"
                      key={day.date.toISOString()}
                      onClick={() => chooseDate(day)}
                      disabled={isBooking}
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
                {selectedDoctor && (
                  <button className="text-button" type="button" onClick={reloadTimes} disabled={loadingTimes || isBooking}>
                    Refresh times
                  </button>
                )}
              </div>
              {calendar.showsClinicTime && <p className="time-zone-note">Times are shown in the clinic’s local time, {clinicTimeZoneName()}.</p>}
              {!selectedDoctor && <p className="empty-search">Choose a doctor to see available times.</p>}
              {loadingTimes && <p className="empty-search" role="status">Checking available times…</p>}
              {!loadingTimes && availabilityError && (
                <p className="empty-search" role="alert">{availabilityError} Use Refresh times to try again.</p>
              )}
              {!loadingTimes && availability && availableSlots.length === 0 && (
                <p className="empty-search" role="status">No open times on this date. Choose another date.</p>
              )}
              {availableSlots.length > 0 && <div className="time-list" role="group" aria-label="Available times">
                {availableSlots.map(({ time, label }) => (
                  <button
                    className={`time-option ${selectedTime === time ? 'selected' : ''}`}
                    type="button"
                    key={time}
                    disabled={isBooking}
                    onClick={() => {
                      setSelectedTime(time)
                      setBookingMessage('')
                    }}
                    aria-pressed={selectedTime === time}
                  >
                    {label}
                  </button>
                ))}
              </div>}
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
              <span><Icon name="pin" size={17} /> {!selectedDoctor ? 'Choose a doctor to continue' : visitType === 'Video call' ? 'Secure video visit' : selectedDoctor.clinic ?? 'Willow Creek Medical Center'}</span>
              <button className="confirm-button" type="submit" disabled={isBooking || !selectedSlot}>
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
            {selectedDoctor ? <>
              <h3>Looking good.</h3>
              <p className="summary-subtitle">A little time for your health goes a long way.</p>
              <div className="summary-doctor">
                <span className={`doctor-avatar small ${selectedDoctor.color}`}>{selectedDoctor.initials}</span>
                <span><strong>{selectedDoctor.name}</strong><small>{selectedDoctor.specialty}</small></span>
              </div>
              {selectedDoctor.location && <div className="summary-detail"><Icon name="pin" size={17} /><span>{selectedDoctor.location}</span></div>}
              <div className="summary-detail"><Icon name="calendar" size={17} /><span>{selectedDate.day}, {selectedDate.number} {selectedDate.month}</span></div>
              <div className="summary-detail"><Icon name="clock" size={17} />
                {selectedSlot ? <span>{selectedSlot.label} <small>· {availability.duration_minutes} min</small></span> : <span>Choose a time</span>}
              </div>
              <div className="summary-detail"><Icon name={visitType === 'Video call' ? 'video' : 'user'} size={17} /><span>{visitType}</span></div>
              <div className="summary-total"><span>Visit fee</span><strong>{selectedDoctor.fee}</strong></div>
              <p className="summary-note">No payment needed today</p>
            </> : <p className="summary-subtitle selection-prompt">Choose a doctor from the matching results to continue booking.</p>}
          </div>

          <div className="next-card">
            <div className="next-heading">
              <div><span className="section-kicker">STAY ON TOP OF YOUR CARE</span><h3 ref={upcomingHeading} tabIndex={-1}>Coming up</h3></div>
              <a href="#patient" aria-label="View all appointments"><Icon name="arrow" size={17} /></a>
            </div>
            <UpcomingAppointments accessToken={accessToken} />
          </div>

          <div className="care-note">
            <span className="care-note-icon">✳</span>
            <p><strong>A note from us</strong><br />Taking care of yourself is always time well spent.</p>
          </div>
        </aside>
      </div>
    </>
  )
}
