const roleValues = {
  admin: [import.meta.env.VITE_ROLE_ADMIN || '0', 'admin', 'administrator', 'platformadministrator'],
  support: [import.meta.env.VITE_ROLE_SUPPORT || '1', 'support', 'platformsupport'],
  master: [import.meta.env.VITE_ROLE_WORKER || '2', 'master', 'worker', 'specialist'],
  client: [import.meta.env.VITE_ROLE_CLIENT || '3', 'client']
}

const rolePriority = ['admin', 'support', 'master']
const normalize = value => String(value).toLowerCase()

export function hasRole(user, role) {
  const roles = Array.isArray(user?.roles) ? user.roles : []
  return roles.some(value => roleValues[role].includes(normalize(value)))
}

export function primaryRole(user) {
  return rolePriority.find(role => hasRole(user, role))
    || rolePriority.find(role => roleValues[role].includes(normalize(user?.role)))
    || 'client'
}
