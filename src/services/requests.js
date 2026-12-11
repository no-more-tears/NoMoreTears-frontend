import { request } from './api.js'

const root = '/api/requests'
const path = id => `${root}/${encodeURIComponent(id)}`

function call(url, method = 'GET', body) {
  return request(url, { method, body, auth: true })
}

export const requests = {
  list: (pageNumber = 1, status, pageSize = 10) => call(`${root}?${new URLSearchParams({
    pageNumber,
    pageSize,
    ...(status ? { status } : {})
  })}`),
  detail: id => call(path(id)),
  history: id => call(`${path(id)}/history`),
  create: body => call(root, 'POST', body),
  update: (id, field, body) => call(`${path(id)}/${field}`, 'PUT', body),
  remove: id => call(path(id), 'DELETE'),
  upload: (id, file) => {
    const body = new FormData()
    body.append('file', file)
    return call(`${path(id)}/media`, 'POST', body)
  },
  uploadStatus: (id, uploadId) => call(`${path(id)}/uploads/${encodeURIComponent(uploadId)}`),
  media: (id, mediaFileId) => request(`${path(id)}/media/${encodeURIComponent(mediaFileId)}`, { auth: true, responseType: 'blob' }),
  removeMedia: (id, mediaFileId) => call(`${path(id)}/media/${encodeURIComponent(mediaFileId)}`, 'DELETE'),
  action: (id, action, body) => call(`${path(id)}/${action}`, 'POST', body),
  jobs: (pageNumber = 1, status, pageSize = 10) => call(`${root}/jobs?${new URLSearchParams({ pageNumber, pageSize, ...(status ? { status } : {}) })}`),
  job: id => call(`${root}/jobs/${encodeURIComponent(id)}`),
  jobHistory: id => call(`${root}/jobs/${encodeURIComponent(id)}/history`),
  jobMedia: (id, mediaFileId) => request(`${root}/jobs/${encodeURIComponent(id)}/media/${encodeURIComponent(mediaFileId)}`, { auth: true, responseType: 'blob' }),
  accept: (id, arrivalIntervalInHours) => call(`${root}/jobs/${encodeURIComponent(id)}/accept`, 'POST', { arrivalIntervalInHours }),
  markDone: id => call(`${root}/jobs/${encodeURIComponent(id)}/mark-as-done`, 'POST'),
  refuse: (id, reason) => call(`${root}/jobs/${encodeURIComponent(id)}/refuse`, 'POST', { reason }),
  support: (filters = {}) => call(`${root}/support?${new URLSearchParams(filters)}`),
  supportDetail: id => call(`${root}/support/${encodeURIComponent(id)}`),
  supportHistory: id => call(`${root}/support/${encodeURIComponent(id)}/history`),
  supportMedia: (id, mediaFileId) => request(`${root}/support/${encodeURIComponent(id)}/media/${encodeURIComponent(mediaFileId)}`, { auth: true, responseType: 'blob' })
}
