import { request } from './api.js'

const root = '/api/notifications'
const call = (url, method = 'GET', body) => request(url, { method, body, auth: true })

export const notifications = {
  list: (filters = {}) => call(`${root}?${new URLSearchParams({ pageNumber: 1, pageSize: 20, ...filters })}`),
  unreadCount: () => call(`${root}/unread-count`),
  read: notificationId => call(`${root}/${encodeURIComponent(notificationId)}/read`, 'POST'),
  readMany: notificationIds => call(`${root}/read`, 'POST', { notificationIds }),
  readAll: () => call(`${root}/read-all`, 'POST'),
  remove: notificationId => call(`${root}/${encodeURIComponent(notificationId)}`, 'DELETE')
}
export function notificationRoute(item) {
  const link = item?.link || ''
  if (link.startsWith('/master/profile')) return '/masters'
  return '/feed'
}
