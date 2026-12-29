// Health status levels a doctor can record after a checkup.
export const healthLevels = {
  good: {
    label: 'Good',
    title: 'Your health looks good',
    message: 'Your doctor rated your health as good after your checkup. Keep up the good habits.',
  },
  needs_attention: {
    label: 'Needs attention',
    title: 'Something to keep an eye on',
    message: 'Your doctor noted something to watch. Follow the advice in your consultation details and book a follow-up if asked.',
  },
  critical: {
    label: 'Needs urgent care',
    title: 'Please contact your clinic soon',
    message: 'Your doctor flagged your health as needing urgent care. Contact your clinic as soon as possible. If you feel very unwell, call 112.',
  },
}

export const healthLevelKeys = Object.keys(healthLevels)

// Organs a doctor can check. Order matches the body diagram, head to waist.
export const organs = {
  brain: 'Brain',
  heart: 'Heart',
  lungs: 'Lungs',
  liver: 'Liver',
  stomach: 'Stomach',
  intestines: 'Intestines',
  kidneys: 'Kidneys',
}

export const organKeys = Object.keys(organs)

export const organResults = {
  good: 'Healthy',
  concern: 'Needs attention',
}

/** Keeps only known organs with a known result, so stale or bad data never colours the body. */
export function checkedOrgans(value) {
  return Object.fromEntries(
    organKeys.filter((key) => organResults[value?.[key]]).map((key) => [key, value[key]]),
  )
}

/** Short text for the doctor's schedule, for example "6 checked · 1 needs attention". */
export function organSummary(value) {
  const checked = Object.values(checkedOrgans(value))
  if (!checked.length) return ''
  const concerns = checked.filter((result) => result === 'concern').length
  return concerns
    ? `${checked.length} checked · ${concerns} ${concerns === 1 ? 'needs' : 'need'} attention`
    : `${checked.length} checked · all healthy`
}

function isAssessed(consultation) {
  return Boolean(healthLevels[consultation?.health_status] || Object.keys(checkedOrgans(consultation?.organs)).length)
}

/** The most recent doctor assessment (overall status and organ checks), with the visit it came from. */
export function latestHealthStatus(appointments) {
  const assessed = (appointments ?? [])
    .filter(({ consultation }) => isAssessed(consultation))
    .sort((first, second) => `${second.date}T${second.time}`.localeCompare(`${first.date}T${first.time}`))
  const latest = assessed[0]
  return latest
    ? {
        status: healthLevels[latest.consultation.health_status] ? latest.consultation.health_status : null,
        organs: checkedOrgans(latest.consultation.organs),
        doctor: latest.doctor,
        date: latest.date,
        time: latest.time,
      }
    : null
}

/** A doctor may record a status only once the visit's start time has passed. */
export function checkupHasStarted(appointment, now) {
  return `${appointment.date}T${appointment.time}` <= `${now.date}T${now.time}`
}
