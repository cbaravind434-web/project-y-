export function loginPortal(pathname) {
  const path = pathname.replace(/\/+$/, '')
  if (path === '/doctor/login') return 'doctor'
  if (path === '/admin/login') return 'admin'
  return 'patient'
}

export function canAccessPortal(portal, role) {
  if (portal === 'doctor') return role === 'doctor' || role === 'doctor_applicant'
  return (portal === 'patient' || portal === 'admin') && portal === role
}
