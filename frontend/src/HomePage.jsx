import HealthStatusCard from './HealthStatusCard.jsx'
import WelcomeIllustration from './WelcomeIllustration.jsx'
import { useState } from 'react'
import UpcomingAppointments from './UpcomingAppointments.jsx'

const waterStorageKey = 'wellnest-water-check-in'

function readWaterCheckIn() {
  try {
    const saved = JSON.parse(localStorage.getItem(waterStorageKey))
    return saved?.day === new Date().toDateString() ? saved.answer : null
  } catch {
    return null
  }
}

export default function HomePage({ accessToken }) {
  const [waterAnswer, setWaterAnswer] = useState(readWaterCheckIn)

  function checkIn(answer) {
    setWaterAnswer(answer)
    try {
      localStorage.setItem(waterStorageKey, JSON.stringify({
        day: new Date().toDateString(),
        answer,
      }))
    } catch {
      // The check-in still works for this visit when browser storage is unavailable.
    }
  }

  return (
    <div className="portal-home">
      <section className="home-hero" aria-labelledby="home-title">
        <div>
          <h1 id="home-title">Welcome to Wellnest</h1>
          <p>Book a visit and keep track of what’s coming up.</p>
          <a className="confirm-button home-action" href="#book">Book an appointment</a>
        </div>
        <WelcomeIllustration />
      </section>

      <HealthStatusCard accessToken={accessToken} />

      <div className="home-grid">
        <section className="patient-card home-appointments" aria-labelledby="home-appointments-title">
          <h2 id="home-appointments-title">Upcoming appointments</h2>
          <UpcomingAppointments accessToken={accessToken} />
        </section>

        <div className="home-tools">
          <section className="patient-card home-water" aria-labelledby="home-water-title">
            <h2 id="home-water-title">Have you had water today?</h2>
            <div className="home-water-options" role="group" aria-labelledby="home-water-title">
              <button type="button" aria-pressed={waterAnswer === 'yes'} onClick={() => checkIn('yes')}>Yes</button>
              <button type="button" aria-pressed={waterAnswer === 'no'} onClick={() => checkIn('no')}>Not yet</button>
            </div>
            <p className="home-water-status" role="status">
              {waterAnswer === 'yes' && 'You checked in for today.'}
              {waterAnswer === 'no' && 'You can check in again later today.'}
            </p>
          </section>

          <details className="patient-card home-pharmacy">
            <summary>Online pharmacy</summary>
            <p>Ordering and prescription refills aren’t available through Wellnest yet.</p>
          </details>
        </div>
      </div>
    </div>
  )
}
