import { formatFee } from './format.js'

export const doctors = [
  {
    name: 'Dr. Maya Chen',
    specialty: 'Cardiologist',
    location: 'Bengaluru, Karnataka',
    detail: 'Heart & vascular care',
    initials: 'MC',
    color: 'lavender',
    experience: '12 years',
    fee: formatFee(800),
  },
  {
    name: 'Dr. James Wilson',
    specialty: 'Dermatologist',
    location: 'Mumbai, Maharashtra',
    detail: 'Skin & wellness',
    initials: 'JW',
    color: 'peach',
    experience: '9 years',
    fee: formatFee(650),
  },
  {
    name: 'Dr. Aisha Patel',
    specialty: 'Family physician',
    location: 'Bengaluru, Karnataka',
    detail: 'Primary care',
    initials: 'AP',
    color: 'mint',
    experience: '15 years',
    fee: formatFee(700),
  },
]

