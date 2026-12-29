function normalize(value) {
  return (value ?? '').trim().replace(/\s+/g, ' ').toLowerCase()
}

export function filterDoctors(doctors, query, location) {
  const search = normalize(query)
  const area = normalize(location)
  return doctors.filter((doctor) =>
    normalize(`${doctor.name} ${doctor.specialty}`).includes(search)
    && normalize(doctor.location).includes(area),
  )
}
