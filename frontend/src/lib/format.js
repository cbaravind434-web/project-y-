// One place for how Wellnest shows money, dates, and times: Indian English and rupees.
export const displayLocale = 'en-IN'

const rupees = new Intl.NumberFormat(displayLocale, { style: 'currency', currency: 'INR', maximumFractionDigits: 0 })

export function formatFee(amount) {
  return rupees.format(amount)
}

export function formatDate(date, options = { dateStyle: 'full' }) {
  return date.toLocaleDateString(displayLocale, options)
}

export function formatTime(date) {
  return date.toLocaleTimeString(displayLocale, { hour: 'numeric', minute: '2-digit' })
}

export function formatDateTime(date) {
  return date.toLocaleString(displayLocale, { dateStyle: 'medium', timeStyle: 'short' })
}
